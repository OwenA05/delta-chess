// A row of choices where you can only pick one. `children(value)` draws each of them.
export default function Choices({ name, label, values, value, onChange, nameOf, className = 'times', children }) {
  return (
    <div className={className} role="radiogroup" aria-label={label}>
      {values.map((each) => (
        <label key={each}>
          <input className="unseen" type="radio" name={name} aria-label={nameOf(each)} checked={value === each} onChange={() => onChange(each)} />
          {children(each)}
        </label>
      ))}
    </div>
  )
}

// The same, with its name in front. `options` is a list of [value, text].
export function Option({ name, label, options, value, onChange }) {
  const texts = new Map(options)
  return (
    <div className="option">
      <span aria-hidden="true">{label}</span>
      <Choices name={name} label={label} values={[...texts.keys()]} value={value} onChange={onChange} nameOf={(each) => texts.get(each)}>
        {(each) => texts.get(each)}
      </Choices>
    </div>
  )
}
