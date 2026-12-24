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

/// Makes a Delta. `network` is a file made by lab/trainer, and may be empty for none.
/// Gives back nothing if the file is broken.
///
/// # Safety
/// `weights` must point to all 19 weights, and `network` to `bytes` bytes
/// that stay the same as long as this Delta is around. They can be shared.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn create(weights: *const Weights, network: *const u8, bytes: usize, shelves: usize) -> *mut Brain {
    let file: &'static [u8] = unsafe { from_raw_parts(network, bytes) };
    let network = Network::read(file);
    if bytes > 0 && network.is_none() {
        return std::ptr::null_mut();
    }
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

/// Writes the move to `answer`. Returns false if there are no moves. With `go_on`, it goes on
/// from where the last look at this board stopped.
#[unsafe(no_mangle)]
pub extern "C" fn think(
    brain: &mut Brain,
    answer: &mut Answer,
    think_ms: f64,
    positions: u32,
    flexible: bool,
    luck: u32,
    go_on: bool,
) -> bool {
    let found = brain.think(&Limits { think_ms, positions, flexible, luck, go_on });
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
