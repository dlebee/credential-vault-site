// The story the banner plays on a loop, in seconds.
export const LENGTH = 20
const ramp = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export const beats = [
  { at: 0, state: 'locked', text: 'Your logins are sealed. Agents can’t reach them.' },
  { at: 5, state: 'asks', text: 'An agent asks to open your work vault.' },
  { at: 8, state: 'you', text: 'You approve with a touch.' },
  { at: 9.6, state: 'open', text: 'The vault is open for 5 minutes.' },
  { at: 16, state: 'locked', text: 'Time’s up. Locked again.' },
] as const

export const beatAt = (film: number) => { const t = film % LENGTH; return beats.findLastIndex((b) => t >= b.at) }

/** 0 shut, 1 open. */
export const openness = (film: number) => { const t = film % LENGTH; return ramp(9.4, 11.4, t) * (1 - ramp(15.6, 17.4, t)) }
/** The dials turning and the bolts pulling back. Never jumps when the film loops. */
export const unlocking = (film: number) => { const t = film % LENGTH; return ramp(5.2, 9.2, t) * (1 - ramp(16.6, 19.4, t)) }
