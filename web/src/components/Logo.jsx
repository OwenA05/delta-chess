// The delta symbol: a capital Greek letter D. Each side has its own shade.
export default function Logo({ size = 40 }) {
  return (
    <svg className="logo" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <path fillRule="evenodd" d="M24 3L46 43H2zM24 19L15.2 35H32.8z" />
      <path className="dark" d="M24 3L46 43L32.8 35L24 19z" />
      <path className="dim" d="M2 43H46L32.8 35H15.2z" />
    </svg>
  )
}
