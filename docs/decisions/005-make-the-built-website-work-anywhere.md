# ADR-005: Make the built website work on any web host

## Status
Accepted

## Date
2026-12-24

## Context
The website saves games, grades and puzzle progress through `/api/...` routes on the Vite dev server (see ADR-003). A web host that only serves files, like GitHub Pages, has no such routes, so the built website couldn't start there.

## Decision
`npm run dev` works as before and saves in folders on your computer. The website made by `npm run build` has no server: it keeps the same things in the browser, in IndexedDB, and the champion is built in. All of the site's requests go through `ask` in `web/src/lib/site.js`, which picks one or the other when the site is built.

The built files use relative addresses, so they also work in a subfolder, like `name.github.io/delta-chess`.

## Alternatives Considered

### Try the server first, and fall back to the browser
- Pros: one build for both
- Cons: every visit to a hosted site starts with failed requests, and a server that's briefly down would quietly split your games between two places
- Rejected: which one is used should never be a surprise

### A hosted backend
- Rejected for the reasons in ADR-003: accounts, costs, and personal games on someone else's server

## Consequences
- `npm run preview` shows the built website, so it saves in the browser, not in your folders.
- Games in a hosted copy stay in that browser. Clearing the browser's data deletes them.
- A hosted copy has no training games, so Delta's notebook is empty there, and its page shows no training results.
- A new `/api` route needs an answer in `web/src/lib/browser-storage.js` too.
