# Delta Chess

A chess engine built from scratch, and a website to play it, train it and watch it improve. Delta began by playing random moves. Seven versions later it outscores Stockfish's 3190 Elo setting (with extra thinking time, see [the fine print](#the-fine-print)) and now and then beats Stockfish at full strength.

![Delta, playing Black, checkmates full-strength Stockfish in 68 moves](docs/images/beats-stockfish.gif)

*Delta 5 Hawk (Black, at the bottom) checkmates full-strength Stockfish 19. Its queen takes both of White's rooks on the way. [Download the game](docs/delta-beats-stockfish.pgn).*

## Highlights

- **It beats strong opponents.** The newest version, Falcon, scored 85% against Stockfish at 3000 Elo and 71% at 3190. At full strength it won 10 games out of 200 and drew 85.
- **The engine is written from scratch.** The rules of chess, the search and the evaluation are about 2,200 lines of Rust with no dependencies. They compile to an 87 KB WebAssembly file that runs in the browser.
- **It has its own neural network**, trained in PyTorch on 47.5 million positions from games Delta played against itself.
- **Nothing gets in without proof.** A new network or search has to beat the current one by more than luck would explain.
- **It's all playable.** Every major version is kept, from the random mover to Falcon, so you can play them or have them play each other.

## Results

### Against Stockfish

![Scores of the last three versions against four Stockfish levels](docs/images/stockfish-results.png)

| Falcon against | Won | Drawn | Lost | Score |
| --- | --- | --- | --- | --- |
| Stockfish, 2800 Elo | 178 | 13 | 9 | 92.3% |
| Stockfish, 3000 Elo | 149 | 42 | 9 | 85.0% |
| Stockfish, 3190 Elo | 100 | 84 | 16 | 71.0% |
| Stockfish, full strength | 10 | 85 | 105 | 26.3% |

### Against its older selves

![Falcon's score against each older version of Delta](docs/images/family.png)

| Version | What was new | Training positions |
| --- | --- | --- |
| 1 Dice | Plays random moves | – |
| 2 Peek | Judges the board with simple rules, but doesn't look ahead | – |
| 3 Tortoise | Looks ahead, and has its first neural network. Written in JavaScript | 1.9 million |
| 4 Rocket | The engine rewritten in Rust, about 20 times faster | 9.5 million |
| 5 Hawk | A sharper search | 19 million |
| 6 Owl | A network twice as wide, with separate outputs for each stage of the game | 47.5 million |
| 7 Falcon | A search with seven new ideas and 19 tuned numbers | 47.5 million (same network as Owl) |

### The fine print

- In the Stockfish games, Delta had 0.3 seconds a move and Stockfish had 0.1. Stockfish was its single-threaded "lite" browser build. The scores show progress between versions, but they aren't an Elo rating for Delta.
- The 2800, 3000 and 3190 levels are Stockfish's own `UCI_Elo` setting, which weakens it on purpose.
- With 200 games, each score could be off by 3 to 5 points either way.

## The website

![The Home page, with links to every page](docs/images/home.png)

Enter your Lichess or Chess.com username on the Home page, and the rest of the site uses it: your newest games are ready in Review and added to Coach, and your name is on the board. No password is needed. Click the delta logo on any page to come back to Home.

Your games stay on your computer. Games against Delta are in `games/`, and everything from the Coach tab is in `coach/`. Git ignores both.

| Play | Review |
| --- | --- |
| ![Playing against Falcon, with Stockfish's best move shown as a green arrow](docs/images/play.png) | ![Reviewing Magnus Carlsen's win over Ding Liren: his queen sacrifice is graded brilliant, and each player's clock shows the time left](docs/images/review.png) |
| Pick any version from its card, and how strong it plays. You can see what Delta thinks and how far ahead it looked. An arrow can show you Stockfish's best move. | Stockfish or Delta rates every move and shows the best one. Move a piece to try a different path: both grade it as you play and show the best reply. |

| Coach | Puzzles |
| --- | --- |
| ![The Coach tab grading 50 of Stockfish 2100's games against Delta: a graph of the accuracy in every game, and bars counting each kind of mistake](docs/images/coach.png) | ![A solved puzzle, with a card showing the points won, the new rating and a streak of five](docs/images/puzzles.png) |
| Your accuracy in every game, and the mistakes you make most. | Endless puzzles that get harder as your rating goes up. |

![The Delta tab: how much Delta has learned, its results against seven Stockfish levels, its training games, and each evaluation weight next to its original value](docs/images/delta.png)

**Delta** shows what the engine has learned: how it does against each strength of Stockfish, how its evaluation weights have changed, and its training games. You train it [from the terminal](#train-delta-from-the-terminal).

**Coach** learns from your own games. It loads your 50 newest games from Lichess or Chess.com, plus any you add yourself or open from a PGN file, and Stockfish grades them. A graph shows your accuracy in every game, your mistakes are sorted by tactic and by part of the game, and your biggest weaknesses are shown with examples. Mistakes with one clear answer become puzzles. You play each one out until the win is clear, with hints if you need them, then see what it won and why, next to what happened in your game. In the other kind, "Why was it bad?", you play your opponent and punish the move you made. The ones you miss come back later.

**Puzzles** never run out: there are 185,083 of them, chosen from [Lichess](https://database.lichess.org)'s public domain set. Your rating starts at 1000, and puzzles are picked close to it, so they get harder as you climb. A win is worth 10 points, growing to 50 at ten in a row. A loss costs 10, growing to 25 at five in a row. Using half the hints or fewer still earns 5. No puzzle comes back, and the same kind, such as a fork or a pin, waits at least five puzzles.

Review and Coach also know 3,865 named openings. They name the opening, mark book moves, and show who left the book and where. A book move that Stockfish calls a mistake still gets a warning.

In **Settings** you choose how it looks: the site's primary and secondary color, one of eight boards with an optional marble, wood or stone texture, and one of eight piece styles.

![Four different looks: blue marble, brown wood, green stone and purple marble, each with its own pieces](docs/images/looks.png)

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
cd web
npm install
npm run dev
```

Then open <http://localhost:5173>. The trained network and the compiled engine are included, so you don't need Rust, Python or a GPU to play. Your games are saved in a `games` folder on your computer, and your puzzle rating in `puzzles`.

### Train Delta from the terminal

Run these in `web`. The website doesn't have to be running. Ctrl+C stops them and keeps what's finished.

| To do this | Run |
| --- | --- |
| Play 100 training games against Stockfish 2400 and learn from them | `npm run train -- 100 2400` |
| The same at full strength, starting from popular openings | `npm run train -- 100 full openings` |
| Evolve the evaluation weights for 20 rounds | `npm run evolve -- 20` |

In training games, every graded position goes into a notebook, so Delta doesn't repeat its mistakes. When evolving, ten variants of Delta play a tournament, and the best one becomes champion only if it wins a 200-game title match convincingly. If the website is open, reload it afterwards to see the results. To give Delta a better network, make training positions, train on them and run the exam, as below.

### Change the engine or train a network

| To do this | Run | You also need |
| --- | --- | --- |
| Rebuild the engine | `npm run brain` in `web` | [Rust](https://rustup.rs) 1.90.0 exactly ([why](docs/decisions/001-commit-the-built-engine-and-network.md)), and `rustup target add wasm32-unknown-unknown` |
| Test the engine | `cargo test --release` in `engine` | Rust |
| Make training positions | `npm run lessons` in `web` | [Stockfish](https://stockfishchess.org) on your `PATH` |
| Train a network | `uv run train_eyes.py --hidden 512` | [uv](https://docs.astral.sh/uv/), and ideally an NVIDIA GPU |
| Test the new network, and install it if it wins | `npm run exam` in `web` | |
| Update the list of openings | `npm run book` in `web` | |
| Update the endless puzzles | `npm run puzzles` in `web` (downloads about 300 MB) | [zstd](https://facebook.github.io/zstd/) |
| Play an older version | `npm run match -- rust-1 100` in `web` | |
| Check the website's main file is under 200 KB gzipped | `npm run build`, then `npm run check-size`, in `web` | |
| Check Delta still loads and plays a legal move | `npm run check-delta` in `web` | |

On every push to main, [CI](.github/workflows/ci.yml) runs the engine tests, the last two checks, and checks that `delta.wasm` was rebuilt from the current Rust code.

## How it works

**Seeing.** Nineteen hand-written rules give a first score: what pieces are worth, king safety, passed pawns and so on. A neural network then corrects it. The network sees the board from both sides (768 inputs to 512 neurons for each side) and has eight sets of outputs, chosen by how many pieces are left. Only what changed is updated after a move, as in Stockfish's NNUE, and the sums use SIMD.

**Looking ahead.** Delta uses alpha-beta search with iterative deepening. It remembers positions in a transposition table and spends less time on moves that look bad, using late move reductions, null-move pruning, futility pruning and static exchange evaluation. It also learns during the game which quiet moves and captures tend to work, and where its own evaluation tends to be wrong.

**Learning.** Delta plays quick, slightly clumsy games against itself, and Stockfish scores the positions. The network learns to predict those scores. On positions it has never seen, its guess of the winning chances is typically off by about 7 points out of 100 (root mean square error). The hand-written rules alone are off by about 13.5.

Two other things teach it. Stockfish grades Delta's finished games, and the good moves go into a notebook that Delta checks before it starts thinking. The numbers in the hand-written rules were evolved: slightly different Deltas play a tournament, and the best one has to beat the champion to replace it.

**Proving it.** Chess results are noisy, so changes are measured over hundreds or thousands of games, with each opening played from both sides. For Falcon:

1. Nineteen search ideas each played up to 6,000 quick games against the old search. Seven were kept.
2. Together, those seven gained about 50 Elo.
3. Tuning 19 of the search's numbers over 30,000 games added about 20 more.
4. In the final 400-game match, at 0.3 seconds a move, Falcon beat Owl 59% to 41%.

**Openings.** Training games and exams can start from a library of 200 popular openings. They were counted in 1,048,280 [Lichess](https://database.lichess.org) games and checked by Stockfish, so that one side is always half a pawn to a pawn ahead.

## What I learned

**What helped**

- **More training data, up to a point.** Going from 10 to 20 million positions scored about 64% against the old network. Going to 30 and then 40 million won clearly again, by less each time.
- **A bigger network, once there was enough data for it.** Doubling its width to 512 made no clear difference with 30 million positions, but scored 59% with 50 million.
- **Separate outputs for each stage of the game.** Together with a squared activation, they scored 58% against the same size of network without them.
- **A more selective search.** It gave the latest jump in strength without any new training.

**What didn't**

- **Even more data.** Going from 50 to 65 million positions scored 51.8%, which is too close to call, so that network wasn't used.
- **More evolving.** Another 20 rounds didn't produce a new champion.
- **Most search ideas.** Twelve of the 19 showed no clear gain, including some that are common in strong engines.
- **Unbalanced openings.** Starting games with one side slightly ahead was meant to reduce draws. In 1,600 games against Stockfish, half of them from those openings, draws only went from 28% to 26%, which could be luck.

## What's where

```
engine/          the engine, in Rust
  src/board.rs        the rules of chess
  src/eyes.rs         judges a position
  src/imagination.rs  looks ahead
  src/memory.rs       remembers positions
web/             the website, in React
  src/lib/            playing, training, evolving and grading
  scripts/            making training data, exams and matches
  scripts/opponents/  the older versions of Delta
train_eyes.py    trains the neural network, in PyTorch
champion.json    the evolved numbers for the hand-written rules
gamesounds/      the sounds
docs/decisions/  why some things are the way they are
.github/         the CI checks
```

## Credits

- [Stockfish](https://stockfishchess.org) (GPL-3.0) grades the games and is the sparring partner. It's installed from npm and isn't part of this repository.
- [chess.js](https://github.com/jhlywa/chess.js) and [react-chessboard](https://github.com/Clariity/react-chessboard) run the board on the website.
- Opening names and the games they were counted in come from [Lichess](https://lichess.org), under CC0. The opening book is made from its [chess-openings](https://github.com/lichess-org/chess-openings) list, also CC0.
- The wooden sounds are [by taure on Freesound](https://freesound.org/people/taure/sounds/569788/), under CC0.

## License

[MIT](LICENSE). Stockfish, which the website installs separately, has its own license (GPL-3.0). Six of the piece styles are by other artists, under their own licenses: see the [credits](web/public/looks/CREDITS.md).
