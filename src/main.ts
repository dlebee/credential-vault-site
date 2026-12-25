import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import { LENGTH, beatAt, beats } from './film.ts'
import { startDemo, startShell } from './demo.ts'
import { startCinema } from './cinema.ts'
import { startBounce, startViews } from './views.ts'

const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const journey = $<HTMLElement>('.journey'), stage = $<HTMLElement>('.stage'), bar = $<HTMLElement>('.bar')
const beat = $<HTMLElement>('.beat'), track = $<HTMLElement>('.track i'), play = $<HTMLButtonElement>('.play'), cinema = $<HTMLDialogElement>('.cinema')

let film = 1.5, playing = !calm.matches, scroll = 0, shown = 0, last = 0, dirty = true, line = -1
const pointer = { x: 0, y: 0 }, eased = { x: 0, y: 0 }

const progress = () => Math.min(1, Math.max(0, -journey.getBoundingClientRect().top / (journey.offsetHeight - innerHeight)))
const layers = [...document.querySelectorAll<HTMLElement>('[data-depth]')]

function onScroll() {
  scroll = progress(); dirty = true
  bar.classList.toggle('solid', scroll > 0.015)
  stage.style.setProperty('--shade', String(Math.max(0, 1 - scroll * 4)))
  if (!calm.matches) for (const l of layers) {
    const r = l.parentElement!.getBoundingClientRect()
    if (r.bottom > -300 && r.top < innerHeight + 300) l.style.setProperty('--y', `${((innerHeight / 2 - (r.top + r.height / 2)) * Number(l.dataset.depth)).toFixed(1)}px`)
  }
}

function caption() {
  const i = beatAt(film)
  if (i !== line) { line = i; beat.textContent = beats[i].text }
  track.style.transform = `scaleX(${(film % LENGTH) / LENGTH})`
}

function setPlaying(on: boolean) {
  playing = on
  play.setAttribute('aria-pressed', String(!on)); play.setAttribute('aria-label', on ? 'Pause the film' : 'Play the film')
}
play.addEventListener('click', () => setPlaying(!playing))
calm.addEventListener('change', () => setPlaying(!calm.matches))
addEventListener('scroll', onScroll, { passive: true })
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !calm.matches) { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1 } }, { passive: true })

// "See an agent ask" takes the scenic route: down through the door and the hall,
// resting at each step, to the demo. Any scroll, touch or key hands control back.
let tour = 0, nudge = 0
function endTour() { cancelAnimationFrame(tour); tour = 0; nudge = 0 }
// A trackpad keeps sending small wheel events after the fingers leave it: only a real scroll counts.
addEventListener('wheel', (e) => { if (tour && (nudge += Math.abs(e.deltaY)) > 160) endTour() }, { passive: true })
for (const e of ['touchmove', 'pointerdown', 'keydown']) addEventListener(e, () => { if (tour) endTour() }, { passive: true })
type Key = [at: number, y: number]
/** Scrolls through the keys without stopping between them; a key repeated at a later time rests there. */
function ride(keys: Key[], last: () => number, done: () => void) {
  endTour()
  const pace = (i: number) => { const p = keys[i - 1], n = keys[i + 1], k = keys[i]; return !p || !n || p[1] === k[1] || n[1] === k[1] ? 0 : (n[1] - p[1]) / (n[0] - p[0]) }
  let start = 0
  const step = (now: number) => {
    start ||= now
    // Measured again at every frame, in case the page's height changes on the way.
    keys[keys.length - 1][1] = last()
    const t = now - start, i = Math.max(0, keys.findIndex((k, n) => n > 0 && t < k[0]) - 1)
    if (t >= keys[keys.length - 1][0]) { scrollTo({ top: last(), behavior: 'instant' }); endTour(); done(); return }
    const [t0, y0] = keys[i], [t1, y1] = keys[i + 1], h = t1 - t0, k = (t - t0) / h, k2 = k * k, k3 = k2 * k
    scrollTo({ top: (2 * k3 - 3 * k2 + 1) * y0 + (k3 - 2 * k2 + k) * h * pace(i) + (3 * k2 - 2 * k3) * y1 + (k3 - k2) * h * pace(i + 1), behavior: 'instant' })
    tour = requestAnimationFrame(step)
  }
  tour = requestAnimationFrame(step)
}
const at = (e: Element) => e.getBoundingClientRect().top + scrollY
const stepsAhead = () => [...document.querySelectorAll<HTMLElement>('.step > div')].map((d) => at(d) + d.offsetHeight / 2 - innerHeight / 2).filter((y) => y > scrollY + 1)
const plain = (e: MouseEvent) => !calm.matches && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.button
const arrive = (id: string) => () => { history.pushState(null, '', id); $<HTMLElement>(id).focus({ preventScroll: true }) }

$<HTMLAnchorElement>('.scenic').addEventListener('click', (e) => {
  if (!plain(e)) return
  e.preventDefault()
  const keys: Key[] = [[0, scrollY]]
  for (const y of stepsAhead()) { const t = keys[keys.length - 1][0] + 2000; keys.push([t, y], [t + 700, y]) }
  keys.push([keys[keys.length - 1][0] + 2000, 0])
  const h = $('#demo h2')
  ride(keys, () => at(h) - bar.offsetHeight - Math.min(48, innerHeight * 0.05), arrive('#demo'))
})
// Download: the same way at a brisk pace, slow enough to see the door and the hall, then straight down.
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href="#download"]')) a.addEventListener('click', (e) => {
  const [, door, hall] = stepsAhead()
  if (!plain(e) || !hall) return
  e.preventDefault()
  const cards = $<HTMLElement>('#download .systems')
  const end = () => Math.min(at(cards) + cards.offsetHeight + 40 - innerHeight, at(cards) - bar.offsetHeight - 24, document.documentElement.scrollHeight - innerHeight)
  ride([[0, scrollY], [1900, door], [3800, hall], [5400, 0]], end, arrive('#download'))
})

async function banner() {
  const canvas = $<HTMLCanvasElement>('.stage canvas')
  const [{ createScene }] = await Promise.all([import('./scene.ts'), document.fonts.load('600 62px "Space Grotesk Variable"')])
  const scene = createScene(canvas)
  let quality = Math.min(devicePixelRatio, 1.75), slow = 0
  const fit = () => { scene.resize(stage.clientWidth, stage.clientHeight, quality); dirty = true }
  addEventListener('resize', () => { fit(); onScroll() }); fit()
  shown = scroll
  const frame = (now: number) => {
    requestAnimationFrame(frame)
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now
    if (cinema.open || journey.getBoundingClientRect().bottom < 0) return
    if (playing) { film += dt; caption() }
    const settling = Math.abs(scroll - shown) > 0.0002
    // Reduced motion: no glide, the picture steps with the page.
    shown = calm.matches ? scroll : shown + (scroll - shown) * (1 - Math.exp(-dt * 7))
    eased.x += (pointer.x - eased.x) * dt * 3; eased.y += (pointer.y - eased.y) * dt * 3
    if (!playing && !settling && !dirty) return
    dirty = false
    scene.render(film, shown, eased)
    // Slow graphics: draw fewer pixels rather than fewer frames.
    slow = raw > 0.03 && raw < 0.5 ? slow + 1 : Math.max(0, slow - 2)
    if (slow > 40 && quality > 0.7) { quality = Math.max(0.7, quality * 0.75); slow = 0; fit() }
  }
  requestAnimationFrame((t) => { last = t; frame(t); stage.classList.add('on') })
  // For checking a moment, and later for recording the film to a video.
  if (import.meta.env.DEV) Object.assign(window, { cvShow: (f: number, s: number) => { setPlaying(false); film = f; caption(); scene.render(f, s, { x: 0, y: 0 }) } })
}

setPlaying(playing); caption(); onScroll(); startDemo(); startShell(); startViews(); startBounce(); startCinema()
// Without 3D graphics the page keeps its still background.
banner().catch((e) => console.warn('banner unavailable', e))
