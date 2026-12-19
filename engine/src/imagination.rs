//! Delta's imagination: play out "I go here, you go there..." and pick the move that
//! works out best even when the opponent finds their best replies.
//!
//! It doesn't study every move equally. Moves that look promising get a deep look, and
//! the rest get a quick glance. If a glance turns up something good, that move gets a
//! proper look after all. That's how it sees further in the same time.

use crate::board::*;
use crate::clock::now;
use crate::eyes::{DEEPEST, Eyes};
use crate::memory::{Found, Kind, Memory, UNSEEN};

/// Rough piece values, only used to guess which moves to look at first.
const VALUES: [i32; 6] = [100, 320, 330, 500, 900, 0];

const ALWAYS_STUDY: usize = 3; // the first few moves of the real game always get a proper look

// Look for a score close to the last one first, because that's quicker. If it turns out to
// be somewhere else, look again in a wider window.
const WIDEST: i32 = 600;

const HISTORY_MOST: i32 = 16_384; // how good or bad a quiet move's record can get
const SLOTS: usize = 2 * 6 * 64; // every piece on every square
const CORRECTIONS: usize = 16_384; // pawn patterns to remember corrections for, per side

const ENDLESS: i32 = 1_000_000;
const CHECKMATE: i32 = 100_000;
const ALMOST_MATE: i32 = CHECKMATE - 1000; // scores above this mean a forced checkmate
const MAX_DEPTH: i32 = 60;
const MAX_EXTENDED: usize = 30; // checks further ahead than this don't get extra depth

// How much of its usual time Delta spends on a move. If the same move has looked best
// for a while, it's an easy choice. If Delta keeps changing its mind, or things just got
// worse, it's a hard one.
const LONGEST: f64 = 2.5;
const WORSE: i32 = 30; // a drop in the score that's worth extra time
const EXTRA: f64 = 1.5;
/// Each look ahead takes longer than the last, so don't start one there's no time for.
const WORTH_STARTING: f64 = 0.6;
fn easiness(steady: u32) -> f64 {
    match steady {
        6.. => 0.4,
        4.. => 0.6,
        2.. => 0.85,
        _ => 1.3,
    }
}

// In the opening, add up to this much luck to each move so games aren't all the same.
const OPENING_MOVES: u16 = 6;
const OPENING_LUCK: u32 = 12;

macro_rules! tunes { ($($name:ident = $value:expr, $low:expr, $high:expr;)*) => {
    #[derive(Clone, Copy, Debug)]
    pub struct Tunes { $(pub $name: i32,)* }
    pub const USUAL: Tunes = Tunes { $($name: $value,)* };
    pub const RANGES: &[(&str, i32, i32, i32)] = &[$((stringify!($name), $value, $low, $high),)*];
    impl Tunes {
        pub fn set(&mut self, name: &str, value: i32) {
            match name { $(stringify!($name) => self.$name = value,)* _ => panic!("no tune called {name}") }
        }
        pub fn get(&self, name: &str) -> i32 {
            match name { $(stringify!($name) => self.$name,)* _ => panic!("no tune called {name}") }
        }
    }
} }

tunes! {
    sure_by = 52, 30, 200;
    sure_depth = 7, 4, 12;
    sure_mix = 0, 0, 1;
    hope_base = 22, 0, 300;
    hope_each = 56, 30, 250;
    hope_depth = 6, 4, 12;
    late_base = 3, 1, 10;
    see_quiet = 58, 10, 120;
    see_trade = 54, 30, 200;
    skip_base = 4, 2, 6;
    skip_each = 3, 2, 6;
    skip_ahead = 163, 80, 400;
    skip_loose = 0, 0, 40;
    glance_base = 1056, 0, 1600;
    glance_div = 254, 120, 400;
    glance_improving = 666, 0, 2048;
    glance_main = 1024, 0, 3072;
    glance_killer = 1024, 0, 2048;
    glance_check = 1024, 0, 2048;
    glance_history = 11215, 3000, 20000;
    glance_cut = 713, 0, 3072;
    glance_trade = 0, 0, 2048;
    glance_fails = 730, 0, 2048;
    glance_was_main = 0, 0, 2048;
    learn_each = 33, 4, 64;
    learn_most = 1663, 600, 4000;
    only_goal = 12, 6, 40;
    only_twice = 25, 5, 60;
    only_cut = 0, 0, 3;
    start_depth = 3, 2, 8;
    start_cut = 1, 0, 1;
    guess_memory = 1, 0, 1;
    razor = 0, 0, 600;
    probe = 0, 0, 400;
    deeper = 0, 0, 120;
    shallower = 0, 0, 20;
    past_prune = 3807, 0, 8000;
    danger = 0, 0, 1;
    surprise = 0, 0, 40;
    follow_four = 0, 0, 1;
    trade_history = 14, 0, 64;
    fix_pawns = 64, 0, 160;
    fix_pieces = 81, 0, 160;
    fix_follow = 0, 0, 160;
    window = 10, 6, 60;
    trade_swing = 200, 60, 400;
}

pub struct Limits {
    pub think_ms: f64,
    /// Fairer than time when two Deltas are being compared.
    pub positions: u32,
    /// Take less than `think_ms` on easy moves, and more on hard ones.
    pub flexible: bool,
    /// A random number to pick the opening luck with, or 0 for none.
    pub luck: u32,
}

#[derive(Clone, Copy, Default, Debug)]
#[repr(C)]
pub struct Answer {
    pub step: i32,
    pub depth: i32,
    pub score: i32,
    pub positions: i32,
}

struct OutOfTime;
type Score = Result<i32, OutOfTime>;

pub struct Brain {
    pub eyes: Eyes,
    pub memory: Memory,
    pub board: Board,
    game: Vec<u64>, // the key of every position so far in the real game
    search: Search,
    glance: Box<[[i32; 64]; 64]>,
    pub t: Tunes,
}

/// Things that only matter during one round of thinking.
struct Search {
    path: Vec<u64>, // positions on the way to the one being imagined
    history: Box<[[[[i32; 64]; 64]; 4]; 2]>, // how well each side's quiet moves have worked
    follow: Vec<i16>, // how well a move follows another: [move before][this move]
    slots: [usize; DEEPEST + 2], // the move played at each height, as an index into `follow`
    calms: [i32; DEEPEST + 2], // what the eyes said at each height
    excluded: [Move; DEEPEST + 2], // a move to leave out, to see how good the others are
    corrections: Vec<i32>, // how wrong the eyes tend to be, by where the pawns are
    root_depth: i32,
    trades: Vec<i32>, // how well captures have worked: [this move][what it takes]
    fix_pieces: Vec<i32>,
    fix_follow: Vec<i16>,
    threats: [u64; DEEPEST + 2], // squares the opponent attacks
    steps: [Move; DEEPEST + 2], // the quiet move played at each height
    fails: [u32; DEEPEST + 3],
    killers: [[Move; 2]; DEEPEST + 1], // the last two quiet moves that worked at each distance
    positions: u32,
    max_positions: u32,
    deadline: f64,
}

/// What the list of moves is sorted by.
struct Ordered {
    moves: Moves,
    order: [i32; 256],
    next: usize,
}

impl Ordered {
    /// Picks the most promising move left. That's quicker than sorting them all,
    /// because the first few are often enough.
    fn next(&mut self) -> Option<Move> {
        let count = self.moves.count;
        if self.next == count {
            return None;
        }
        let mut best = self.next;
        for i in self.next + 1..count {
            if self.order[i] > self.order[best] {
                best = i;
            }
        }
        self.order.swap(self.next, best);
        self.moves.list.swap(self.next, best);
        self.next += 1;
        Some(self.moves.list[self.next - 1])
    }
}

impl Brain {
    pub fn new(eyes: Eyes, shelves: usize) -> Brain {
        let mut brain = Brain {
            eyes,
            memory: Memory::new(shelves),
            board: Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1").unwrap(),
            game: Vec::new(),
            search: Search {
                path: Vec::with_capacity(DEEPEST + 1),
                history: Box::new([[[[0; 64]; 64]; 4]; 2]),
                trades: vec![0; SLOTS * 6],
                fix_pieces: vec![0; 4 * CORRECTIONS],
                fix_follow: vec![0; SLOTS * SLOTS],
                threats: [0; DEEPEST + 2],
                steps: [Move::NONE; DEEPEST + 2],
                fails: [0; DEEPEST + 3],
                follow: vec![0; SLOTS * SLOTS],
                slots: [0; DEEPEST + 2],
                calms: [0; DEEPEST + 2],
                excluded: [Move::NONE; DEEPEST + 2],
                corrections: vec![0; 2 * CORRECTIONS],
                root_depth: 0,
                killers: [[Move::NONE; 2]; DEEPEST + 1],
                positions: 0,
                max_positions: 0,
                deadline: 0.0,
            },
            glance: Box::new([[0; 64]; 64]),
            t: USUAL,
        };
        brain.tune(USUAL);
        brain
    }

    /// How many moves less to look ahead at an unpromising move (times 1024), by how far
    /// ahead Delta is still planning to look and how far down the list the move is.
    pub fn tune(&mut self, t: Tunes) {
        self.t = t;
        for depth in 1..64 {
            for place in 1..64 {
                self.glance[depth][place] =
                    (t.glance_base as f64 + (depth as f64).ln() * (place as f64).ln() * 102_400.0 / t.glance_div as f64) as i32;
            }
        }
    }

    /// Forget everything, ready for a new game.
    pub fn forget(&mut self) {
        self.memory.forget();
        self.search.follow.fill(0);
        self.search.corrections.fill(0);
        self.search.trades.fill(0);
        self.search.fix_pieces.fill(0);
        self.search.fix_follow.fill(0);
        self.search.history.as_flattened_mut().as_flattened_mut().as_flattened_mut().fill(0);
    }

    /// Sets up a real game: where it started, and every move since.
    /// Returns false if that isn't possible.
    pub fn set_up(&mut self, fen: &str, moves: &[u16]) -> bool {
        let Some(mut board) = Board::from_fen(fen) else { return false };
        self.game.clear();
        for &step in moves {
            self.game.push(board.key);
            let step = Move(step);
            if !board.moves(false).as_slice().contains(&step) {
                return false;
            }
            let Some((next, _)) = board.play(step) else { return false };
            board = next;
        }
        self.game.push(board.key);
        self.board = board;
        true
    }

    /// How many times the board has been like this in the real game.
    pub fn repeats(&self) -> usize {
        self.game.iter().filter(|&&key| key == self.board.key).count()
    }

    /// What the eyes say about the board right now, and whether it's already settled.
    pub fn look(&mut self) -> (i32, bool) {
        self.eyes.start(&self.board);
        (self.eyes.evaluate(&self.board, 0), self.eyes.simple(&self.board).1)
    }

    /// Finds a move. There must be at least one.
    pub fn think(&mut self, limits: &Limits) -> Option<Answer> {
        let began = now();
        let board = self.board;
        self.search.path.clear();
        self.search.killers.fill([Move::NONE; 2]);
        // What worked last time probably still does, but let it fade.
        self.search.history.as_flattened_mut().as_flattened_mut().as_flattened_mut().iter_mut().for_each(|n| *n /= 2);
        self.search.excluded.fill(Move::NONE);
        self.search.positions = 0;
        self.search.max_positions = limits.positions;
        self.search.deadline = began + limits.think_ms * if limits.flexible { LONGEST } else { 1.0 };
        self.memory.grow_older();
        self.eyes.start(&board);
        self.search.threats[0] = if self.t.danger > 0 { attacked(&board) } else { 0 };

        let mut luck = limits.luck;
        let lucky = luck != 0 && board.number <= OPENING_MOVES;
        let mut choices = Vec::new();
        let mut list = self.in_order(&board, board.moves(false), Move::NONE, [Move::NONE; 2]);
        while let Some(step) = list.next() {
            if let Some((next, changes)) = board.play(step) {
                luck ^= luck << 13;
                luck ^= luck >> 17;
                luck ^= luck << 5;
                choices.push((step, next, changes, if lucky { (luck % (OPENING_LUCK + 1)) as i32 } else { 0 }));
            }
        }
        let mut answer = Answer { step: choices.first()?.0.0 as i32, ..Answer::default() };
        let mut steady = 0; // how many looks in a row have liked the same move
        let mut last_score = -ENDLESS;

        // Look one move ahead, then two, then three... until time runs out.
        'deeper: for depth in 1..=MAX_DEPTH {
            if choices.len() == 1 {
                break;
            }
            let first = choices[0].0;
            self.search.root_depth = depth;
            let mut width = self.t.window;
            let (mut low, mut high) = (-ENDLESS, ENDLESS);
            if depth >= 5 && answer.score.abs() < 2000 {
                (low, high) = (answer.score - width, answer.score + width);
            }
            let mut alpha;
            'window: loop {
                alpha = low;
                for i in 0..choices.len() {
                    let (step, next, changes, luck) = choices[i];
                    self.search.path.push(board.key);
                    self.search.slots[0] = slot(&board, step);
                    self.search.steps[0] = Move::NONE;
                    self.eyes.after(1, &changes);
                    let limit = luck - alpha; // the most the opponent may get
                    let mut result = Ok(0);
                    if i > 0 {
                        let mut less = 0;
                        let quiet = captured_by(&board, step).is_none() && step.promotion() == 0;
                        if depth >= 3 && i > ALWAYS_STUDY && quiet && !next.in_check() {
                            less = (self.glance[depth.min(63) as usize][i.min(63)] / 1024 - 1).clamp(0, depth - 2);
                        }
                        result = self.imagine(&next, depth - 1 - less, limit - 1, limit, true, true);
                        if less > 0 && matches!(result, Ok(score) if luck - score > alpha) {
                            result = self.imagine(&next, depth - 1, limit - 1, limit, true, true);
                        }
                    }
                    if i == 0 || matches!(result, Ok(score) if luck - score > alpha) {
                        result = self.imagine(&next, depth - 1, luck - high, limit, true, false);
                    }
                    let Ok(score) = result else { break 'deeper };
                    self.search.path.pop();
                    let score = luck - score;
                    if score > alpha {
                        alpha = score;
                        answer = Answer { step: step.0 as i32, depth, score, positions: 0 };
                        // Try this one first next time, so running out of time is harmless.
                        choices[..=i].rotate_right(1);
                        if score >= high {
                            break;
                        }
                    }
                }
                width *= 3;
                if alpha <= low && low > -ENDLESS {
                    low = if width > WIDEST { -ENDLESS } else { low - width };
                } else if alpha >= high {
                    high = if width > WIDEST { ENDLESS } else { high + width };
                } else {
                    break 'window;
                }
            }
            // A forced checkmate. Memory can know of a slow one long before we've looked far
            // enough to rule out a quicker one, and always settling for that would let the
            // enemy king run around forever.
            if CHECKMATE - alpha.abs() <= depth {
                break;
            }
            if limits.flexible {
                steady = if choices[0].0 == first { steady + 1 } else { 0 };
                let worse = last_score - alpha > WORSE;
                last_score = alpha;
                let planned = limits.think_ms * easiness(steady) * if worse { EXTRA } else { 1.0 };
                if now() - began > planned * WORTH_STARTING {
                    break;
                }
            }
        }
        answer.positions = self.search.positions as i32;
        Some(answer)
    }

    fn check_clock(&mut self) -> Result<(), OutOfTime> {
        let search = &mut self.search;
        search.positions += 1;
        if search.positions > search.max_positions || search.positions & 1023 == 0 && now() > search.deadline {
            return Err(OutOfTime);
        }
        Ok(())
    }

    /// Looking at promising moves first lets Delta skip far more of the bad ones.
    fn in_order(&self, board: &Board, moves: Moves, remembered: Move, worked: [Move; 2]) -> Ordered {
        let height = self.search.path.len();
        let mut order = [0; 256];
        for (order, &step) in order.iter_mut().zip(moves.as_slice()) {
            let captured = captured_by(board, step);
            *order = if step == remembered {
                1_000_000_000
            } else if let Some(captured) = captured {
                let trade = VALUES[captured] * 10 - VALUES[board.on[step.from()] as usize]
                    + self.search.trades[slot(board, step) * 6 + captured] * self.t.trade_history / 256;
                if worth_it(board, step, 0) { trade + 100_000_000 } else { trade - 100_000_000 }
            } else if step.promotion() > 0 {
                100_000_000 + VALUES[step.promotion()]
            } else if worked.contains(&step) {
                90_000_000
            } else {
                self.quiet_worth(board, step, height)
            };
        }
        Ordered { moves, order, next: 0 }
    }

    /// How well a quiet move has worked before: at all, and after the last two moves.
    fn quiet_worth(&self, board: &Board, step: Move, height: usize) -> i32 {
        let slot = slot(board, step);
        let after = |back: usize| match height.checked_sub(back) {
            Some(before) => self.search.follow[self.search.slots[before] * SLOTS + slot] as i32,
            None => 0,
        };
        self.search.history[board.turn][self.danger(step, height)][step.from()][step.to()] + after(1) + after(2)
            + if self.t.follow_four > 0 { after(4) / 2 } else { 0 }
    }

    /// Whether a move leaves or enters an attacked square.
    fn danger(&self, step: Move, height: usize) -> usize {
        let threats = self.search.threats[height];
        (threats >> step.from() & 1 | (threats >> step.to() & 1) << 1) as usize
    }

    fn learn_trade(&mut self, board: &Board, step: Move, change: i32) {
        let number = &mut self.search.trades[slot(board, step) * 6 + captured_by(board, step).unwrap_or(0)];
        *number = push_toward(*number, change);
    }

    fn learn_quiet(&mut self, board: &Board, step: Move, height: usize, change: i32) {
        let danger = self.danger(step, height);
        let number = &mut self.search.history[board.turn][danger][step.from()][step.to()];
        *number = push_toward(*number, change);
        let slot = slot(board, step);
        for back in [1, 2, 4] {
            if back > height || back == 4 && self.t.follow_four == 0 {
                break;
            }
            let before = height - back;
            let number = &mut self.search.follow[self.search.slots[before] * SLOTS + slot];
            *number = push_toward(*number as i32, change) as i16;
        }
    }

    /// What the eyes say, as they first saw it and after Delta's own adjustments.
    fn calm(&mut self, board: &Board, height: usize, known: Option<Found>) -> (i16, i32) {
        let raw = match known {
            Some(known) if known.calm != UNSEEN => known.calm as i32,
            _ => self.eyes.evaluate(board, height),
        };
        let mut fix = self.search.corrections[pawn_place(board)] * self.t.fix_pawns;
        if self.t.fix_pieces > 0 {
            fix += (self.search.fix_pieces[piece_place(board, WHITE)] + self.search.fix_pieces[piece_place(board, BLACK)]) * self.t.fix_pieces;
        }
        if self.t.fix_follow > 0 && height >= 2 {
            fix += self.search.fix_follow[self.search.slots[height - 2] * SLOTS + self.search.slots[height - 1]] as i32 * self.t.fix_follow;
        }
        let calm = raw + fix / (256 * 64);
        (raw.clamp(-30_000, 30_000) as i16, calm)
    }

    /// Never stop thinking in the middle of a trade: keep following captures until the
    /// board is calm, then trust the eyes.
    fn finish_trades(&mut self, board: &Board, mut alpha: i32, beta: i32) -> Score {
        self.check_clock()?;
        let height = self.search.path.len();
        let start_alpha = alpha;
        let known = self.memory.get(board.key);
        if let Some(known) = known
            && beta - alpha <= 1
        {
            let score = from_memory(known.score, height as i32);
            match known.kind {
                Kind::Exact => return Ok(score),
                Kind::AtLeast if score >= beta => return Ok(score),
                Kind::AtMost if score <= alpha => return Ok(score),
                _ => {}
            }
        }
        let in_check = height < DEEPEST && board.in_check();
        let (raw, calm) = if in_check { (UNSEEN, height as i32 - CHECKMATE) } else { self.calm(board, height, known) };
        if calm >= beta || height >= DEEPEST {
            return Ok(calm);
        }
        let mut best = calm;
        let mut best_move = Move::NONE;
        alpha = alpha.max(calm);
        let mut list = self.in_order(board, board.moves(!in_check), known.map_or(Move::NONE, |known| known.step), [Move::NONE; 2]);
        while let Some(step) = list.next() {
            if in_check {
                // Any escape will do once one is known not to lose by force.
                if best > -ALMOST_MATE && captured_by(board, step).is_none() {
                    continue;
                }
            } else if step.promotion() == 0 {
                // Even winning this piece for free wouldn't be enough, so don't bother.
                let hope = calm + VALUES[captured_by(board, step).unwrap_or(PAWN)] + self.t.trade_swing;
                if hope <= alpha {
                    best = best.max(hope);
                    continue;
                }
                if !worth_it(board, step, 0) {
                    continue;
                }
            }
            let Some((next, changes)) = board.play(step) else { continue };
            self.search.slots[height] = slot(board, step);
            self.search.steps[height] = Move::NONE;
            self.search.path.push(board.key);
            self.eyes.after(height + 1, &changes);
            let score = -self.finish_trades(&next, -beta, -alpha)?;
            self.search.path.pop();
            if score > best {
                best = score;
                best_move = step;
            }
            alpha = alpha.max(score);
            if alpha >= beta {
                break; // the opponent would never allow this, so stop looking
            }
        }
        self.memory.set(board.key, best_move, to_memory(best, height as i32), 0, kind_of(best, start_alpha, beta), raw, known.is_some_and(|known| known.main));
        Ok(best)
    }

    /// The best score the side to move can force, looking `depth` moves ahead.
    /// `alpha` and `beta` are what each side is already sure of getting elsewhere.
    fn imagine(&mut self, board: &Board, mut depth: i32, mut alpha: i32, mut beta: i32, may_skip: bool, cut: bool) -> Score {
        let height = self.search.path.len(); // how many moves from now this is
        let from_now = height as i32;
        if board.half_moves >= 100 && !(board.in_check() && !board.has_moves()) {
            return Ok(0);
        }
        if self.seen_before(board) {
            return Ok(0);
        }

        // We already have a checkmate that's quicker than any from here could be.
        alpha = alpha.max(from_now - CHECKMATE);
        beta = beta.min(CHECKMATE - from_now - 1);
        if alpha >= beta {
            return Ok(alpha);
        }

        let in_check = board.in_check();
        if in_check && height < MAX_EXTENDED {
            depth += 1; // checks are dangerous, so look a bit further
        }
        if depth <= 0 || height >= DEEPEST - 1 {
            return self.finish_trades(board, alpha, beta);
        }
        self.check_clock()?;

        // A glance only asks "is this better than what we already have?", yes or no.
        let glancing = beta - alpha <= 1;
        let excluded = self.search.excluded[height];
        let second_look = excluded != Move::NONE;
        let known = self.memory.get(board.key);
        if let Some(known) = known
            && known.depth as i32 >= depth
            && !second_look
            && glancing
        {
            let score = from_memory(known.score, from_now);
            match known.kind {
                Kind::Exact => return Ok(score),
                Kind::AtLeast if score >= beta => return Ok(score),
                Kind::AtMost if score <= alpha => return Ok(score),
                _ => {}
            }
        }
        let remembered = known.map_or(Move::NONE, |known| known.step);

        let (raw, calm) = if in_check { (UNSEEN, 0) } else { self.calm(board, height, known) };
        self.search.calms[height] = if in_check { if height >= 2 { self.search.calms[height - 2] } else { 0 } } else { calm };
        let improving = !in_check && height >= 3 && calm > self.search.calms[height - 2];
        // What memory found by looking ahead is a better guess than the eyes alone.
        let mut guess = calm;
        if self.t.guess_memory > 0 && !in_check && let Some(known) = known && known.score.abs() < ALMOST_MATE {
            let score = known.score;
            if known.kind == Kind::Exact || known.kind == Kind::AtLeast && score > calm || known.kind == Kind::AtMost && score < calm {
                guess = score;
            }
        }
        self.search.threats[height] = if self.t.danger > 0 { attacked(board) } else { 0 };
        self.search.fails[height + 1] = 0;
        // Did the opponent's last quiet move turn out better or worse than expected?
        let before = self.search.steps[height - 1];
        if self.t.surprise > 0 && before != Move::NONE && !in_check && !second_look && self.search.calms[height - 1] != ENDLESS {
            let change = (-(self.search.calms[height - 1] + calm) * self.t.surprise / 4).clamp(-1200, 1200);
            let danger = self.danger(before, height - 1);
            let number = &mut self.search.history[board.turn ^ 1][danger][before.from()][before.to()];
            *number = push_toward(*number, change);
        }
        let was_main = !glancing || known.is_some_and(|known| known.main);
        let can_guess = glancing && !in_check && !second_look && beta.abs() < ALMOST_MATE && alpha.abs() < ALMOST_MATE;
        if can_guess {
            // So far ahead that a move or two won't change it.
            if depth <= self.t.sure_depth && guess - self.t.sure_by * (depth - improving as i32) >= beta {
                return Ok(if self.t.sure_mix > 0 { (guess + beta) / 2 } else { guess });
            }
            // So far behind that only a trade could save it.
            if self.t.razor > 0 && depth <= 4 && guess + self.t.razor * depth <= alpha {
                let score = self.finish_trades(board, alpha, beta)?;
                if score <= alpha {
                    return Ok(score);
                }
            }
            // If we're winning even after skipping our turn, we're winning. That fails
            // with only pawns left, when having to move can be a problem.
            if may_skip && depth >= 2 && guess >= beta && calm >= beta - self.t.skip_loose * depth && board.has_pieces() {
                let skip = self.t.skip_base + depth / self.t.skip_each + ((guess - beta) / self.t.skip_ahead).min(3);
                self.search.slots[height] = 0;
                self.search.steps[height] = Move::NONE;
                self.search.path.push(board.key);
                self.eyes.after_skip(height + 1);
                let score = -self.imagine(&board.skip_turn(), depth - skip, -beta, -beta + 1, false, !cut)?;
                self.search.path.pop();
                if score >= beta {
                    return Ok(if score > ALMOST_MATE { beta } else { score });
                }
            }
        }
        // With no idea where to start, a quicker look first gives us one for next time.
        if depth >= self.t.start_depth && remembered == Move::NONE && !second_look && (!glancing || cut || self.t.start_cut == 0) {
            depth -= 1;
        }

        // If a good capture is still winning by a lot after a quick look, trust it.
        let goal = beta + self.t.probe;
        if self.t.probe > 0 && can_guess && depth >= 5
            && !known.is_some_and(|known| known.depth as i32 >= depth - 3 && known.score < goal)
        {
            let mut list = self.in_order(board, board.moves(true), remembered, [Move::NONE; 2]);
            while let Some(step) = list.next() {
                if !worth_it(board, step, goal - calm) {
                    continue;
                }
                let Some((next, changes)) = board.play(step) else { continue };
                self.search.slots[height] = slot(board, step);
                self.search.steps[height] = Move::NONE;
                self.search.path.push(board.key);
                self.eyes.after(height + 1, &changes);
                let mut score = -self.finish_trades(&next, -goal, -goal + 1)?;
                if score >= goal {
                    score = -self.imagine(&next, depth - 4, -goal, -goal + 1, true, !cut)?;
                }
                self.search.path.pop();
                if score >= goal {
                    self.memory.set(board.key, step, to_memory(score, from_now), depth - 3, Kind::AtLeast, raw, was_main);
                    return Ok(score);
                }
            }
        }

        let start_alpha = alpha;
        let mut best = -ENDLESS;
        let mut best_move = Move::NONE;
        let mut place = 0; // how many moves we've looked at so far
        let mut tried = [Move::NONE; 64]; // quiet moves that didn't work
        let mut tried_count = 0;
        let mut trades = [Move::NONE; 32];
        let mut trade_count = 0;
        let takes = remembered != Move::NONE && captured_by(board, remembered).is_some();
        let worked = self.search.killers[height];
        self.search.killers[height + 1] = [Move::NONE; 2];
        let mut list = self.in_order(board, board.moves(false), remembered, worked);
        while let Some(step) = list.next() {
            if step == excluded && second_look {
                continue;
            }
            let quiet = step.promotion() == 0 && captured_by(board, step).is_none();
            let quiet_worth = if quiet { self.quiet_worth(board, step, height) } else { 0 };
            let saved = best > -ALMOST_MATE; // something here isn't a forced loss
            let glance = self.glance[depth.min(63) as usize][(place + 1usize).min(63)] / 1024;
            if saved && !in_check {
                let left = (depth - glance).max(1);
                if quiet {
                    // Late in the list and nearly done looking: not worth it.
                    if depth <= 8 && tried_count as i32 >= (self.t.late_base + depth * depth) / (2 - improving as i32) {
                        continue;
                    }
                    if self.t.past_prune > 0 && depth <= 5 && place > 0 && quiet_worth < -self.t.past_prune * depth {
                        continue;
                    }
                    if depth <= 8 && !worth_it(board, step, -self.t.see_quiet * left) {
                        continue;
                    }
                } else if depth <= 6 && !worth_it(board, step, -self.t.see_trade * depth) {
                    continue;
                }
            }
            let Some((next, changes)) = board.play(step) else { continue };
            place += 1;
            let checks = next.in_check();
            let unpromising = quiet && !in_check && place > 1 && !checks;
            // So far behind that a quiet move can't save it.
            if unpromising && saved && glancing {
                let left = (depth - glance).max(1);
                let hope = calm + self.t.hope_base + self.t.hope_each * left;
                if left <= self.t.hope_depth && hope <= alpha {
                    best = best.max(hope.min(alpha));
                    tried_count = (tried_count + 1).min(63);
                    continue;
                }
            }

            // Is this the only good move here? If so it deserves a deeper look.
            let mut more = 0;
            if step == remembered
                && !second_look
                && depth >= 7
                && from_now < 2 * self.search.root_depth
                && let Some(known) = known
                && known.kind != Kind::AtMost
                && known.depth as i32 >= depth - 3
                && known.score.abs() < ALMOST_MATE - 1000
            {
                let goal = known.score - self.t.only_goal * depth / 8;
                self.search.excluded[height] = step;
                let score = self.imagine(board, (depth - 1) / 2, goal - 1, goal, may_skip, cut);
                self.search.excluded[height] = Move::NONE;
                let score = score?;
                self.search.calms[height] = if in_check { self.search.calms[height] } else { calm };
                if score < goal {
                    more = if glancing && score < goal - self.t.only_twice { 2 } else { 1 };
                } else if goal >= beta {
                    return Ok(goal);
                } else if known.score >= beta {
                    more = -1;
                } else if cut {
                    more = -self.t.only_cut;
                }
            }

            self.search.slots[height] = slot(board, step);
            self.search.steps[height] = if quiet && !in_check { step } else { Move::NONE };
            self.search.path.push(board.key);
            self.eyes.after(height + 1, &changes);
            let score = if place == 1 {
                -self.imagine(&next, depth - 1 + more, -beta, -alpha, true, glancing && !cut)?
            } else {
                let mut less = 0;
                let bad_trade = list.order[list.next - 1] < 0;
                if depth >= 3 && place > 1 + !glancing as usize && (quiet || bad_trade) {
                    let t = &self.t;
                    less = self.glance[depth.min(63) as usize][place.min(63)] + !improving as i32 * t.glance_improving
                        - !glancing as i32 * t.glance_main
                        - worked.contains(&step) as i32 * t.glance_killer
                        - (checks as i32 + in_check as i32) * t.glance_check
                        + cut as i32 * t.glance_cut
                        + takes as i32 * t.glance_trade
                        + (self.search.fails[height + 1] > 2) as i32 * t.glance_fails
                        - (was_main && glancing) as i32 * t.glance_was_main
                        - (quiet_worth * 1024 / t.glance_history).clamp(-2048, 2048);
                    less >>= 10;
                    less = less.clamp(0, depth - 2);
                }
                let mut full = depth - 1;
                let mut score = -self.imagine(&next, depth - 1 - less, -alpha - 1, -alpha, true, true)?;
                // Better than it looked! Give it a proper look.
                if less > 0 && score > alpha {
                    if self.t.deeper > 0 && score > best + self.t.deeper {
                        full += 1;
                    } else if score < best + self.t.shallower {
                        full -= 1;
                    }
                    if full > depth - 1 - less {
                        score = -self.imagine(&next, full, -alpha - 1, -alpha, true, !cut)?;
                    }
                }
                if score > alpha && score < beta {
                    score = -self.imagine(&next, depth - 1, -beta, -alpha, true, false)?;
                }
                score
            };
            self.search.path.pop();

            if score > best {
                best = score;
                if score > alpha {
                    best_move = step;
                }
            }
            alpha = alpha.max(score);
            if alpha >= beta {
                self.search.fails[height] += 1;
                let trade_change = (depth * depth * self.t.learn_each).min(self.t.learn_most);
                if captured_by(board, step).is_some() {
                    self.learn_trade(board, step, trade_change);
                }
                for &failed in &trades[..trade_count] {
                    self.learn_trade(board, failed, -trade_change);
                }
                if quiet {
                    // Remember that this worked, and that the ones before it didn't.
                    let change = (depth * depth * self.t.learn_each).min(self.t.learn_most);
                    self.learn_quiet(board, step, height, change);
                    for &failed in tried[..tried_count].iter().filter(|&&step| step != Move::NONE) {
                        self.learn_quiet(board, failed, height, -change);
                    }
                    if step != worked[0] {
                        self.search.killers[height] = [step, worked[0]];
                    }
                }
                break;
            }
            if !quiet && trade_count < 32 && captured_by(board, step).is_some() {
                trades[trade_count] = step;
                trade_count += 1;
            }
            if quiet && tried_count < 64 {
                tried[tried_count] = step;
                tried_count += 1;
            }
        }
        if place == 0 {
            if second_look {
                return Ok(alpha);
            }
            // Checkmate (sooner is worse) or stalemate.
            return Ok(if in_check { from_now - CHECKMATE } else { 0 });
        }

        if second_look {
            return Ok(best);
        }
        let kind = kind_of(best, start_alpha, beta);
        // If looking ahead disagreed with the eyes, remember that for boards with these pawns.
        if !in_check
            && best.abs() < ALMOST_MATE
            && (best_move == Move::NONE || captured_by(board, best_move).is_none())
            && !(kind == Kind::AtLeast && best <= calm)
            && !(kind == Kind::AtMost && best >= calm)
        {
            let weight = (depth + 1).min(16);
            let off = (best - calm).clamp(-400, 400);
            let fix = |number: i32, off: i32| ((number * (256 - weight) + off * 256 * weight) / 256).clamp(-64 * 256, 64 * 256);
            let number = &mut self.search.corrections[pawn_place(board)];
            *number = fix(*number, off);
            if self.t.fix_pieces > 0 {
                for color in [WHITE, BLACK] {
                    let number = &mut self.search.fix_pieces[piece_place(board, color)];
                    *number = fix(*number, off);
                }
            }
            if self.t.fix_follow > 0 && height >= 2 {
                let number = &mut self.search.fix_follow[self.search.slots[height - 2] * SLOTS + self.search.slots[height - 1]];
                *number = fix(*number as i32, off) as i16;
            }
        }
        self.memory.set(board.key, best_move, to_memory(best, from_now), depth, kind, raw, was_main);
        Ok(best)
    }

    /// Repeating a position leads to a draw. Only positions since the last capture or
    /// pawn move can come back, with the same side to move.
    fn seen_before(&self, board: &Board) -> bool {
        let earlier = self.game.iter().chain(&self.search.path[1..]).rev();
        earlier.take(board.half_moves as usize).any(|&key| key == board.key)
    }
}

/// The kind of piece a move captures, if any.
fn captured_by(board: &Board, step: Move) -> Option<usize> {
    let captured = board.on[step.to()];
    if captured != EMPTY {
        Some(captured as usize)
    } else if board.on[step.from()] as usize == PAWN && step.from() % 8 != step.to() % 8 {
        Some(PAWN) // en passant
    } else {
        None
    }
}

/// A number for a piece arriving on a square.
fn slot(board: &Board, step: Move) -> usize {
    (board.turn * 6 + board.on[step.from()] as usize) * 64 + step.to()
}

/// Adds to a move's record, less and less as it gets close to the limit.
fn push_toward(number: i32, change: i32) -> i32 {
    number + change - number * change.abs() / HISTORY_MOST
}

/// Where corrections for this pawn pattern are kept.
fn pawn_place(board: &Board) -> usize {
    let pawns = board.kinds[PAWN];
    let mix = (pawns & board.colors[WHITE]).wrapping_mul(0x9e37_79b9_7f4a_7c15) ^ (pawns & board.colors[BLACK]).wrapping_mul(0xc2b2_ae3d_27d4_eb4f).rotate_left(31);
    board.turn * CORRECTIONS + ((mix ^ mix >> 29).wrapping_mul(0xbf58_476d_1ce4_e5b9) >> 50) as usize
}

/// Where corrections for where one side's pieces are get kept.
fn piece_place(board: &Board, color: usize) -> usize {
    let mut mix = 0u64;
    for kind in KNIGHT..=KING {
        mix = (mix ^ (board.kinds[kind] & board.colors[color])).wrapping_mul(0x9e37_79b9_7f4a_7c15);
        mix ^= mix >> 32;
    }
    (color * 2 + board.turn) * CORRECTIONS + (mix.wrapping_mul(0xbf58_476d_1ce4_e5b9) >> 50) as usize
}

/// Every square the side that isn't moving attacks.
fn attacked(board: &Board) -> u64 {
    let them = board.colors[board.turn ^ 1];
    let occupied = board.occupied();
    let pawns = board.kinds[PAWN] & them;
    let (a, h) = (FILE_A, FILE_A << 7);
    let mut all = if board.turn == BLACK { (pawns & !a) << 7 | (pawns & !h) << 9 } else { (pawns & !a) >> 9 | (pawns & !h) >> 7 };
    let mut set = (board.kinds[BISHOP] | board.kinds[QUEEN]) & them;
    while set != 0 {
        all |= bishop_attacks(pop(&mut set), occupied);
    }
    let mut set = (board.kinds[ROOK] | board.kinds[QUEEN]) & them;
    while set != 0 {
        all |= rook_attacks(pop(&mut set), occupied);
    }
    let knights = board.kinds[KNIGHT] & them;
    let (b, g) = (a << 1, h >> 1);
    all |= (knights & !a) << 15 | (knights & !h) << 17 | (knights & !(a | b)) << 6 | (knights & !(g | h)) << 10;
    all |= (knights & !h) >> 15 | (knights & !a) >> 17 | (knights & !(g | h)) >> 6 | (knights & !(a | b)) >> 10;
    all
}

/// Plays out every capture on the square a move goes to, cheapest piece first. Does the
/// side moving come out at least `goal` ahead?
fn worth_it(board: &Board, step: Move, goal: i32) -> bool {
    const WORTH: [i32; 6] = [100, 320, 330, 500, 900, 10_000];
    let (from, to) = (step.from(), step.to());
    if step.promotion() > 0 {
        return true;
    }
    let mut swap = captured_by(board, step).map_or(0, |kind| WORTH[kind]) - goal;
    if swap < 0 {
        return false;
    }
    swap = WORTH[board.on[from] as usize] - swap;
    if swap <= 0 {
        return true;
    }
    let mut occupied = (board.occupied() ^ 1 << from) | 1 << to;
    let diagonal = board.kinds[BISHOP] | board.kinds[QUEEN];
    let straight = board.kinds[ROOK] | board.kinds[QUEEN];
    let mut attackers = board.attackers(to, occupied);
    let mut side = board.turn;
    let mut good = true;
    loop {
        side ^= 1;
        attackers &= occupied;
        let mine = attackers & board.colors[side];
        if mine == 0 {
            break;
        }
        good = !good;
        let kind = (PAWN..=KING).find(|&kind| mine & board.kinds[kind] != 0).unwrap();
        if kind == KING {
            // The king can't take if something still guards the square.
            return if attackers & board.colors[side ^ 1] != 0 { !good } else { good };
        }
        swap = WORTH[kind] - swap;
        if swap < good as i32 {
            break;
        }
        let piece = mine & board.kinds[kind];
        occupied ^= piece & piece.wrapping_neg();
        if kind == PAWN || kind == BISHOP || kind == QUEEN {
            attackers |= bishop_attacks(to, occupied) & diagonal;
        }
        if kind == ROOK || kind == QUEEN {
            attackers |= rook_attacks(to, occupied) & straight;
        }
    }
    good
}

// Checkmates are remembered by distance from that position, not from now.
fn from_memory(score: i32, from_now: i32) -> i32 {
    match score {
        score if score > ALMOST_MATE => score - from_now,
        score if score < -ALMOST_MATE => score + from_now,
        score => score,
    }
}

fn kind_of(best: i32, alpha: i32, beta: i32) -> Kind {
    if best >= beta {
        Kind::AtLeast
    } else if best > alpha {
        Kind::Exact
    } else {
        Kind::AtMost
    }
}

fn to_memory(score: i32, from_now: i32) -> i32 {
    match score {
        score if score > ALMOST_MATE => score + from_now,
        score if score < -ALMOST_MATE => score - from_now,
        score => score,
    }
}
