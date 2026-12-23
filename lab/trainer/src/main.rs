//! Trains a network for Delta from binpack files of scored positions.
//!
//! delta-trainer NAME HIDDEN SUPERBATCHES OUTPUT_FOLDER FILE.binpack...
//!
//! One superbatch is about 100 million positions. RESULT_FROM and RESULT_TO say how much
//! the result of the game counts, from the start of training to the end. The rest is the
//! score of the position. FLAT=1 leaves out the two small layers near the end.
//! START is an earlier network to go on from (its optimiser_state/weights.bin), and RATE
//! is how fast to learn at first.
use bullet_lib::{
    game::{
        inputs::{ChessBucketsMirrored, get_num_buckets},
        outputs::MaterialCount,
    },
    nn::{
        InitSettings, Shape,
        optimiser::{AdamW, AdamWParams},
    },
    trainer::{
        save::SavedFormat,
        schedule::{TrainingSchedule, TrainingSteps, lr, wdl},
        settings::LocalSettings,
    },
    value::{ValueTrainerBuilder, loader::SfBinpackLoader},
};
use sfbinpack::{
    TrainingDataEntry,
    chess::{r#move::MoveType, piecetype::PieceType},
};

const STAGES: usize = 8;
const MIDDLE: usize = 16;
const LAST: usize = 32;

// Which set of weights is used for each square of the king. The board is mirrored so
// that the king is always on files a to d.
#[rustfmt::skip]
const KING_AREAS: [usize; 32] = [
    0, 1, 2, 3,
    4, 4, 5, 5,
    6, 6, 6, 6,
    6, 6, 6, 6,
    7, 7, 7, 7,
    7, 7, 7, 7,
    7, 7, 7, 7,
    7, 7, 7, 7,
];
const AREAS: usize = get_num_buckets(&KING_AREAS);

/// Only quiet positions teach well: a capture or a check should be searched, not judged.
fn is_quiet(entry: &TrainingDataEntry) -> bool {
    entry.ply >= 16
        && entry.score.unsigned_abs() <= 10_000
        && entry.mv.mtype() == MoveType::Normal
        && entry.pos.piece_at(entry.mv.to()).piece_type() == PieceType::None
        && !entry.pos.is_checked(entry.pos.side_to_move())
}

fn setting(name: &str, usual: f32) -> f32 {
    std::env::var(name).map_or(usual, |value| value.parse().unwrap())
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [name, hidden, superbatches, output, files @ ..] = args.as_slice() else {
        panic!("delta-trainer NAME HIDDEN SUPERBATCHES OUTPUT_FOLDER FILE.binpack...");
    };
    let hidden: usize = hidden.parse().unwrap();
    let superbatches: usize = superbatches.parse().unwrap();
    let files: Vec<&str> = files.iter().map(String::as_str).collect();

    let flat = setting("FLAT", 0.0) > 0.0;
    let mut format = vec![
        SavedFormat::id("l0w")
            .transform(|store, weights| {
                let shared = store.get("l0f").values.f32().repeat(AREAS);
                weights.into_iter().zip(shared).map(|(a, b)| a + b).collect()
            })
            .round()
            .quantise::<i16>(255),
        SavedFormat::id("l0b").round().quantise::<i16>(255),
    ];
    format.extend(if flat {
        vec![
            SavedFormat::id("l1w").round().quantise::<i16>(64).transpose(),
            SavedFormat::id("l1b").round().quantise::<i16>(255 * 64),
        ]
    } else {
        // Only the big layers are rounded. The rest are quick enough as they are.
        vec![
            SavedFormat::id("l1w").transpose().round().quantise::<i8>(64),
            SavedFormat::id("l1b"),
            SavedFormat::id("l2w").transpose(),
            SavedFormat::id("l2b"),
            SavedFormat::id("l3w").transpose(),
            SavedFormat::id("l3b"),
        ]
    });

    let mut trainer = ValueTrainerBuilder::default()
        .dual_perspective()
        .optimiser(AdamW)
        .inputs(ChessBucketsMirrored::new(KING_AREAS))
        .output_buckets(MaterialCount::<STAGES>)
        .save_format(&format)
        .loss_fn(|output, target| output.sigmoid().squared_error(target))
        .build(|builder, own, theirs, stage| {
            // What every king area has in common, so rare areas also learn from the others
            let shared = builder.new_weights("l0f", Shape::new(hidden, 768), InitSettings::Zeroed);
            let mut l0 = builder.new_affine("l0", 768 * AREAS, hidden);
            l0.init_with_effective_input_size(32);
            l0.weights = l0.weights + shared.repeat(AREAS);
            if flat {
                let l1 = builder.new_affine("l1", 2 * hidden, STAGES);
                let own = l0.forward(own).screlu();
                let theirs = l0.forward(theirs).screlu();
                return l1.forward(own.concat(theirs)).select(stage);
            }
            let l1 = builder.new_affine("l1", hidden, STAGES * MIDDLE);
            let l2 = builder.new_affine("l2", MIDDLE, STAGES * LAST);
            let l3 = builder.new_affine("l3", LAST, STAGES);

            // Multiplying one half of what a side sees by the other lets the network say "this
            // and that together"
            let half = |input, from, to| l0.slice(from, to).forward(input).crelu();
            let own = half(own, 0, hidden / 2) * half(own, hidden / 2, hidden);
            let theirs = half(theirs, 0, hidden / 2) * half(theirs, hidden / 2, hidden);
            let middle = l1.forward(own.concat(theirs)).select(stage).screlu();
            let last = l2.forward(middle).select(stage).screlu();
            l3.forward(last).select(stage)
        });

    // Two weights are added together, so each has to stay smaller to fit the saved numbers
    let clip = AdamWParams { max_weight: 0.99, min_weight: -0.99, ..Default::default() };
    trainer.optimiser.set_params_for_weight("l0w", clip);
    trainer.optimiser.set_params_for_weight("l0f", clip);
    if !flat {
        // These have to fit in one byte each
        trainer.optimiser.set_params_for_weight("l1w", clip);
    }

    if let Ok(start) = std::env::var("START") {
        trainer.optimiser.load_weights_from_file(&start).unwrap();
    }
    let rate = setting("RATE", 0.001);

    let schedule = TrainingSchedule {
        net_id: name.clone(),
        eval_scale: 400.0,
        steps: TrainingSteps {
            batch_size: 16_384,
            batches_per_superbatch: 6104,
            start_superbatch: 1,
            end_superbatch: superbatches,
        },
        wdl_scheduler: wdl::LinearWDL { start: setting("RESULT_FROM", 0.2), end: setting("RESULT_TO", 0.4) },
        lr_scheduler: lr::CosineDecayLR {
            initial_lr: rate,
            final_lr: rate * 0.3f32.powi(5),
            final_superbatch: superbatches,
        },
        save_rate: 10,
    };
    let settings =
        LocalSettings { threads: 4, test_set: None, output_directory: output, batch_queue_size: 64 };
    let loader = SfBinpackLoader::new_concat_multiple(&files, 2048, 6, is_quiet);

    trainer.run(&schedule, &settings, &loader);

    for fen in [
        "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
        "rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 b - - 0 1",
        "6k1/5ppp/8/8/8/2N5/5PPP/6K1 b - - 0 1",
    ] {
        println!("{fen}: {:.1}", 400.0 * trainer.eval(&format!("{fen} | 0 | 0.0")));
    }
}
