# ADR-001: Commit the built engine and the trained network

## Status
Accepted

## Date
2026-12-21 (recorded; the practice is older)

## Context
Delta's engine is written in Rust and compiled to `web/src/lib/delta.wasm`. Its neural network is trained with PyTorch, ideally on an NVIDIA GPU, and saved as `web/src/lib/learned-eyes.json`. Both are build outputs. Most people who clone the project only want to play, and should only need Node.js.

## Decision
Commit both files. Rebuild `delta.wasm` with `npm run brain` and commit it in the same change as the Rust code it comes from. A new network is installed only by `npm run exam`, after it beats the current one.

CI rebuilds `delta.wasm` with Rust 1.90.0 and fails if the result differs from the committed file by a single byte. The pinned version matters, because the wasm contains the Rust compiler's own commit id, so any other version gives different bytes.

## Alternatives Considered

### Build the engine on install
- Pros: no build output in git, and no chance of a stale wasm
- Cons: everyone would need Rust and the wasm target just to play
- Rejected: it puts the hardest setup step in front of the most common use

### Download the network from a release instead of committing it
- Pros: a smaller repository
- Cons: one more moving part, and the code and the network it was tested with could drift apart
- Rejected: at about 1.2 MB, the network is small enough to keep next to the code that reads it

## Consequences
- Playing needs only Node.js. Rust, Python and a GPU are needed only to change the engine or train.
- Engine changes need Rust 1.90.0 exactly, or CI fails. Moving to a newer Rust means changing the version in `.github/workflows/ci.yml` and rebuilding `delta.wasm` in the same commit.
- Each new network adds about 1.2 MB to the git history.
