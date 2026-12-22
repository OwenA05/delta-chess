// Small line drawings for menus and buttons, all on a 24 by 24 grid.
const SHAPES = {
  flame: (
    <>
      <path d="M12 2.5c.8 3.6 5.8 6 5.8 11.2a5.8 5.8 0 0 1-11.6 0c0-2.3 1.1-3.9 2.3-5.1.2 1.6.9 2.6 1.9 3.1-.3-3.6.1-6.6 1.6-9.2z"/>
    </>
  ),
  puzzles: (
    <>
      <path d="M4 8.5h4.3a2.5 2.5 0 1 1 4.4 0H17v4.3a2.5 2.5 0 1 1 0 4.4v3.3H4z"/>
    </>
  ),
  play: (
    <>
      <circle cx="12" cy="7" r="3.5"/>
      <path d="M9.5 10.5h5c.3 3.5 2.5 5 3 8.5h-11c.5-3.5 2.7-5 3-8.5zM5.5 21.5h13"/>
    </>
  ),
  train: (
    <>
      <path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>
    </>
  ),
  evolve: (
    <>
      <circle cx="6" cy="5" r="2.3"/>
      <circle cx="6" cy="19" r="2.3"/>
      <circle cx="18" cy="7" r="2.3"/>
      <path d="M6 7.3v9.4M18 9.3c0 5-12 2.5-12 7.4"/>
    </>
  ),
  lessons: (
    <>
      <path d="M12 6.5C9.8 4.8 6.8 4.5 3 4.5v13.5c3.8 0 6.8.3 9 2 2.2-1.7 5.2-2 9-2V4.5c-3.8 0-6.8.3-9 2zM12 6.5V20"/>
    </>
  ),
  matches: (
    <>
      <path d="M4 4l12 12M20 4L8 16M13.5 18.5l5-5M10.5 18.5l-5-5M17.5 17.5L20 20M6.5 17.5L4 20"/>
    </>
  ),
  review: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5"/>
      <path d="M15.5 15.5L21 21M7.8 10.8l2 2 3.7-4"/>
    </>
  ),
  coach: (
    <>
      <circle cx="12" cy="12" r="9"/>
      <circle cx="12" cy="12" r="5"/>
      <circle cx="12" cy="12" r="1"/>
    </>
  ),
  flag: (
    <>
      <path d="M5 21.5V3.5M5 4.5c5-2.5 8 2.5 14 0v9c-6 2.5-9-2.5-14 0"/>
    </>
  ),
  spark: (
    <>
      <path d="M12 3l2 6.5L20.5 12 14 14l-2 7-2-7-6.5-2L10 9.5z"/>
    </>
  ),
  hint: (
    <>
      <path d="M9.2 16.5c0-2.4-2.7-3.6-2.7-7a5.5 5.5 0 0 1 11 0c0 3.4-2.7 4.6-2.7 7zM9.8 20.5h4.4"/>
    </>
  ),
  flip: (
    <>
      <path d="M4 9h13l-3.5-4M20 15H7l3.5 4"/>
    </>
  ),
  back: (
    <>
      <path d="M15 5l-7 7 7 7"/>
    </>
  ),
  next: (
    <>
      <path d="M9 5l7 7-7 7"/>
    </>
  ),
  first: (
    <>
      <path d="M17.5 5l-7 7 7 7M6 5v14"/>
    </>
  ),
  last: (
    <>
      <path d="M6.5 5l7 7-7 7M18 5v14"/>
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M17.5 7H20M4 17h2.5M11 17h9"/>
      <circle cx="15.2" cy="7" r="2.3"/>
      <circle cx="8.8" cy="17" r="2.3"/>
    </>
  ),
  close: (
    <>
      <path d="M6 6l12 12M18 6L6 18"/>
    </>
  ),
}

export default function Icon({ name, size = 20 }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {SHAPES[name]}
    </svg>
  )
}
