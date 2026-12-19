//! Delta's brain. The website talks to it through the functions below. See brain.js.
//!
//!   board.rs        the rules of chess
//!   eyes.rs         looks at one board and says who's winning
//!   imagination.rs  plays out "I go here, you go there..." and uses the eyes at the end
//!   memory.rs       remembers what has been worked out already

pub mod board;
mod clock;
pub mod eyes;
pub mod imagination;
pub mod memory;

use eyes::{Eyes, Network, Weights};
use imagination::{Answer, Brain, Limits};
use std::slice::from_raw_parts;

/// Makes room for the page to write something. Everything is 8-byte aligned.
#[unsafe(no_mangle)]
pub extern "C" fn reserve(bytes: usize) -> *mut u64 {
    Box::into_raw(vec![0u64; bytes.div_ceil(8)].into_boxed_slice()) as *mut u64
}

/// # Safety
/// `room` must come from `reserve` with the same number of bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn release(room: *mut u64, bytes: usize) {
    drop(unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(room, bytes.div_ceil(8))) });
}

/// Makes a Delta. `hidden` is the size of its neural network, or 0 for none.
///
/// # Safety
/// `weights` must point to all 19 weights. With a network, `look` must point to 769 rows
/// of `hidden` numbers (the last is where it starts), and `compare` to twice `hidden` for each
/// stage, then one more for each stage. `hidden` must be a multiple of 8.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn create(
    weights: *const Weights,
    hidden: usize,
    whole: i32,
    stages: usize,
    squared: bool,
    look: *const i16,
    compare: *const f32,
    shelves: usize,
) -> *mut Brain {
    let network = (hidden > 0).then(|| unsafe {
        let look = from_raw_parts(look, 769 * hidden);
        let compare = from_raw_parts(compare, (2 * hidden + 1) * stages);
        Network {
            hidden,
            whole: whole as i16,
            look: look[..768 * hidden].to_vec(),
            look_start: look[768 * hidden..].to_vec(),
            squared,
            compare: compare[..2 * hidden * stages].to_vec(),
            compare_start: compare[2 * hidden * stages..].to_vec(),
        }
    });
    Box::into_raw(Box::new(Brain::new(Eyes::new(unsafe { *weights }, network), shelves)))
}

/// # Safety
/// `brain` must come from `create`, and can't be used again.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn destroy(brain: *mut Brain) {
    drop(unsafe { Box::from_raw(brain) });
}

#[unsafe(no_mangle)]
pub extern "C" fn forget(brain: &mut Brain) {
    brain.forget();
}

/// Sets up a game from a FEN and the moves since. Returns false if they make no sense.
///
/// # Safety
/// The pointers must be good for the lengths given.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn set_up(
    brain: &mut Brain,
    fen: *const u8,
    fen_length: usize,
    moves: *const u16,
    move_count: usize,
) -> bool {
    let (fen, moves) = unsafe { (from_raw_parts(fen, fen_length), from_raw_parts(moves, move_count)) };
    std::str::from_utf8(fen).is_ok_and(|fen| brain.set_up(fen, moves))
}

/// Writes the move to `answer`. Returns false if there are no moves.
#[unsafe(no_mangle)]
pub extern "C" fn think(
    brain: &mut Brain,
    answer: &mut Answer,
    think_ms: f64,
    positions: u32,
    flexible: bool,
    luck: u32,
) -> bool {
    let found = brain.think(&Limits { think_ms, positions, flexible, luck });
    if let Some(found) = found {
        *answer = found;
    }
    found.is_some()
}

/// The score for the side to move.
#[unsafe(no_mangle)]
pub extern "C" fn look(brain: &mut Brain) -> i32 {
    brain.look().0
}

/// Whether the simple rules know best about this board. See eyes.rs.
#[unsafe(no_mangle)]
pub extern "C" fn is_settled(brain: &mut Brain) -> bool {
    brain.look().1
}
