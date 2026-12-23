//! Opens a network for the programs that run outside the browser.

use delta::eyes::{Eyes, Network, Weights};
use std::os::fd::AsRawFd;

// Only used to chase a lone king to the edge, see eyes.rs.
const WEIGHTS: Weights = Weights {
    knight: 320, bishop: 330, rook: 500, queen: 900, pawn_march: 4, center_pawn: 6, knight_center: 15,
    bishop_center: 8, queen_center: 2, rook_seventh: 20, rook_center: 2, king_corner: 30, king_stray: 15,
    king_center: 10, bishop_pair: 0, passed_pawn: 0, doubled_pawn: 0, open_rook: 0, king_shield: 0,
};

unsafe extern "C" {
    fn mmap(at: *mut u8, bytes: usize, protection: i32, flags: i32, file: i32, offset: i64) -> *mut u8;
}

/// Many games are played at once, so let them all share the same copy in memory.
pub fn load(path: &str) -> Eyes {
    let file = std::fs::File::open(path).unwrap_or_else(|error| panic!("{path}: {error}"));
    let bytes = file.metadata().unwrap().len() as usize;
    const READ: i32 = 1;
    const SHARED: i32 = 1;
    let at = unsafe { mmap(std::ptr::null_mut(), bytes, READ, SHARED, file.as_raw_fd(), 0) };
    assert!(at as isize != -1, "{path} could not be opened");
    let network = Network::read(unsafe { std::slice::from_raw_parts(at, bytes) });
    Eyes::new(WEIGHTS, Some(network.unwrap_or_else(|| panic!("{path} has the wrong size"))))
}
