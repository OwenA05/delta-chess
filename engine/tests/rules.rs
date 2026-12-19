//! Checks the rules of chess against numbers everyone agrees on.
//! See https://www.chessprogramming.org/Perft_Results
use delta::board::Board;

fn check(fen: &str, answers: &[u64]) {
    let board = Board::from_fen(fen).unwrap();
    for (i, &answer) in answers.iter().enumerate() {
        assert_eq!(board.count_games(i as u32 + 1), answer, "{fen}, {} moves ahead", i + 1);
    }
}

#[test]
fn start() {
    check("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", &[20, 400, 8902, 197281, 4865609]);
}

#[test]
fn castling_and_pins() {
    check("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", &[48, 2039, 97862, 4085603]);
}

#[test]
fn en_passant() {
    check("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", &[14, 191, 2812, 43238, 674624]);
}

#[test]
fn promotion() {
    check("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", &[6, 264, 9467, 422333]);
    check("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", &[44, 1486, 62379, 2103487]);
    check("n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1", &[24, 496, 9483, 182838]);
}

#[test]
fn keys_match_the_position() {
    // Reaching a position step by step must give the same key as starting from it.
    fn walk(board: &Board, depth: u32) {
        for &step in board.moves(false).as_slice() {
            let Some((next, _)) = board.play(step) else { continue };
            assert_eq!(next.key, Board::from_fen(&next.to_fen()).unwrap().key, "{}", next.to_fen());
            if depth > 1 {
                walk(&next, depth - 1);
            }
        }
    }
    walk(&Board::from_fen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1").unwrap(), 3);
    walk(&Board::from_fen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1").unwrap(), 4);
}
