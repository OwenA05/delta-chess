// Where the website keeps your games, puzzles and grades. With `npm run dev`, its own server
// saves them in folders on your computer. The built website is only files, so it can be put on
// any web host, and then everything is kept in the browser. See browser-storage.js.

// Asks for something, or saves `data` if there is any.
export async function ask(path, data) {
  if (import.meta.env.PROD) return (await import('./browser-storage.js')).answer(path, data)
  const response = await fetch(`/api/${path}`, data && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error(`The site answered with error ${response.status}.`)
  return response.json()
}

// The address of a file in the `public` folder, wherever the website is.
export const publicFile = (path) => `${import.meta.env.BASE_URL}${path}`
