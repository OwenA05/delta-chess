// A row of choices where you can only pick one. `children(value)` draws each of them.
export default function Choices({ name, label, values, value, onChange, nameOf, className, children }) {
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
