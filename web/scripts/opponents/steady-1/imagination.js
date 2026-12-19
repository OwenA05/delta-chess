// Delta's imagination: play out "I go here, you go there..." and pick the move
// that works out best even when the opponent finds their best replies.
//
// It doesn't study every move equally. Moves that look promising get a deep look, and
// the rest get a quick glance. If a glance turns up something good, that move gets a
// proper look after all. That's how it sees further in the same time.
//
// This uses chess.js's internal functions (the ones starting with _), because
// they're hundreds of times faster than the public ones. That's why package.json
// pins chess.js to one exact version.

// Rough piece values, only used to guess which moves to look at first.
const VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }

// How many moves less to look ahead at an unpromising move, by how far ahead Delta is
// still planning to look and how far down the list the move is.
const GLANCE = Array.from({ length: 64 }, (_, depth) =>
  Array.from({ length: 64 }, (_, place) => (depth && place ? Math.floor(0.75 + (Math.log(depth) * Math.log(place)) / 2.25) : 0)),
)
const ALWAYS_STUDY = 3 // the first few moves on the list always get a proper look
const SWING = 120 // how much one quiet move could plausibly change the score
const TRADE_SWING = 200 // the same for a capture, on top of the piece it wins

const CHECKMATE = 100_000
const ALMOST_MATE = CHECKMATE - 1000 // scores above this mean a forced checkmate
const MAX_DEPTH = 30
const MAX_REMEMBERED = 300_000 // in each half of the memory

// How much of its usual time Delta spends on a move. If the same move has looked best
// for a while, it's an easy choice. If Delta keeps changing its mind, or things just got
// worse, it's a hard one.
const LONGEST = 2.5
const easiness = (steady) => (steady >= 6 ? 0.4 : steady >= 4 ? 0.6 : steady >= 2 ? 0.85 : 1.3)
const WORSE = 30 // a drop in the score that's worth extra time
const EXTRA = 1.5
// Each look ahead takes longer than the last, so don't start one there's no time for.
const WORTH_STARTING = 0.6

// In the opening, add up to this much luck to each move so games aren't all the same.
const OPENING_MOVES = 6
const OPENING_LUCK = 12

// What a remembered score means: the real value, or only a limit on it.
const EXACT = 0
const AT_LEAST = 1
const AT_MOST = 2

// Marks positions where a side skipped its turn, so they're remembered separately.
const SKIPPED = 0x5bd1e995a3c59ac3n

class OutOfTime extends Error {}

const sameMove = (a, b) => a && b && a.from === b.from && a.to === b.to && a.promotion === b.promotion

// What Delta has already worked out: each position, how deep it looked and what it
// found. When `recent` is full it becomes `older`, and the last `older` is forgotten.
export function createMemory() {
  let recent = new Map()
  let older = new Map()
  return {
    get: (hash) => recent.get(hash) ?? older.get(hash),
    set: (hash, found) => {
      if (recent.size >= MAX_REMEMBERED) {
        older = recent
        recent = new Map()
      }
      recent.set(hash, found)
    },
  }
}

// `evaluate` is a set of eyes from eyes.js. Stops after `thinkMs`, or after looking at
// `maxPositions`, which is fairer when two Deltas are being compared. `lucky` adds
// the opening luck. Pass the same `memory` each time to carry on from earlier thinking,
// but only with the same eyes. With `flexible`, easy moves take less than `thinkMs` and
// hard ones more. Returns { from, to, promotion, depth, score, positions }.
export function think(chess, { evaluate, thinkMs = Infinity, maxPositions = Infinity, lucky = true, memory = createMemory(), flexible = false }) {
  const began = performance.now()
  const deadline = began + thinkMs * (flexible ? LONGEST : 1)
  const goodQuietMoves = new Int32Array(128 * 128) // quiet moves that worked well before
  const killers = [] // for each distance from now, the last two quiet moves that worked there
  const path = [] // positions on the way to the one being imagined
  const skips = [] // the skipped turns among them
  let positions = 0

  const play = (move) => {
    const us = chess._turn
    path.push(chess._hash)
    chess._makeMove(move)
    if (!chess._isKingAttacked(us)) return true
    takeBack() // that move left our own king in danger, so it isn't allowed
    return false
  }
  // Pass, which isn't a real chess move. (chess.js has a version of this, but taking
  // it back spoils the position's _hash.)
  const skipTurn = () => {
    path.push(chess._hash)
    skips.push({ height: path.length, turn: chess._turn, epSquare: chess._epSquare })
    chess._hash ^= SKIPPED
    chess._turn = chess._turn === 'w' ? 'b' : 'w'
    chess._epSquare = -1
  }
  const takeBack = () => {
    if (skips.at(-1)?.height === path.length) {
      const { turn, epSquare } = skips.pop()
      chess._turn = turn
      chess._epSquare = epSquare
      chess._hash = path.pop()
      return
    }
    chess._undoMove()
    path.pop()
  }

  // Skipping a turn is nearly always bad, except with only pawns left.
  const hasPieces = () => {
    for (let i = 0; i < 128; i++) {
      const piece = chess._board[i]
      if (piece && piece.color === chess._turn && piece.type !== 'p' && piece.type !== 'k') return true
    }
    return false
  }

  const checkClock = () => {
    if (++positions > maxPositions) throw new OutOfTime()
    if ((positions & 511) === 0 && performance.now() > deadline) throw new OutOfTime()
  }

  // Looking at promising moves first lets Delta skip far more of the bad ones.
  const inOrder = (moves, remembered, worked) => {
    for (const move of moves) {
      if (sameMove(move, remembered)) move.order = 1e9
      else if (move.captured) move.order = 1e8 + VALUES[move.captured] * 10 - VALUES[move.piece]
      else if (move.promotion) move.order = 1e8 + VALUES[move.promotion]
      else if (worked && (sameMove(move, worked[0]) || sameMove(move, worked[1]))) move.order = 9e7
      else move.order = goodQuietMoves[move.from * 128 + move.to]
    }
    return moves.sort((a, b) => b.order - a.order)
  }

  // Never stop thinking in the middle of a trade: keep following captures until
  // the board is calm, then trust the eyes.
  const finishTrades = (alpha, beta) => {
    checkClock()
    const calm = evaluate(chess)
    if (calm >= beta) return calm
    let best = calm
    alpha = Math.max(alpha, calm)
    const captures = chess._moves({ legal: false }).filter((m) => m.captured || m.promotion === 'q')
    for (const move of inOrder(captures)) {
      // Even winning this piece for free wouldn't be enough, so don't bother.
      const hope = calm + VALUES[move.captured] + TRADE_SWING
      if (!move.promotion && hope <= alpha) {
        best = Math.max(best, hope)
        continue
      }
      if (!play(move)) continue
      const score = -finishTrades(-beta, -alpha)
      takeBack()
      best = Math.max(best, score)
      alpha = Math.max(alpha, score)
      if (alpha >= beta) break // the opponent would never allow this, so stop looking
    }
    return best
  }

  // The best score the side to move can force, looking `depth` moves ahead.
  // `alpha` and `beta` are what each side is already sure of getting elsewhere.
  const imagine = (depth, alpha, beta, ply, maySkip = true) => {
    const hash = chess._hash
    if (chess._halfMoves >= 100 && !chess.isCheckmate()) return 0
    if (path.includes(hash) || chess._getPositionCount(hash) > 0) return 0

    const inCheck = chess._isKingAttacked(chess._turn)
    if (inCheck && ply < MAX_DEPTH) depth++ // checks are dangerous, so look a bit further
    if (depth <= 0) return finishTrades(alpha, beta)
    checkClock()

    const known = memory.get(hash)
    if (known && known.depth >= depth) {
      // Checkmates are remembered by distance from that position, not from now.
      const score =
        known.score > ALMOST_MATE ? known.score - ply : known.score < -ALMOST_MATE ? known.score + ply : known.score
      if (known.kind === EXACT) return score
      if (known.kind === AT_LEAST && score >= beta) return score
      if (known.kind === AT_MOST && score <= alpha) return score
    }

    // A glance only asks "is this better than what we already have?", yes or no.
    const glancing = beta - alpha <= 1
    const calm = inCheck ? 0 : evaluate(chess)
    const noCheckmates = Math.abs(beta) < ALMOST_MATE && Math.abs(alpha) < ALMOST_MATE
    if (glancing && !inCheck && noCheckmates) {
      // So far ahead that a move or two won't change it.
      if (depth <= 3 && calm - SWING * depth >= beta) return calm
      // If we're winning even after skipping our turn, we're winning.
      if (maySkip && depth >= 2 && calm >= beta && hasPieces()) {
        skipTurn()
        const score = -imagine(depth - 3 - Math.floor(depth / 4), -beta, -beta + 1, ply + 1, false)
        takeBack()
        if (score >= beta) return score > ALMOST_MATE ? beta : score
      }
    }
    // So far behind that a quiet move can't save it.
    const hopeless = glancing && !inCheck && noCheckmates && depth <= 2 && calm + SWING * depth <= alpha

    const startAlpha = alpha
    let best = -Infinity
    let bestMove = null
    let place = 0 // how many moves we've looked at so far
    const worked = (killers[ply] ??= [null, null])
    for (const move of inOrder(chess._moves({ legal: false }), known?.move, worked)) {
      if (!play(move)) continue
      place++
      const quiet = !move.captured && !move.promotion
      const unpromising = quiet && !inCheck && place > 1 && !chess._isKingAttacked(chess._turn)
      if (unpromising && hopeless) {
        takeBack()
        best = Math.max(best, calm + SWING * depth)
        continue
      }

      let score
      if (place === 1) score = -imagine(depth - 1, -beta, -alpha, ply + 1)
      else {
        let less = 0
        if (unpromising && depth >= 3 && place > ALWAYS_STUDY) {
          less = GLANCE[Math.min(depth, 63)][Math.min(place, 63)]
          if (!glancing || sameMove(move, worked[0]) || sameMove(move, worked[1])) less--
          less = Math.max(0, Math.min(less, depth - 2))
        }
        score = -imagine(depth - 1 - less, -alpha - 1, -alpha, ply + 1)
        // Better than it looked! Give it a proper look.
        if (less && score > alpha) score = -imagine(depth - 1, -alpha - 1, -alpha, ply + 1)
        if (score > alpha && score < beta) score = -imagine(depth - 1, -beta, -alpha, ply + 1)
      }
      takeBack()
      if (score > best) {
        best = score
        bestMove = move
      }
      alpha = Math.max(alpha, score)
      if (alpha >= beta) {
        if (quiet) {
          goodQuietMoves[move.from * 128 + move.to] += depth * depth
          if (!sameMove(move, worked[0])) killers[ply] = [move, worked[0]]
        }
        break
      }
    }
    if (!bestMove) return inCheck ? ply - CHECKMATE : 0 // checkmate (sooner is worse) or stalemate

    memory.set(hash, {
      depth,
      move: bestMove,
      score: best > ALMOST_MATE ? best + ply : best < -ALMOST_MATE ? best - ply : best,
      kind: best >= beta ? AT_LEAST : best > startAlpha ? EXACT : AT_MOST,
    })
    return best
  }

  const luck = lucky && chess._moveNumber <= OPENING_MOVES ? OPENING_LUCK : 0
  const choices = inOrder(chess._moves()).map((move) => ({ move, luck: Math.random() * luck }))
  if (!choices.length) throw new Error('There are no moves to choose from.')
  let answer = { ...choices[0].move, depth: 0, score: 0 }

  let steady = 0 // how many looks in a row have liked the same move
  let lastScore = -Infinity

  // Look one move ahead, then two, then three... until time runs out.
  try {
    for (let depth = 1; depth <= MAX_DEPTH && choices.length > 1; depth++) {
      let alpha = -Infinity
      const first = choices[0]
      for (const choice of [...choices]) {
        play(choice.move)
        const limit = choice.luck - alpha // the most the opponent may get
        let score
        if (choice === first) score = choice.luck - imagine(depth - 1, -Infinity, limit, 1)
        else {
          score = choice.luck - imagine(depth - 1, limit - 1, limit, 1)
          if (score > alpha) score = choice.luck - imagine(depth - 1, -Infinity, limit, 1)
        }
        takeBack()
        if (score > alpha) {
          alpha = score
          answer = { ...choice.move, depth, score }
          // Try this one first next time, so running out of time is harmless.
          choices.splice(choices.indexOf(choice), 1)
          choices.unshift(choice)
        }
      }
      if (Math.abs(alpha) > ALMOST_MATE) break // a forced checkmate: nothing more to find

      if (!flexible) continue
      steady = choices[0] === first ? steady + 1 : 0
      const worse = lastScore - alpha > WORSE
      lastScore = alpha
      const planned = thinkMs * easiness(steady) * (worse ? EXTRA : 1)
      if (performance.now() - began > planned * WORTH_STARTING) break
    }
  } catch (error) {
    if (!(error instanceof OutOfTime)) throw error
    while (path.length) takeBack()
  }

  const name = (square) => 'abcdefgh'[square & 7] + (8 - (square >> 4))
  const { from, to, promotion, depth, score } = answer
  return { from: name(from), to: name(to), promotion, depth, score, positions }
}
