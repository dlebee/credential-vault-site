// The film's music, made from scratch: techno, with two half-time wobble passages.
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
  // Everything but the drums ducks under the kick, and goes under water in a freeze.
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
  const clap = (b: number, v = 0.5, snare = false) => {
    const t = T(b)
    for (const d of [0, 0.011, 0.023]) { const g = gain(0, drums); env(g.gain, t + d, v, 0.001, snare ? 0.22 : 0.13); toHall(g, 0.25); hiss(t + d, 0.3, filt('bandpass', snare ? 1900 : 1500, 0.8, g)) }
    if (snare) { const g = gain(0, drums); env(g.gain, t, v * 1.2, 0.001, 0.14); osc('triangle', 210, t, 0.2, g).frequency.exponentialRampToValueAtTime(150, t + 0.1) }
  }
  const hat = (b: number, v = 0.16, len = 0.035) => { const t = T(b), g = gain(0, drums); env(g.gain, t, v, 0.001, len); hiss(t, len + 0.03, filt('highpass', 8200, 0.8, g)) }
  const crash = (b: number, v = 0.3) => { const t = T(b), g = gain(0, comp); env(g.gain, t, v, 0.002, 1.7); toHall(g, 0.5); hiss(t, 1.9, filt('highpass', 6200, 0.5, g)) }
  const boom = (b: number, v = 1, len = 2.4) => {
    const t = T(b), g = gain(0, comp); env(g.gain, t, v, 0.003, len); toHall(g, 0.3)
    const d = shape(3); d.connect(g); osc('sine', 120, t, len + 0.1, d).frequency.exponentialRampToValueAtTime(29, t + 0.5)
    const n = gain(0, comp); env(n.gain, t, v * 0.55, 0.002, 0.5); toHall(n, 0.8); const f = filt('lowpass', 5200, 0.6, n); f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.45); hiss(t, 0.6, f)
  }
  /** Struck steel: the bolts and the door. */
  const steel = (b: number, v = 0.25, f = 210) => { const t = T(b), g = gain(0, comp); env(g.gain, t, v, 0.001, 0.55); toHall(g, 0.9); for (const [k, a] of [[1, 1], [2.76, 0.6], [5.4, 0.4], [8.93, 0.22]]) osc('sine', f * k, t, 0.6, gain(a * 0.4, g)) }
  const rise = (b0: number, b1: number, v: number) => {
    const t0 = T(b0), t1 = T(b1), g = gain(0, comp); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t1 - 0.01); g.gain.linearRampToValueAtTime(0, t1); toHall(g, 0.3)
    const f = filt('bandpass', 300, 1.6, g); f.frequency.setValueAtTime(300, t0); f.frequency.exponentialRampToValueAtTime(7500, t1); hiss(t0, t1 - t0, f)
    const h = gain(0.2, g), o = osc('sawtooth', 73.4, t0, t1 - t0, h); o.frequency.exponentialRampToValueAtTime(587, t1)
  }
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
  const bass = (b: number, n: number, len: number, v: number, cut: number) => {
    const t = T(b), l = len * B, g = gain(0, music); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setValueAtTime(v, t + l * 0.6); g.gain.linearRampToValueAtTime(0, t + l)
    const d = shape(2.5), f = filt('lowpass', cut, 7, d); d.connect(g); f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(90, t + l)
    for (const c of [-7, 7]) osc('sawtooth', D1 * 2 * semi(n), t, l + 0.02, gain(0.4, f), c)
  }
  /** The wobble: one growling note whose filter opens and shuts `rate` times a beat. */
  const wobble = (b: number, len: number, n: number, rate_: number, v = 0.23) => {
    const t = T(b), l = len * B, g = gain(0, music); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setValueAtTime(v, t + l - 0.03); g.gain.linearRampToValueAtTime(0, t + l)
    const d = shape(4); d.connect(g); toHall(g, 0.06)
    const f = filt('lowpass', 200, 9, d), f2 = filt('peaking', 900, 3, f); f2.gain.value = 9
    for (let s = 0; s <= l; s += 0.004) { const w = (0.5 - 0.5 * Math.cos((s / B) * rate_ * Math.PI * 2)) ** 1.5; f.frequency.linearRampToValueAtTime(110 + w * 2300, t + s); f2.frequency.linearRampToValueAtTime(420 + w * 1300, t + s) }
    const f0 = D1 * semi(n); for (const [ty, k, c, a] of [['sawtooth', 2, -11, 0.4], ['sawtooth', 2, 9, 0.4], ['square', 1, 0, 0.35], ['sawtooth', 4, 4, 0.14]] as const) osc(ty, f0 * k, t, l, gain(a, f2), c)
    const s = gain(0, music); s.gain.setValueAtTime(0, t); s.gain.linearRampToValueAtTime(0.27, t + 0.01); s.gain.setValueAtTime(0.27, t + l - 0.03); s.gain.linearRampToValueAtTime(0, t + l); osc('sine', f0, t, l, s)
  }
  const stab = (b: number, n: number, v = 0.12) => { const t = T(b), g = gain(0, music); env(g.gain, t, v, 0.003, 0.2); toHall(g, 0.7); const f = filt('lowpass', 3200, 4, g); f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.2); for (const k of [0, 3, 7, 10]) for (const c of [-8, 8]) osc('sawtooth', D1 * 8 * semi(n + k), t, 0.25, gain(0.3, f), c) }
  const pad = (b0: number, b1: number, notes: number[], v: number, c0: number, c1: number) => {
    const t = T(b0), e = T(b1), g = gain(0, music); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (e - t) * 0.4); g.gain.setValueAtTime(v, e - 0.1); g.gain.linearRampToValueAtTime(0, e); toHall(g, 0.5)
    const f = filt('lowpass', c0, 2, g); f.frequency.setValueAtTime(c0, t); f.frequency.exponentialRampToValueAtTime(c1, e); for (const n of notes) for (const c of [-12, 11]) osc('sawtooth', D1 * 2 * semi(n), t, e - t, gain(0.2, f), c)
  }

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
  // Over the techno
  run(32, 40, Dm, 0.25, 0.15, 0.17, 3400); run(40, 44, F, 0.25, 0.16, 0.17, 3600); run(44, 48, C, 0.25, 0.17, 0.18, 3800); run(56, 60, Dm, 0.25, 0.17, 0.17, 3800); run(60, 63, Eb, 0.25, 0.17, 0.19, 4200)
  for (const [b, l, n] of [[40, 4, 48], [44, 3, 50], [47, 1, 46], [60, 3, 56]]) bow(b, l, n, 0.1, 3600)
  bow(64, 6, 24, 0.12, 1400); bow(70, 5, 22, 0.12, 1500); bow(75, 4, 19, 0.15, 1900)
  // Through the open door
  for (const [b, l, n] of [[80, 3, 48], [83, 1, 51], [84, 2, 50], [86, 2, 46], [88, 3, 48], [91, 1, 55], [92, 2, 53], [94, 2, 49]]) { bow(b, l, n, 0.17, 4200); bow(b, l, n - 12, 0.1, 2600) }
  run(104, 108, Dm, 0.25, 0.17, 0.19, 4000); run(108, 111, F, 0.25, 0.19, 0.21, 4400); for (const [b, l, n] of [[104, 4, 55], [108, 2, 56], [110, 1.8, 58]]) bow(b, l, n, 0.13, 4200)
  bow(118.3, 8, 24, 0.12, 1500); bow(119, 7.4, 48, 0.05, 2400); bow(120.6, 6, 52, 0.05, 2400)

  // One: the threat. Almost nothing, for a long time; then it all arrives at once.
  pad(-24, 8, [0, 12], 0.34, 48, 130); pad(2, 31, [0, 7, 12], 0.5, 70, 950)
  boom(-23.9, 0.32, 4); boom(-10, 0.38, 4); boom(2, 0.45, 3.4)
  for (const [b, v] of [[-20, 0.2], [-14, 0.26], [-6, 0.32], [-2, 0.36], [2, 0.42], [5, 0.46]]) { kick(b, v, false); kick(b + 0.5, v * 0.6, false) }
  // Something moves, far away in the dark.
  steel(-17, 0.035, 170); steel(-7.5, 0.05, 226); steel(-1, 0.05, 151); steel(4.5, 0.06, 302)
  for (const b of [8, 12, 16, 19]) { boom(b, 0.42 + b * 0.012, 1); steel(b, 0.12, 330 + b * 6) }
  for (let b = 8; b < 22; b += b < 16 ? 2 : 1) { kick(b, 0.46, false); if (b < 16) kick(b + 0.5, 0.28, false) }
  for (let b = 2; b < 28; b += b < 12 ? 1 : 0.5) hat(b, 0.012 + (b - 2) * 0.0035, 0.02)
  for (let b = 22; b < 28; b++) { kick(b, 0.72); bass(b + 0.5, 0, 0.4, 0.12 + (b - 22) * 0.025, 300 + (b - 22) * 60) }
  for (let b = 28; b < 30; b += 0.5) { kick(b, 0.7); clap(b, 0.2) }
  for (let b = 30; b < 31; b += 0.25) { kick(b, 0.7); clap(b, 0.3) }
  rise(10, 31, 0.5)

  // Two: sealed
  const techno = (b0: number, b1: number, root: (b: number) => number, busy = 1) => {
    for (let b = b0; b < b1; b++) {
      kick(b, 1); hat(b + 0.5, 0.26, 0.09); if (b % 2) clap(b, 0.36)
      for (const q of [0.25, 0.75]) hat(b + q, 0.09)
      ;[0.25, 0.5, 0.75].forEach((q, i) => bass(b + q, root(b) + (i === 2 && b % 4 === 3 ? 12 : 0), 0.24, 0.42, 420 + ((b - b0) / (b1 - b0)) * 1500))
    }
    for (let b = b0; b < b1; b += 4) for (const q of [0, 0.75, 1.5, 2.75, 3.5]) if (busy) stab(b + q, root(b))
  }
  crash(32); crash(56, 0.24); crash(80, 0.34); crash(104, 0.24); crash(112, 0.3)
  boom(32, 1); steel(32, 0.5, 140); for (const b of [36, 36.5, 37, 37.5]) steel(b, 0.3, 260 + (b - 36) * 90)
  techno(32, 48, (b) => (b < 40 ? 0 : b < 44 ? 3 : -2))
  freeze(48, 56)
  boom(56, 1); steel(56, 0.4, 180)
  techno(56, 63, (b) => (b < 60 ? 0 : 1)); for (let q = 63; q < 64; q += 0.25) clap(q, 0.4, true)

  // Three: the ask
  boom(64, 0.6, 3); pad(64, 79, [0, 3, 7, 14], 0.42, 260, 2400)
  const tune = [0, 7, 12, 15, 14, 7, 3, 10]
  for (let i = 0; i < 28; i++) { const t = T(64 + i / 2), g = gain(0, music); env(g.gain, t, 0.09, 0.004, 0.5); toHall(g, 1.1); osc('triangle', D1 * 8 * semi(tune[i % 8]), t, 0.6, g) }
  for (let b = 64; b < 78; b += 4) { kick(b, 0.5, false); kick(b + 0.5, 0.3, false) }
  rise(72, 79, 0.42)
  { const t = T(78), g = gain(0, comp); env(g.gain, t, 0.3, 0.002, 0.9); toHall(g, 1); for (const f of [587.3, 880, 1174.7]) osc('sine', f, t, 1, gain(0.35, g)) }
  boom(78, 0.5, 0.5)

  // Four: open
  boom(80, 1.1, 2.6); steel(80, 0.5, 120)
  const half = (b: number) => { kick(b, 1.05); kick(b + 1.5, 0.7); clap(b + 2, 0.62, true); kick(b + 3.25, 0.6); for (let q = 0; q < 4; q += 0.5) hat(b + q, 0.15, 0.04); hat(b + 3.75, 0.2, 0.1) }
  for (let b = 80; b < 96; b += 4) half(b)
  wobble(80, 2, 0, 1); wobble(82, 1, 0, 2); wobble(83, 1, 3, 3); wobble(84, 1.5, 0, 2); wobble(85.5, 0.5, 12, 4); wobble(86, 2, -2, 1.5)
  wobble(88, 1, 0, 2); wobble(89, 1, 0, 3); wobble(90, 1, 3, 2); wobble(91, 1, 5, 4); wobble(92, 2, -2, 2); wobble(94, 1, 1, 3); wobble(95, 1, 1, 6)
  for (const b of [84, 88, 92]) steel(b, 0.24, 420)
  freeze(96, 104)
  boom(104, 1); steel(104, 0.4, 160)
  techno(104, 111, (b) => (b < 108 ? 0 : 3)); for (const [b, n, r] of [[105, 0, 2], [107, 0, 4], [109, 3, 3]]) wobble(b, 1, n, r, 0.17)
  for (let q = 110; q < 112; q += 0.25) clap(q, 0.2 + (q - 110) * 0.15, true); rise(106, 112, 0.4)

  // Five: sealed again
  boom(112, 1.2, 4.2); steel(112, 0.6, 110); steel(112.12, 0.3, 175)
  { const t = T(118); for (const [d, f] of [[0, 1900], [0.07, 1250]]) { const g = gain(0, comp); env(g.gain, t + d, 0.4, 0.001, 0.05); toHall(g, 0.6); hiss(t + d, 0.08, filt('bandpass', f, 5, g)) } steel(118.1, 0.22, 520); boom(118.1, 0.6, 2.6) }
  { const t = T(118), e = SECONDS, g = gain(0, comp); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 1); g.gain.linearRampToValueAtTime(0, e); toHall(g, 0.9); const f = filt('lowpass', 1100, 1, g); for (const n of [0, 7, 12, 16, 19]) for (const c of [-8, 8]) osc('sawtooth', D1 * 2 * semi(n), t, e - t, gain(0.17, f), c) }

  const r = await x.startRendering(), L = r.getChannelData(0), R = r.getChannelData(1), n = L.length, v = new DataView(new ArrayBuffer(44 + n * 4))
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true)
  const s16 = (f: number) => Math.max(-1, Math.min(1, f)) * 32000
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, s16(L[i]), true); v.setInt16(46 + i * 4, s16(R[i]), true) }
  return new Blob([v.buffer], { type: 'audio/wav' })
}
