// The delta symbol: a capital Greek letter D.
export default function Logo({ size = 40 }) {
  return (
    <svg className="logo" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <path d="M24 3L46 43H2z" />
      <path className="shade" d="M24 3L46 43H24z" />
      <path className="hole" d="M24 22l10.5 18h-21z" />
    </svg>
  )
}
