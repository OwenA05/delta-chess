import { LEVELS, levelName } from '../lib/levels.js'
import { deltaOutcome } from '../lib/record.js'
import Icon from './Icon.jsx'
import ResultBar, { ResultKey } from './ResultBar.jsx'

export const tally = (games) => {
  const count = { win: 0, draw: 0, loss: 0 }
  games.forEach((record) => count[deltaOutcome(record)]++)
  return { won: count.win, draw: count.draw, lost: count.loss }
}

// How many of Delta's moves it already knew, from games it had learned from.
function memory(games) {
  const graded = games.filter((record) => record.grades)
  const moves = graded.reduce((sum, record) => sum + record.grades.deltaMoves, 0)
  const remembered = graded.reduce((sum, record) => sum + record.remembered, 0)
  return moves ? `${Math.round((100 * remembered) / moves)}% from memory` : null
}

// How Delta does against each strength of Stockfish. `games` are its training games.
export default function Notebook({ games }) {
  const rows = LEVELS.flatMap((level) =>
    [false, true].map((openings) => ({
      level,
      openings,
      list: games.filter((record) => record.stockfishElo === level && Boolean(record.opening) === openings),
    })),
  ).filter(({ list }) => list.length)

  return (
    <section className="bars results notebook">
      <div className="chart-head">
        <h2><Icon name="lessons" size={24} /> Notebook</h2>
        {rows.length > 0 && <ResultKey />}
      </div>
      {!rows.length && <p className="line">No games yet</p>}
      <ul>
        {rows.map(({ level, openings, list }) => {
          const counts = tally(list)
          const name = levelName(level)
          return (
            <li key={`${level} ${openings}`}>
              <span>
                <Icon name="fish" size={22} />
                <b><span className="unseen">Stockfish </span>{name[0].toUpperCase() + name.slice(1)}{openings && ' openings'}</b>
                <small>{list.length.toLocaleString()} {list.length === 1 ? 'game' : 'games'}</small>
              </span>
              <ResultBar counts={counts} note={memory(list)} />
              <strong>{Math.round((100 * (counts.won + counts.draw / 2)) / list.length)}%</strong>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
