// The film with sound. It is only downloaded once someone asks for it.
export function startCinema() {
  const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!
  const hero = $<HTMLElement>('.hero'), room = $<HTMLDialogElement>('.cinema'), video = $<HTMLVideoElement>('.cinema video')
  const go = $<HTMLButtonElement>('.go'), hush = $<HTMLButtonElement>('.hush'), seek = $<HTMLInputElement>('.desk input')
  let idle = 0
  const stir = () => { room.classList.remove('quiet'); clearTimeout(idle); idle = window.setTimeout(() => { if (!video.paused) room.classList.add('quiet') }, 1800) }
  // If the browser refuses to start by itself, the controls are there.
  const play = () => { video.play().catch(() => {}) }
  const toggle = () => { if (video.paused) play(); else video.pause() }

  const start = () => {
    if (room.open) return
    // Phones held upright get their own cut. Turning the phone later keeps the one that is playing.
    const cut = innerHeight > innerWidth * 1.1 ? 'tall' : 'wide', src = `${import.meta.env.BASE_URL}film/${cut}.mp4`
    if (video.getAttribute('src') !== src) video.src = src
    else video.currentTime = 0
    room.showModal(); (document.activeElement as HTMLElement | null)?.blur(); stir(); play()
  }
  hero.addEventListener('click', (e) => {
    const on = e.target as Element
    if (on.closest('.watch') || (!on.closest('a, button') && !getSelection()?.toString())) start()
  })

  $('.leave').addEventListener('click', () => room.close())
  room.addEventListener('close', () => { video.pause(); clearTimeout(idle) })
  video.addEventListener('ended', () => room.close())
  go.addEventListener('click', toggle)
  // A tap first brings the controls back; a click with a mouse pauses.
  video.addEventListener('click', (e) => { if ((e as PointerEvent).pointerType === 'mouse') toggle() })
  room.addEventListener('keydown', (e) => { stir(); if (e.key === ' ' && !(e.target as Element).closest('button')) { e.preventDefault(); toggle() } })
  for (const e of ['pointermove', 'pointerdown', 'focusin']) room.addEventListener(e, stir)
  for (const e of ['play', 'pause']) video.addEventListener(e, () => { go.toggleAttribute('data-paused', video.paused); go.setAttribute('aria-label', video.paused ? 'Play' : 'Pause'); stir() })
  hush.addEventListener('click', () => { video.muted = !video.muted; hush.setAttribute('aria-pressed', String(!video.muted)) })
  video.addEventListener('timeupdate', () => { if (video.duration) seek.value = String(video.currentTime / video.duration) })
  seek.addEventListener('input', () => { if (video.duration) video.currentTime = Number(seek.value) * video.duration })
}
