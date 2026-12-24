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
const MIDDLE: usize = 16;
const LAST: usize = 32;
// What counts as 1 in the rounded numbers of the first two layers.
const WHOLE: i32 = 255;
const WHOLE_COMPARE: i32 = 128;
/// What counts as 1 after two of the first layer's numbers are multiplied, see `multiply`.
const WHOLE_PAIR: f32 = (WHOLE * WHOLE) as f32 / 512.0;
/// Turns the network's answer into hundredths of a pawn.
const SCALE: f32 = 272.0;

/// The learned network, as saved by lab/trainer. It only points into the file, so many
/// Deltas can share one.
#[derive(Clone, Copy)]
pub struct Network {
    hidden: usize,
    look: &'static [i16], // for each king area, 768 rows of `hidden`
    look_start: &'static [i16],
    /// The later layers have one set of numbers for each stage of the game, from few pieces
    /// left to many.
    compare: &'static [i8], // for each stage, `MIDDLE` rows of `hidden`
    compare_start: &'static [f32],
    combine: &'static [f32], // for each stage, `LAST` rows of `MIDDLE`
    combine_start: &'static [f32],
    decide: &'static [f32],
    decide_start: &'static [f32],
}

impl Network {
    /// Reads a trained network, or `None` if the file has the wrong size.
    pub fn read(bytes: &'static [u8]) -> Option<Network> {
        const LATER: usize = 4 * STAGES * (MIDDLE + LAST * MIDDLE + LAST + LAST + 1);
        let each = 2 * (768 * AREAS + 1) + STAGES * MIDDLE;
        let hidden = bytes.len().checked_sub(LATER)? / each;
        let used = hidden * each + LATER;
        // The trainer fills up the end of the file to a multiple of 64 bytes.
        if bytes.as_ptr() as usize % 4 != 0 || hidden == 0 || hidden % 128 != 0 || bytes.len() - used >= 64 {
            return None;
        }
        let mut rest = bytes;
        let mut take = |size: usize| {
            let (taken, left) = rest.split_at(size);
            rest = left;
            taken
        };
        // Safe because any bytes make a number, and everything is where it should be for its size.
        unsafe {
            Some(Network {
                hidden,
                look: take(2 * 768 * AREAS * hidden).align_to().1,
                look_start: take(2 * hidden).align_to().1,
                compare: take(STAGES * MIDDLE * hidden).align_to().1,
                compare_start: take(4 * STAGES * MIDDLE).align_to().1,
                combine: take(4 * STAGES * LAST * MIDDLE).align_to().1,
                combine_start: take(4 * STAGES * LAST).align_to().1,
                decide: take(4 * STAGES * LAST).align_to().1,
                decide_start: take(4 * STAGES).align_to().1,
            })
        }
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

/// A list that starts at a multiple of 64 bytes, which is how much a processor reads at once.
#[derive(Clone)]
struct Aligned<T>(Vec<Line>, std::marker::PhantomData<T>);

#[derive(Clone, Copy)]
#[repr(C, align(64))]
struct Line([u8; 64]);

impl<T> Aligned<T> {
    fn new(length: usize) -> Aligned<T> {
        Aligned(vec![Line([0; 64]); (length * size_of::<T>()).div_ceil(64)], std::marker::PhantomData)
    }
}

// Safe because it's only used for whole numbers, and any bytes make one.
impl<T> std::ops::Deref for Aligned<T> {
    type Target = [T];
    fn deref(&self) -> &[T] {
        unsafe { std::slice::from_raw_parts(self.0.as_ptr().cast(), self.0.len() * 64 / size_of::<T>()) }
    }
}

impl<T> std::ops::DerefMut for Aligned<T> {
    fn deref_mut(&mut self) -> &mut [T] {
        unsafe { std::slice::from_raw_parts_mut(self.0.as_mut_ptr().cast(), self.0.len() * 64 / size_of::<T>()) }
    }
}

/// The last board one side saw with its king in one place. The next one is probably similar.
#[derive(Clone)]
struct Remembered {
    seen: Aligned<i16>,
    kinds: [u64; 6],
    colors: [u64; 2],
}

pub struct Eyes {
    weights: Weights,
    worth: [[[i32; 64]; 6]; 2], // with queens on the board or not, by kind and White's square
    network: Option<Network>,
    // What the network sees, for each imagined move on the way to the current board:
    // `hidden` numbers from White's side, then from Black's.
    seen: Aligned<i16>,
    // Many imagined moves are never looked at, so only remember what changed until someone asks.
    waiting: Vec<Option<Changes>>, // `None` for a skipped turn
    ready: Vec<[bool; 2]>, // whether `seen` is up to date, for each side
    remembered: Vec<Remembered>, // for each side, mirrored or not, and king area
    compare: Vec<Compare>, // `network.compare`, in the order that's quickest to use
    combine: Vec<[f32; LAST]>, // `network.combine`, with rows and columns swapped
    pairs: Aligned<u8>, // room for `multiply`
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
        let (mut seen, mut remembered, mut compare, mut combine, mut pairs) = (Aligned::new(0), Vec::new(), Vec::new(), Vec::new(), Aligned::new(0));
        if let Some(net) = &network {
            seen = Aligned::new(net.hidden * 2 * (DEEPEST + 1));
            let mut empty = Aligned::new(net.hidden);
            empty.copy_from_slice(net.look_start);
            remembered = vec![Remembered { seen: empty, kinds: [0; 6], colors: [0; 2] }; 4 * AREAS];
            compare = net.compare.chunks_exact(MIDDLE * net.hidden).flat_map(|stage| in_order(stage, net.hidden)).collect();
            for stage in net.combine.chunks_exact(LAST * MIDDLE) {
                combine.extend((0..MIDDLE).map(|column| std::array::from_fn::<f32, LAST, _>(|row| stage[row * MIDDLE + column])));
            }
            pairs = Aligned::new(net.hidden);
        }
        Eyes { weights, worth, network, seen, waiting: vec![None; DEEPEST + 1], ready: vec![[false; 2]; DEEPEST + 1], remembered, compare, combine, pairs }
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
        multiply(mine, &mut self.pairs[..net.hidden / 2]);
        multiply(theirs, &mut self.pairs[net.hidden / 2..]);

        let stage = (board.occupied().count_ones() as usize - 2) * STAGES / 32;
        let size = net.hidden / GROUP;
        let totals = total(&self.pairs, &self.compare[stage * size..][..size]);
        let mut middle = [0.0; MIDDLE];
        for ((middle, total), start) in middle.iter_mut().zip(totals).zip(&net.compare_start[stage * MIDDLE..]) {
            *middle = squash(total as f32 / (WHOLE_PAIR * WHOLE_COMPARE as f32) + start);
        }
        // One column at a time, because a processor can work on a whole column at once.
        let mut last = [0.0; LAST];
        last.copy_from_slice(&net.combine_start[stage * LAST..][..LAST]);
        for (middle, column) in middle.iter().zip(&self.combine[stage * MIDDLE..]) {
            for (last, matters) in last.iter_mut().zip(column) {
                *last += middle * matters;
            }
        }
        let mut sums = [0.0; 8];
        for (last, matters) in last.chunks_exact(8).zip(net.decide[stage * LAST..][..LAST].chunks_exact(8)) {
            for i in 0..8 {
                sums[i] += squash(last[i]) * matters[i];
            }
        }
        let answer = sums.iter().sum::<f32>() + net.decide_start[stage];
        (answer * SCALE) as i32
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

/// Limits a number to between 0 and 1, then squares it.
fn squash(number: f32) -> f32 {
    let number = if number > 0.0 { number } else { 0.0 };
    let number = if number < 1.0 { number } else { 1.0 };
    number * number
}

/// Limits what one side sees to 0..WHOLE, then multiplies the first half by the second.
/// Divided by 512, the answers are at most 127.
#[cfg(all(target_arch = "x86_64", target_feature = "avx2"))]
fn multiply(seen: &[i16], pairs: &mut [u8]) {
    use core::arch::x86_64::*;
    let (first, second) = seen.split_at(seen.len() / 2);
    // Safe because this processor has these instructions, and each piece is as long as it reads.
    unsafe {
        let (nothing, most) = (_mm256_setzero_si256(), _mm256_set1_epi16(WHOLE as i16));
        let limit = |numbers: *const i16| _mm256_min_epi16(_mm256_max_epi16(_mm256_loadu_si256(numbers.cast()), nothing), most);
        for ((pairs, first), second) in pairs.chunks_exact_mut(32).zip(first.chunks_exact(32)).zip(second.chunks_exact(32)) {
            // Multiplies and divides by 2^16, which is 2^9 after making one side 2^7 bigger
            let part = |i: usize| {
                _mm256_mulhi_epi16(_mm256_slli_epi16::<7>(limit(first.as_ptr().add(i))), limit(second.as_ptr().add(i)))
            };
            let mixed = _mm256_packus_epi16(part(0), part(16));
            _mm256_storeu_si256(pairs.as_mut_ptr().cast(), _mm256_permute4x64_epi64::<0b11_01_10_00>(mixed));
        }
    }
}

#[cfg(target_arch = "wasm32")]
fn multiply(seen: &[i16], pairs: &mut [u8]) {
    use core::arch::wasm32::*;
    let (first, second) = seen.split_at(seen.len() / 2);
    let limit = |numbers: &[i16]| {
        let numbers = unsafe { v128_load(numbers.as_ptr().cast()) };
        i16x8_min(i16x8_max(numbers, i16x8_splat(0)), i16x8_splat(WHOLE as i16))
    };
    for ((pairs, first), second) in pairs.chunks_exact_mut(16).zip(first.chunks_exact(16)).zip(second.chunks_exact(16)) {
        let part = |i: usize| u16x8_shr(i16x8_mul(limit(&first[i..i + 8]), limit(&second[i..i + 8])), 9);
        unsafe { v128_store(pairs.as_mut_ptr().cast(), u8x16_narrow_i16x8(part(0), part(8))) };
    }
}

#[cfg(not(any(target_arch = "wasm32", all(target_arch = "x86_64", target_feature = "avx2"))))]
fn multiply(seen: &[i16], pairs: &mut [u8]) {
    let (first, second) = seen.split_at(seen.len() / 2);
    for ((pair, first), second) in pairs.iter_mut().zip(first).zip(second) {
        let (first, second) = ((*first).clamp(0, WHOLE as i16) as u16, (*second).clamp(0, WHOLE as i16) as u16);
        *pair = (first as u32 * second as u32 >> 9) as u8;
    }
}

// Most of the numbers from `multiply` are 0, and can be skipped. They're looked at a few at a
// time, because a processor can multiply those and add them up in one go.

/// How many numbers next to each other are looked at together.
#[cfg(not(target_arch = "wasm32"))]
const GROUP: usize = 4;
#[cfg(not(target_arch = "wasm32"))]
type Matters = i8;
#[cfg(target_arch = "wasm32")]
const GROUP: usize = 2;
#[cfg(target_arch = "wasm32")]
type Matters = i16;

/// How much the numbers in a group matter for each answer.
#[derive(Clone, Copy)]
#[repr(C, align(64))]
struct Compare([[Matters; GROUP]; MIDDLE]);

fn in_order(stage: &[i8], hidden: usize) -> impl Iterator<Item = Compare> {
    (0..hidden / GROUP).map(move |place| {
        Compare(std::array::from_fn(|row| std::array::from_fn(|i| stage[row * hidden + place * GROUP + i] as Matters)))
    })
}

/// For each set of 8 yes or no answers, the places of the yeses.
#[cfg(all(target_arch = "x86_64", target_feature = "avx2"))]
static PLACES: [[u16; 8]; 256] = {
    let mut places = [[0; 8]; 256];
    let mut set = 0;
    while set < 256 {
        let (mut place, mut count) = (0, 0);
        while place < 8 {
            if set >> place & 1 == 1 {
                places[set][count] = place;
                count += 1;
            }
            place += 1;
        }
        set += 1;
    }
    places
};

#[cfg(all(target_arch = "x86_64", target_feature = "avx2"))]
fn total(pairs: &[u8], compare: &[Compare]) -> [i32; MIDDLE] {
    use core::arch::x86_64::*;
    const MOST: usize = 1024;
    assert!(pairs.len() / GROUP <= MOST && pairs.len() / GROUP <= compare.len());
    // Safe because this processor has these instructions, each `Compare` is 64 bytes, and every
    // place is below the length of `compare`.
    unsafe {
        // First find the groups that aren't 0.
        let mut useful = [0u16; MOST + 8];
        let mut count = 0;
        let mut start = _mm_setzero_si128();
        for eight in pairs.chunks_exact(32) {
            let empty = _mm256_cmpeq_epi32(_mm256_loadu_si256(eight.as_ptr().cast()), _mm256_setzero_si256());
            let set = !_mm256_movemask_ps(_mm256_castsi256_ps(empty)) as usize & 0xff;
            let places = _mm_add_epi16(_mm_loadu_si128(PLACES[set].as_ptr().cast()), start);
            _mm_storeu_si128(useful.as_mut_ptr().add(count).cast(), places);
            count += set.count_ones() as usize;
            start = _mm_add_epi16(start, _mm_set1_epi16(8));
        }

        // Then add them up in four separate sums, so none has to wait for the one before.
        #[cfg(not(target_feature = "avxvnni"))]
        let ones = _mm256_set1_epi16(1);
        let add = |sums: &mut [__m256i; 2], place: u16| {
            let four = _mm256_set1_epi32(pairs.as_ptr().cast::<i32>().add(place as usize).read_unaligned());
            let at = compare.as_ptr().add(place as usize).cast::<__m256i>();
            for (i, sum) in sums.iter_mut().enumerate() {
                let matters = _mm256_load_si256(at.add(i));
                // At most 2 * 127 * 127, which still fits in 16 bits
                #[cfg(target_feature = "avxvnni")]
                {
                    *sum = _mm256_dpbusd_avx_epi32(*sum, four, matters);
                }
                #[cfg(not(target_feature = "avxvnni"))]
                {
                    *sum = _mm256_add_epi32(*sum, _mm256_madd_epi16(_mm256_maddubs_epi16(four, matters), ones));
                }
            }
        };
        let mut sums = [[_mm256_setzero_si256(); 2]; 4];
        let (fours, rest) = useful[..count].as_chunks::<4>();
        for four in fours {
            for (sums, place) in sums.iter_mut().zip(four) {
                add(sums, *place);
            }
        }
        for place in rest {
            add(&mut sums[0], *place);
        }
        let mut totals = [0; MIDDLE];
        for (i, totals) in totals.chunks_exact_mut(8).enumerate() {
            let sum = _mm256_add_epi32(_mm256_add_epi32(sums[0][i], sums[1][i]), _mm256_add_epi32(sums[2][i], sums[3][i]));
            _mm256_storeu_si256(totals.as_mut_ptr().cast(), sum);
        }
        totals
    }
}

#[cfg(target_arch = "wasm32")]
fn total(pairs: &[u8], compare: &[Compare]) -> [i32; MIDDLE] {
    use core::arch::wasm32::*;
    let mut sums = [i32x4_splat(0); 4];
    for (pairs, compare) in pairs.chunks_exact(16).zip(compare.chunks_exact(8)) {
        // Safe because there are 16 of them, and each `Compare` is 64 bytes.
        let mut useful = i16x8_bitmask(i16x8_ne(unsafe { v128_load(pairs.as_ptr().cast()) }, i16x8_splat(0))) as u64;
        while useful != 0 {
            let i = pop(&mut useful);
            let two = i32x4_splat(pairs[i * 2] as i32 | (pairs[i * 2 + 1] as i32) << 16);
            for (part, sum) in sums.iter_mut().enumerate() {
                let matters = unsafe { v128_load(compare[i].0.as_ptr().cast::<v128>().add(part)) };
                *sum = i32x4_add(*sum, i32x4_dot_i16x8(two, matters));
            }
        }
    }
    let mut totals = [0; MIDDLE];
    for (totals, sum) in totals.chunks_exact_mut(4).zip(sums) {
        unsafe { v128_store(totals.as_mut_ptr().cast(), sum) };
    }
    totals
}

#[cfg(not(any(target_arch = "wasm32", all(target_arch = "x86_64", target_feature = "avx2"))))]
fn total(pairs: &[u8], compare: &[Compare]) -> [i32; MIDDLE] {
    let mut totals = [0; MIDDLE];
    for (group, compare) in pairs.chunks_exact(GROUP).zip(compare) {
        for (total, matters) in totals.iter_mut().zip(&compare.0) {
            *total += group.iter().zip(matters).map(|(&pair, &matters)| pair as i32 * matters as i32).sum::<i32>();
        }
    }
    totals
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

    /// Whatever moves led to a board, the network must see the same as when it looks at it fresh.
    #[test]
    fn keeps_up_with_every_move() {
        let hidden = 128;
        let mut seed = 1u32;
        let mut random = || {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            seed >> 8
        };
        let mut words = Vec::new();
        // Two small numbers at a time for the first layer
        words.extend((0..hidden * (768 * AREAS + 1) / 2).map(|_| ((random() % 60) as u16).wrapping_sub(25) as u32 | (random() % 60) << 16));
        words.extend((0..STAGES * MIDDLE * hidden / 4).map(|_| random() << 8 & 0x7f7f_7f7f));
        words.extend((0..STAGES * (MIDDLE + LAST * MIDDLE + LAST + LAST + 1)).map(|_| (random() as f32 / 1e8 - 0.05).to_bits()));
        let bytes: &'static [u8] = unsafe { words.leak().align_to().1 };
        let weights = unsafe { std::mem::zeroed::<Weights>() };
        let new = || Eyes::new(weights, Network::read(bytes));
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
