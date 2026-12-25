// The film's music: piano, violins, violas, cellos, double bass and timpani, written for this film.
// The instruments are recordings from VS Chamber Orchestra: Community Edition (public domain, CC0).
// Under them, a light electronic layer made here: a pulsing bass, a sequence and a restrained beat.
// The switches and the refusal have their own sounds, also made here.
import { B, BACK, HOME, LEAD, SECONDS, cues, layers } from './score.ts'

const files = import.meta.glob('./instruments/*.ogg', { query: '?url', import: 'default', eager: true }) as Record<string, string>

/** `only` renders one half of the music by itself, to balance them. */
export async function sound(only?: 'orchestra' | 'electronic') {
  const rate = 48000, x = new OfflineAudioContext(2, Math.ceil((SECONDS + 0.6) * rate), rate)
  let seed = 11
  const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967296 }
  const buf = (sec: number, f: (t: number, ch: number) => number) => {
    const b = x.createBuffer(2, Math.ceil(sec * rate), rate)
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = f(i / rate, c) }
    return b
  }
  const gain = (v: number, to: AudioNode) => { const g = x.createGain(); g.gain.value = v; g.connect(to); return g }
  const filt = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const n = x.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n }

  const comp = x.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2; comp.connect(gain(0.9, x.destination))
  // A concert hall: a short gap, then a long tail that loses its brightness.
  const hall = x.createConvolver(); let lpL = 0, lpR = 0
  hall.buffer = buf(3.2, (t, ch) => { const k = Math.exp(-t * 1.6) * 0.75 + 0.05, n = (rnd() * 2 - 1) * Math.exp(-t * 2.1) * (t < 0.018 ? 0 : 1); if (ch) { lpR += (n - lpR) * k; return lpR } lpL += (n - lpL) * k; return lpL })
  hall.connect(gain(0.75, comp))
  const toHall = (n: AudioNode, v: number) => n.connect(gain(v, hall))
  const noise = buf(4, () => rnd() * 2 - 1)
  const env = (p: AudioParam, at: number, peak: number, attack: number, decay: number) => { p.setValueAtTime(0, at); p.linearRampToValueAtTime(peak, at + attack); p.exponentialRampToValueAtTime(0.0001, at + attack + decay); p.setValueAtTime(0, at + attack + decay + 0.001) }
  const osc = (type: OscillatorType, f: number, at: number, len: number, to: AudioNode) => { const o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); o.connect(to); o.start(at); o.stop(at + len); return o }
  const hiss = (at: number, len: number, to: AudioNode) => { const s = x.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(at, (at * 7.3) % 3); s.stop(at + len) }
  /** The second at which a beat falls. */
  const T = (b: number) => (b + LEAD) * B

  const orchestra = gain(only === 'electronic' ? 0 : 1, comp)

  // ---- the players ----
  interface Take { midi: number; buffer: AudioBuffer; level: number }
  const takes: Record<string, Take[]> = {}
  await Promise.all(Object.entries(files).map(async ([name, url]) => {
    const [, who, midi] = name.match(/([a-z]+)-(\d+)-\d\.ogg$/)!, buffer = await x.decodeAudioData(await (await fetch(url)).arrayBuffer())
    // How loud its loudest tenth of a second is, so that every note can be asked for at a known level.
    let level = 0; const L = buffer.getChannelData(0), R = buffer.getChannelData(1), n = rate / 10
    for (let i = 0; i + n < Math.min(L.length, rate * 4); i += n) { let e = 0; for (let k = i; k < i + n; k += 4) e += L[k] ** 2 + R[k] ** 2; level = Math.max(level, Math.sqrt(e / (n / 2))) }
    ;(takes[who] ??= []).push({ midi: Number(midi), buffer, level })
  }))
  const seat: Record<string, [pan: number, wet: number]> = { piano: [0, 0.3], violin: [-0.4, 0.55], viola: [0.12, 0.5], cello: [0.36, 0.45], bass: [0.25, 0.35], timpani: [-0.1, 0.6] }
  const desks = new Map<string, AudioNode>()
  const desk = (who: string) => {
    const k = Object.keys(seat).find((s) => who.startsWith(s))!; let d = desks.get(k)
    if (!d) { const p = x.createStereoPanner(); p.pan.value = seat[k][0]; p.connect(orchestra); toHall(p, only === 'electronic' ? 0 : seat[k][1]); desks.set(k, d = p) } return d
  }
  let turn = 0
  const pick = (who: string, midi: number) => { const near = Math.min(...takes[who].map((t) => Math.abs(t.midi - midi))), of = takes[who].filter((t) => Math.abs(t.midi - midi) === near); return of[turn++ % of.length] }
  /** One recorded note, moved to the pitch that is needed, never further than a few half steps. */
  const note = (who: string, midi: number, t: number, len: number, v: number, attack: number, release: number, skip = 0) => {
    const k = pick(who, midi), s = x.createBufferSource(), g = gain(0, desk(who)), peak = v / k.level, pace = 2 ** ((midi - k.midi) / 12)
    s.buffer = k.buffer; s.playbackRate.value = pace; s.connect(g)
    g.gain.setValueAtTime(attack ? 0 : peak, t); if (attack) g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.setValueAtTime(peak, t + Math.max(attack, len)); g.gain.linearRampToValueAtTime(0, t + Math.max(attack, len) + release)
    s.start(t, skip); s.stop(t + Math.max(attack, len) + release + 0.02); return k.buffer.duration / pace
  }
  /** A held note. Longer than one bow, the players change bows, overlapping, as a section does. */
  const hold = (who: string, midi: number, t: number, len: number, v: number, attack: number) => {
    const usable = pick(who, midi).buffer.duration / 2 ** (3 / 12) - 1.4, span = Math.max(1.6, Math.min(5.5, usable))
    for (let s = 0; s < len; s += span) note(who, midi, t + s, Math.min(span, len - s), v, s ? 0.7 : attack, s + span < len ? 0.8 : 0.45, s ? 0.25 : 0)
  }
  const human = () => (rnd() - 0.5) * 0.018, D1 = 26
  // Notes count half steps up from the double bass's low D: 12 is a cello's D, 36 a violin's.
  const bowed = (m: number) => (m < 38 ? 'bass' : m < 56 ? 'cello' : m < 64 ? 'viola' : 'violin')
  const bow = (b: number, len: number, n: number, v: number) => hold(bowed(D1 + n), D1 + n, Math.max(0, T(b) + human()), len * B, v * 0.34, Math.min(0.5, len * B * 0.25))
  const spic = (b: number, n: number, v: number) => { const m = D1 + n; note(m < 38 ? 'bassspic' : m < 58 ? 'cellospic' : 'violinspic', m, T(b) + human() * 0.5, 0.5, v * 0.42 * (0.9 + rnd() * 0.2), 0, 0.15) }
  const piano = (b: number, n: number, v: number, len = 2.4) => note('piano', D1 + n, T(b) + human() * 0.6, len, v * 0.4 * (0.94 + rnd() * 0.12), 0, 0.9)
  const pizz = (b: number, n: number, v: number) => { const m = D1 + n; note(m < 43 ? 'basspizz' : 'cellopizz', Math.min(m, 80), T(b) + human() * 0.6, 0.9, v * 0.4, 0, 0.3) }
  const drum = (b: number, v: number, which = 1) => note('timpani', which, T(b), 2.4, v * 0.28, 0, 0.8)
  const run = (b0: number, b1: number, chord: number[], step: number, v0: number, v1: number) => { for (let i = 0, b = b0; b < b1 - 0.01; b += step, i++) spic(b, chord[[0, 2, 3, 4, 3, 2, 1, 2][i % 8]], (v0 + (v1 - v0) * (b - b0) / (b1 - b0)) * (i % 4 ? 0.75 : 1)) }
  /** Tremolo: bows shaking fast, growing from v0 to v1. */
  const trem = (b0: number, b1: number, notes: number[], v0: number, v1: number) => {
    for (const n of notes) {
      const m = D1 + n, who = m < 57 ? 'cellotrem' : 'violintrem', t0 = T(b0), len = T(b1) - t0, parts = Math.max(1, Math.round(len / 1.5))
      for (let i = 0; i < parts; i++) { const u = (i + 1) / parts; note(who, m, t0 + (i * len) / parts, len / parts, 0.5 * v0 * (v1 / v0) ** u, i ? 0.5 : 0.8, i < parts - 1 ? 0.55 : 0.06, i ? 0.4 : 0) }
    }
  }
  const marc = (b: number, notes: number[], v: number) => { for (const n of notes) { spic(b, n, v * 1.5); bow(b, 0.6, n, v) } }
  const drive = (b0: number, b1: number, root: (b: number) => number) => {
    for (let b = b0; b < b1; b++) for (let q = 0; q < 4; q++) { const r = root(b); spic(b + q / 4, 12 + r, q ? 0.2 : 0.34); spic(b + q / 4, [24, 24, 31, 24][q] + r, q ? 0.16 : 0.26) }
    for (let b = b0; b < b1; b += 4) { const r = root(b), len = Math.min(3.9, b1 - b); bow(b, len, r, 0.3); bow(b, len, 12 + r, 0.2); for (const q of [0, 1.5, 3]) if (b + q < b1) marc(b + q, [24 + r, 31 + r, 36 + r], 0.12) }
  }
  const major = (b: number, len: number, v: number, _?: number) => { for (const [n, k] of [[0, 0.8], [12, 1], [24, 0.7], [28, 0.6], [31, 0.6], [36, 0.45], [40, 0.4]]) bow(b, len, n, v * k) }

  // ---- the doors ----
  const boom = (b: number, v = 1, len = 2.4) => {
    const t = T(b), g = gain(0, comp); env(g.gain, t, v * 0.5, 0.004, len); toHall(g, 0.25); osc('sine', 88, t, len + 0.1, g).frequency.exponentialRampToValueAtTime(34, t + 0.4)
    const n = gain(0, comp); env(n.gain, t, v * 0.16, 0.002, 0.35); toHall(n, 0.6); hiss(t, 0.4, filt('lowpass', 900, 0.6, n)); if (v > 0.5) drum(b, v)
  }
  const steel = (b: number, v = 0.25, f = 210) => { const t = T(b), g = gain(0, comp); env(g.gain, t, v * 0.45, 0.001, 0.5); toHall(g, 0.9); for (const [k, a] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.93, 0.18]]) osc('sine', f * k, t, 0.6, gain(a * 0.4, g)) }
  /** A door sliding: air, and a soft stop at the end. */
  const slide = (b: number, v = 1) => {
    const t = T(b), g = gain(0, comp); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * v, t + 0.25); g.gain.linearRampToValueAtTime(0, t + 0.95); toHall(g, 0.5)
    const f = filt('bandpass', 260, 1.4, g); f.frequency.setValueAtTime(240, t); f.frequency.linearRampToValueAtTime(620, t + 0.9); hiss(t, 1, f); steel(b + 1.8, 0.1 * v, 190)
  }
  const beep = (b: number, notes: number[], v = 0.05) => notes.forEach((n, i) => { const t = T(b) + i * 0.11, g = gain(0, comp); env(g.gain, t, v, 0.004, 0.16); toHall(g, 0.4); osc('sine', n, t, 0.2, g) })


  // ---- the machine underneath ----
  const machine = gain(only === 'orchestra' ? 0 : 1, comp), pump = gain(1, machine), beat = gain(1, machine)
  // Echoes of the sequence, three sixteenths apart, one side and then the other.
  const send = gain(0.34, pump); { const l = x.createDelay(2), r = x.createDelay(2), a = x.createStereoPanner(), b = x.createStereoPanner(); l.delayTime.value = 0.375; r.delayTime.value = 0.375; a.pan.value = -0.7; b.pan.value = 0.7; const soft = filt('lowpass', 2400, 0.5, l); soft.connect(l); const input = gain(1, soft); send.disconnect(); send.connect(input); l.connect(a); l.connect(r); r.connect(b); r.connect(gain(0.42, l)); a.connect(pump); b.connect(pump); toHall(a, 0.2) }
  const kick = (b: number, v: number) => {
    const t = T(b), g = gain(0, beat); env(g.gain, t, v * 0.4, 0.002, 0.22); osc('sine', 130, t, 0.26, g).frequency.exponentialRampToValueAtTime(47, t + 0.07)
    // Everything electronic leans back for a moment under the kick.
    pump.gain.setValueAtTime(1, t); pump.gain.linearRampToValueAtTime(0.45, t + 0.015); pump.gain.linearRampToValueAtTime(1, t + 0.3)
  }
  const tick = (b: number, v: number, len = 0.03) => { const t = T(b), g = gain(0, beat); env(g.gain, t, v * 0.16, 0.001, len); hiss(t, len + 0.02, filt('highpass', 8500, 0.8, g)) }
  /** One short synth note: two detuned saws through a filter that snaps shut. */
  const pulse = (b: number, n: number, v: number, cut: number, len = 0.13, q = 7) => {
    const t = T(b), g = gain(0, pump); env(g.gain, t, v * 0.2, 0.003, len); if (n > 14) g.connect(send)
    const f = filt('lowpass', cut, q, g); f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(90, cut * 0.18), t + len)
    for (const c of [-7, 7]) { const o = osc('sawtooth', 36.708 * 2 ** (n / 12), t, len + 0.05, f); o.detune.value = c }
  }
  const PATTERN = [0, 12, 0, 7, 12, 0, 15, 12, 0, 12, 7, 0, 19, 12, 7, 15]
  interface Groove { seq?: [number, number]; cut?: [number, number]; bass?: number; kick?: number; tick?: number; third?: number }
  /** Runs the machine over a stretch: levels and brightness move from the first number to the second. */
  const groove = (b0: number, b1: number, root: number, o: Groove) => {
    for (let k = Math.ceil(b0 * 4 - 0.001); k < b1 * 4 - 0.001; k++) {
      const b = k / 4, u = (b - b0) / (b1 - b0), on = k % 4 === 0, mv = (p: [number, number]) => p[0] + (p[1] - p[0]) * u, step = PATTERN[k % 16]
      if (o.seq) pulse(b, 24 + root + (step === 15 ? 12 + (o.third ?? 3) : step), mv(o.seq) * (on ? 1 : 0.72), mv(o.cut ?? [500, 500]))
      if (o.bass && k % 4 !== 0 && k % 2 === 0) pulse(b, 12 + root, o.bass * 1.5, 340, 0.19, 3)
      if (o.kick && on) kick(b, o.kick)
      if (o.tick) { if (k % 4 === 2) tick(b, o.tick, 0.05); else if (k % 2) tick(b, o.tick * 0.35) }
    }
  }
  /** A slow breath of filtered noise that opens into the next part. */
  const riser = (b0: number, b1: number, v: number) => { const t0 = T(b0), t1 = T(b1), g = gain(0, machine); g.gain.setValueAtTime(0.0005, t0); g.gain.exponentialRampToValueAtTime(v, t1 - 0.02); g.gain.linearRampToValueAtTime(0, t1); const f = filt('bandpass', 300, 1.4, g); f.frequency.setValueAtTime(300, t0); f.frequency.exponentialRampToValueAtTime(5200, t1); hiss(t0, t1 - t0, f) }
  /** Two low square waves drifting against each other. */
  const drone = (b0: number, b1: number, n: number, v: number, c0: number, c1: number) => { const t = T(b0), e = T(b1), g = gain(0, pump); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.075, t + Math.min(2, (e - t) / 2)); g.gain.setValueAtTime(v * 0.075, e - 0.4); g.gain.linearRampToValueAtTime(0, e); const f = filt('lowpass', c0, 3, g); f.frequency.setValueAtTime(c0, t); f.frequency.exponentialRampToValueAtTime(c1, e); for (const c of [-8, 9]) { const o = osc('sawtooth', 36.708 * 2 ** (n / 12), t, e - t, f); o.detune.value = c } }

  const DM = [36, 40, 43, 48, 52], MAJ = [7, 12, 16, 14, 12, 9, 7], MIN = [7, 12, 15, 14, 12, 8, 7]
  /** The beat at which a scene starts, plus some seconds. */
  const at = (cue: keyof typeof cues, plus = 0) => (cues[cue] + plus) * 2
  // The film's tune. It is heard whole when things are right, and bent when they are not.
  const tune = (b: number, notes: number[], gap: number, v: number, up = 36) => notes.forEach((n, i) => piano(b + i * gap, up + n, v * (i === 2 ? 1.15 : 1), gap * B + 1.2))

  // The closed vault: a low note, and the door refusing.
  bow(at('vault'), 14, 0, 0.18); bow(at('vault'), 14, 12, 0.09)
  piano(at('vault', 1), 12, 0.3, 4); piano(at('vault', 3), 19, 0.2, 4); piano(at('vault', 5.4), 12, 0.25, 4)
  steel(at('vault', 4.2), 0.3, 180); boom(at('vault', 4.2), 0.45, 1.2)
  // The normal ask: the tune, warm and sure. The approval opens it up.
  major(at('ask'), 12, 0.1); tune(at('ask', 1), MAJ, 1, 0.3)
  boom(at('ask', 6), 0.6, 1.5); run(at('ask', 6), at('walk'), DM, 0.25, 0.1, 0.18); bow(at('ask', 6), 6, 48, 0.1); piano(at('ask', 6), 12, 0.4, 5); piano(at('ask', 6), 24, 0.3, 5)
  // The walk: an easy step on the piano, and a new chord at every layer.
  const chords: [number, number][] = [[0, 4], [5, 4], [9, 3], [7, 4], [5, 4], [2, 3], [0, 4]], openings = [2.2, 8, 13.5, 19.2, 25.8, 37.5]
  layers.forEach((from, i) => {
    const until = i === 5 ? 32.4 : layers[i + 1] ?? BACK, [r, third] = chords[i], b0 = at('walk', from), len = (until - from) * 2, grow = 1 + i * 0.07
    bow(b0, len, r > 4 ? r : 12 + r, 0.17 * grow); bow(b0, len, 24 + r, 0.12 * grow); bow(b0, len, 24 + r + third, 0.08 * grow); bow(b0, len, 24 + r + 7, 0.08 * grow)
    for (let k = 0; k < len - 0.5; k++) piano(b0 + k, [24, 31, 36, 36 + third, 43, 36 + third, 36, 31][k % 8] + (r > 6 ? r - 12 : r) + (k % 8 > 1 && r > 6 ? 12 : 0), k % 4 ? 0.13 : 0.19, 1.6)
    if (from > 0) pizz(b0, 12 + (r > 6 ? r - 12 : r) + (r > 6 ? 12 : 0), 0.3)
  })
  // The violins sing the tune across the layers, one long note at a time.
  for (const [s, len, n] of [[5, 5.3, 45], [10.5, 5.3, 45], [16, 3, 43], [19, 3, 47], [22, 3.5, 48], [25.5, 3, 52]]) bow(at('walk', s), len * 2, n, 0.075)
  for (const o of openings) { slide(at('walk', o)); beep(at('walk', o - 0.4), [784, 1175]); steel(at('walk', o), 0.12, 260) }
  // The wrong turn: it darkens, stops dead, and only then finds its way again.
  trem(at('walk', 30.8), at('walk', 32.8), [25, 31, 37], 0.02, 0.17); boom(at('walk', 32.8), 0.85, 1.6); steel(at('walk', 32.8), 0.5, 120); marc(at('walk', 32.8), [1, 13, 19], 0.2); piano(at('walk', 32.8), 1, 0.4, 3); beep(at('walk', 32.95), [233, 196], 0.07)
  for (const [k, n] of [24, 31, 33, 36, 37, 40].entries()) piano(at('walk', 35) + k, 7 + n - 7, 0.14 + k * 0.012, 1.4)
  bow(at('walk', 35), 11, 7, 0.17); bow(at('walk', 35), 11, 31, 0.1); bow(at('walk', 37.5), 6, 47, 0.13); bow(at('walk', 37.5), 6, 40, 0.12)
  // The API answers, and the tune walks all the way home.
  marc(at('walk', 40.5 + 2), [12, 24, 31, 36, 40], 0.1); bow(at('walk', 42.5), 6, 48, 0.1)
  const back = at('walk', BACK), length = (HOME - BACK) * 2
  for (const [k, [r, third]] of ([[0, 4], [7, 4], [9, 3], [5, 4]] as const).entries()) {
    const b = back + (k * length) / 4, l = length / 4; bow(b, l, r > 4 ? r : 12 + r, 0.2); bow(b, l, 24 + r, 0.13); bow(b, l, 24 + r + third, 0.1)
    for (let q = 0; q < l - 0.3; q += 0.5) piano(b + q, 36 + (r > 6 ? r - 12 : r) + [12, 7, third, 0][(q * 2) % 4], 0.13, 1)
  }
  for (const [k, n] of [55, 52, 50, 48].entries()) bow(back + (k * length) / 4, length / 4, n, 0.11)
  major(at('walk', HOME), 5.6, 0.13); piano(at('walk', HOME), 24, 0.3, 3); piano(at('walk', HOME), 52, 0.22, 3); beep(at('walk', HOME - 0.3), [784, 1175, 1568], 0.04)
  // Time's up: the door shuts.
  boom(at('lock', 1), 1, 3); steel(at('lock', 1), 0.5, 130); bow(at('lock', 1), 8, 0, 0.2); bow(at('lock', 1), 8, 12, 0.1); piano(at('lock', 1), 0, 0.5, 6); piano(at('lock', 1), 12, 0.35, 6)
  // Night: almost nothing. One high note, like a clock.
  bow(at('night'), 12, 0, 0.1); bow(at('night', 1), 10, 60, 0.02)
  for (let s = 1; s < cues.odds - cues.night; s++) piano(at('night', s), 55, 0.07, 1.4)
  // The bait: the tune turns minor, and two notes that don't belong together grow under it.
  bow(at('bait'), 18, 0, 0.14); trem(at('bait'), at('odds'), [24, 30], 0.004, 0.16); trem(at('bait', 3), at('odds'), [42, 49], 0.004, 0.1)
  tune(at('bait', 1), MIN, 2, 0.2, 24); marc(at('bait', 4.5), [1, 13], 0.2); piano(at('bait', 4.5), 1, 0.4, 5)
  // The odds: no, no, no... yes.
  for (let i = 0; i < 20; i++) pizz(at('odds', 0.8) + i * 0.5, 36 + (i % 2 ? 7 : 0), 0.1 + i * 0.004)
  marc(at('odds', 6), [0, 1, 12, 13, 18], 0.26); boom(at('odds', 6), 0.6, 1.5); piano(at('odds', 6), 1, 0.5, 4); piano(at('odds', 6), 13, 0.4, 4); trem(at('odds', 6), at('search'), [25, 31], 0.05, 0.14)
  // The search: fast and anxious.
  drive(at('search'), at('asks'), (b) => (b < at('search', 4) ? 0 : 1))
  for (let s = 0; s < 7; s++) piano(at('search', s), s < 4 ? 12 : 13, 0.32, 1.5)
  // The countdown: a heartbeat under a rising shiver, then nothing.
  bow(at('asks'), 18, 0, 0.2); trem(at('asks'), at('timeout'), [36, 43, 48, 55], 0.004, 0.13)
  for (let s = 0; s < 9; s += s < 6 ? 1 : 0.5) { pizz(at('asks', s), 12, 0.4); piano(at('asks', s), 0, 0.3, 1.2) }
  // Timeout: silence, then the tune again, slowly, in the major.
  major(at('timeout', 2), 8, 0.1); tune(at('timeout', 2), MAJ.slice(0, 4), 2, 0.24)
  // What stayed sealed: slow and sure, one chord a vault.
  for (const [i, [r, m1, m2]] of [[0, 4, 7], [-3, 4, 2], [5, 7, 9], [7, 11, 9], [0, 12, 12]].entries()) {
    const b = at('hall', i * 2.4)
    marc(b, [12 + r, 24 + r, 31 + r], 0.14); steel(b, 0.16, 200); bow(b, 4.8, r < 0 ? 12 + r : r, 0.26); bow(b, 4.8, 12 + r, 0.14)
    bow(b, 2.4, 24 + m1, 0.16); bow(b + 2.4, 2.4, 24 + m2, 0.16); piano(b, 36 + m1, 0.24); piano(b + 2.4, 36 + m2, 0.24)
  }
  major(at('hall', 12), 4, 0.12)
  // Morning: the whole tune, at ease.
  major(at('morning'), 12, 0.1); tune(at('morning', 0.8), MAJ, 1.4, 0.3); for (const [i, n] of [48, 52, 55].entries()) bow(at('morning', 1) + i * 3, 3, n, 0.07)
  // The answer, unspoken: the lock closes.
  boom(at('savior', 0.8), 1.1, 4); marc(at('savior', 0.8), [0, 12, 24, 28, 31, 36], 0.22); piano(at('savior', 0.8), 0, 0.6, 8.5); piano(at('savior', 0.8), 12, 0.45, 8.5); tune(at('savior', 1.1), [12, 16, 19, 24], 0.5, 0.3)
  for (const [n, v] of [[0, 0.2], [12, 0.14], [24, 0.1], [28, 0.08], [31, 0.08], [36, 0.07], [40, 0.06], [43, 0.06], [48, 0.05]]) bow(at('savior', 0.8), 14.5, n, v)
  { const t = T(at('savior', 2.3)); for (const [d, f] of [[0, 1900], [0.07, 1250]]) { const g = gain(0, comp); env(g.gain, t + d, 0.4, 0.001, 0.05); toHall(g, 0.6); hiss(t + d, 0.08, filt('bandpass', f, 5, g)) } steel(at('walk', 43.05), 0.22, 520); boom(at('walk', 43.05), 0.6, 2.6) }
  steel(at('savior', 2.35), 0.2, 520)
  // Held a little longer, the tune says goodbye.
  for (const [i, n] of [43, 40, 36].entries()) piano(at('savior', 5) + i * 1.5, n, 0.16, 3)

  // ---- the machine's part ----
  // The closed vault: only a hum. The approval wakes the sequence.
  drone(at('vault'), at('ask'), 12, 0.5, 90, 260); riser(at('ask', 4), at('ask', 6), 0.05)
  groove(at('ask', 6), at('walk'), 0, { seq: [0.25, 0.5], cut: [400, 900], third: 4 })
  // The circuit: it starts as a trickle, and every layer adds a part.
  const add: Groove[] = [{ seq: [0.4, 0.5], cut: [420, 600] }, { seq: [0.5, 0.55], cut: [560, 800], bass: 0.5 }, { seq: [0.55, 0.6], cut: [700, 950], bass: 0.6, tick: 0.5 }, { seq: [0.6, 0.65], cut: [850, 1300], bass: 0.7, kick: 0.7, tick: 0.6 }, { seq: [0.65, 0.7], cut: [1100, 1800], bass: 0.75, kick: 0.75, tick: 0.75 }]
  add.forEach((g, i) => groove(at('walk', layers[i]), at('walk', layers[i + 1]), chords[i][0] > 6 ? chords[i][0] - 12 : chords[i][0], { ...g, third: chords[i][1] }))
  groove(at('walk', layers[5]), at('walk', 32.8), 2, { seq: [0.6, 0.85], cut: [900, 3200], bass: 0.75, kick: 0.75, tick: 0.7 }); riser(at('walk', 30.3), at('walk', 32.8), 0.09)
  // Refused: the machine stops dead. It creeps back, and the right switch lets it run.
  drone(at('walk', 32.9), at('walk', 35.4), 1, 0.7, 700, 90)
  groove(at('walk', 35.5), at('walk', 37.5), -5, { seq: [0.2, 0.6], cut: [300, 1200], third: 4 })
  groove(at('walk', 37.5), at('walk', layers[6]), -5, { seq: [0.65, 0.7], cut: [1300, 1700], bass: 0.75, kick: 0.8, tick: 0.75, third: 4 })
  groove(at('walk', layers[6]), at('walk', BACK), 0, { seq: [0.6, 0.45], cut: [1700, 700], bass: 0.6, kick: 0.7, tick: 0.6, third: 4 })
  ;([[0, 4], [-5, 4], [-3, 3], [5, 4]] as const).forEach(([root, third], k) => groove(back + (k * length) / 4, back + ((k + 1) * length) / 4, root, { seq: [0.6, 0.65], cut: [1000 + k * 250, 1250 + k * 250], bass: 0.7, kick: 0.75, tick: 0.7, third }))
  groove(at('walk', HOME), at('lock', 0.9), 0, { seq: [0.5, 0.15], cut: [900, 300], third: 4 })
  // Night: a machine idling in the dark.
  drone(at('night'), at('odds'), 12, 0.45, 80, 420); for (let k = 0; k < 24; k++) if (k % 5 !== 3) pulse(at('night', 1) + k * 0.75, [36, 43, 48][k % 3], 0.16, 1500, 0.05, 12)
  groove(at('bait', 3), at('odds'), 0, { seq: [0.12, 0.5], cut: [260, 850] }); groove(at('odds', 0.8), at('odds', 6), 0, { seq: [0.35, 0.55], cut: [500, 1500], tick: 0.4 }); riser(at('odds', 3.5), at('odds', 6), 0.07)
  // The search: the beat is back, and it is after something.
  groove(at('search'), at('search', 4), 0, { seq: [1, 1.1], cut: [1300, 1900], bass: 1.1, kick: 1.35, tick: 0.85 }); groove(at('search', 4), at('asks'), 1, { seq: [1.1, 1.2], cut: [1900, 2600], bass: 1.1, kick: 1.35, tick: 0.9 })
  // The countdown: a heartbeat, and a filter that keeps opening until nobody answers.
  for (let s = 0; s < 9; s++) { kick(at('asks', s), 0.8); kick(at('asks', s + 0.25), 0.4) } groove(at('asks', 1), at('timeout'), 0, { seq: [0.25, 1.1], cut: [240, 3000] }); riser(at('asks', 5), at('timeout'), 0.1)
  // What stayed sealed: half speed, wide and calm.
  for (const [i, root] of [0, -3, 5, -5, 0].entries()) { const b = at('hall', i * 2.4); kick(b, 0.8); kick(b + 2.5, 0.45); groove(b, b + 4.8, root, { seq: [0.4, 0.45], cut: [700, 900], tick: i ? 0.4 : 0, third: i === 1 ? 3 : 4 }) }
  groove(at('hall', 12), at('morning'), 0, { seq: [0.4, 0.15], cut: [800, 300], third: 4 })
  groove(at('morning', 1), at('savior'), 0, { seq: [0.16, 0.22], cut: [420, 600], third: 4 })
  drone(at('savior', 0.8), at('savior', 8.6), 0, 0.7, 500, 80)

  const r = await x.startRendering(), L = r.getChannelData(0), R = r.getChannelData(1), n = L.length, v = new DataView(new ArrayBuffer(44 + n * 4))
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true)
  const s16 = (f: number) => Math.max(-1, Math.min(1, f)) * 32000
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, s16(L[i]), true); v.setInt16(46 + i * 4, s16(R[i]), true) }
  return new Blob([v.buffer], { type: 'audio/wav' })
}
