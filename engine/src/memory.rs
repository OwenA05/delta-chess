//! What Delta has already worked out: each position, how deep it looked, and what it found.

use crate::board::Move;

/// What a remembered score means: the real value, or only a limit on it.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Nothing,
    Exact,
    AtLeast,
    AtMost,
}

/// 16 bytes, so that a shelf of 4 is exactly what a processor fetches at once.
#[derive(Clone, Copy)]
pub struct Found {
    check: u32, // part of the position's key, to tell positions in the same place apart
    pub score: i32,
    pub step: Move,
    pub calm: i16, // what the eyes said, or UNSEEN
    pub depth: i8,
    pub kind: Kind,
    age: u8,
    pub main: bool, // it was once on a line worth studying properly
}

pub const UNSEEN: i16 = i16::MIN;

const PLACES: usize = 4; // positions that share each shelf
const NOTHING: Found = Found { check: 0, score: 0, step: Move::NONE, depth: 0, kind: Kind::Nothing, age: 0, main: false, calm: UNSEEN };

#[derive(Clone, Copy)]
#[repr(align(64))]
struct Shelf([Found; PLACES]);

pub struct Memory {
    shelves: Vec<Shelf>, // always a power of two
    age: u8,
}

impl Memory {
    pub fn new(shelves: usize) -> Memory {
        Memory { shelves: vec![Shelf([NOTHING; PLACES]); shelves.next_power_of_two()], age: 0 }
    }

    pub fn forget(&mut self) {
        self.shelves.fill(Shelf([NOTHING; PLACES]));
        self.age = 0;
    }

    /// Call this for each new move in the game, so old memories are replaced first.
    pub fn grow_older(&mut self) {
        self.age = self.age.wrapping_add(1);
    }

    fn shelf(&self, key: u64) -> usize {
        key as usize & (self.shelves.len() - 1)
    }

    /// Memory is slow to reach, so ask for a position as soon as we know we'll need it.
    pub fn fetch(&self, key: u64) {
        #[cfg(target_arch = "x86_64")]
        unsafe {
            use core::arch::x86_64::*;
            _mm_prefetch::<_MM_HINT_T0>(self.shelves.as_ptr().add(self.shelf(key)).cast());
        }
        #[cfg(not(target_arch = "x86_64"))]
        let _ = key;
    }

    pub fn get(&self, key: u64) -> Option<Found> {
        let check = (key >> 32) as u32;
        self.shelves[self.shelf(key)].0.iter().find(|found| found.check == check && found.kind != Kind::Nothing).copied()
    }

    pub fn set(&mut self, key: u64, mut step: Move, score: i32, depth: i32, kind: Kind, calm: i16, main: bool) {
        let check = (key >> 32) as u32;
        let (shelf, age) = (self.shelf(key), self.age);
        // Replace what we knew about this position, or else the least useful memory.
        let usefulness = |found: &Found| {
            if found.kind == Kind::Nothing || found.check == check {
                return i32::MIN;
            }
            found.depth as i32 - 4 * age.wrapping_sub(found.age) as i32
        };
        let place = self.shelves[shelf].0.iter_mut().min_by_key(|found| usefulness(found)).unwrap();
        if place.check == check && place.kind != Kind::Nothing {
            if step == Move::NONE {
                step = place.step;
            }
            // Don't swap a deep look for a shallow one.
            if kind != Kind::Exact && place.age == age && depth + 4 < place.depth as i32 {
                return;
            }
        }
        *place = Found { check, score, step, depth: depth as i8, kind, age, main, calm };
    }
}

const _: () = assert!(std::mem::size_of::<Shelf>() == 64);
