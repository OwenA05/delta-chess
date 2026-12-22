// The sound of a wooden piece landing on a wooden board. It's made from scratch here.
// Sound files in the gamesounds folder (mp3, ogg or wav) are used instead, if they have these names:
//   move-self, move-opponent, capture, castle, promote, move-check, illegal, game-start, game-end,
//   solved, streak
import { useEffect, useRef } from 'react'

// Wood rings at a few pitches at once, and the high ones fade first: [pitch, loudness, fade].
const WOOD = [
  [480, 0.6, 0.0035],
  [650, 1, 0.003],
  [980, 0.6, 0.002],
  [2100, 0.25, 0.001],
  [560, 0.1, 0.009],
]
// Each sound is one or more knocks: when, how loud, and how high.
const KNOCKS = {
  move: [{ at: 0, volume: 1, pitch: 1 }],
  capture: [
    { at: 0, volume: 1, pitch: 2.4 }, // the two pieces touch
    { at: 0.03, volume: 0.3, pitch: 1.7 }, // and the new one lands
  ],
}

// Little tunes for solving puzzles: when each note starts, and its pitch.
const TUNES = {
  solved: [[0, 659], [0.09, 988]],
  streak: [[0, 523], [0.09, 659], [0.18, 784], [0.27, 1047]],
}

function makeTune(notes, sampleRate) {
  const sound = new Float32Array(Math.round(sampleRate * (notes.at(-1)[0] + 0.5)))
  for (const [at, hertz] of notes) {
    const start = Math.round(at * sampleRate)
    for (let i = start; i < sound.length; i++) {
      const t = (i - start) / sampleRate
      const wave = Math.sin(2 * Math.PI * hertz * t) + 0.25 * Math.sin(4 * Math.PI * hertz * t)
      sound[i] += wave * Math.min(1, t / 0.004) * Math.exp(-t / 0.1) * 0.22
    }
  }
  return sound
}

// Returns the sound as a list of numbers from -1 to 1.
export function makeSound(name, sampleRate) {
  if (TUNES[name]) return makeTune(TUNES[name], sampleRate)
  const sound = new Float32Array(Math.round(sampleRate * 0.15))
  for (const { at, volume, pitch } of KNOCKS[name]) {
    const start = Math.round(at * sampleRate)
    for (let i = start; i < sound.length; i++) {
      const t = (i - start) / sampleRate
      const attack = Math.min(1, t / 0.0003)
      const tap = (Math.random() * 2 - 1) * Math.exp(-t / 0.0007) * 0.5
      let ring = 0
      for (const [hertz, loudness, fade] of WOOD) {
        ring += Math.sin(2 * Math.PI * hertz * pitch * t) * loudness * Math.exp(-t / fade)
      }
      sound[i] += (ring + tap) * attack * volume
    }
  }
  const loudest = sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0)
  return sound.map((value) => (value / loudest) * 0.95)
}

export const soundOn = () => localStorage.getItem('sound') !== 'off'
export const setSoundOn = (on) => localStorage.setItem('sound', on ? 'on' : 'off')

let speaker // made the first time it's needed, because browsers want a click before any sound
const buffers = {}

// The sound files, if there are any: { capture: address, castle: address, ... }
const FILES = Object.fromEntries(
  Object.entries(import.meta.glob('../../../gamesounds/*.{mp3,ogg,wav}', { query: '?url', import: 'default', eager: true })).map(
    ([path, url]) => [path.match(/([^/]+)\.\w+$/)[1].toLowerCase(), url],
  ),
)
// What to play for a sound that has no file. The others stay silent.
const SPARE = { 'move-self': 'move', 'move-opponent': 'move', castle: 'move', promote: 'move', 'move-check': 'move', capture: 'capture', solved: 'solved', streak: 'streak' }

async function load(name) {
  if (FILES[name]) {
    try {
      return await speaker.decodeAudioData(await (await fetch(FILES[name])).arrayBuffer())
    } catch {
      console.warn(`Couldn't play ${FILES[name]}, so the built-in sound is used.`)
    }
  }
  if (!SPARE[name]) return null
  const samples = makeSound(SPARE[name], speaker.sampleRate)
  const buffer = speaker.createBuffer(1, samples.length, speaker.sampleRate)
  buffer.copyToChannel(samples, 0)
  return buffer
}

export async function playSound(name) {
  if (!soundOn()) return
  speaker ??= new AudioContext()
  speaker.resume()
  const buffer = await (buffers[name] ??= load(name))
  if (!buffer) return
  const source = speaker.createBufferSource()
  source.buffer = buffer
  source.connect(speaker.destination)
  source.start()
}

// Only one sound for each move, so the most important thing about it wins.
export function soundOf(move, you) {
  if (/[+#]/.test(move.san)) return 'move-check'
  if (move.promotion) return 'promote'
  if (move.captured) return 'capture'
  if (move.san.startsWith('O-O')) return 'castle'
  return you && move.color !== you ? 'move-opponent' : 'move-self'
}

// Plays a sound when the board shows a different move of the same game. `ply` is how many
// moves are on the board, `game` is anything that changes when a new game starts, and `you`
// is your color, if you're playing.
export function useMoveSound({ game, ply, moves, active, you }) {
  const before = useRef({ game, ply })
  useEffect(() => {
    const { game: lastGame, ply: lastPly } = before.current
    before.current = { game, ply }
    if (!active || game !== lastGame || ply === lastPly) return
    playSound(ply > lastPly ? soundOf(moves[ply - 1], you) : 'move-self')
  }, [game, ply])
}
