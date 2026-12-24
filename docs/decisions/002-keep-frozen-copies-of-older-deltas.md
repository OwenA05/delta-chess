# ADR-002: Keep frozen copies of older Deltas, under names that never change

## Status
Accepted

## Date
2026-12-21 (recorded; the practice is older)

## Context
Every new version of Delta has to prove itself against the old ones, with `npm run match` and in the README's results. The engine changes in place, so once it moves on, the old version can't be rebuilt from the current code. Saved games and match results also record which version played them.

## Decision
When a new version replaces the current one, copy the old one into `web/scripts/opponents/<name>/` with its own `delta.wasm`, network and loader, and never change it again. List it in `web/scripts/opponents/index.js`.

Its internal name, like `rust-1` or `stages-1`, is saved in games and results, so it never changes. Its display name, like "Delta 4 Rocket", can.

## Alternatives Considered

### Rebuild old versions from git tags when needed
- Pros: no copies in the working tree
- Cons: every comparison would need the Rust toolchain of its time and a rebuild. The older JavaScript versions don't come from Rust at all.
- Rejected: matches are run often, and they should be one click

### Keep only the current version
- Pros: less code to carry
- Cons: no way to measure progress, and old saved games would point at versions that no longer exist
- Rejected: measuring against older versions is how every change is proven

## Consequences
- The opponents folder is about 3.9 MB and grows with each version.
- Two versions can have the same network. Owl and Falcon do. Both copies stay, so each folder is complete on its own. Git stores identical files once, so the second copy costs nothing in the repository. (Added 2026-12-24.)
- Each old version loads only when you pick it, so they don't slow down the page.
- Renaming an internal name would break saved games and results. Change the display name instead.
