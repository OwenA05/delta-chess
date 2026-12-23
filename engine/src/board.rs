//! The board and the rules of chess.
//!
//! Squares are numbered 0 to 63 from a1, h1, a2... to h8. A `u64` has one bit for each
//! square, so "where are the white knights?" is a single number, and questions about the
//! whole board take only a few steps.

pub const PAWN: usize = 0;
pub const KNIGHT: usize = 1;
pub const BISHOP: usize = 2;
pub const ROOK: usize = 3;
pub const QUEEN: usize = 4;
pub const KING: usize = 5;
pub const EMPTY: u8 = 255;

pub const WHITE: usize = 0;
pub const BLACK: usize = 1;

pub const FILE_A: u64 = 0x0101_0101_0101_0101;
const FILE_H: u64 = FILE_A << 7;

/// A move packed into 16 bits: from (6), to (6), and what a pawn becomes (0 for nothing).
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Move(pub u16);

impl Move {
    pub const NONE: Move = Move(0);
    pub fn new(from: usize, to: usize, promotion: usize) -> Move {
        Move((from | to << 6 | promotion << 12) as u16)
    }
    pub fn from(self) -> usize {
        (self.0 & 63) as usize
    }
    pub fn to(self) -> usize {
        (self.0 >> 6 & 63) as usize
    }
    /// The piece a pawn becomes, or 0 (which would be a pawn, so it can't clash).
    pub fn promotion(self) -> usize {
        (self.0 >> 12) as usize
    }
}

/// A list of moves that lives on the stack, because making a `Vec` each time is slow.
/// No chess position has more than 218 moves.
pub struct Moves {
    pub list: [Move; 256],
    pub count: usize,
}

impl Moves {
    pub fn new() -> Moves {
        Moves { list: [Move::NONE; 256], count: 0 }
    }
    fn add(&mut self, from: usize, to: usize, promotion: usize) {
        self.list[self.count] = Move::new(from, to, promotion);
        self.count += 1;
    }
    pub fn as_slice(&self) -> &[Move] {
        &self.list[..self.count]
    }
}

impl Default for Moves {
    fn default() -> Self {
        Self::new()
    }
}

// Everything below is worked out once, while the program is being built.

const fn steps(square: usize, steps: &[(i32, i32)]) -> u64 {
    let (row, column) = ((square / 8) as i32, (square % 8) as i32);
    let mut found = 0;
    let mut i = 0;
    while i < steps.len() {
        let (r, c) = (row + steps[i].0, column + steps[i].1);
        if r >= 0 && r < 8 && c >= 0 && c < 8 {
            found |= 1 << (r * 8 + c);
        }
        i += 1;
    }
    found
}

const fn table(moves: &[(i32, i32)]) -> [u64; 64] {
    let mut all = [0; 64];
    let mut square = 0;
    while square < 64 {
        all[square] = steps(square, moves);
        square += 1;
    }
    all
}

static KNIGHT_MOVES: [u64; 64] =
    table(&[(1, 2), (2, 1), (2, -1), (1, -2), (-1, -2), (-2, -1), (-2, 1), (-1, 2)]);
static KING_MOVES: [u64; 64] =
    table(&[(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]);
/// The squares a pawn of each color attacks.
static PAWN_ATTACKS: [[u64; 64]; 2] = [table(&[(1, -1), (1, 1)]), table(&[(-1, -1), (-1, 1)])];

/// Straight lines from every square. The first four directions go to higher-numbered
/// squares and the last four to lower ones.
static RAYS: [[u64; 64]; 8] = rays();
const fn rays() -> [[u64; 64]; 8] {
    let directions = [(1, 0), (0, 1), (1, 1), (1, -1), (-1, 0), (0, -1), (-1, -1), (-1, 1)];
    let mut all = [[0; 64]; 8];
    let mut d = 0;
    while d < 8 {
        let mut square = 0;
        while square < 64 {
            let (mut r, mut c) = ((square / 8) as i32, (square % 8) as i32);
            loop {
                r += directions[d].0;
                c += directions[d].1;
                if r < 0 || r > 7 || c < 0 || c > 7 {
                    break;
                }
                all[d][square] |= 1 << (r * 8 + c);
            }
            square += 1;
        }
        d += 1;
    }
    all
}

/// How far a piece can slide in one direction before something is in the way. Too slow to
/// use while thinking, so the answers are all worked out once, in `prepare`.
fn slide(direction: usize, square: usize, occupied: u64) -> u64 {
    let ray = RAYS[direction][square];
    // The extra bit is past every real blocker, so there's always something to find.
    if direction < 4 {
        let blocker = ((ray & occupied) | 1 << 63).trailing_zeros() as usize;
        ray ^ RAYS[direction][blocker]
    } else {
        let blocker = 63 - ((ray & occupied) | 1).leading_zeros() as usize;
        ray ^ RAYS[direction][blocker]
    }
}

/// Where to find a sliding piece's attacks from one square. Multiplying the blockers that
/// matter by the right number (a "magic" one) gives each pattern of them its own place.
#[derive(Clone, Copy)]
struct Lines {
    matters: u64, // squares where a blocker would make a difference
    magic: u64,
    shift: u32,
    first: usize,
}
const LINE_ANSWERS: usize = 107_648; // for every square and every pattern of blockers
struct Slides {
    lines: [[Lines; 64]; 2], // rook, then bishop
    answers: [u64; LINE_ANSWERS],
}
static mut SLIDES: Slides =
    Slides { lines: [[Lines { matters: 0, magic: 0, shift: 0, first: 0 }; 64]; 2], answers: [0; LINE_ANSWERS] };
static PREPARED: std::sync::Once = std::sync::Once::new();

/// Every board starts from `from_fen`, which calls this first.
fn prepare() {
    PREPARED.call_once(|| {
        // Safe because nobody reads it until this is done.
        let slides = unsafe { &mut *std::ptr::addr_of_mut!(SLIDES) };
        let mut seed: u64 = 0x9e37_79b9_7f4a_7c15;
        let mut random = || {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            seed
        };
        let mut first = 0;
        for (kind, directions) in [[0, 1, 4, 5], [2, 3, 6, 7]].into_iter().enumerate() {
            for square in 0..64 {
                let all = |occupied| directions.iter().fold(0, |all, &direction| all | slide(direction, square, occupied));
                // A piece on the edge can't be in the way of anything.
                let edges = (0xff | 0xff << 56) & !(0xff << (square / 8 * 8)) | (FILE_A | FILE_A << 7) & !column_of(square);
                let matters = all(0) & !edges;
                let bits = matters.count_ones();
                let mut patterns = Vec::with_capacity(1 << bits);
                let mut blockers = 0u64;
                loop {
                    patterns.push((blockers, all(blockers)));
                    blockers = blockers.wrapping_sub(matters) & matters;
                    if blockers == 0 {
                        break;
                    }
                }
                let answers = &mut slides.answers[first..][..1 << bits];
                let magic = 'search: loop {
                    let magic = random() & random() & random();
                    answers.fill(0); // no real answer is 0, because a piece can always reach something
                    for &(blockers, answer) in &patterns {
                        let place = &mut answers[(blockers.wrapping_mul(magic) >> (64 - bits)) as usize];
                        if *place != 0 && *place != answer {
                            continue 'search;
                        }
                        *place = answer;
                    }
                    break magic;
                };
                slides.lines[kind][square] = Lines { matters, magic, shift: 64 - bits, first };
                first += 1 << bits;
            }
        }
    });
}

#[inline(always)]
fn slides(kind: usize, square: usize, occupied: u64) -> u64 {
    // Safe because it never changes after `prepare`, and the place is always inside:
    // `shift` leaves just enough bits for the patterns of this square.
    unsafe {
        let slides = &*std::ptr::addr_of!(SLIDES);
        let line = &slides.lines[kind][square];
        *slides.answers.get_unchecked(line.first + ((occupied & line.matters).wrapping_mul(line.magic) >> line.shift) as usize)
    }
}

pub fn knight_attacks(square: usize) -> u64 {
    KNIGHT_MOVES[square]
}

pub fn rook_attacks(square: usize, occupied: u64) -> u64 {
    slides(0, square, occupied)
}

pub fn bishop_attacks(square: usize, occupied: u64) -> u64 {
    slides(1, square, occupied)
}

/// Random numbers that are combined into one `key` per position, so positions can be
/// recognized quickly. 12 pieces x 64 squares, then castling, en passant and the turn.
static KEYS: [u64; 768 + 16 + 8 + 1] = keys();
const fn keys() -> [u64; 793] {
    let mut all = [0; 793];
    let mut seed: u64 = 0x9e37_79b9_7f4a_7c15;
    let mut i = 0;
    while i < 793 {
        seed = seed.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = seed;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        all[i] = z ^ (z >> 31);
        i += 1;
    }
    all
}
const CASTLING_KEYS: usize = 768;
const EN_PASSANT_KEYS: usize = 784;
const TURN_KEY: usize = 792;

const WHITE_SHORT: u8 = 1;
const WHITE_LONG: u8 = 2;
const BLACK_SHORT: u8 = 4;
const BLACK_LONG: u8 = 8;

/// The castling rights that are lost when anything moves from or to a square.
const fn castling_lost(square: usize) -> u8 {
    match square {
        0 => WHITE_LONG,
        4 => WHITE_SHORT | WHITE_LONG,
        7 => WHITE_SHORT,
        56 => BLACK_LONG,
        60 => BLACK_SHORT | BLACK_LONG,
        63 => BLACK_SHORT,
        _ => 0,
    }
}

/// Which pieces moved, so the learned eyes only need to update those.
#[derive(Clone, Copy, Default)]
pub struct Changes {
    pub removed: [(u8, u8, u8); 2], // color, kind, square
    pub removed_count: usize,
    pub added: [(u8, u8, u8); 2],
    pub added_count: usize,
}

impl Changes {
    fn remove(&mut self, color: usize, kind: usize, square: usize) {
        self.removed[self.removed_count] = (color as u8, kind as u8, square as u8);
        self.removed_count += 1;
    }
    fn add(&mut self, color: usize, kind: usize, square: usize) {
        self.added[self.added_count] = (color as u8, kind as u8, square as u8);
        self.added_count += 1;
    }
}

/// Small enough that it's quicker to copy the whole board before each imagined move
/// than to work out how to take the move back.
#[derive(Clone, Copy)]
pub struct Board {
    pub kinds: [u64; 6],
    pub colors: [u64; 2],
    pub on: [u8; 64], // the kind of piece on each square, or EMPTY
    pub turn: usize,
    castling: u8,
    en_passant: u8, // the square behind a pawn that just moved two, or 64
    pub half_moves: u16,
    pub number: u16,
    pub key: u64,
}

impl Board {
    pub fn from_fen(fen: &str) -> Option<Board> {
        prepare();
        let mut board = Board {
            kinds: [0; 6],
            colors: [0; 2],
            on: [EMPTY; 64],
            turn: WHITE,
            castling: 0,
            en_passant: 64,
            half_moves: 0,
            number: 1,
            key: 0,
        };
        let mut parts = fen.split_whitespace();
        for (i, row) in parts.next()?.split('/').enumerate() {
            let mut column = 0;
            for letter in row.chars() {
                if let Some(gap) = letter.to_digit(10) {
                    column += gap as usize;
                    continue;
                }
                let kind = "pnbrqk".find(letter.to_ascii_lowercase())?;
                if i > 7 || column > 7 {
                    return None;
                }
                let color = if letter.is_ascii_uppercase() { WHITE } else { BLACK };
                board.put(color, kind, (7 - i) * 8 + column);
                column += 1;
            }
        }
        for color in [WHITE, BLACK] {
            if (board.kinds[KING] & board.colors[color]).count_ones() != 1 {
                return None;
            }
        }
        if parts.next()? == "b" {
            board.turn = BLACK;
            board.key ^= KEYS[TURN_KEY];
        }
        for letter in parts.next().unwrap_or("-").chars() {
            board.castling |= match letter {
                'K' => WHITE_SHORT,
                'Q' => WHITE_LONG,
                'k' => BLACK_SHORT,
                'q' => BLACK_LONG,
                _ => 0,
            };
        }
        board.key ^= KEYS[CASTLING_KEYS + board.castling as usize];
        let target = parts.next().unwrap_or("-").as_bytes();
        if target.len() == 2 && (b'a'..=b'h').contains(&target[0]) && (b'1'..=b'8').contains(&target[1]) {
            board.set_en_passant((target[1] - b'1') as usize * 8 + (target[0] - b'a') as usize);
        }
        board.half_moves = parts.next().and_then(|n| n.parse().ok()).unwrap_or(0);
        board.number = parts.next().and_then(|n| n.parse().ok()).unwrap_or(1);
        Some(board)
    }

    pub fn to_fen(&self) -> String {
        let mut rows = Vec::new();
        for row in (0..8).rev() {
            let mut text = String::new();
            let mut gap = 0;
            for square in row * 8..row * 8 + 8 {
                if self.on[square] == EMPTY {
                    gap += 1;
                    continue;
                }
                if gap > 0 {
                    text += &gap.to_string();
                    gap = 0;
                }
                let letter = b"pnbrqk"[self.on[square] as usize] as char;
                text.push(if self.colors[WHITE] >> square & 1 == 1 { letter.to_ascii_uppercase() } else { letter });
            }
            if gap > 0 {
                text += &gap.to_string();
            }
            rows.push(text);
        }
        let mut castling: String =
            "KQkq".chars().enumerate().filter(|(i, _)| self.castling >> i & 1 == 1).map(|(_, letter)| letter).collect();
        if castling.is_empty() {
            castling.push('-');
        }
        let target = self.en_passant;
        let en_passant =
            if target < 64 { format!("{}{}", (b'a' + target % 8) as char, target / 8 + 1) } else { "-".into() };
        let turn = if self.turn == WHITE { 'w' } else { 'b' };
        format!("{} {turn} {castling} {en_passant} {} {}", rows.join("/"), self.half_moves, self.number)
    }

    fn put(&mut self, color: usize, kind: usize, square: usize) {
        self.kinds[kind] |= 1 << square;
        self.colors[color] |= 1 << square;
        self.on[square] = kind as u8;
        self.key ^= KEYS[(color * 6 + kind) * 64 + square];
    }

    fn take(&mut self, color: usize, kind: usize, square: usize) {
        self.kinds[kind] ^= 1 << square;
        self.colors[color] ^= 1 << square;
        self.on[square] = EMPTY;
        self.key ^= KEYS[(color * 6 + kind) * 64 + square];
    }

    /// Only remember en passant if an enemy pawn is beside it. Otherwise the same
    /// position would look like two different ones.
    fn set_en_passant(&mut self, target: usize) {
        if PAWN_ATTACKS[self.turn ^ 1][target] & self.kinds[PAWN] & self.colors[self.turn] != 0 {
            self.en_passant = target as u8;
            self.key ^= KEYS[EN_PASSANT_KEYS + target % 8];
        }
    }

    fn clear_en_passant(&mut self) {
        if self.en_passant < 64 {
            self.key ^= KEYS[EN_PASSANT_KEYS + self.en_passant as usize % 8];
            self.en_passant = 64;
        }
    }

    pub fn occupied(&self) -> u64 {
        self.colors[WHITE] | self.colors[BLACK]
    }

    pub fn king(&self, color: usize) -> usize {
        (self.kinds[KING] & self.colors[color]).trailing_zeros() as usize
    }

    pub fn is_attacked(&self, square: usize, by: usize) -> bool {
        let them = self.colors[by];
        let occupied = self.occupied();
        KNIGHT_MOVES[square] & self.kinds[KNIGHT] & them != 0
            || KING_MOVES[square] & self.kinds[KING] & them != 0
            || PAWN_ATTACKS[by ^ 1][square] & self.kinds[PAWN] & them != 0
            || {
                let lines = (self.kinds[ROOK] | self.kinds[QUEEN]) & them;
                lines != 0 && rook_attacks(square, occupied) & lines != 0
            }
            || {
                let lines = (self.kinds[BISHOP] | self.kinds[QUEEN]) & them;
                lines != 0 && bishop_attacks(square, occupied) & lines != 0
            }
    }

    /// Every piece of either color that attacks a square, if only `occupied` were in the way.
    pub fn attackers(&self, square: usize, occupied: u64) -> u64 {
        let [pawns, knights, bishops, rooks, queens, kings] = self.kinds;
        KNIGHT_MOVES[square] & knights
            | KING_MOVES[square] & kings
            | PAWN_ATTACKS[BLACK][square] & pawns & self.colors[WHITE]
            | PAWN_ATTACKS[WHITE][square] & pawns & self.colors[BLACK]
            | rook_attacks(square, occupied) & (rooks | queens)
            | bishop_attacks(square, occupied) & (bishops | queens)
    }

    pub fn in_check(&self) -> bool {
        self.is_attacked(self.king(self.turn), self.turn ^ 1)
    }

    /// Moves are found without checking whether they leave the king in danger, because
    /// most are never looked at. `play` checks that. With `only_captures`, just captures
    /// and new queens.
    pub fn moves(&self, only_captures: bool) -> Moves {
        let mut moves = Moves::new();
        let us = self.colors[self.turn];
        let them = self.colors[self.turn ^ 1];
        let occupied = us | them;
        let targets = if only_captures { them } else { !us };

        let mut pawns = self.kinds[PAWN] & us;
        let (forward, start, last): (i32, usize, usize) = if self.turn == WHITE { (8, 1, 7) } else { (-8, 6, 0) };
        while pawns != 0 {
            let from = pop(&mut pawns);
            let one = (from as i32 + forward) as usize;
            let en_passant = if self.en_passant < 64 { 1 << self.en_passant } else { 0 };
            let mut captures = PAWN_ATTACKS[self.turn][from] & (them | en_passant);
            while captures != 0 {
                let to = pop(&mut captures);
                if to / 8 == last {
                    for kind in [QUEEN, ROOK, BISHOP, KNIGHT] {
                        moves.add(from, to, kind);
                    }
                } else {
                    moves.add(from, to, 0);
                }
            }
            if occupied >> one & 1 != 0 {
                continue;
            }
            if one / 8 == last {
                moves.add(from, one, QUEEN);
                if !only_captures {
                    for kind in [ROOK, BISHOP, KNIGHT] {
                        moves.add(from, one, kind);
                    }
                }
            } else if !only_captures {
                moves.add(from, one, 0);
                let two = (one as i32 + forward) as usize;
                if from / 8 == start && occupied >> two & 1 == 0 {
                    moves.add(from, two, 0);
                }
            }
        }

        for kind in [KNIGHT, BISHOP, ROOK, QUEEN, KING] {
            let mut pieces = self.kinds[kind] & us;
            while pieces != 0 {
                let from = pop(&mut pieces);
                let mut reach = targets
                    & match kind {
                        KNIGHT => KNIGHT_MOVES[from],
                        BISHOP => bishop_attacks(from, occupied),
                        ROOK => rook_attacks(from, occupied),
                        QUEEN => rook_attacks(from, occupied) | bishop_attacks(from, occupied),
                        _ => KING_MOVES[from],
                    };
                while reach != 0 {
                    moves.add(from, pop(&mut reach), 0);
                }
            }
        }

        if !only_captures {
            self.add_castling(&mut moves, occupied);
        }
        moves
    }

    /// Whether `moves` would list this move, without listing them all.
    pub fn could_play(&self, step: Move) -> bool {
        let (from, to) = (step.from(), step.to());
        let us = self.colors[self.turn];
        if us >> from & 1 == 0 || us >> to & 1 != 0 {
            return false;
        }
        let occupied = self.occupied();
        let kind = self.on[from] as usize;
        if step.promotion() > 0 && kind != PAWN {
            return false;
        }
        let reach = match kind {
            // Pawns and castling have too many special cases to be worth repeating here.
            PAWN => return self.moves(false).as_slice().contains(&step),
            KING if from.abs_diff(to) == 2 => return self.moves(false).as_slice().contains(&step),
            KNIGHT => KNIGHT_MOVES[from],
            BISHOP => bishop_attacks(from, occupied),
            ROOK => rook_attacks(from, occupied),
            QUEEN => rook_attacks(from, occupied) | bishop_attacks(from, occupied),
            _ => KING_MOVES[from],
        };
        reach >> to & 1 != 0
    }

    fn add_castling(&self, moves: &mut Moves, occupied: u64) {
        let (short, long, king) =
            if self.turn == WHITE { (WHITE_SHORT, WHITE_LONG, 4) } else { (BLACK_SHORT, BLACK_LONG, 60) };
        if self.castling & (short | long) == 0 {
            return;
        }
        let them = self.turn ^ 1;
        let safe = |square| !self.is_attacked(square, them);
        if !safe(king) {
            return;
        }
        // The square the king lands on is checked by `play`, like for any other move.
        if self.castling & short != 0 && occupied & (0b11 << (king + 1)) == 0 && safe(king + 1) {
            moves.add(king, king + 2, 0);
        }
        if self.castling & long != 0 && occupied & (0b111 << (king - 3)) == 0 && safe(king - 1) {
            moves.add(king, king - 2, 0);
        }
    }

    /// The board after a move, or `None` if it would leave our own king in danger.
    pub fn play(&self, step: Move) -> Option<(Board, Changes)> {
        let mut next = *self;
        let mut changes = Changes::default();
        let (us, them) = (self.turn, self.turn ^ 1);
        let (from, to) = (step.from(), step.to());
        let kind = self.on[from] as usize;

        next.half_moves += 1;
        let captured = self.on[to];
        if captured != EMPTY {
            next.take(them, captured as usize, to);
            changes.remove(them, captured as usize, to);
            next.half_moves = 0;
        }
        next.take(us, kind, from);
        changes.remove(us, kind, from);
        let becomes = if step.promotion() > 0 { step.promotion() } else { kind };
        next.put(us, becomes, to);
        changes.add(us, becomes, to);
        next.clear_en_passant();
        next.turn = them;

        if kind == PAWN {
            next.half_moves = 0;
            if to == self.en_passant as usize {
                let pawn = to ^ 8; // the square beside `from`
                next.take(them, PAWN, pawn);
                changes.remove(them, PAWN, pawn);
            } else if from.abs_diff(to) == 16 {
                next.set_en_passant((from + to) / 2);
            }
        } else if kind == KING && from.abs_diff(to) == 2 {
            let (rook_from, rook_to) = if to > from { (to + 1, to - 1) } else { (to - 2, to + 1) };
            next.take(us, ROOK, rook_from);
            next.put(us, ROOK, rook_to);
            changes.remove(us, ROOK, rook_from);
            changes.add(us, ROOK, rook_to);
        }

        let castling = self.castling & !(castling_lost(from) | castling_lost(to));
        if castling != self.castling {
            next.key ^= KEYS[CASTLING_KEYS + self.castling as usize] ^ KEYS[CASTLING_KEYS + castling as usize];
            next.castling = castling;
        }
        next.key ^= KEYS[TURN_KEY];
        next.number += us as u16;
        if next.is_attacked(next.king(us), them) { None } else { Some((next, changes)) }
    }

    /// The board if we skipped our turn. That isn't a real chess move, but it's a
    /// useful thing to imagine.
    pub fn skip_turn(&self) -> Board {
        let mut next = *self;
        next.clear_en_passant();
        next.turn ^= 1;
        next.key ^= KEYS[TURN_KEY];
        next
    }

    pub fn has_moves(&self) -> bool {
        self.moves(false).as_slice().iter().any(|&step| self.play(step).is_some())
    }

    pub fn has_pieces(&self) -> bool {
        self.colors[self.turn] & !(self.kinds[PAWN] | self.kinds[KING]) != 0
    }

    /// Counts every way the next `depth` moves could go. Known answers exist for this,
    /// which makes it the standard way to check that the rules are right.
    pub fn count_games(&self, depth: u32) -> u64 {
        if depth == 0 {
            return 1;
        }
        let moves = self.moves(false);
        moves.as_slice().iter().filter_map(|&step| self.play(step)).map(|(next, _)| next.count_games(depth - 1)).sum()
    }
}

/// Takes the first square out of a set.
pub fn pop(squares: &mut u64) -> usize {
    let square = squares.trailing_zeros() as usize;
    *squares &= *squares - 1;
    square
}

pub fn column_of(square: usize) -> u64 {
    FILE_A << (square % 8)
}

pub fn neighbors(columns: u64) -> u64 {
    (columns & !FILE_H) << 1 | (columns & !FILE_A) >> 1
}
