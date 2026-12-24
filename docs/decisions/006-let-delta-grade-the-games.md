# ADR-006: Let Delta grade the games on the website

## Status
Accepted

## Date
2026-12-24

## Context
Review, Coach, the saved games and the hint arrow used Stockfish 19 lite, so the website shipped two chess engines. Delta is now far stronger than the people whose games it grades.

Both were compared with desktop Stockfish 19, searching 6 million positions a move, on 812 positions from 10 games. Nine were training games between Delta and Stockfish at 1700, 2100 and 2400 Elo, and one was Carlsen against Ding.

| | Stockfish lite | Delta |
| --- | --- | --- |
| Same grade | 66.1% | 62.6% |
| Same best move | 71.6% | 67.0% |
| Average error in the chance of winning | 2.37 points | 2.29 points |
| Mistakes and blunders found, of 80 | 55 | 58 |
| Moves wrongly called a mistake or blunder | 7 | 13 |
| Average error in a game's accuracy | 1.03 points | 1.15 points |
| Average time per position | 597 ms | 888 ms |
| Longest time for one position | 10.0 s | 1.7 s |

## Decision
Delta grades everything on the website. Stockfish becomes a development dependency, used only by the training and testing scripts.

Games graded by Delta never go into the notebook Delta learns from. Only training games, which Stockfish grades, do that, so Delta never learns from its own opinions.

## Alternatives Considered

### Keep Stockfish lite
- Pros: slightly more accurate, with fewer false alarms
- Cons: a second engine to ship, under a different license, that starts its own workers
- Rejected: the difference is small, and the site can now run on Delta alone

### Offer both, with a switch
- Pros: a second opinion
- Cons: ships everything twice, and gives people a choice most of them don't need
- Rejected: this is how Review worked before

## Consequences
- A build contains no Stockfish files.
- Delta calls a few more good moves mistakes than Stockfish did.
- Delta grades its own games too, and may miss mistakes it doesn't understand.
- Games graded before this change keep their Stockfish grades.
- The sample is small, and most of it is games between engines. Compare the two again before relying on small differences.
