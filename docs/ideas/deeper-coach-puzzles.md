# Deeper Coach puzzles

## Problem Statement
How might we turn each Coach puzzle into a short lesson, where the player plays the
idea through to its payoff and then sees, in one plain sentence, why it worked?

## Recommended Direction
Extend the existing puzzles instead of adding a new mode. Each puzzle plays the saved
Stockfish line until the position is quiet (no captures or checks left), capped at five
of the player's moves. The opponent's replies are played automatically. Any player move
that keeps the win is accepted: the in-browser Stockfish checks it, and the line
continues from that move.

A hint button reveals one step per press, across the whole line: the piece to move, then
an arrow to its square, then (after the reply) the next piece, and so on. Using a hint
counts the puzzle as missed, the same as Show answer does today.

At the end the player answers one tap, "What did it win?" (a pawn, a piece, the queen,
mate), then sees one sentence built from the tactic type and the material count of the
line, plus a replay that can step through both the best line and the line after the
move they actually played.

"Why was my move bad?" puzzles (playing the opponent's refutation of the player's own
move) are the next step, built on the same puzzle screen.

## Key Assumptions to Validate
- [x] Most lines go quiet within 5 player moves. Checked on 55 real puzzles: 53 go quiet
      inside the saved 12 half-moves. But stopping at the first quiet moment left 33 of 55 at
      one move, because a quiet move often comes before the tactic. The puzzle now plays on
      until it has won the most material it can within five moves, then stops at the next
      quiet moment: 21 of 59 are one move, mostly pieces that can be taken at once.
- [ ] "Still winning" can be judged fairly by a win-chance threshold. Test: try several
      thresholds on 30 puzzles by hand.
- [ ] Template sentences are correct at least 95% of the time. Test: read 30 by hand
      against the line.
- [x] Checking a move in the browser takes under a second: 0.1 to 0.7 s at depth 16 on the
      development machine.

## MVP Scope
In: multi-move lines until quiet (cap 5), accepting alternative winning moves, the
step-by-step hint, "What did it win?", the one-sentence explanation, and a replay with
the best line next to the game line.
Grading change: save longer lines for puzzle checks, and bump REPORT_VERSION so existing
games are checked again.
Out: "Why was my move bad?" puzzles (next), playing on against Delta.

## Second Version: "Why was it bad?"
Built on the same screen. The player's mistake is played on the board, then the player takes
the other side and punishes it. A mistake becomes one of these when it let the other side win
material or give mate, exactly one reply does it, and a deeper search (depth 20) agrees. What
the mistake itself captured is counted, so a bad trade shows its real cost. At the end the
player can compare their move with the better one.
The full deep search over every game wasn't needed: the saved depth-16 lines already show which
positions qualify, so only those are searched again. REPORT_VERSION is 4.

## Not Doing (and Why)
- Playing on against Delta after the puzzle: keeps puzzles short; revisit later.
- Notes on every move of the line: too much to read; one sentence plus a replay instead.
- Only accepting Stockfish's exact move: marks equal moves wrong, which feels unfair.
- "Why was my move bad?" in the first version: it came second, see above.

## Open Questions
- Does a puzzle with a hint come back later like a missed one, or sooner? (For now a hint
  counts as a miss.)

Settled while building: the explanation describes the line actually played, including an
accepted alternative; a check is never quiet, so a forced check keeps the puzzle going.
