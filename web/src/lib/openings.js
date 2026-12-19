// The "Opening starts" mode. Games begin from a popular opening that leaves one side a bit
// ahead, which gives each player something to fight for. Every opening is played twice with
// the colors swapped, so neither player gets more of the good sides.
//
// openings.json is sorted from most to least played. For each opening, `score` is
// Stockfish's verdict from White's side, in hundredths of a pawn.
import OPENINGS from './openings.json' with { type: 'json' }

export { OPENINGS } // all of them, for exams

// Every Stockfish level gets the same ones, so the levels can be compared.
export const STOCKFISH_OPENINGS = OPENINGS.slice(0, 100)
