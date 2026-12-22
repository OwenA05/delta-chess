// Talking to the person running a training script.
import { setPriority } from 'node:os'

const LOG_EVERY_MS = 30_000
const live = process.stdout.isTTY
let shown = false
let logged = 0

const clear = () => {
  if (shown) process.stdout.write('\r\x1b[K')
  shown = false
}

// One line that keeps changing. In a log file, where it can't, it's written now and then.
export function status(text) {
  if (live) {
    clear()
    process.stdout.write(text.slice(0, (process.stdout.columns || 80) - 1))
    shown = true
  } else if (Date.now() - logged > LOG_EVERY_MS) {
    logged = Date.now()
    console.log(text)
  }
}

// A line that stays.
export function say(text) {
  clear()
  console.log(text)
}

export function fail(text) {
  clear()
  console.error(text)
  process.exit(1)
}

// Training can take hours, so everything else on the computer goes first.
// `onStop` runs when you press Ctrl+C.
export function startLongJob(onStop) {
  setPriority(10)
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
    process.once(signal, () => {
      onStop()
      process.exit(code)
    })
  }
}

// A whole number from the command line.
export function count(text, name, most) {
  const number = Number(text)
  if (!Number.isInteger(number) || number < 1 || number > most) fail(`${name} should be a number from 1 to ${most}, not "${text}".`)
  return number
}
