// A Delta that thinks in the background, so the page doesn't freeze. Keep the same one for
// a whole game, because it remembers what it has already worked out.
export function createThinker() {
  const worker = new Worker(new URL('./delta-worker.js', import.meta.url), { type: 'module' })
  let questions = 0
  return {
    // `moves` is the game so far, and `start` is the FEN it began from, if not the usual one.
    // `opponent` is the name of an older Delta, or nothing for the current one.
    // With a `level` from strength.js, Delta plays below its best and ignores `thinkMs`.
    // Resolves to Delta's move and what it thought. See thoughts.js.
    choose: (moves, { thinkMs, weights, start, opponent, level }) =>
      new Promise((resolve, reject) => {
        const id = questions++
        worker.onmessage = ({ data }) => data.id === id && resolve(data.move)
        worker.onerror = () => reject(new Error('Delta hit a problem while thinking.'))
        worker.postMessage({ id, start, moves, thinkMs, weights, opponent, level })
      }),
    // Uses the opponent's turn to get a head start. The next `choose` ends it.
    thinkAhead: (moves, { weights }) => worker.postMessage({ moves, weights }),
    stop: () => worker.terminate(),
  }
}
