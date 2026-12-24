//! Delta's eyes: how good does this board look?
//!
//! A neural network judges almost every board. Without one, or when a lone king only has to
//! be chased to the edge, 19 simple rules do, whose numbers evolving can change.
//! Scores are in hundredths of a pawn, for the side to move. Above 0 means ahead.

use crate::board::*;

/// How much Delta cares about each thing. Same order as WEIGHT_INFO in weights.js.
#[derive(Clone, Copy)]
#[repr(C)]
pub struct Weights {
    pub knight: i32,
    pub bishop: i32,
    pub rook: i32,
    pub queen: i32,
    pub pawn_march: i32,
    pub center_pawn: i32,
    pub knight_center: i32,
    pub bishop_center: i32,
    pub queen_center: i32,
    pub rook_seventh: i32,
    pub rook_center: i32,
    pub king_corner: i32,
    pub king_stray: i32,
    pub king_center: i32,
    pub bishop_pair: i32,
    pub passed_pawn: i32,
    pub doubled_pawn: i32,
    pub open_rook: i32,
    pub king_shield: i32,
}

/// What a piece is worth on a square. `row` is 0 on the piece's own back row.
fn piece_worth(w: &Weights, kind: usize, row: i32, column: i32, queens_on: bool) -> i32 {
    let center_column = column.min(7 - column);
    let center = row.min(7 - row).min(center_column);
    match kind {
        PAWN => 100 + row * w.pawn_march + if center_column == 3 { row * w.center_pawn } else { 0 },
        KNIGHT => w.knight + center * w.knight_center,
        BISHOP => w.bishop + center * w.bishop_center,
        ROOK => w.rook + if row == 6 { w.rook_seventh } else { center_column * w.rook_center },
        QUEEN => w.queen + center * w.queen_center,
        // Hide in the corner while queens are around, then come out and help.
        _ if queens_on => (if row == 0 && center_column <= 2 { w.king_corner } else { 0 }) - row * w.king_stray,
        _ => center * w.king_center,
    }
}

/// Which set of the network's numbers is used for each place of a side's own king: what
/// matters is different for a castled king and one in the open. The board is mirrored so
/// that the king is always on the left half. Must match lab/trainer.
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
const AREAS: usize = 8;
const STAGES: usize = 8;
// What counts as 1 in the numbers of each layer.
const WHOLE: i32 = 255;
const WHOLE_COMPARE: i32 = 64;
/// Turns the network's answer into hundredths of a pawn.
const SCALE: i64 = 272;

/// The learned network, as saved by lab/trainer. It only points into the file, so many
/// Deltas can share one.
#[derive(Clone, Copy)]
pub struct Network {
    hidden: usize,
    look: &'static [i16], // for each king area, 768 rows of `hidden`
    look_start: &'static [i16],
    /// One set of numbers for each stage of the game, from few pieces left to many.
    /// Each has the mover's half, then the other side's.
    compare: &'static [i16],
    compare_start: &'static [i16],
}

impl Network {
    /// Reads a trained network, or `None` if the file has the wrong size.
    pub fn read(bytes: &'static [u8]) -> Option<Network> {
        // Safe because any two bytes make a number. `before` is only empty if it's aligned.
        let (before, numbers, _) = unsafe { bytes.align_to::<i16>() };
        let each = 768 * AREAS + 1 + 2 * STAGES;
        let hidden = numbers.len().checked_sub(STAGES)? / each;
        // The trainer fills up the end of the file to a multiple of 64 bytes.
        let used = hidden * each + STAGES;
        if !before.is_empty() || hidden == 0 || hidden % 16 != 0 || numbers.len() - used >= 32 {
            return None;
        }
        let (look, rest) = numbers.split_at(768 * AREAS * hidden);
        let (look_start, rest) = rest.split_at(hidden);
        let (compare, rest) = rest.split_at(2 * STAGES * hidden);
        Some(Network { hidden, look, look_start, compare, compare_start: &rest[..STAGES] })
    }

    /// The network's numbers for one piece, as seen by a side with its king in this `place`.
    fn row(&self, (color, kind, square): (u8, u8, u8), side: usize, place: Place) -> &[i16] {
        let input = place.area * 768 + (color as usize ^ side) * 384 + kind as usize * 64 + (square as usize ^ place.turn);
        &self.look[input * self.hidden..][..self.hidden]
    }
}

/// Where a side's own king is, as far as the network cares.
#[derive(Clone, Copy, PartialEq)]
struct Place {
    area: usize,
    turn: usize, // how to turn a square around to see it from this side
}

impl Place {
    fn of(king: usize, side: usize) -> Place {
        let turn = side * 56 ^ if king % 8 > 3 { 7 } else { 0 };
        let king = king ^ turn;
        Place { area: KING_AREAS[king / 8 * 4 + king % 8], turn }
    }
}

/// The last board one side saw with its king in one place. The next one is probably similar.
#[derive(Clone)]
struct Remembered {
    seen: Vec<i16>,
    kinds: [u64; 6],
    colors: [u64; 2],
}

pub struct Eyes {
    weights: Weights,
    worth: [[[i32; 64]; 6]; 2], // with queens on the board or not, by kind and White's square
    network: Option<Network>,
    // What the network sees, for each imagined move on the way to the current board:
    // `hidden` numbers from White's side, then from Black's.
    seen: Vec<i16>,
    // Many imagined moves are never looked at, so only remember what changed until someone asks.
    waiting: Vec<Option<Changes>>, // `None` for a skipped turn
    ready: Vec<[bool; 2]>, // whether `seen` is up to date, for each side
    remembered: Vec<Remembered>, // for each side, mirrored or not, and king area
}

/// How many moves deep the imagination can ever go, trades included.
pub const DEEPEST: usize = 160;

impl Eyes {
    pub fn new(weights: Weights, network: Option<Network>) -> Eyes {
        let mut worth = [[[0; 64]; 6]; 2];
        for (queens, kinds) in worth.iter_mut().enumerate() {
            for (kind, squares) in kinds.iter_mut().enumerate() {
                for (square, value) in squares.iter_mut().enumerate() {
                    *value = piece_worth(&weights, kind, square as i32 / 8, square as i32 % 8, queens == 1);
                }
            }
        }
        let (mut seen, mut remembered) = (Vec::new(), Vec::new());
        if let Some(net) = &network {
            seen = vec![0; net.hidden * 2 * (DEEPEST + 1)];
            remembered = vec![Remembered { seen: net.look_start.to_vec(), kinds: [0; 6], colors: [0; 2] }; 4 * AREAS];
        }
        Eyes { weights, worth, network, seen, waiting: vec![None; DEEPEST + 1], ready: vec![[false; 2]; DEEPEST + 1], remembered }
    }

    /// Looks at a whole new board. `after` is for the moves imagined from there.
    pub fn start(&mut self, board: &Board) {
        for side in [WHITE, BLACK] {
            self.look_again(board, 0, side);
        }
    }

    /// Notes what changed in a move, `height` moves from the start.
    pub fn after(&mut self, height: usize, changes: &Changes) {
        self.waiting[height] = Some(*changes);
        self.ready[height] = [false; 2];
    }

    /// When a turn is skipped, the pieces stay where they are.
    pub fn after_skip(&mut self, height: usize) {
        self.waiting[height] = None;
        self.ready[height] = [false; 2];
    }

    /// Works out what one side sees from the last board with its king in the same place.
    fn look_again(&mut self, board: &Board, height: usize, side: usize) {
        let Some(net) = &self.network else { return };
        let place = Place::of(board.king(side), side);
        let last = &mut self.remembered[(side * 2 + (place.turn & 1)) * AREAS + place.area];
        for color in [WHITE, BLACK] {
            for kind in 0..6 {
                let (now, before) = (board.kinds[kind] & board.colors[color], last.kinds[kind] & last.colors[color]);
                let mut new = now & !before;
                while new != 0 {
                    add(&mut last.seen, net.row((color as u8, kind as u8, pop(&mut new) as u8), side, place));
                }
                let mut gone = before & !now;
                while gone != 0 {
                    subtract(&mut last.seen, net.row((color as u8, kind as u8, pop(&mut gone) as u8), side, place));
                }
            }
        }
        (last.kinds, last.colors) = (board.kinds, board.colors);
        self.seen[(height * 2 + side) * net.hidden..][..net.hidden].copy_from_slice(&last.seen);
        self.ready[height][side] = true;
    }

    /// Brings what one side sees up to date. Only a few pieces change in each move, so
    /// this is much quicker than looking at everything again.
    fn catch_up(&mut self, board: &Board, height: usize, side: usize) {
        let mut from = height;
        while !self.ready[from][side] {
            if self.waiting[from].is_some_and(|changes| king_changed_place(&changes, side)) {
                return self.look_again(board, height, side);
            }
            from -= 1;
        }
        let Some(net) = &self.network else { return };
        let place = Place::of(board.king(side), side);
        let size = net.hidden;
        for height in from + 1..=height {
            let (before, rest) = self.seen.split_at_mut(height * 2 * size);
            let old = &before[((height - 1) * 2 + side) * size..][..size];
            let new = &mut rest[side * size..][..size];
            self.ready[height][side] = true;
            let Some(changes) = &self.waiting[height] else {
                new.copy_from_slice(old);
                continue;
            };
            let added = net.row(changes.added[0], side, place);
            let removed = net.row(changes.removed[0], side, place);
            if changes.removed_count == 1 {
                for (((new, old), a), r) in new.iter_mut().zip(old).zip(added).zip(removed) {
                    *new = old.wrapping_add(*a).wrapping_sub(*r);
                }
                continue;
            }
            let removed_too = net.row(changes.removed[1], side, place);
            for ((((new, old), a), r), r2) in new.iter_mut().zip(old).zip(added).zip(removed).zip(removed_too) {
                *new = old.wrapping_add(*a).wrapping_sub(*r).wrapping_sub(*r2);
            }
            if changes.added_count > 1 {
                add(new, net.row(changes.added[1], side, place));
            }
        }
    }

    /// The score for the side to move. `after` must have been told about every move.
    pub fn evaluate(&mut self, board: &Board, height: usize) -> i32 {
        if self.network.is_none() || is_settled(board) {
            return self.simple(board);
        }
        self.catch_up(board, height, WHITE);
        self.catch_up(board, height, BLACK);
        let Some(net) = &self.network else { return 0 };
        let (white, black) = self.seen[height * net.hidden * 2..][..net.hidden * 2].split_at(net.hidden);
        let (mine, theirs) = if board.turn == WHITE { (white, black) } else { (black, white) };
        let stage = (board.occupied().count_ones() as usize - 2) * STAGES / 32;
        let (compare_mine, compare_theirs) = net.compare[stage * net.hidden * 2..][..net.hidden * 2].split_at(net.hidden);
        let total = (total(mine, compare_mine) + total(theirs, compare_theirs)) / WHOLE + net.compare_start[stage] as i32;
        (total as i64 * SCALE / (WHOLE * WHOLE_COMPARE) as i64) as i32
    }

    /// The simple rules alone.
    fn simple(&self, board: &Board) -> i32 {
        let w = &self.weights;
        let [pawns, knights, bishops, rooks, queens, kings] = board.kinds;
        let [white, black] = board.colors;
        let army = (white | black) & !kings;
        // Only kings, plus at most one knight or bishop: nobody can win.
        if army & (pawns | rooks | queens) == 0 && army.count_ones() < 2 {
            return 0;
        }

        let queens_on = queens != 0;
        let worth = &self.worth[queens_on as usize];
        let mut score = 0;
        for (kind, worth) in worth.iter().enumerate() {
            let mut pieces = board.kinds[kind] & white;
            while pieces != 0 {
                score += worth[pop(&mut pieces)];
            }
            let mut pieces = board.kinds[kind] & black;
            while pieces != 0 {
                score -= worth[pop(&mut pieces) ^ 56];
            }
        }
        let _ = knights;

        let more_than_one = |set: u64| (set.count_ones() > 1) as i32;
        score += (more_than_one(bishops & white) - more_than_one(bishops & black)) * w.bishop_pair;

        let (white_pawns, black_pawns) = (pawns & white, pawns & black);
        if w.doubled_pawn != 0 {
            let stacked = |set: u64| set.count_ones() as i32 - columns_with(set).count_ones() as i32;
            score -= (stacked(white_pawns) - stacked(black_pawns)) * w.doubled_pawn;
        }

        if w.passed_pawn != 0 {
            // A passed pawn has no enemy pawns ahead of it, on its own column or beside it.
            let mut left = white_pawns;
            while left != 0 {
                let square = pop(&mut left);
                let columns = column_of(square) | neighbors(column_of(square));
                if columns & black_pawns & ahead_of(square / 8) == 0 {
                    score += (square / 8) as i32 * w.passed_pawn;
                }
            }
            let mut left = black_pawns;
            while left != 0 {
                let square = pop(&mut left);
                let columns = column_of(square) | neighbors(column_of(square));
                if columns & white_pawns & !(ahead_of(square / 8) | 0xff << (square / 8 * 8)) == 0 {
                    score -= (7 - square / 8) as i32 * w.passed_pawn;
                }
            }
        }

        let open = |rooks: u64, pawns: u64| {
            (rooks & !columns_with(pawns).wrapping_mul(FILE_A)).count_ones() as i32
        };
        score += (open(rooks & white, white_pawns) - open(rooks & black, black_pawns)) * w.open_rook;

        let (white_king, black_king) = (board.king(WHITE), board.king(BLACK));
        if queens_on && w.king_shield != 0 {
            let in_front = |king: u64| king | neighbors(king);
            let white_shield = in_front(1 << white_king) << 8 & white_pawns;
            let black_shield = in_front(1 << black_king) >> 8 & black_pawns;
            score += (white_shield.count_ones() as i32 - black_shield.count_ones() as i32) * w.king_shield;
        }

        let white_alone = army & white == 0;
        let black_alone = army & black == 0;
        if black_alone {
            score += corner_king(board, black_king, white_king);
        }
        if white_alone {
            score -= corner_king(board, white_king, black_king);
        }
        if board.turn == WHITE { score } else { -score }
    }
}

/// Whether a move put this side's king somewhere the network sees with other numbers.
fn king_changed_place(changes: &Changes, side: usize) -> bool {
    let king = (side as u8, KING as u8);
    let old = changes.removed[..changes.removed_count].iter().find(|piece| (piece.0, piece.1) == king);
    // The piece that moved is always the first one added.
    old.is_some_and(|old| Place::of(old.2 as usize, side) != Place::of(changes.added[0].2 as usize, side))
}

/// Whether the simple rules know best: the game is a certain draw, or a lone king faces
/// enough pieces to checkmate it.
pub fn is_settled(board: &Board) -> bool {
    let [pawns, _, bishops, rooks, queens, kings] = board.kinds;
    let army = board.occupied() & !kings;
    if army & (pawns | rooks | queens) == 0 && army.count_ones() < 2 {
        return true;
    }
    let alone = army & board.colors[WHITE] == 0 || army & board.colors[BLACK] == 0;
    let two_minors = pawns == 0 && bishops != 0;
    alone && (rooks | queens != 0 || two_minors)
}

fn add(seen: &mut [i16], row: &[i16]) {
    for (number, change) in seen.iter_mut().zip(row) {
        *number = number.wrapping_add(*change);
    }
}

fn subtract(seen: &mut [i16], row: &[i16]) {
    for (number, change) in seen.iter_mut().zip(row) {
        *number = number.wrapping_sub(*change);
    }
}

// Each number is limited to 0..WHOLE and squared, so strong signs count for much more, then
// multiplied by how much it matters. A number times how much it matters still fits in 16 bits.

#[cfg(all(target_arch = "x86_64", target_feature = "avx2"))]
fn total(seen: &[i16], compare: &[i16]) -> i32 {
    use core::arch::x86_64::*;
    unsafe {
        let (nothing, most) = (_mm256_setzero_si256(), _mm256_set1_epi16(WHOLE as i16));
        let mut sum = _mm256_setzero_si256();
        for (seen, compare) in seen.chunks_exact(16).zip(compare.chunks_exact(16)) {
            let (seen, compare) = (_mm256_loadu_si256(seen.as_ptr().cast()), _mm256_loadu_si256(compare.as_ptr().cast()));
            let value = _mm256_min_epi16(_mm256_max_epi16(seen, nothing), most);
            sum = _mm256_add_epi32(sum, _mm256_madd_epi16(_mm256_mullo_epi16(value, compare), value));
        }
        let mut parts = [0i32; 8];
        _mm256_storeu_si256(parts.as_mut_ptr().cast(), sum);
        parts.iter().sum()
    }
}

#[cfg(not(any(target_arch = "wasm32", target_feature = "avx2")))]
fn total(seen: &[i16], compare: &[i16]) -> i32 {
    let square = |number: i16| (number as i32).clamp(0, WHOLE).pow(2);
    seen.iter().zip(compare).map(|(&number, &matters)| square(number) * matters as i32).sum()
}

/// The same, 8 numbers at a time.
#[cfg(target_arch = "wasm32")]
fn total(seen: &[i16], compare: &[i16]) -> i32 {
    use core::arch::wasm32::*;
    let (nothing, most) = (i16x8_splat(0), i16x8_splat(WHOLE as i16));
    let mut sum = i32x4_splat(0);
    for (seen, compare) in seen.chunks_exact(8).zip(compare.chunks_exact(8)) {
        // Safe because both really are 8 numbers long.
        let (seen, compare) = unsafe { (v128_load(seen.as_ptr().cast()), v128_load(compare.as_ptr().cast())) };
        let value = i16x8_min(i16x8_max(seen, nothing), most);
        sum = i32x4_add(sum, i32x4_dot_i16x8(i16x8_mul(value, compare), value));
    }
    i32x4_extract_lane::<0>(sum) + i32x4_extract_lane::<1>(sum) + i32x4_extract_lane::<2>(sum) + i32x4_extract_lane::<3>(sum)
}

/// Which of the 8 columns have something on them, as 8 bits.
fn columns_with(mut set: u64) -> u64 {
    set |= set >> 32;
    set |= set >> 16;
    set |= set >> 8;
    set & 0xff
}

/// Every square on a higher row than this one.
fn ahead_of(row: usize) -> u64 {
    if row == 7 { 0 } else { !0 << (row * 8 + 8) }
}

/// To checkmate a lone king, push it to the edge and bring your own king close.
fn corner_king(board: &Board, lonely: usize, hunter: usize) -> i32 {
    let [pawns, knights, bishops, rooks, queens, _] = board.kinds;
    let (row, column) = (lonely as i32 / 8, lonely as i32 % 8);
    let apart = (row - hunter as i32 / 8).abs() + (column - hunter as i32 % 8).abs();
    let near = (14 - apart) * 8;
    if pawns | rooks | queens == 0 && knights != 0 && bishops != 0 {
        // A bishop and knight can only do it in a corner of the bishop's color.
        let dark = bishops & DARK_SQUARES != 0;
        let column = if dark { column } else { 7 - column };
        let corner = (row + column).min(14 - row - column); // steps from the nearest one
        return (7 - corner) * 60 + near;
    }
    let from_middle = (3 - row).max(row - 4) + (3 - column).max(column - 4);
    from_middle * 20 + near
}

const DARK_SQUARES: u64 = 0xaa55_aa55_aa55_aa55;

#[cfg(test)]
mod tests {
    use super::*;

    /// Makes eyes with a small network of random numbers.
    fn random_eyes() -> impl Fn() -> Eyes {
        let hidden = 16;
        let mut seed = 1u32;
        let mut numbers = Vec::new();
        for _ in 0..hidden * (768 * AREAS + 1 + 2 * STAGES) + STAGES {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            numbers.push((seed >> 16) as i16 % 60);
        }
        let bytes: &'static [u8] = unsafe { numbers.leak().align_to().1 };
        let weights = unsafe { std::mem::zeroed::<Weights>() };
        move || Eyes::new(weights, Network::read(bytes))
    }

    /// Every kind of move changes what the network sees in its own way.
    #[test]
    fn keeps_up_with_each_kind_of_move() {
        let new = random_eyes();
        for (kind, fen, from, to, promotion) in [
            ("quiet move", "4k3/8/8/8/8/8/4P3/4K1N1 w - - 0 1", 6, 21, 0),
            ("capture", "4k3/8/8/8/8/5p2/4P3/4K1N1 w - - 0 1", 6, 21, 0),
            ("castling short", "4k3/8/8/8/8/8/8/4K2R w K - 0 1", 4, 6, 0),
            ("castling long", "r3k3/8/8/8/8/8/8/4K3 b q - 0 1", 60, 58, 0),
            ("en passant", "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", 36, 43, 0),
            ("promotion", "8/P3k3/8/8/8/8/8/4K3 w - - 0 1", 48, 56, QUEEN),
            ("promotion with a capture", "1r6/P3k3/8/8/8/8/8/4K3 w - - 0 1", 48, 57, KNIGHT),
            ("king to the other half", "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", 4, 3, 0),
        ] {
            let board = Board::from_fen(fen).unwrap();
            let moves = board.moves(false);
            let step = moves.as_slice().iter().find(|step| (step.from(), step.to(), step.promotion()) == (from, to, promotion));
            let (next, changes) = board.play(*step.expect(kind)).expect(kind);
            let (mut eyes, mut fresh) = (new(), new());
            eyes.start(&board);
            eyes.after(1, &changes);
            fresh.start(&next);
            for side in [WHITE, BLACK] {
                eyes.catch_up(&next, 1, side);
                assert_eq!(eyes.seen[(2 + side) * 16..][..16], fresh.seen[side * 16..][..16], "{kind}");
            }
        }
    }

    /// Whatever moves led to a board, the network must see the same as when it looks at it fresh.
    #[test]
    fn keeps_up_with_every_move() {
        let new = random_eyes();
        let mut seed = 1u32;
        let mut eyes = new();
        for fen in [
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
            "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
            "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",
        ] {
            for _ in 0..50 {
                let mut board = Board::from_fen(fen).unwrap();
                eyes.start(&board);
                for height in 1..100 {
                    let moves = board.moves(false);
                    let choices: Vec<_> = moves.as_slice().iter().filter_map(|&step| board.play(step)).collect();
                    if choices.is_empty() {
                        break;
                    }
                    seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                    let (next, changes) = choices[(seed >> 8) as usize % choices.len()];
                    board = next;
                    eyes.after(height, &changes);
                    if seed >> 30 == 0 {
                        let mut fresh = new();
                        fresh.start(&board);
                        assert_eq!(eyes.evaluate(&board, height), fresh.evaluate(&board, 0), "{}", board.to_fen());
                    }
                }
            }
        }
    }
}
