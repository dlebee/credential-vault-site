// What a vault in the hall shows: its name, its lock, the time left and its plugins.
// Drawn from the same numbers as the film, so every frame repeats exactly.
import logoSvg from './logo.svg?raw'

export const [shackle, body] = [...logoSvg.matchAll(/ d="([^"]+)"/g)].map((m) => new Path2D(m[1]))
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

export interface State { open: number; level: number; asking: boolean; left?: number }
export interface Vault { name: string; plugins: string[]; state(film: number, scroll: number): State }

/** Time running out over one film, topped up again just before it repeats. */
const drain = (hi: number, lo: number) => (film: number): State => {
  const t = (film / 20) % 1
  return { open: 1, asking: false, level: t < 0.94 ? hi - (hi - lo) * (t / 0.94) : lo + (hi - lo) * smooth(0.94, 1, t) }
}
const locked = (): State => ({ open: 0, level: 0, asking: false })

export const vaults: Vault[] = [
  { name: 'work', plugins: ['gh', 'git', 'az'], state: drain(0.98, 0.7) },
  { name: 'prod', plugins: ['kubectl', 'az'], state: locked },
  { name: 'staging', plugins: ['kubectl', 'doctl'], state: drain(0.4, 0.06) },
  { name: 'personal', plugins: ['gh', 'git'], state: (_, scroll) => { const o = smooth(0.735, 0.785, scroll); return { open: o, level: o, asking: o < 0.05 } } },
  { name: 'client-a', plugins: ['kubectl', 'linode-cli'], state: locked },
  { name: 'homelab', plugins: ['git', 'doctl'], state: drain(0.66, 0.36) },
]

/** The lock's color, as in the app: green, then yellow, orange and red as time runs out. */
export const tone = (s: State) => s.open < 0.05 ? '#8d9a94' : s.level > 0.6 ? '#5cd699' : s.level > 0.4 ? '#f3d650' : s.level > 0.2 ? '#f78f43' : '#f4705f'

export const W = 400, H = 420
export function drawCell(x: CanvasRenderingContext2D, v: Vault, s: State, film: number) {
  const color = tone(s), mono = '"JetBrains Mono Variable", monospace'
  x.clearRect(0, 0, W, H)
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillStyle = '#e4f6ed'; x.font = '600 50px "Space Grotesk Variable", sans-serif'; x.fillText(v.name, W / 2, 26)

  x.save()
  x.translate(W / 2 - 32 * 2.4, 78); x.scale(2.4, 2.4)
  x.fillStyle = color
  x.save(); x.translate(45, 21.9); x.rotate(s.open * 0.62); x.translate(-45, -21.9 - s.open * 3); x.fill(shackle); x.restore()
  x.globalAlpha = 0.28; x.fill(body); x.globalAlpha = 1
  if (s.level > 0) {
    x.clip(body)
    const top = 62.5 - 42 * s.level, swell = Math.min(1, (1 - s.level) * 8) * 1.3
    for (const [shift, alpha] of [[2.1, 0.45], [0, 1]]) {
      x.globalAlpha = alpha; x.beginPath(); x.moveTo(8, 66)
      for (let i = 8; i <= 56; i += 2) x.lineTo(i, top + Math.sin(i * 0.3 + film * 2.4 + shift) * swell)
      x.lineTo(56, 66); x.fill()
    }
  }
  x.restore()

  const left = Math.max(0, Math.round(s.left ?? s.level * 900))
  x.fillStyle = s.asking ? '#e4f6ed' : color; x.font = `500 32px ${mono}`
  x.globalAlpha = s.asking ? 0.65 + 0.35 * Math.sin(film * 4) : 1
  x.fillText(s.asking ? 'waiting for you' : s.open < 0.05 ? 'locked' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, W / 2, 262)

  // Plugins, as chips. In a locked vault they are asleep.
  x.globalAlpha = 0.45 + 0.55 * s.open
  x.font = `500 30px ${mono}`; x.lineWidth = 2; x.strokeStyle = color; x.fillStyle = '#e4f6ed'
  const wide = v.plugins.map((p) => x.measureText(p).width + 32), rows: number[][] = [[]]
  let sum = 0
  wide.forEach((w, i) => { if (sum + w > W - 8) { rows.push([]); sum = 0 } rows[rows.length - 1].push(i); sum += w + 12 })
  rows.forEach((row, r) => {
    let at = W / 2 - (row.reduce((n, i) => n + wide[i] + 12, -12)) / 2
    for (const i of row) { x.beginPath(); x.roundRect(at, 300 + r * 58, wide[i], 48, 10); x.stroke(); x.fillText(v.plugins[i], at + wide[i] / 2, 326 + r * 58); at += wide[i] + 12 }
  })
  x.globalAlpha = 1
}
