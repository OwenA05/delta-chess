import { CURRENT_NAME, OPPONENTS } from '../../scripts/opponents/index.js'
import { FULL_LEVEL, ratingOf } from '../lib/strength.js'
import { THINK_MS } from '../lib/version.js'
import Choices from './Choices.jsx'
import Icon from './Icon.jsx'
import { Piece } from './pieces.jsx'

export const CHAMPION = 'champion'
const PICTURES = { [CHAMPION]: 'phoenix', 'falcon-1': 'falcon', original: 'rookie', simple: 'blindfold', 'stages-1': 'owl', 'sharp-1': 'hawk', 'rust-1': 'rocket', 'steady-1': 'tortoise', 'eyes-1': 'peek', random: 'dice' }
export const pictureOf = (name) => PICTURES[name]
const NAMES = { [CHAMPION]: CURRENT_NAME, ...Object.fromEntries(Object.entries(OPPONENTS).map(([name, { label }]) => [name, label])) }
const TIMES = [100, 300, THINK_MS, 3000, 10_000]
const LEVELS = Array.from({ length: FULL_LEVEL }, (_, i) => i + 1)

// Everything you choose before a game: who to play, how strong, and your color.
export default function NewGame({ opponent, onOpponent, level, onLevel, thinkMs, onThinkMs, onStart }) {
  const champion = opponent === CHAMPION
  const instant = champion ? level < FULL_LEVEL : Boolean(OPPONENTS[opponent].instant) // thinking time makes no difference
  const rating = level === FULL_LEVEL ? 'Full' : ratingOf(level)

  return (
    <section className="review-side set-up">
      <Choices name="opponent" label="Opponent" className="rivals" values={Object.keys(NAMES)} value={opponent} onChange={onOpponent} nameOf={(name) => NAMES[name]}>
        {(name) => <><Icon name={PICTURES[name]} size={44} /> {NAMES[name].split(' ').at(-1)}</>}
      </Choices>

      {champion && (
        <div className="verdict">
          <div className="check"><Icon name="strength" /> Strength <strong className="value">{rating}</strong></div>
          <Choices name="strength" label="Strength" className="levels" values={LEVELS} value={level} onChange={onLevel} nameOf={(each) => (each === FULL_LEVEL ? 'Full strength' : `Rated about ${ratingOf(each)}`)}>
            {(each) => <span className={each <= level ? 'lit' : undefined} style={{ height: `${25 + each * 7.5}%` }} />}
          </Choices>
        </div>
      )}
      {!instant && (
        <div className="verdict">
          <div className="check"><Icon name="clock" /> Thinking time</div>
          <Choices name="time" label="Thinking time" className="times" values={TIMES} value={thinkMs} onChange={onThinkMs} nameOf={(ms) => `${ms / 1000} seconds`}>
            {(ms) => `${ms / 1000}s`}
          </Choices>
        </div>
      )}

      <div className="new-game">
        <button onClick={() => onStart('w')}><Piece type="k" color="w" width="38" height="38" /> Play White</button>
        <button onClick={() => onStart('b')}><Piece type="k" color="b" width="38" height="38" /> Play Black</button>
      </div>
    </section>
  )
}
