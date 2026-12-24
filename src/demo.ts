// A simulated agent asking for a vault over MCP. Nothing here talks to a real one.
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e }

export function startDemo() {
  const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
  const chat = $('.chat'), panel = $('.ask'), state = $('.ask-state'), fuse = $('.fuse i')
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-answer]')]
  const show = (e: HTMLElement) => { chat.append(e); chat.scrollTop = chat.scrollHeight }
  const you = (t: string) => show(el('p', 'you', t))
  const agent = (t: string) => show(el('p', 'agent', t))
  const tool = (name: string, input: string, status = '') => {
    const card = el('div', 'call'), head = el('p', 'call-head'), tag = el('span', 'call-state', status)
    head.append(el('b', '', name), tag); card.append(head, el('pre', '', input)); show(card)
    return (status: string, kind: string, output = '') => {
      tag.textContent = status; card.classList.add(kind)
      if (output) card.append(el('pre', 'out', output))
      chat.scrollTop = chat.scrollHeight
    }
  }
  let answer: ReturnType<typeof tool>
  const intro = () => {
    chat.textContent = ''
    you('What pull requests are open?')
    agent('GitHub is in your work vault, and it’s locked. I’ll ask you to open it.')
    answer = tool('credential-vault · unlock_vault', '{ "vault": "work", "minutes": 5,\n  "reason": "list the open pull requests" }', 'Waiting for you')
  }
  const lock = () => { state.textContent = 'Vault locked'; panel.classList.remove('open') }
  intro()

  const countdown = async () => {
    const total = 9000, t0 = performance.now()
    for (;;) {
      const k = Math.min(1, (performance.now() - t0) / total), left = Math.ceil((1 - k) * 300)
      state.textContent = `Open, ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left (sped up)`
      fuse.style.transform = `scaleX(${1 - k})`
      if (k === 1) return
      await wait(80)
    }
  }
  let ran = false
  const run = async (yes: boolean) => {
    buttons.forEach((b) => (b.disabled = true))
    if (ran) { intro(); await wait(600) }
    ran = true
    if (!yes) {
      answer('Denied', 'no', '{ "result": "denied" }'); state.textContent = 'Vault still locked'
      await wait(800); agent('Understood. The vault stays locked, so I’ll carry on without GitHub.')
    } else {
      answer('Approved', 'ok', '{ "result": "unlocked" }'); panel.classList.add('open')
      const clock = countdown()
      await wait(900); const list = tool('Terminal', '$ gh pr list', 'Running')
      await wait(700); list('Done', 'ok', '#214  Retry failed uploads\n#209  Upgrade the base image\n#201  Faster checkout page')
      await wait(900); agent('Three are open. #214 has waited the longest.')
      await wait(1500); you('Can you see my GitHub token?')
      await wait(900); const peek = tool('Terminal', '$ grep oauth_token ~/.config/gh/hosts.yml', 'Running')
      await wait(600); peek('Done', 'ok', 'oauth_token: cv-vault-placeholder')
      await wait(900); agent('No, only a placeholder. The real one never leaves the vault.')
      await clock; lock()
    }
    buttons.forEach((b) => (b.disabled = false))
  }
  const note = $('.ask-note'), yes = buttons.find((b) => b.dataset.answer === 'yes')!
  buttons.forEach((b) => b.addEventListener('click', () => { note.hidden = true; void run(b === yes) }))

  // Someone who scrolls on without answering still sees the story: the demo presses Approve itself.
  let before = scrollY, waiting = 0
  const passing = () => { const r = panel.getBoundingClientRect(), middle = (r.top + r.bottom) / 2; return middle < innerHeight * 0.47 && r.bottom > 120 }
  const onScroll = () => {
    const down = scrollY > before; before = scrollY
    if (ran) { removeEventListener('scroll', onScroll); return }
    if (!down || waiting || !passing()) return
    // Not while the page is only flying past on its way to somewhere else.
    waiting = window.setTimeout(() => {
      waiting = 0
      if (ran || !passing()) return
      note.hidden = false; yes.classList.add('pressed'); setTimeout(() => yes.classList.remove('pressed'), 700)
      void run(true)
    }, 450)
  }
  addEventListener('scroll', onScroll, { passive: true })
}

/** The shell in the app's window types a short session once it is on screen. */
export function startShell() {
  const app = document.querySelector<HTMLElement>('.shell-app')!, pre = app.querySelector('pre')!
  const lines: [string, string][] = [['kubectl config get-contexts -o name', 'prod/aks-prod\nprod/lke-dev'], ['gh pr list', '#214  Retry failed uploads\n#209  Upgrade the base image\n#201  Faster checkout page'], ['', '']]
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const run = async () => {
    pre.textContent = ''
    for (const [cmd, out] of lines) {
      const text = el('span', ''), caret = el('i', 'caret')
      pre.append(el('b', '', 'prod$ '), text, caret)
      if (!cmd) return
      if (!calm) await wait(700)
      for (const ch of cmd) { text.textContent += ch; if (!calm) await wait(34) }
      if (!calm) await wait(350)
      caret.remove(); pre.append('\n' + out + '\n')
    }
  }
  new IntersectionObserver((seen, watch) => { if (seen.some((s) => s.isIntersecting)) { watch.disconnect(); void run() } }, { threshold: 0.4 }).observe(app)
}
