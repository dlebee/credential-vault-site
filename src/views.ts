// Rules and Activity share one window. It sweeps between them in place while it is on
// screen, until someone picks one. The buddy's lock drains as the time passes.
export function startViews() {
  const proof = document.querySelector<HTMLElement>('.proof')!, picture = proof.querySelector('.window')!
  const tabs = [...proof.querySelectorAll<HTMLButtonElement>('.turns button')], frames = [...proof.querySelectorAll<HTMLElement>('.l3 img')]
  let view = 0, turns = 0, timer = 0, picked = matchMedia('(prefers-reduced-motion: reduce)').matches
  const show = (n: number) => {
    view = n; proof.classList.toggle('turned', n === 1)
    tabs.forEach((t, i) => t.setAttribute('aria-pressed', String(i === n)))
    frames.forEach((f, i) => { f.style.opacity = i <= turns % frames.length ? '1' : '0' })
  }
  const next = () => { timer = window.setTimeout(() => { turns++; show(1 - view); next() }, 2000) }
  tabs.forEach((t, i) => t.addEventListener('click', () => { picked = true; clearTimeout(timer); if (i !== view) turns++; show(i) }))
  show(0)
  new IntersectionObserver(([e]) => { clearTimeout(timer); if (e.isIntersecting && !picked) next() }, { threshold: 0.5 }).observe(picture)
}

/** The three systems hop once, one after the other, the first time they are on screen. */
export function startBounce() {
  const cards = document.querySelector<HTMLElement>('.systems')!
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  let timer = 0
  const watch = new IntersectionObserver(([e]) => {
    clearTimeout(timer)
    // A moment's rest first, so it is seen after the page has stopped moving.
    if (e.isIntersecting) timer = window.setTimeout(() => { watch.disconnect(); cards.classList.add('play') }, 350)
  }, { threshold: 0.35 })
  watch.observe(cards)
}
