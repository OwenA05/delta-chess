# ADR-004: Include a selection of Lichess puzzles in the repository

## Status
Accepted

## Date
2026-12-22

## Context
The Puzzles tab needs rated puzzles that don't run out or feel repetitive. Lichess publishes about 6.2 million (public domain, CC0), with a rating, tags and popularity for each. The download is about 300 MB. The site should work straight after `npm install`, and load nothing from the internet on its own (see ADR-003).

## Decision
Commit a selection in `web/public/puzzles`, made by `npm run puzzles`: up to 8,000 puzzles for every hundred points of rating, in one file each, loaded only when needed.

- Only well-liked puzzles that many people have played, so their ratings can be trusted.
- At most one from each game, and one for each repeated opening trick.
- Each has one kind, such as a fork or a pin, and the kinds are kept as even as the source allows. The site uses this to wait five puzzles before showing the same kind again.

Lichess's ratings are used as they are. Puzzle ratings usually run a little higher than game ratings, and a close match is good enough.

## Alternatives Considered

### Fetch puzzles from Lichess while playing
- Pros: all of them, and nothing to store
- Cons: needs the internet, tells another site what you play, and depends on its limits
- Rejected: it breaks ADR-003

### Have everyone download the full set
- Pros: millions of puzzles
- Cons: 300 MB and a build step before the first puzzle
- Rejected: far more than anyone will play. `PER_BAND` in the script can be raised for a bigger set

### Make puzzles from Delta's own games
- Pros: no outside data
- Cons: no human ratings, little variety, and hours of Stockfish time
- Rejected: the difficulty couldn't be matched to a player

## Consequences
- Anyone who solves everything near their rating gets puzzles from further away, never a repeat.
- The files are compressed with gzip, and the browser unpacks them. That makes each download 56% smaller on every web host. Git already compressed them, so this doesn't make the repository smaller. (Added 2026-12-24.)
- The files add to the size of the repository, and again each time they are regenerated, so do that rarely.
