//! Delta's eyes: how good does this board look?
//!
//! First come 19 simple rules, whose numbers evolving can change. Then a small neural
//! network, taught by Stockfish, corrects what the simple rules get wrong.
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

/// The learned network, as saved by train_eyes.py.
pub struct Network {
    pub hidden: usize,
    pub whole: i16,             // what counts as 1 in the numbers below
    pub look: Vec<i16>,         // 768 rows of `hidden`
    pub look_start: Vec<i16>,
    /// Squares what it sees before comparing, so strong signs count for much more.
    pub squared: bool,
    /// One set of numbers for each stage of the game, from few pieces left to many.
    /// Each has the mover's half, then the other side's.
    pub compare: Vec<f32>,
    pub compare_start: Vec<f32>,
}

pub struct Eyes {
    weights: Weights,
    worth: [[[i32; 64]; 6]; 2], // with queens on the board or not, by kind and White's square
    network: Option<Network>,
    compare: Vec<i16>, // `network.compare` in whole numbers, which are quicker to add up
    compare_scale: Vec<f32>, // for each stage
    // What the network sees, for each imagined move on the way to the current board:
    // `hidden` numbers from White's side, then from Black's.
    seen: Vec<i16>,
    // Many imagined moves are never looked at, so only remember what changed until someone asks.
    waiting: Vec<Option<Changes>>, // `None` for a skipped turn
    ready: usize, // `seen` is up to date as far as this height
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
        let (mut compare, mut compare_scale, mut seen) = (Vec::new(), Vec::new(), Vec::new());
        if let Some(net) = &network {
            let one = if net.squared { (net.whole as i32 * net.whole as i32 >> 6) as f32 } else { net.whole as f32 };
            for stage in net.compare.chunks_exact(net.hidden * 2) {
                // As precise as possible without any number getting too big for an i16, or
                // the total for an i32.
                let most = stage.iter().map(|n| n.abs()).sum::<f32>() * one;
                let largest = stage.iter().fold(0.0f32, |most, n| most.max(n.abs()));
                let scale = ((1u32 << 30) as f32 / most.max(1.0)).min(32_000.0 / largest.max(1e-6));
                compare.extend(stage.iter().map(|n| (n * scale).round() as i16));
                compare_scale.push(1.0 / (scale * one));
            }
            seen = vec![0; net.hidden * 2 * (DEEPEST + 1)];
        }
        Eyes { weights, worth, network, compare, compare_scale, seen, waiting: vec![None; DEEPEST + 1], ready: 0 }
    }

    /// Looks at a whole new board. `after` is for the moves imagined from there.
    pub fn start(&mut self, board: &Board) {
        self.ready = 0;
        let Some(net) = &self.network else { return };
        let (white, black) = self.seen[..net.hidden * 2].split_at_mut(net.hidden);
        white.copy_from_slice(&net.look_start);
        black.copy_from_slice(&net.look_start);
        let mut occupied = board.occupied();
        while occupied != 0 {
            let square = pop(&mut occupied);
            let color = (board.colors[BLACK] >> square & 1) as u8;
            let piece = (color, board.on[square], square as u8);
            add(white, net.row(piece, WHITE));
            add(black, net.row(piece, BLACK));
        }
    }

    /// Notes what changed in a move, `height` moves from the start.
    pub fn after(&mut self, height: usize, changes: &Changes) {
        self.waiting[height] = Some(*changes);
        self.ready = self.ready.min(height - 1);
    }

    /// When a turn is skipped, the pieces stay where they are.
    pub fn after_skip(&mut self, height: usize) {
        self.waiting[height] = None;
        self.ready = self.ready.min(height - 1);
    }

    /// Brings what the network sees up to date. Only a few pieces change in each move, so
    /// this is much quicker than looking at everything again.
    fn catch_up(&mut self, height: usize) {
        let Some(net) = &self.network else { return };
        let size = net.hidden * 2;
        while self.ready < height {
            self.ready += 1;
            let (before, rest) = self.seen[(self.ready - 1) * size..].split_at_mut(size);
            let Some(changes) = &self.waiting[self.ready] else {
                rest[..size].copy_from_slice(before);
                continue;
            };
            for (side, (old, new)) in before.chunks_exact(net.hidden).zip(rest[..size].chunks_exact_mut(net.hidden)).enumerate() {
                let added = net.row(changes.added[0], side);
                let removed = net.row(changes.removed[0], side);
                if changes.removed_count == 1 {
                    for (((new, old), a), r) in new.iter_mut().zip(old).zip(added).zip(removed) {
                        *new = old.wrapping_add(*a).wrapping_sub(*r);
                    }
                    continue;
                }
                let removed_too = net.row(changes.removed[1], side);
                for ((((new, old), a), r), r2) in new.iter_mut().zip(old).zip(added).zip(removed).zip(removed_too) {
                    *new = old.wrapping_add(*a).wrapping_sub(*r).wrapping_sub(*r2);
                }
                if changes.added_count > 1 {
                    add(new, net.row(changes.added[1], side));
                }
            }
        }
    }

    /// The score for the side to move. `after` must have been told about every move.
    pub fn evaluate(&mut self, board: &Board, height: usize) -> i32 {
        let (score, settled) = self.simple(board);
        if settled {
            return score;
        }
        self.catch_up(height);
        score + self.correction(board, height)
    }

    fn correction(&self, board: &Board, height: usize) -> i32 {
        let Some(net) = &self.network else { return 0 };
        let (white, black) = self.seen[height * net.hidden * 2..][..net.hidden * 2].split_at(net.hidden);
        let (mine, theirs) = if board.turn == WHITE { (white, black) } else { (black, white) };
        let stages = net.compare_start.len();
        let stage = (board.occupied().count_ones() as usize - 2) * stages / 31;
        let (compare_mine, compare_theirs) = self.compare[stage * net.hidden * 2..][..net.hidden * 2].split_at(net.hidden);
        let total = total(mine, compare_mine, net.whole, net.squared) + total(theirs, compare_theirs, net.whole, net.squared);
        (total as f32 * self.compare_scale[stage] + net.compare_start[stage]).round() as i32
    }

    /// The simple rules alone. The second answer says whether they know best, because
    /// the game is a certain draw or someone has only a king left.
    pub fn simple(&self, board: &Board) -> (i32, bool) {
        let w = &self.weights;
        let [pawns, knights, bishops, rooks, queens, kings] = board.kinds;
        let [white, black] = board.colors;
        let army = (white | black) & !kings;
        // Only kings, plus at most one knight or bishop: nobody can win.
        if army & (pawns | rooks | queens) == 0 && army.count_ones() < 2 {
            return (0, true);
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
            score += corner_king(black_king, white_king);
        }
        if white_alone {
            score -= corner_king(white_king, black_king);
        }
        (if board.turn == WHITE { score } else { -score }, white_alone || black_alone)
    }
}

impl Network {
    /// The network's numbers for one piece, as seen from one side. Black sees the board
    /// turned over, with the colors swapped.
    fn row(&self, (color, kind, square): (u8, u8, u8), side: usize) -> &[i16] {
        let (color, square) =
            if side == WHITE { (color as usize, square as usize ^ 56) } else { (color as usize ^ 1, square as usize) };
        let input = (color * 6 + kind as usize) * 64 + square;
        &self.look[input * self.hidden..][..self.hidden]
    }
}

fn add(seen: &mut [i16], row: &[i16]) {
    for (number, change) in seen.iter_mut().zip(row) {
        *number = number.wrapping_add(*change);
    }
}

#[cfg(all(target_arch = "x86_64", target_feature = "avx2"))]
fn total(seen: &[i16], compare: &[i16], whole: i16, squared: bool) -> i32 {
    use core::arch::x86_64::*;
    unsafe {
        let (nothing, most) = (_mm256_setzero_si256(), _mm256_set1_epi16(whole));
        let mut sum = _mm256_setzero_si256();
        for (seen, compare) in seen.chunks_exact(16).zip(compare.chunks_exact(16)) {
            let (seen, compare) = (_mm256_loadu_si256(seen.as_ptr().cast()), _mm256_loadu_si256(compare.as_ptr().cast()));
            let mut value = _mm256_min_epi16(_mm256_max_epi16(seen, nothing), most);
            if squared {
                value = _mm256_mulhrs_epi16(_mm256_slli_epi16(value, 4), _mm256_slli_epi16(value, 5));
            }
            sum = _mm256_add_epi32(sum, _mm256_madd_epi16(value, compare));
        }
        let mut parts = [0i32; 8];
        _mm256_storeu_si256(parts.as_mut_ptr().cast(), sum);
        parts.iter().sum()
    }
}

#[cfg(not(any(target_arch = "wasm32", target_feature = "avx2")))]
fn total(seen: &[i16], compare: &[i16], whole: i16, squared: bool) -> i32 {
    let value = |number: i16| {
        let number = number.clamp(0, whole) as i32;
        if squared { (number * number + 32) >> 6 } else { number }
    };
    seen.iter().zip(compare).map(|(&number, &matters)| value(number) * matters as i32).sum()
}

/// The same, 8 numbers at a time. `seen` must have a multiple of 8 numbers.
#[cfg(target_arch = "wasm32")]
fn total(seen: &[i16], compare: &[i16], whole: i16, squared: bool) -> i32 {
    use core::arch::wasm32::*;
    debug_assert!(seen.len() % 8 == 0 && seen.len() == compare.len());
    let (nothing, most) = (i16x8_splat(0), i16x8_splat(whole));
    let mut sum = i32x4_splat(0);
    for (seen, compare) in seen.chunks_exact(8).zip(compare.chunks_exact(8)) {
        // Safe because both really are 8 numbers long.
        let (seen, compare) = unsafe { (v128_load(seen.as_ptr().cast()), v128_load(compare.as_ptr().cast())) };
        let mut value = i16x8_min(i16x8_max(seen, nothing), most);
        if squared {
            // Multiplies, then divides by 2^15. With the shifts that's a division by 2^6.
            value = i16x8_q15mulr_sat(i16x8_shl(value, 4), i16x8_shl(value, 5));
        }
        sum = i32x4_add(sum, i32x4_dot_i16x8(value, compare));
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
fn corner_king(lonely: usize, hunter: usize) -> i32 {
    let (row, column) = (lonely as i32 / 8, lonely as i32 % 8);
    let from_middle = (3 - row).max(row - 4) + (3 - column).max(column - 4);
    let apart = (row - hunter as i32 / 8).abs() + (column - hunter as i32 % 8).abs();
    from_middle * 20 + (14 - apart) * 8
}
