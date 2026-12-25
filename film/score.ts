// The film's clock: when each scene starts, in seconds. Picture and music both read it.
export const cues = { vault: 0, ask: 7, walk: 16, lock: 74.5, night: 79.5, bait: 85.5, odds: 94.5, search: 102.5, asks: 109.5, timeout: 118.5, hall: 124.5, morning: 138.5, savior: 144.5, end: 154 }
/** The music counts in half seconds. */
export const B = 0.5, LEAD = 0, SECONDS = cues.end
/** The walk: when each layer is reached, in seconds from its start. The sixth holds the wrong turn. */
export const layers = [0, 5, 10.5, 16, 22, 28.5, 40.5], BACK = 45.5, HOME = 55.5
