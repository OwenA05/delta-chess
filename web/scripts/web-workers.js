// Gives Node the browser's Worker, so scripts can train Delta with the website's own code.
// Import this before starting anything that uses workers.
import { spawn } from 'node:child_process'
import { basename } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { isMainThread, parentPort, Worker as Thread, workerData } from 'node:worker_threads'

// One of our own workers, in a thread. This file runs first in there: see the end.
function startThread(url, worker) {
  const thread = new Thread(new URL(import.meta.url), { workerData: { script: url.href } })
  thread.on('message', (data) => worker.onmessage?.({ data }))
  thread.on('error', (error) => worker.onerror?.(error))
  return { send: (data) => thread.postMessage(data), end: () => thread.terminate() }
}

// Stockfish, in its own process. It reads commands and answers in lines of text.
const processes = new Set()
process.on('exit', () => processes.forEach((child) => child.kill()))

function startStockfish(url, worker) {
  const file = fileURLToPath(new URL(`../node_modules/stockfish/bin/${basename(url)}`, import.meta.url))
  // Detached, so Ctrl+C reaches only the script, which then stops everything in order.
  const child = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'ignore'], detached: true })
  processes.add(child)
  let ended = false
  const over = () => {
    processes.delete(child)
    if (!ended) worker.onerror?.(new Error('Stockfish stopped.'))
  }
  child.on('error', over)
  child.on('exit', over)
  child.stdin.on('error', () => {}) // it's gone, and `over` has said so
  createInterface({ input: child.stdout }).on('line', (data) => !ended && worker.onmessage?.({ data }))
  return {
    send: (command) => child.stdin.write(`${command}\n`),
    end: () => {
      ended = true
      child.kill()
    },
  }
}

class WebWorker {
  onmessage = null
  onerror = null
  #inside

  // Stockfish is the only one the website starts from an address instead of a file.
  constructor(url) {
    this.#inside = url instanceof URL ? startThread(url, this) : startStockfish(url, this)
  }
  postMessage(data) {
    this.#inside.send(data)
  }
  terminate() {
    this.#inside.end()
  }
}

if (isMainThread) globalThis.Worker = WebWorker
else if (workerData?.script) {
  globalThis.self = { postMessage: (data) => parentPort.postMessage(data) }
  await import(workerData.script)
  parentPort.on('message', (data) => self.onmessage({ data })) // earlier messages wait for this
}
