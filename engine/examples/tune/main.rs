//! Tunes how Delta thinks, by playing itself with slightly different numbers. Each pair of
//! games nudges every number a little toward the side that won (this is called SPSA).
//!
//!   cargo run --release --example tune -- NETWORK OPENINGS.epd PAIRS POSITIONS THREADS [name...]
//!
//! RATE is how far each result moves the numbers. Fewer pairs need bigger moves.
//!
//! Without names it tunes everything that has more than two possible values. With `name=value`
//! instead, it only measures how much better Delta plays with those than without.

#[path = "../shared/network.rs"]
mod network;

use delta::board::Move;
use delta::imagination::{Brain, Limits, RANGES, Tunes, USUAL};
use std::sync::Mutex;

struct Random(u64);
impl Random {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }
    /// From 0 up to 1.
    fn part(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }
}

struct Tuned {
    name: &'static str,
    low: f64,
    high: f64,
    now: f64,
    step: f64, // how far apart the two sides are at the end
}

/// Plays one game and returns 1, 0 or -1 for the first player, who has white if `white`.
fn play(players: &mut [Brain; 2], fen: &str, white: bool, positions: u32) -> i32 {
    let mut moves: Vec<u16> = Vec::new();
    let (mut quiet, mut sure) = (0, [0; 2]);
    for player in players.iter_mut() {
        player.forget();
    }
    let black_starts = fen.contains(" b ");
    loop {
        let turn = (moves.len() + black_starts as usize + !white as usize) % 2;
        let player = &mut players[turn];
        assert!(player.set_up(fen, &moves));
        let mine = if turn == 0 { 1 } else { -1 };
        let army = player.board.occupied().count_ones();
        if player.repeats() >= 3 || player.board.half_moves >= 100 || army == 2 {
            return 0;
        }
        let limits = Limits { think_ms: f64::INFINITY, positions, flexible: false, luck: 0, go_on: false };
        let Some(answer) = player.think(&limits) else {
            return if player.board.in_check() { -mine } else { 0 };
        };
        moves.push(Move(answer.step as u16).0);
        // Stop once both agree on how it ends.
        quiet = if moves.len() > 60 && answer.score.abs() <= 8 { quiet + 1 } else { 0 };
        if quiet >= 12 || moves.len() > 400 {
            return 0;
        }
        let view = answer.score * mine;
        for (side, sure) in [1, -1].into_iter().zip(&mut sure) {
            *sure = if view * side > 700 { *sure + 1 } else { 0 };
            if *sure >= 5 {
                return side;
            }
        }
    }
}

/// Plays `pairs` pairs of games between Delta with and without some changes.
fn compare(path: &str, openings: &[&str], pairs: u64, positions: u32, threads: u64, changed: &[(&str, i32)]) {
    let state = Mutex::new((0u64, [0u64; 5])); // how many pairs scored -2, -1, 0, 1 and 2
    std::thread::scope(|scope| {
        for _ in 0..threads {
            scope.spawn(|| {
                let mut players = [0; 2].map(|_| Brain::new(network::load(path), 1 << 14));
                let mut tunes = USUAL;
                changed.iter().for_each(|(name, value)| tunes.set(name, *value));
                players[0].tune(tunes);
                loop {
                    let number = {
                        let mut state = state.lock().unwrap();
                        state.0 += 1;
                        state.0
                    };
                    if number > pairs {
                        return;
                    }
                    let fen = openings[(number.wrapping_mul(0x9e37_79b9_7f4a_7c15) >> 20) as usize % openings.len()];
                    let result = play(&mut players, fen, true, positions) + play(&mut players, fen, false, positions);
                    state.lock().unwrap().1[(result + 2) as usize] += 1;
                }
            });
        }
    });
    let counts = state.into_inner().unwrap().1;
    let total = counts.iter().sum::<u64>() as f64;
    let part = |i: usize| counts[i] as f64 / total;
    let score = (0..5).map(|i| part(i) * i as f64 / 4.0).sum::<f64>();
    let spread = ((0..5).map(|i| part(i) * (i as f64 / 4.0 - score).powi(2)).sum::<f64>() / total).sqrt();
    let elo = |score: f64| -400.0 * (1.0 / score - 1.0).log10();
    let error = (elo(score + 1.96 * spread) - elo(score - 1.96 * spread)) / 2.0;
    println!("{changed:?}: {:+.1} Elo, give or take {error:.1} ({counts:?})", elo(score));
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [path, openings, pairs, positions, threads, names @ ..] = args.as_slice() else {
        panic!("tune NETWORK OPENINGS.epd PAIRS POSITIONS THREADS [name...]");
    };
    let openings = std::fs::read_to_string(openings).unwrap();
    let openings: Vec<&str> = openings.lines().collect();
    let pairs: f64 = pairs.parse().unwrap();
    let positions: u32 = positions.parse().unwrap();
    let tuned: Vec<Tuned> = RANGES
        .iter()
        .filter(|(name, _, low, high)| if names.is_empty() { high - low > 3 } else { names.iter().any(|n| n == name) })
        .map(|&(name, usual, low, high)| {
            let (low, high) = (low as f64, high as f64);
            Tuned { name, low, high, now: usual as f64, step: ((high - low) / 20.0).max(0.5) }
        })
        .collect();
    let changed: Vec<(&str, i32)> =
        names.iter().filter_map(|name| name.split_once('=')).map(|(name, value)| (name, value.parse().unwrap())).collect();
    if !changed.is_empty() {
        return compare(path, &openings, pairs as u64, positions, threads.parse().unwrap(), &changed);
    }
    let rate: f64 = std::env::var("RATE").map_or(0.002, |rate| rate.parse().unwrap());
    let state = Mutex::new((tuned, 0.0f64, [0u32; 3]));

    std::thread::scope(|scope| {
        for thread in 0..threads.parse::<u64>().unwrap() {
            let (state, openings) = (&state, &openings);
            scope.spawn(move || {
                let time = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos() as u64;
                let mut random = Random(time ^ (thread + 1).wrapping_mul(0x9e37_79b9_7f4a_7c15));
                let mut players = [0; 2].map(|_| Brain::new(network::load(path), 1 << 14));
                loop {
                    let (mut tunes, mut ways, mut sizes) = ([USUAL; 2], Vec::new(), Vec::new());
                    let at = {
                        let mut state = state.lock().unwrap();
                        state.1 += 1.0;
                        if state.1 > pairs {
                            return;
                        }
                        let at = state.1;
                        for t in &state.0 {
                            let way = if random.next() >> 63 == 0 { 1.0 } else { -1.0 };
                            let size = t.step * (pairs / at).powf(0.101);
                            for (tunes, way) in tunes.iter_mut().zip([way, -way]) {
                                // Rounded up or down by luck, so that small steps still count.
                                let value = (t.now + way * size).clamp(t.low, t.high) + random.part();
                                Tunes::set(tunes, t.name, value.floor().min(t.high) as i32);
                            }
                            ways.push(way);
                            sizes.push(size);
                        }
                        at
                    };
                    for (player, tunes) in players.iter_mut().zip(tunes) {
                        player.tune(tunes);
                    }
                    let fen = openings[random.next() as usize % openings.len()];
                    let result = play(&mut players, fen, true, positions) + play(&mut players, fen, false, positions);
                    let mut state = state.lock().unwrap();
                    state.2[(result.signum() + 1) as usize] += 1;
                    let ahead = pairs * 0.1;
                    let rate = rate * ((pairs + ahead) / (at + ahead)).powf(0.602);
                    for ((t, way), size) in state.0.iter_mut().zip(&ways).zip(&sizes) {
                        t.now = (t.now + rate * t.step * t.step / size * way * result as f64).clamp(t.low, t.high);
                    }
                    if at as u64 % 500 == 0 || at == pairs {
                        println!("\n{at} pairs, {:?}", state.2);
                        for t in &state.0 {
                            println!("    {} = {}, {}, {};", t.name, t.now.round(), t.low, t.high);
                        }
                    }
                }
            });
        }
    });
}
