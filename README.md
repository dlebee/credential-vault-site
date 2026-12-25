# Credential Vault website

The public website for [Credential Vault](https://github.com/dlebee/credential-vault). A static Vite and TypeScript page: no analytics, no cookies, no remote fonts or scripts.

```sh
npm ci
npm run dev      # http://127.0.0.1:5199
npm run build    # writes dist/
```

| Path | Content |
| --- | --- |
| `index.html` | All the words on the page |
| `src/film.ts` | The banner's story and its timing |
| `src/scene.ts` | The 3D vault door and the hall behind it (three.js) |
| `src/cell.ts` | What each vault in the hall shows: name, plugins, lock and time left |
| `src/demo.ts` | The simulated agent and shell sessions |
| `src/views.ts` | The window that sweeps between Rules and Activity |
| `src/cinema.ts` | Opens the film with sound when the banner is clicked |
| `film/` | How the film is made: its timing, picture and music. `node film/record.mjs` records it, `film/finish.sh wide` and `tall` make the files the site serves |
| `film/instruments/` | Recorded notes the music is played on, public domain (CC0) |
| `public/film/` | The finished film, wide and tall |
| `public/shots/` | App screenshots, all with made-up test data |

The banner is drawn from two numbers, film time and scroll position, so any frame can be drawn again exactly. In `npm run dev`, `cvShow(12.5, 0)` in the browser console shows one moment.

It plays by itself, has a pause button, and starts paused for people who ask for reduced motion.

Apache-2.0.
