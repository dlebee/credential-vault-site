// The film's clock. Picture and sound are both written in beats, so every cut lands.
// The first drop is at beat 32; the film starts well before beat 0, for a long, slow build.
export const BPM = 140, B = 60 / BPM, LEAD = 24, BEATS = 128, SECONDS = (LEAD + BEATS) * B
/** Hits that shake the picture: [beat, strength]. */
export const hits: [number, number][] = [[8, 0.25], [12, 0.3], [16, 0.35], [19, 0.4], [32, 1], [36, 0.35], [38, 0.35], [40, 0.5], [44, 0.3], [56, 1], [58, 0.4], [60, 0.4], [78, 0.35], [80, 1.3], [84, 0.4], [88, 0.4], [92, 0.4], [104, 0.9], [108, 0.4], [112, 1.5]]
/** Time itself: [beat, film seconds]. Flat stretches are the freezes. */
export const clock: [number, number][] = [[-LEAD, 0], [8, 3.5], [16, 6], [28, 11], [31, 14.5], [32, 15], [48, 23.5], [48.35, 23.6], [55.7, 23.68], [56, 23.8], [64, 27.5], [80, 32], [95.6, 41], [96, 41.1], [103.6, 41.2], [104, 41.4], [112, 47], [128, 52]]
