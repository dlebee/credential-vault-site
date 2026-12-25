// The film, one frame at a time. Every frame depends only on its number, so it always records the same.
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import * as THREE from 'three'
import { createScene, type Shot } from '../src/scene.ts'
import { body, shackle, vaults } from '../src/cell.ts'
import { B, BEATS, LEAD, clock, hits } from './score.ts'
import { sound } from './sound.ts'

const tall = new URLSearchParams(location.search).has('tall'), W = tall ? 1080 : 1920, H = tall ? 1920 : 1080, FPS = 30
const GREEN = '#5cd699', INK = '#eef5f1', AMBER = '#f2b45a', BG = '#040706'
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const punch = (x: number) => 1 - (1 - clamp(x)) ** 4
const rnd = (() => { let s = 5; return () => { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967296 } })()

const time = (b: number) => { const i = Math.max(1, clock.findIndex((k) => k[0] >= b)), [b0, t0] = clock[i - 1], [b1, t1] = clock[i]; return mix(t0, t1, (b - b0) / (b1 - b0)) }

// The vault the agent asked for, counting down the five minutes it was given.
const counting = (from: number) => (t: number) => { const left = from - Math.max(0, t - time(80)); return { open: 1, asking: false, level: left / 900, left } }
vaults[0].state = (t) => ({ ...counting(300)(t), level: 0.98 })
// The others just keep counting down, each from its own time: no jumps while the camera looks at them.
vaults[2].state = counting(74); vaults[3].state = counting(868); vaults[5].state = counting(505)

const gl = document.createElement('canvas'), view = createScene(gl)
view.resize(W, H, 1)
const out = document.querySelector('canvas')!; out.width = W; out.height = H
const x = out.getContext('2d')!

// Darts: agents close enough to see. They hang in the air when time stops.
const V = 15
interface Dart { x: number; y: number; z: number; still: number; from: number; hit: number }
const darts: Dart[] = []
for (let i = 0; i < 34; i++) { const a = i * 2.4, r = 0.5 + Math.sqrt(i / 34) * 4.4, z = 1.7 + rnd() * 3.6, still = 23.64; darts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z, still, from: 22.6, hit: still + (z - 0.75) / V }) }
for (let i = 0; i < 22; i++) darts.push({ x: -1.7 + rnd() * 4.6, y: -2.6 + rnd() * 5, z: -3.5 - rnd() * 15, still: 41.15, from: 40.2, hit: 42.2 })
const world = view.world
const heads = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.045, 0.95, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false }), darts.length)
const RINGS = 6
const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.022, 6, 48), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), darts.length * RINGS)
heads.frustumCulled = rings.frustumCulled = false; world.add(heads, rings)
const SPARKS = 26, count = 34 * SPARKS
const kick = Array.from({ length: count }, () => { const a = rnd() * 6.283, s = 1.5 + rnd() * 6; return [Math.cos(a) * s, Math.sin(a) * s, 1 + rnd() * 7, 0.35 + rnd() * 0.8] })
const sparkG = new THREE.BufferGeometry(); sparkG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3)); sparkG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 6), 3))
const sparks = new THREE.LineSegments(sparkG, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sparks.frustumCulled = false; world.add(sparks)
// The hall is drawn brighter than on the page: here it has no words to sit behind.
world.traverse((o) => { if (o instanceof THREE.LineSegments && o.material.color?.getHex() === 0x2f7d58) { o.material.color.multiplyScalar(2.6); o.material.opacity = 0.9 } })
const m = new THREE.Matrix4(), c = new THREE.Color(), none = new THREE.Matrix4().makeScale(0, 0, 0)

function air(t: number) {
  darts.forEach((d, i) => {
    const on = t > d.from && t < d.hit, z = d.z - V * (t - d.still), green = i >= 34
    heads.setMatrixAt(i, on ? m.makeTranslation(d.x, d.y, z) : none)
    heads.setColorAt(i, c.set(green ? GREEN : '#fff1d8').multiplyScalar(green ? 1.15 : 0.85))
    for (let k = 0; k < RINGS; k++) {
      const back = 0.5 + k * 0.42, r = 0.1 + k * 0.075
      rings.setMatrixAt(i * RINGS + k, on ? m.makeScale(r, r, r).setPosition(d.x, d.y, z + back) : none)
      rings.setColorAt(i * RINGS + k, c.set(green ? GREEN : '#cfe9dd').multiplyScalar(0.5 * (1 - k / RINGS)))
    }
  })
  heads.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true; heads.instanceColor!.needsUpdate = rings.instanceColor!.needsUpdate = true
  const p = sparkG.attributes.position.array as Float32Array, q = sparkG.attributes.color.array as Float32Array
  for (let i = 0; i < count; i++) {
    const d = darts[Math.floor(i / SPARKS)], [vx, vy, vz, life] = kick[i], s = t - d.hit, on = s > 0 && s < life, o = i * 6
    for (const [n, w] of [[0, s], [3, Math.max(0, s - 0.045)]]) { p[o + n] = d.x + vx * w; p[o + n + 1] = d.y + vy * w - 5 * w * w; p[o + n + 2] = 0.8 + vz * w }
    c.set(AMBER).multiplyScalar(on ? 2.4 * (1 - s / life) ** 2 : 0); for (let n = 0; n < 6; n += 3) q.set([c.r, c.g, c.b], o + n)
  }
  sparkG.attributes.position.needsUpdate = sparkG.attributes.color.needsUpdate = true
}

type Cam = [px: number, py: number, pz: number, lx: number, ly: number, lz: number, fov: number, roll: number]
const move = (a: Cam, b: Cam, ease = (u: number) => u) => (u: number): Cam => a.map((v, i) => mix(v, b[i], ease(u))) as Cam
const slow = (u: number) => smooth(0, 1, u)
/** Circles a point: angle from the front, in degrees. */
const orbit = (cx: number, cy: number, cz: number, r0: number, r1: number, a0: number, a1: number, y0: number, y1: number, f0: number, f1: number, roll: number) => (u: number): Cam => {
  const e = mix(u, smooth(0, 1, u), 0.75), a = mix(a0, a1, e) * Math.PI / 180, r = mix(r0, r1, Math.sin(e * Math.PI))
  return [cx + Math.sin(a) * r, cy + mix(y0, y1, e), cz + Math.cos(a) * r, cx, cy, cz, mix(f0, f1, e), Math.sin(e * Math.PI * 2) * roll]
}
/** Down the hall, lunging on every beat. */
const lunge = (z0: number, z1: number, beats: number, sway = 0.7) => (u: number): Cam => {
  const n = u * beats, e = (Math.floor(n) + punch(n % 1) * 0.72 + (n % 1) * 0.28) / beats, z = mix(z0, z1, e)
  return [Math.sin(u * 5) * sway, Math.cos(u * 4) * sway * 0.4, z, 0, 0, z - 12, 66 + 16 * (1 - punch(n % 1)), Math.sin(u * 6) * 0.13]
}
const cams: [from: number, cam: (u: number) => Cam][] = [
  [-24, move([-7.4, -3.3, 1.9, -0.6, 0.2, -0.4, 30, -0.16], [-4.7, -1.6, 2.6, 1.9, 0.8, -0.4, 34, -0.05])],
  [-10, move([2.6, -4.2, 8.4, 0, -0.8, 0, 34, 0.14], [0.8, -1.8, 6.6, 0, -0.9, 0, 34, 0.02])],
  [2, move([-1.6, 1.6, 31, 0, 0, 0, 40, -0.03], [0, 0.4, 22, 0, 0, 0, 40, 0])],
  [8, move([7.9, 2.2, 15.6, -1, 0, 2, 46, 0.11], [6.4, 1.7, 13.4, -1, 0, 2, 46, 0.08])],
  [12, move([-9.4, -2.7, 9.6, 1, 0, 1, 50, -0.13], [-7.8, -2.1, 8, 1, 0, 1, 50, -0.09])],
  [16, move([0, 7.2, 11.6, 0, 0, 1, 48, 0], [0, 6, 9.8, 0, 0, 1, 48, 0])],
  [19, move([5.2, -5.2, 7.4, 0, 0.5, 1, 52, 0.21], [4.4, -4.5, 6.2, 0, 0.5, 1, 52, 0.16])],
  [22, move([0, 0, 27, 0, 0, 0, 44, -0.08], [0, 0, 25, 0, 0, 0, 44, -0.06])],
  [24, move([0, 0, 25, 0, 0, 0, 44, -0.06], [0, 0, 19, 0, 0, 0, 44, 0])],
  [28, move([0, 0, 19, 0, 0, 0, 44, 0], [0, 0, 3.4, 0, 0, 0, 76, 0.5], (u) => u ** 3)],
  [31, move([0, 0, 40, 0, 0, 30, 40, 0], [0, 0, 40, 0, 0, 30, 40, 0])],
  [32, move([0, -0.5, 9.2, 0, 0, 0, 58, 0.05], [0, 0, 13.5, 0, 0, 0, 46, 0], punch)],
  [36, move([3.6, 5.6, 3.6, 5.2, 3.4, 0.4, 44, 0.15], [3.2, 5.2, 3.3, 5.2, 3.2, 0.4, 44, 0.1])],
  [38, move([-1.4, 3.4, 2.7, 1.6, 2.4, -0.6, 48, -0.2], [0.6, 3.5, 2.7, 2.6, 1.7, -0.6, 48, -0.1])],
  [40, move([11, 1.8, 8, 0, 0, 1.4, 44, 0.08], [9.5, 0.8, 7, 0, 0, 1.4, 44, 0.03])],
  [44, move([-8, -3.6, 6.5, 0.6, 0.4, 1, 46, -0.1], [-9.4, -0.6, 5.4, 0, 0, 1.4, 42, -0.05])],
  [48, orbit(0, 0.1, 1.7, 9.6, 5.8, -62, 72, 0.4, -0.9, 42, 48, 0.12)],
  [56, move([5.4, -1, 3.8, 0, 0, 0.6, 56, 0.1], [8.4, 0.6, 9.4, 0, 0, 0.6, 46, 0.02], punch)],
  [58, move([-3, -3.6, 5, 0.2, 0, 0.6, 52, -0.15], [-3.6, -4.2, 6, 0.2, 0, 0.6, 50, -0.12])],
  [60, move([0, 7.4, 6.4, 0, 0, 0.6, 50, 0.06], [0, 6.2, 9, 0, 0, 0.6, 46, 0])],
  [62, move([0, 0, 15, 0, 0, 0, 44, 0], [0, 0, 7.5, 0, 0, 0, 54, -0.1], (u) => u ** 2)],
  [64, move([-2.4, 1.2, 14.5, 0, 0, 0, 38, 0], [1.6, 0.2, 9.6, 0, 0, 0, 38, 0], slow)],
  [80, move([0, 0, 9.6, 0, 0, -6, 48, 0], [0, 0, -5, 0, 0, -20, 84, 0.12], (u) => 0.12 * punch(u * 5) + 0.88 * u ** 2.2)],
  // The vaults, one at a time and slowly: this is what the film is about.
  [84, move([-0.5, -0.1, -3.4, tall ? -3.6 : -2.2, -0.4, -9.5, 54, -0.08], [-1.3, -0.3, -4.6, tall ? -3.6 : -2.2, -0.4, -9.5, 49, -0.02], slow)],
  [88, move([0.6, -0.9, -18.7, tall ? 3.6 : 2.2, -0.4, -24.8, 54, 0.1], [1.4, -0.6, -19.9, tall ? 3.6 : 2.2, -0.4, -24.8, 49, 0.03], slow)],
  [92, move([-0.5, 0.4, -13.6, tall ? -3.6 : -2.2, -0.4, -19.7, 54, -0.1], [-1.3, 0.1, -14.8, tall ? -3.6 : -2.2, -0.4, -19.7, 49, -0.03], slow)],
  [96, orbit(-3.2, -0.3, -9.4, 7.6, 5.4, -24, 58, 1, 0, 44, 50, 0.1)],
  [104, lunge(-6, -40.5, 4, 0.4)],
  [108, move([3.4, -1.6, -41.5, 0, -0.9, -49.5, 54, 0.16], [-2.6, 0.9, -42.6, 0, -0.9, -49.5, 48, -0.08], slow)],
  [112, move([0, -0.3, 8.6, 0, 0, 0, 60, 0.04], [0, 0, 17, 0, 0, 0, 44, 0], punch)],
  [116.5, move([0, 0, 40, 0, 0, 30, 40, 0], [0, 0, 40, 0, 0, 30, 40, 0])],
]

function draw(b: number) {
  const t = time(b), i = cams.findLastIndex((k) => b >= k[0]), end = cams[i + 1]?.[0] ?? BEATS, cam = cams[i][1](clamp((b - cams[i][0]) / (end - cams[i][0])))
  let shake = 0; for (const [h, s] of hits) if (b >= h) shake += s * Math.exp(-(b - h) * 2.1)
  const jx = Math.sin(b * 41) * shake * 0.16, jy = Math.cos(b * 53) * shake * 0.13
  // The door: open while the threat builds, slammed at 32, thrown open at 80, slammed at 112.
  const open = b < 32 ? 0 : b < 33 ? 0.6 * (1 - punch((b - 32) / 0.45)) : b < 80 ? 0 : b < 112 ? punch((b - 80) / 2.4) : 0.8 * (1 - punch((b - 112) / 0.5))
  const lead = b < 80 || b >= 112 ? 0 : b >= 108 ? 1 : smooth(80.2, 83, b)
  const work = b < 32 ? smooth(-24, 32, b) * 0.5 : b < 64 ? 0.5 + smooth(36, 40, b) - smooth(56, 62, b) * 0.5 : b < 112 ? 1 + smooth(76, 80, b) : 2 - punch((b - 112) / 3)
  const pulled = b < 32 ? 1 : b < 36 ? 1 : b < 80 ? 1 - punch((b - 36) / 0.35) : b < 112 ? 1 : 1 - punch((b - 112.4) / 0.3)
  const portrait = (f: number) => tall ? 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.45) * 180 / Math.PI : f
  const inHall = b >= 82 && b < 112
  const shot: Shot = { open, work, pulled, lead, follow: inHall ? 26 : 0, streams: b < 16 ? smooth(1, 16, b) : b >= 64 && b < 80 ? 0.16 : b >= 113 ? 0 : inHall ? 2.8 : 1, bloom: (inHall ? 0.2 : 0.42) + shake * 0.35, p: [cam[0] + jx, cam[1] + jy, cam[2]], l: [cam[3] + jx * 0.6, cam[4] + jy * 0.6, cam[5]], fov: portrait(cam[6]), roll: cam[7] + jx * 0.12 }
  air(t)
  view.render(t, inHall ? 0.8 : 0, { x: 0, y: 0 }, shot)
}

interface Line { from: number; to: number; wide: string[]; tall?: string[]; color?: string; mono?: boolean; at?: number; x?: number; size?: number; soft?: boolean }
const lines: Line[] = [
  { from: -17, to: -10.6, wide: ['Everything on your machine'], tall: ['Everything', 'on your', 'machine'], soft: true, size: 0.8 },
  { from: -6, to: 1.4, wide: ['runs as you.'], tall: ['runs', 'as you.'], soft: true },
  { from: 3.4, to: 7.8, wide: ['So what can it read?'], tall: ['So what', 'can it read?'], soft: true, size: 0.8 },
  { from: 8, to: 12, wide: ['~/.kube/config'], color: AMBER, mono: true },
  { from: 12, to: 16, wide: ['~/.git-credentials'], color: AMBER, mono: true },
  { from: 16, to: 19, wide: ['~/.config/gh/hosts.yml'], tall: ['~/.config/', 'gh/hosts.yml'], color: AMBER, mono: true },
  { from: 19, to: 22, wide: ['~/.azure/msal_token_cache.json'], tall: ['~/.azure/', 'msal_token_', 'cache.json'], color: AMBER, mono: true },
  { from: 22, to: 24, wide: ['Agents.'] }, { from: 24, to: 26, wide: ['Extensions.'] }, { from: 26, to: 28, wide: ['Every package you install.'], tall: ['Every', 'package', 'you install.'] },
  { from: 28, to: 31, wide: ['If you can read it, so can they.'], tall: ['If you can', 'read it,', 'so can they.'], color: AMBER },
  { from: 32, to: 35.6, wide: ['Seal them.'], color: GREEN, size: 1.5 },
  { from: 40.5, to: 43.8, wide: ['Every vault is its own microVM.'], tall: ['Every vault', 'is its own', 'microVM.'] },
  { from: 44, to: 47.6, wide: ['Its own kernel. No network card.'], tall: ['Its own kernel.', 'No network card.'] },
  { from: 50, to: 53, wide: ['Nobody gets in'], tall: ['Nobody', 'gets in'], at: tall ? 0.8 : 0.815, soft: true },
  { from: 53, to: 55.7, wide: ['without you.'], at: tall ? 0.8 : 0.815, color: GREEN, soft: true },
  { from: 60, to: 61, wide: ['Not an agent.'] }, { from: 61, to: 62, wide: ['Not a script.'] }, { from: 62, to: 63.8, wide: ['Nobody.'], size: 1.5 },
  { from: 64.6, to: 67.8, wide: ['Then an agent asks.'], tall: ['Then an', 'agent asks.'], soft: true },
  { from: 76, to: 78, wide: ['You decide.'], at: 0.88, size: 0.8 },
  { from: 80.8, to: 83.8, wide: ['Your agents get the tools.'], tall: ['Your agents', 'get the tools.'] },
  { from: 84, to: 88, wide: ['gh'], mono: true, color: GREEN, size: 1.8, x: 0.7, at: tall ? 0.8 : 0.5 }, { from: 88, to: 92, wide: ['git'], mono: true, color: GREEN, size: 1.8, x: 0.3, at: tall ? 0.8 : 0.5 }, { from: 92, to: 96, wide: ['kubectl'], mono: true, color: GREEN, size: 1.6, x: 0.69, at: tall ? 0.8 : 0.5 },
  { from: 98, to: 103.6, wide: ['For as long as you said.'], tall: ['For as long', 'as you said.'], at: tall ? 0.8 : 0.815, soft: true },
  { from: 108, to: 111.8, wide: ['Never the logins.'], tall: ['Never', 'the logins.'], color: GREEN, size: 1.15 },
  { from: 112, to: 115, wide: ['Time’s up.'], size: 1.5 },
]

function words(b: number) {
  for (const l of lines) {
    if (b < l.from || b >= l.to) continue
    const rows = tall && l.tall ? l.tall : l.wide, age = b - l.from, left = l.to - b
    const family = l.mono ? '500 100px "JetBrains Mono Variable"' : '600 100px "Space Grotesk Variable"'
    x.font = family; x.letterSpacing = l.mono ? '-2px' : '-3.5px'
    const wide = Math.max(...rows.map((r) => x.measureText(r).width)) / 100
    const size = Math.min((tall ? 158 : 150) * (l.size ?? 1), (W * 0.86) / wide), lead = size * 1.03
    const grow = (l.soft ? 1.0 : 1 + 0.16 * (1 - punch(age / 0.35))) * (1 + age * 0.007)
    x.save(); x.translate(W * (tall ? 0.5 : l.x ?? 0.5), H * (l.at ?? (tall ? 0.76 : 0.79))); x.scale(grow, grow)
    const alpha = l.soft ? smooth(0, 0.9, age) * smooth(0, 0.5, left) : 1
    x.font = family.replace('100px', `${size}px`); x.letterSpacing = `${size * (l.mono ? -0.02 : -0.035)}px`; x.textAlign = 'center'; x.textBaseline = 'middle'
    const each = (dx: number, color: string, a: number) => { x.globalAlpha = a * alpha; x.fillStyle = color; rows.forEach((r, i) => x.fillText(r, dx, (i - (rows.length - 1) / 2) * lead)) }
    x.shadowColor = 'rgba(4,7,6,.95)'; x.shadowBlur = size * 0.45; each(0, l.color ?? INK, 1); each(0, l.color ?? INK, 1); x.shadowBlur = 0
    // The first instant of a hard cut splits into its colors.
    if (!l.soft && age < 0.3) { const d = size * 0.09 * (1 - age / 0.3); x.globalCompositeOperation = 'lighter'; each(-d, GREEN, 0.5); each(d, AMBER, 0.5) }
    x.restore()
  }
}

/** The question, as the app puts it. */
function prompt(b: number) {
  if (b < 67.8 || b >= 80) return
  const press = b >= 78, k = tall ? 1.28 : 1.25, w = 720, h = 400
  x.save(); x.translate(W / 2, H * (tall ? 0.47 : 0.45)); const s = k * (0.94 + 0.06 * punch((b - 67.8) / 1.2)); x.scale(s, s); x.globalAlpha = smooth(67.8, 68.8, b) * (1 - smooth(79, 79.7, b))
  x.fillStyle = 'rgba(9,15,13,.94)'; x.strokeStyle = press ? GREEN : '#2b3d35'; x.lineWidth = 2; x.shadowColor = press ? 'rgba(92,214,153,.55)' : 'rgba(0,0,0,.8)'; x.shadowBlur = 70
  x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 26); x.fill(); x.shadowBlur = 0; x.stroke()
  x.save(); x.translate(-w / 2 + 40, -h / 2 + 34); x.scale(1.05, 1.05); x.translate(-10, -2); x.fillStyle = press ? GREEN : '#8d9a94'; x.fill(body); if (press) { x.translate(45, 21.9); x.rotate(0.6 * punch((b - 78) / 0.4)); x.translate(-45, -21.9) } x.fill(shackle); x.restore()
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = INK; x.letterSpacing = '-1.5px'; x.font = '600 47px "Space Grotesk Variable"'; x.fillText('Unlock “work” for 5 minutes?', -w / 2 + 40, -20)
  const reason = 'Your agent asked: “list the open pull requests”'; x.letterSpacing = '0px'; x.font = '400 26px "Inter Variable"'; x.fillStyle = '#a3b3ab'; x.fillText(reason.slice(0, Math.floor(clamp((b - 69) / 4) * reason.length)), -w / 2 + 40, 34)
  const ready = smooth(73, 74, b); x.globalAlpha *= 0.35 + 0.65 * ready
  const down = press ? 1 - 0.05 * Math.sin(clamp((b - 78) / 0.5) * Math.PI) : 1
  x.save(); x.translate(-w / 2 + 130, 120); x.scale(down, down); x.fillStyle = press ? '#9df5c6' : GREEN; x.beginPath(); x.roundRect(-90, -34, 180, 68, 12); x.fill(); x.fillStyle = '#04140c'; x.font = '600 27px "Inter Variable"'; x.textAlign = 'center'; x.fillText('Approve', 0, 9); x.restore()
  x.strokeStyle = '#3a5147'; x.beginPath(); x.roundRect(-w / 2 + 240, 86, 150, 68, 12); x.stroke(); x.fillStyle = INK; x.font = '600 27px "Inter Variable"'; x.textAlign = 'center'; x.fillText('Deny', -w / 2 + 315, 129)
  if (press) for (const d of [0, 0.35]) { const u = clamp((b - 78 - d) / 1.3); x.globalAlpha = (1 - u) * 0.9; x.strokeStyle = GREEN; x.lineWidth = 5 * (1 - u) + 1; x.beginPath(); x.arc(-w / 2 + 130, 120, 40 + punch(u) * 620, 0, 6.3); if (u > 0) x.stroke() }
  x.restore()
}

function title(b: number) {
  if (b < 116.5) return
  const a = smooth(116.5, 117.6, b) * (1 - smooth(126.6, 128, b)), shut = punch((b - 118) / 0.3), hit = b >= 118 ? Math.exp(-(b - 118) * 1.6) : 0
  x.save(); x.globalAlpha = a; const cy = H * (tall ? 0.36 : 0.33)
  const g = x.createRadialGradient(W / 2, cy, 0, W / 2, cy, 620); g.addColorStop(0, `rgba(40,130,88,${0.3 + hit * 0.45})`); g.addColorStop(1, 'rgba(4,7,6,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  const s = (tall ? 5.6 : 4.9) * (1 + hit * 0.05); x.save(); x.translate(W / 2, cy); x.scale(s, s); x.translate(-32, -33); x.fillStyle = GREEN; x.fill(body); x.translate(45, 21.9); x.rotate(0.62 * (1 - shut)); x.translate(-45, -21.9 - 3 * (1 - shut)); x.fill(shackle); x.restore()
  x.textAlign = 'center'; x.textBaseline = 'middle'
  const say = (rows: string[], y: number, size: number, color: string, from: number) => { x.globalAlpha = a * smooth(from, from + 0.8, b); x.fillStyle = color; x.font = `600 ${size}px "Space Grotesk Variable"`; x.letterSpacing = `${-size * 0.035}px`; rows.forEach((r, i) => x.fillText(r, W / 2, y + i * size * 1.05)) }
  say(['Credential Vault'], H * (tall ? 0.53 : 0.62), tall ? 126 : 128, INK, 118.6)
  say(tall ? ['It’s not another', 'password manager.'] : ['It’s not another password manager.'], H * (tall ? 0.61 : 0.745), tall ? 76 : 60, GREEN, 120.6)
  x.restore()
}

const SUB = 5
function frame(n: number) {
  const b0 = n / FPS / B - LEAD
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.shadowBlur = 0
  // Motion blur: a few moments of the half frame the shutter is open.
  const next = cams.find((k) => k[0] > b0)?.[0] ?? BEATS // never across a cut
  // The picture breathes with the kick, and jumps at the big hits.
  const driving = (b0 >= 32 && b0 < 48) || (b0 >= 56 && b0 < 64) || (b0 >= 80 && b0 < 96) || (b0 >= 104 && b0 < 112)
  let hit = 0; for (const [h, s] of hits) if (b0 >= h) hit += s * Math.exp(-(b0 - h) * 2.4)
  const z = (driving ? 0.016 * Math.exp(-(b0 % 1) * 5) : 0) + hit * 0.02
  const paint = (g: number) => x.drawImage(gl, (-W * g) / 2, (-H * g) / 2, W * (1 + g), H * (1 + g))
  for (let k = 0; k < SUB; k++) { draw(Math.min(next - 1e-4, b0 + (k / SUB) * (0.5 / FPS / B))); x.globalAlpha = 1 / (k + 1); paint(z) }
  if (hit > 0.05) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.min(0.3, hit * 0.22); paint(z + 0.05 * hit); x.globalCompositeOperation = 'source-over' }
  x.globalAlpha = 1
  const v = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56); v.addColorStop(0, 'rgba(4,7,6,0)'); v.addColorStop(1, 'rgba(4,7,6,.78)'); x.fillStyle = v; x.fillRect(0, 0, W, H)
  const dark = b0 < 31 ? 0.94 - smooth(-23, -13, b0) * 0.52 - smooth(-4, 12, b0) * 0.4 : b0 < 32 ? 1 : b0 >= 64 && b0 < 80 ? 0.35 + 0.3 * smooth(66, 68, b0) + 0.35 * smooth(79, 79.8, b0) : b0 < 112 ? 0 : smooth(113, 116.4, b0)
  x.globalAlpha = dark; x.fillStyle = BG; x.fillRect(0, 0, W, H)
  // A soft flash on the big hits only: few and far apart, so it is safe for people sensitive to flashing.
  for (const h of [32, 56, 80, 104, 112]) if (b0 >= h && b0 < h + 1) { x.globalAlpha = 0.34 * (1 - (b0 - h)) ** 2; x.fillStyle = '#c8ffe3'; x.fillRect(0, 0, W, H) }
  x.globalAlpha = 1
  words(b0); prompt(b0); title(b0)
  // The picture narrows while time stands still.
  if (!tall) { const bars = Math.max(smooth(47.8, 49, b0) * (1 - punch((b0 - 56) / 0.4)), smooth(95.8, 97, b0) * (1 - punch((b0 - 104) / 0.4))) * 104; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, W, bars); x.fillRect(0, H - bars, W, bars) }
}

const url = (blob: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1]); r.readAsDataURL(blob) })
const still = () => new Promise<string>((ok) => out.toBlob((f) => ok(url(f!)), 'image/jpeg', 0.95))
await Promise.all(['600 90px "Space Grotesk Variable"', '500 90px "JetBrains Mono Variable"', '400 26px "Inter Variable"', '600 26px "Inter Variable"'].map((f) => document.fonts.load(f, 'Aa“”’')))
Object.assign(window, { film: { frames: Math.round((LEAD + BEATS) * B * FPS), at: (b: number) => { frame(Math.round((b + LEAD) * B * FPS)); return still() }, frame: (n: number) => { frame(n); return still() }, sound: async () => url(await sound()) } })
