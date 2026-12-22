// Answers the website's requests with JSON.
const MAX_BYTES = 5_000_000

async function readBody(request) {
  let body = ''
  for await (const chunk of request.setEncoding('utf8')) {
    body += chunk
    if (body.length > MAX_BYTES) throw Object.assign(new Error('Too big'), { status: 413 })
  }
  try {
    return JSON.parse(body)
  } catch {
    throw Object.assign(new Error('Not JSON'), { status: 400 })
  }
}

// `read(request)` answers a GET, and `save(data)` handles a POST and returns an HTTP status.
export const handle = (read, save) => async (request, response) => {
  const reply = (status, data) => {
    response.writeHead(status, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(data))
  }
  try {
    if (request.method === 'GET') return reply(200, await read(request))
    if (request.method !== 'POST') return reply(405, {})
    // Insisting on JSON stops other websites from quietly posting here.
    if (!request.headers['content-type']?.startsWith('application/json')) return reply(415, {})
    reply(await save(await readBody(request)), {})
  } catch (error) {
    // Says which request failed, because every part of the site shares this.
    if (!error.status) console.error(`Answering ${request.method} ${request.originalUrl ?? request.url}:`, error)
    reply(error.status ?? 500, {})
  }
}
