# ADR-003: Keep personal data on your own computer and out of git

## Status
Accepted

## Date
2026-12-21 (recorded; the practice is older)

## Context
The website saves games against Delta, Coach grades and puzzle progress, training data, and the record of contests between Deltas. The website also downloads a player's own games from Lichess or Chess.com. This is personal data, and the repository is public.

## Decision
Save it only in folders on your own computer, all ignored by git: `games/`, `coach/`, `puzzles/`, `lessons/`, `clues.jsonl` and `game.pgn`. The site's own server is the Vite dev server running on your computer, which reads and writes these folders through `/api/...` routes. Lichess and Chess.com are called straight from the browser, only to download a player's games, and nothing is sent anywhere else. Fonts are bundled, so the site loads nothing from the internet until you ask it to.

The name you enter on the Home page is kept in the browser. From then on, the site asks Lichess or Chess.com for that player's newest games each time it opens, until you press Change. (Added 2026-12-22. Before that, games were only downloaded on request.)

The server also writes a `.gitignore` containing `*` in `coach/` and `puzzles/`, so those folders stay ignored even if the main `.gitignore` changes.

This is about the website running on your own computer. A built copy on a static host has no server, so it saves in the visitor's browser instead: see [ADR-005](005-make-the-built-website-work-anywhere.md). (Added 2026-12-24.)

## Alternatives Considered

### Save in the browser (localStorage or IndexedDB)
- Pros: no server routes needed
- Cons: the data is lost when browser data is cleared, and command-line scripts like `npm run match` and `npm run exam` can't read it
- Rejected: training and exams run from the command line, so they need the same files

### A hosted backend
- Pros: works across devices
- Cons: personal games on someone else's server, accounts, and hosting costs
- Rejected: the project is meant to run entirely on your own computer

## Consequences
- Cloning the project gives no one else's games or Coach data.
- The evolved champion, `champion.json`, is not personal and stays committed, so everyone starts with the same Delta.
- There's no sync between computers. Copy the folders to move your data.
- New kinds of personal data need a new ignored folder, added to `.gitignore` in the same change.
