// Records the film from its own build, so the site can be edited meanwhile. Needs Chrome and ffmpeg.
//   node film/record.mjs            both cuts, into public/film/
//   node film/record.mjs look 32 50 [--tall]   stills at those beats, into film/out/
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'

const out = new URL('./out/', import.meta.url).pathname, args = process.argv.slice(2), FPS = 30
mkdirSync(out, { recursive: true })
const root = new URL('..', import.meta.url).pathname, dist = `${out}site-${process.pid}`, port = 5290 + (process.pid % 50)
await build({ root, configFile: false, base: './', publicDir: false, logLevel: 'error', build: { outDir: dist, emptyOutDir: true, target: 'esnext', chunkSizeWarningLimit: 2000, rollupOptions: { input: `${root}film.html` } } })
const server = await preview({ root, configFile: false, logLevel: 'error', build: { outDir: dist }, preview: { port, strictPort: true, host: '127.0.0.1' } })
const browser = await chromium.launch({ channel: process.env.FILM_BROWSER ? undefined : 'chrome', executablePath: process.env.FILM_BROWSER, args: ['--use-angle=metal', '--enable-gpu'] })
const open = async (tall) => {
  const p = await browser.newPage(); p.on('pageerror', (e) => console.log('error', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text()))
  await p.goto(`http://127.0.0.1:${port}/film.html${tall ? '?tall' : ''}`); await p.waitForFunction(() => window.film, null, { timeout: 30000 }); return p
}
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...a])
const sound = async (only) => { const p = await open(false); writeFileSync(`${out}film${only ? `-${only}` : ''}.wav`, Buffer.from(await p.evaluate((o) => window.film.sound(o), only), 'base64')); await p.close() }

if (args[0] === 'look') {
  const tall = args.includes('--tall'), p = await open(tall)
  for (const b of args.slice(1).filter((a) => !a.startsWith('--'))) writeFileSync(`${out}look-${tall ? 't' : 'w'}-${b.padStart(5, '0')}.jpg`, Buffer.from(await p.evaluate((n) => window.film.at(n), Number(b)), 'base64'))
} else if (args[0] === 'sound') await sound(args[1])
else {
  const cut = async (tall) => {
    const name = tall ? 'tall' : 'wide', parts = 3, pages = await Promise.all(Array.from({ length: parts }, () => open(tall))), total = await pages[0].evaluate(() => window.film.frames)
    await Promise.all(pages.map(async (p, i) => {
      const f = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-pix_fmt', 'yuv420p', `${out}${name}-${i}.mkv`], { stdio: ['pipe', 'inherit', 'inherit'] })
      const done = new Promise((ok) => f.on('close', ok)), from = Math.round((total * i) / parts), to = Math.round((total * (i + 1)) / parts)
      for (let n = from; n < to; n++) { const j = Buffer.from(await p.evaluate((k) => window.film.frame(k), n), 'base64'); if (!f.stdin.write(j)) await new Promise((ok) => f.stdin.once('drain', ok)); if ((n - from) % 150 === 0) console.log(name, i, n - from, '/', to - from) }
      f.stdin.end(); await done; await p.close()
    }))
    writeFileSync(`${out}${name}.txt`, pages.map((_, i) => `file '${name}-${i}.mkv'`).join('\n')); ff('-f', 'concat', '-safe', '0', '-i', `${out}${name}.txt`, '-c', 'copy', `${out}${name}.mkv`)
  }
  if (args[0] !== '--tall') await cut(false)
  if (args[0] !== '--wide') await cut(true)
}
await browser.close(); await server.close(); rmSync(dist, { recursive: true })
