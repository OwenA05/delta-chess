// The same position can come up on different moves, so leave out the move counters.
export const positionKey = (fen) => fen.split(' ').slice(0, 4).join(' ')
