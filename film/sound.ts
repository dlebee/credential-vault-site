// The film's music, made from scratch, for strings only: violins, violas, cellos and double basses.
// The door, the bolts and the frozen moments have their own sounds; nothing else plays.
import { B, LEAD, SECONDS } from './score.ts'

export async function sound() {
  const rate = 48000, x = new OfflineAudioContext(2, Math.ceil((SECONDS + 0.6) * rate), rate)
  let seed = 11
  const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967296 }
  const buf = (sec: number, f: (t: number, ch: number) => number) => {
    const b = x.createBuffer(2, Math.ceil(sec * rate), rate)
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = f(i / rate, c) }
    return b
  }
  const noise = buf(4, () => rnd() * 2 - 1)
  const shape = (k: number) => { const w = x.createWaveShaper(), c = new Float32Array(2049); for (let i = 0; i < 2049; i++) c[i] = Math.tanh((i / 1024 - 1) * k) / Math.tanh(k); w.curve = c; w.oversample = '4x'; return w }
  const gain = (v: number, to: AudioNode) => { const g = x.createGain(); g.gain.value = v; g.connect(to); return g }
  const filt = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const n = x.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n }

  const comp = x.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.12
  const out = shape(1.25); comp.connect(out); out.connect(x.destination)
  const drums = gain(0.9, comp)
  // The music goes under water in a freeze.
  const water = filt('lowpass', 20000, 0.5, comp), music = gain(1, water)
  const hall = x.createConvolver(); hall.buffer = buf(3.6, (t) => (rnd() * 2 - 1) * Math.exp(-t * 1.9) * Math.min(1, t * 60)); hall.connect(gain(0.5, comp))
  const toHall = (n: AudioNode, v: number) => n.connect(gain(v, hall))

  /** The second at which a beat falls. */
  const T = (b: number) => (b + LEAD) * B
  const env = (p: AudioParam, at: number, peak: number, attack: number, decay: number) => { p.setValueAtTime(0, at); p.linearRampToValueAtTime(peak, at + attack); p.exponentialRampToValueAtTime(0.0001, at + attack + decay); p.setValueAtTime(0, at + attack + decay + 0.001) }
  const osc = (type: OscillatorType, f: number, at: number, len: number, to: AudioNode, detune = 0) => { const o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); o.detune.value = detune; o.connect(to); o.start(at); o.stop(at + len); return o }
  const hiss = (at: number, len: number, to: AudioNode) => { const s = x.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(at, (at * 7.3) % 3); s.stop(at + len) }

  const kick = (b: number, v = 1, duck = true) => {
    const t = T(b), g = gain(0, drums); env(g.gain, t, v, 0.002, 0.3)
    const d = shape(2.2); d.connect(g); const o = osc('sine', 170, t, 0.36, d); o.frequency.exponentialRampToValueAtTime(46, t + 0.09)
    const c = gain(0, drums); env(c.gain, t, v * 0.35, 0.001, 0.012); hiss(t, 0.03, filt('highpass', 2500, 0.7, c))
    if (duck) { music.gain.setValueAtTime(1, t); music.gain.linearRampToValueAtTime(0.28, t + 0.012); music.gain.linearRampToValueAtTime(1, t + B * 0.7) }
  }
  const boom = (b: number, v = 1, len = 2.4) => {
    const t = T(b), g = gain(0, comp); env(g.gain, t, v, 0.003, len); toHall(g, 0.3)
    const d = shape(3); d.connect(g); osc('sine', 120, t, len + 0.1, d).frequency.exponentialRampToValueAtTime(29, t + 0.5)
    const n = gain(0, comp); env(n.gain, t, v * 0.55, 0.002, 0.5); toHall(n, 0.8); const f = filt('lowpass', 5200, 0.6, n); f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.45); hiss(t, 0.6, f)
  }
  /** Struck steel: the bolts and the door. */
  const steel = (b: number, v = 0.25, f = 210) => { const t = T(b), g = gain(0, comp); env(g.gain, t, v, 0.001, 0.55); toHall(g, 0.9); for (const [k, a] of [[1, 1], [2.76, 0.6], [5.4, 0.4], [8.93, 0.22]]) osc('sine', f * k, t, 0.6, gain(a * 0.4, g)) }
  /** Air rushing backwards into a freeze, and time winding down with it. */
  const freeze = (b0: number, b1: number) => {
    const t = T(b0), e = T(b1)
    water.frequency.setValueAtTime(20000, t); water.frequency.exponentialRampToValueAtTime(260, t + 0.25); water.frequency.setValueAtTime(260, e - 0.5); water.frequency.exponentialRampToValueAtTime(20000, e)
    const g = gain(0, comp); env(g.gain, t, 0.75, 0.004, 1.5); const o = osc('sine', 150, t, 1.6, g); o.frequency.exponentialRampToValueAtTime(24, t + 1.3)
    const s = gain(0, comp); s.gain.setValueAtTime(0, t); s.gain.linearRampToValueAtTime(0.05, t + 1); s.gain.linearRampToValueAtTime(0.0, e); toHall(s, 1.6)
    for (const f of [1174.7, 1760, 2349.3, 3520]) for (const d of [-9, 8]) osc('sine', f, t, e - t, gain(0.35, s), d)
    const w = gain(0, comp); w.gain.setValueAtTime(0, t); w.gain.linearRampToValueAtTime(0.13, (t + e) / 2); w.gain.linearRampToValueAtTime(0.03, e - 0.4); w.gain.linearRampToValueAtTime(0.3, e)
    const pan = x.createStereoPanner(); pan.pan.setValueAtTime(-0.9, t); pan.pan.linearRampToValueAtTime(0.9, e - 0.3); pan.pan.linearRampToValueAtTime(0, e); pan.connect(w)
    const f = filt('bandpass', 420, 2.2, pan); f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(950, (t + e) / 2); f.frequency.linearRampToValueAtTime(300, e - 0.4); f.frequency.exponentialRampToValueAtTime(6000, e); hiss(t, e - t, f)
    for (let b = b0 + 2; b < b1 - 1; b += 2) { kick(b, 0.42, false); kick(b + 0.45, 0.26, false) }
  }

  const D1 = 36.708, semi = (n: number) => 2 ** (n / 12)

  // Electric strings. Notes count half steps up from the lowest D: 24 is a cello's D, 48 a violin's.
  const strings = gain(1, music); toHall(strings, 0.75)
  const bow = (b: number, len: number, n: number, v: number, bright = 2200) => {
    const t = T(b), l = len * B, g = gain(0, strings), a = Math.min(0.35, l * 0.3)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.7, t + a); g.gain.linearRampToValueAtTime(v, t + l * 0.7); g.gain.linearRampToValueAtTime(0, t + l + 0.12)
    const d = shape(1.9); d.connect(g)
    const f = filt('lowpass', bright, 0.8, d), wood = filt('peaking', 1150, 1.4, f), edge = filt('peaking', 2900, 1.8, wood); wood.gain.value = 5; edge.gain.value = 6
    const shiver = x.createGain(); shiver.gain.setValueAtTime(0, t); shiver.gain.linearRampToValueAtTime(13, t + Math.min(l, 0.9)); osc('sine', 5.6, t, l + 0.15, shiver)
    for (const c of [-9, 0, 8]) shiver.connect(osc('sawtooth', D1 * semi(n), t, l + 0.14, gain(0.3, edge), c).detune)
  }
  const pluck = (b: number, n: number, v: number, bright: number) => {
    const t = T(b), g = gain(0, strings); env(g.gain, t, v, 0.008, 0.17); const d = shape(1.8), f = filt('lowpass', bright, 2, d); d.connect(g)
    for (const c of [-8, 7]) osc('sawtooth', D1 * semi(n), t, 0.2, gain(0.4, f), c)
  }
  const Dm = [36, 39, 43, 48, 51], Bb = [32, 36, 39, 44, 48], Gm = [29, 32, 36, 41, 44], A = [31, 35, 38, 43, 47], F = [39, 43, 48, 51, 55], C = [34, 38, 41, 46, 50], Eb = [37, 41, 44, 49, 53]
  /** A running figure over a chord. */
  const run = (b0: number, b1: number, chord: number[], step: number, v0: number, v1: number, bright: number) => {
    for (let i = 0, b = b0; b < b1 - 0.01; b += step, i++) pluck(b, chord[[0, 2, 3, 4, 3, 2, 1, 2][i % 8]], (v0 + (v1 - v0) * (b - b0) / (b1 - b0)) * (i % 4 ? 0.75 : 1), bright)
  }
  // Alone in the dark
  for (const [b, l, n, v] of [[-22, 6, 24, 0.1], [-16, 4, 31, 0.13], [-12, 2, 32, 0.15], [-10, 6, 31, 0.16], [-4, 2, 29, 0.15], [-2, 4, 27, 0.17], [2, 3, 26, 0.17], [5, 3, 23, 0.19]]) bow(b, l, n, v, 1700)
  for (const [b, l, n, v] of [[-10, 6, 48, 0.035], [-4, 2, 44, 0.05], [-2, 4, 43, 0.055], [2, 3, 41, 0.065], [5, 3, 38, 0.07], [5, 3, 43, 0.06]]) bow(b, l, n, v, 3000)
  // The others join
  run(8, 12, Dm, 0.5, 0.09, 0.12, 1300); run(12, 16, Bb, 0.5, 0.12, 0.14, 1600); run(16, 19, Gm, 0.25, 0.12, 0.14, 1900); run(19, 22, A, 0.25, 0.14, 0.16, 2200)
  run(22, 24, Dm, 0.25, 0.16, 0.17, 2600); run(24, 26, Bb, 0.25, 0.17, 0.18, 2900); run(26, 28, Gm, 0.25, 0.18, 0.2, 3300); run(28, 31, A, 0.25, 0.2, 0.26, 4000)
  for (const [b, l, n, v] of [[8, 4, 24, 0.13], [12, 4, 20, 0.14], [16, 3, 17, 0.15], [19, 3, 19, 0.16], [22, 2, 24, 0.16], [24, 2, 20, 0.16], [26, 2, 17, 0.17], [28, 2.9, 19, 0.2], [22, 2, 48, 0.09], [24, 2, 51, 0.11], [26, 2, 53, 0.13], [28, 1.5, 55, 0.15], [29.5, 1.4, 59, 0.18]]) bow(b, l, n, v, 2600)
  // Over the driving low strings
  run(32, 40, Dm, 0.25, 0.15, 0.17, 3400); run(40, 44, F, 0.25, 0.16, 0.17, 3600); run(44, 48, C, 0.25, 0.17, 0.18, 3800); run(56, 60, Dm, 0.25, 0.17, 0.17, 3800); run(60, 63, Eb, 0.25, 0.17, 0.19, 4200)
  for (const [b, l, n] of [[40, 4, 48], [44, 3, 50], [47, 1, 46], [60, 3, 56]]) bow(b, l, n, 0.1, 3600)
  bow(64, 6, 24, 0.12, 1400); bow(70, 5, 22, 0.12, 1500); bow(75, 4, 19, 0.15, 1900)
  // Through the open door
  for (const [b, l, n] of [[80, 3, 48], [83, 1, 51], [84, 2, 50], [86, 2, 46], [88, 3, 48], [91, 1, 55], [92, 2, 53], [94, 2, 49]]) { bow(b, l, n, 0.17, 4200); bow(b, l, n - 12, 0.1, 2600) }
  run(104, 108, Dm, 0.25, 0.17, 0.19, 4000); run(108, 111, F, 0.25, 0.19, 0.21, 4400); for (const [b, l, n] of [[104, 4, 55], [108, 2, 56], [110, 1.8, 58]]) bow(b, l, n, 0.13, 4200)
  bow(118.3, 8, 24, 0.12, 1500); bow(119, 7.4, 48, 0.05, 2400); bow(120.6, 6, 52, 0.05, 2400)

  const pizz = (b: number, n: number, v: number) => {
    const t = T(b), g = gain(0, strings); env(g.gain, t, v, 0.003, 0.3)
    const f = filt('lowpass', 2200, 1, g); f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.2)
    osc('triangle', D1 * semi(n), t, 0.36, f); osc('sawtooth', D1 * semi(n), t, 0.36, gain(0.25, f))
  }
  /** Tremolo: bows shaking fast, growing from v0 to v1. */
  const trem = (b0: number, b1: number, notes: number[], v0: number, v1: number, bright = 2600) => {
    const t0 = T(b0), t1 = T(b1), g = gain(0, strings); g.gain.setValueAtTime(Math.max(0.001, v0), t0); g.gain.exponentialRampToValueAtTime(v1, t1 - 0.02); g.gain.linearRampToValueAtTime(0, t1 + 0.05)
    const am = gain(0.6, g), depth = x.createGain(); depth.gain.value = 0.4; depth.connect(am.gain); osc('sine', 13, t0, t1 - t0 + 0.1, depth)
    const f = filt('lowpass', bright, 0.8, am); for (const n of notes) for (const c of [-9, 8]) osc('sawtooth', D1 * semi(n), t0, t1 - t0 + 0.06, gain(0.25, f), c)
  }
  /** A short, hard stroke from the whole section. */
  const marc = (b: number, notes: number[], v: number) => { for (const n of notes) bow(b, 0.4, n, v, 3600) }
  /** Cellos and basses driving in sixteenths, a held bass note under them, accents on top. */
  const drive = (b0: number, b1: number, root: (b: number) => number) => {
    for (let b = b0; b < b1; b++) for (let q = 0; q < 4; q++) {
      const r = root(b), v = q ? 0.24 : 0.36, bright = 1500 + ((b - b0) / (b1 - b0)) * 1600
      pluck(b + q / 4, 12 + r, v, bright); pluck(b + q / 4, [24, 24, 31, 24][q] + r, v * 0.8, bright + 600)
    }
    for (let b = b0; b < b1; b += 4) {
      const r = root(b), len = Math.min(3.9, b1 - b - 0.1)
      bow(b, len, r, 0.34, 420); bow(b, len, 12 + r, 0.18, 700)
      for (const q of [0, 0.75, 1.5, 2.75, 3.5]) if (b + q < b1) marc(b + q, [24 + r, 31 + r, 36 + r, 43 + r], 0.14)
    }
  }

  // One: the threat. A bass note in the dark, for a long time; then the whole section arrives.
  bow(-24, 32, 0, 0.2, 260); bow(-24, 32, 12, 0.1, 420)
  boom(-23.9, 0.3, 4); boom(-10, 0.3, 4)
  for (const [b, v] of [[-20, 0.2], [-14, 0.26], [-6, 0.32], [-2, 0.36], [2, 0.42], [5, 0.46]]) { pizz(b, 12, v); pizz(b + 0.5, 12, v * 0.6) }
  // Something moves, far away.
  steel(-17, 0.035, 170); steel(-7.5, 0.05, 226); steel(-1, 0.05, 151); steel(4.5, 0.06, 302)
  for (const b of [8, 12, 16, 19]) { boom(b, 0.3 + b * 0.008, 1); marc(b, [12, 24, 31], 0.2) }
  for (let b = 8; b < 22; b += b < 16 ? 2 : 1) { pizz(b, 12, 0.4); if (b < 16) pizz(b + 0.5, 12, 0.25) }
  for (let b = 22; b < 28; b += 0.5) { pluck(b, 12, 0.2 + (b - 22) * 0.02, 1400); pluck(b, 24, 0.14 + (b - 22) * 0.02, 1800) }
  for (let b = 28; b < 31; b += 0.25) { pluck(b, 12, 0.34, 2000); pluck(b, 24 + (b >= 30 ? 7 : 0), 0.28, 2600) }
  for (const b of [28, 29, 30, 30.5]) marc(b, [19, 31, 43], 0.16)
  trem(10, 31, [43, 48, 55], 0.004, 0.2, 3200)

  // Two: sealed
  boom(32, 1); steel(32, 0.5, 140); for (const b of [36, 36.5, 37, 37.5]) steel(b, 0.3, 260 + (b - 36) * 90)
  drive(32, 48, (b) => (b < 40 ? 0 : b < 44 ? 3 : -2))
  freeze(48, 56)
  boom(56, 1); steel(56, 0.4, 180)
  drive(56, 63, (b) => (b < 60 ? 0 : 1)); for (let q = 63; q < 64; q += 0.125) pluck(q, 25 + Math.floor((q - 63) * 8), 0.3, 3000)

  // Three: the ask. Almost alone again.
  boom(64, 0.5, 3); for (const [n, v] of [[12, 0.12], [24, 0.07], [27, 0.06], [31, 0.06], [38, 0.05]]) bow(64, 14.6, n, v, 1300)
  const tune = [0, 7, 12, 15, 14, 7, 3, 10]
  for (let i = 0; i < 28; i++) pizz(64 + i / 2, 36 + tune[i % 8], 0.16)
  for (let b = 64; b < 78; b += 4) { pizz(b, 12, 0.36); pizz(b + 0.5, 12, 0.22) }
  trem(72, 79, [38, 43, 50], 0.004, 0.16, 3000)
  bow(78, 2, 60, 0.07, 5200); bow(78, 2, 67, 0.05, 5200); boom(78, 0.4, 0.5)

  // Four: open
  boom(80, 1.1, 2.6); steel(80, 0.5, 120)
  drive(80, 96, (b) => (b < 84 ? 0 : b < 88 ? -2 : b < 92 ? 0 : b < 94 ? 5 : 1))
  run(80, 84, Dm, 0.25, 0.19, 0.2, 4200); run(84, 88, C, 0.25, 0.2, 0.2, 4200); run(88, 92, Dm, 0.25, 0.2, 0.21, 4400); run(92, 94, Gm, 0.25, 0.21, 0.21, 4400); run(94, 96, Eb, 0.25, 0.21, 0.23, 4600)
  for (const b of [84, 88, 92]) steel(b, 0.24, 420)
  freeze(96, 104)
  boom(104, 1); steel(104, 0.4, 160)
  drive(104, 111, (b) => (b < 108 ? 0 : 3))
  trem(106, 112, [48, 55, 60], 0.004, 0.2, 3600); for (let q = 111; q < 112; q += 0.125) pluck(q, 31 + Math.floor((q - 111) * 8), 0.3, 3200)

  // Five: sealed again
  boom(112, 1.2, 4.2); steel(112, 0.6, 110); steel(112.12, 0.3, 175); marc(112, [0, 12, 24, 31, 36], 0.22)
  { const t = T(118); for (const [d, f] of [[0, 1900], [0.07, 1250]]) { const g = gain(0, comp); env(g.gain, t + d, 0.4, 0.001, 0.05); toHall(g, 0.6); hiss(t + d, 0.08, filt('bandpass', f, 5, g)) } steel(118.1, 0.22, 520); boom(118.1, 0.6, 2.6) }
  for (const [n, v] of [[12, 0.1], [31, 0.06], [43, 0.05]]) bow(118.3, 8, n, v, 1600)

  const r = await x.startRendering(), L = r.getChannelData(0), R = r.getChannelData(1), n = L.length, v = new DataView(new ArrayBuffer(44 + n * 4))
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true)
  const s16 = (f: number) => Math.max(-1, Math.min(1, f)) * 32000
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, s16(L[i]), true); v.setInt16(46 + i * 4, s16(R[i]), true) }
  return new Blob([v.buffer], { type: 'audio/wav' })
}
