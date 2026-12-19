import { RATINGS } from '../lib/rating.js'

export default function Badge({ rating, className = '' }) {
  const { icon, color, label } = RATINGS[rating]
  return (
    <span className={`badge ${className}`} style={{ background: color }} title={label}>
      {icon}
    </span>
  )
}
