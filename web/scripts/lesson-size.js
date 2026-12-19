// One lesson: 64 bytes of board (a8 first), whose turn it is (0 White, 1 Black), a spare
// byte, then two 16-bit numbers from the side to move: Stockfish's score, and what
// Delta's simple rules say. train_eyes.py must agree with this.
export const LESSON_BYTES = 70
