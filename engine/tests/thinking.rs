//! Checks that Delta's imagination finds what it should.
use delta::board::Move;
use delta::eyes::{Eyes, Weights};
use delta::imagination::{Brain, Limits};

const START: Weights = Weights {
    knight: 320,
    bishop: 330,
    rook: 500,
    queen: 900,
    pawn_march: 4,
    center_pawn: 6,
    knight_center: 15,
    bishop_center: 8,
    queen_center: 2,
    rook_seventh: 20,
    rook_center: 2,
    king_corner: 30,
    king_stray: 15,
    king_center: 10,
    bishop_pair: 0,
    passed_pawn: 0,
    doubled_pawn: 0,
    open_rook: 0,
    king_shield: 0,
};

fn limits(positions: u32) -> Limits {
    Limits { think_ms: f64::INFINITY, positions, flexible: false, luck: 0, go_on: false }
}

/// Plays both sides, remembering everything, and returns how many moves White needed.
fn moves_to_win(fen: &str) -> usize {
    let mut brain = Brain::new(Eyes::new(START, None), 1 << 16);
    let mut moves = Vec::new();
    loop {
        assert!(brain.set_up(fen, &moves));
        let Some(answer) = brain.think(&limits(100_000)) else { break };
        moves.push(answer.step as u16);
        assert!(moves.len() < 100, "no checkmate in 50 moves from {fen}");
    }
    assert!(brain.board.in_check(), "stalemate from {fen}");
    moves.len().div_ceil(2)
}

#[test]
fn finishes_won_games() {
    assert!(moves_to_win("8/8/8/4k3/8/8/8/KR6 w - - 0 1") < 30);
    assert!(moves_to_win("8/8/8/4k3/8/8/8/KQ6 w - - 0 1") < 20);
    assert!(moves_to_win("8/8/8/4k3/8/8/8/KBB5 w - - 0 1") < 40);
}

#[test]
fn finds_the_quickest_checkmate() {
    let mut brain = Brain::new(Eyes::new(START, None), 1 << 16);
    for (fen, from, to) in [
        ("rnbqkbnr/pppp1ppp/8/4p3/5PP1/8/PPPPP2P/RNBQKBNR b KQkq - 0 2", 59, 31), // Qh4#
        ("4r1k1/1PR2p2/6pp/p3b3/P2q4/5Q1P/1P3PP1/6K1 w - - 0 1", 21, 53),         // Qxf7+
    ] {
        brain.set_up(fen, &[]);
        let step = Move(brain.think(&limits(100_000)).unwrap().step as u16);
        assert_eq!((step.from(), step.to()), (from, to), "{fen}");
    }
}

#[test]
fn finishes_with_bishop_and_knight() {
    for fen in [
        "8/8/8/4k3/8/8/8/KBN5 w - - 0 1",
        "8/8/3k4/8/8/8/8/KBN5 w - - 0 1",
        "8/8/8/3k4/8/8/8/2BNK3 w - - 0 1",
        "7k/8/8/8/8/8/8/KBN5 w - - 0 1",
        "k7/8/8/8/8/8/8/KBN5 w - - 0 1",
        "8/5k2/8/8/8/8/8/KNB5 w - - 0 1",
    ] {
        assert!(moves_to_win(fen) < 50);
    }
}

#[test]
fn thinking_ahead_goes_on_from_where_it_stopped() {
    let fen = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
    let depth_after = |turns: u32, positions: u32, go_on: bool| {
        let mut brain = Brain::new(Eyes::new(START, None), 1 << 16);
        assert!(brain.set_up(fen, &[]));
        (0..turns).map(|_| brain.think(&Limits { go_on, ..limits(positions) }).unwrap().depth).last().unwrap()
    };
    let at_once = depth_after(1, 800_000, false);
    assert!(depth_after(40, 20_000, true) >= at_once - 1, "it lost its place");
    assert!(depth_after(40, 20_000, true) > depth_after(40, 20_000, false), "it's no better than starting again");
}

#[test]
fn a_new_board_is_a_new_start() {
    let mut brain = Brain::new(Eyes::new(START, None), 1 << 16);
    assert!(brain.set_up("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", &[]));
    brain.think(&Limits { go_on: true, ..limits(50_000) });
    assert!(brain.set_up("4k3/4p3/8/8/8/8/8/4K3 b - - 0 1", &[]));
    let answer = brain.think(&Limits { go_on: true, ..limits(1000) }).unwrap();
    assert!(brain.board.moves(false).as_slice().contains(&Move(answer.step as u16)));
}
