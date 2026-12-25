// The banner: a vault door that agents run into, and the way through it.
// Everything is a function of (film time, scroll), so the same scene can be
// played live, driven by the page, or recorded frame by frame to a video.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import logoSvg from './logo.svg?raw'
import { openness, unlocking } from './film.ts'
import { H, W, drawCell, tone, vaults } from './cell.ts'

const GREEN = 0x5cd699
const TAU = Math.PI * 2
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** A small repeatable random source, so every load and every recording match. */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967296 }
}

function arc(r0: number, r1: number, a0: number, a1: number, depth: number, bevel = 0.035) {
  const s = new THREE.Shape()
  s.absarc(0, 0, r1, a0, a1, false)
  s.absarc(0, 0, r0, a1, a0, true)
  s.closePath()
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20 })
}

interface Moving { node: THREE.Object3D; dir: THREE.Vector2; travel: number; delay: number; z: number }

/** For the recorded film: its own camera and door, in place of the ones the page drives. */
export interface Shot { open: number; work: number; pulled: number; lead: number; follow: number; streams: number; bloom: number; p: number[]; l: number[]; fov: number; roll: number }

export interface Scene {
  world: THREE.Scene
  render(film: number, scroll: number, pointer: { x: number; y: number }, shot?: Shot): void
  resize(w: number, h: number, dpr: number): void
  dispose(): void
}

export function createScene(canvas: HTMLCanvasElement): Scene {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.3
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x040706)
  scene.fog = new THREE.FogExp2(0x040706, 0.021)
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120)
  const random = rng(7)

  // Reflections: a dark studio with a few light strips.
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x020303)
  const strip = (x: number, y: number, z: number, w: number, h: number, color: number, power: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m)
  }
  strip(-7, 7, 6, 9, 1.2, 0xdfeee7, 7)
  strip(8, 3, 7, 1, 9, 0x5cd699, 4)
  strip(-9, -2, 5, 0.8, 8, 0x5cd699, 3)
  strip(2, -8, 5, 10, 0.7, 0x9fd6bb, 1.6)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(studio, 0.02).texture
  scene.environmentIntensity = 1.5

  const steel = new THREE.MeshStandardMaterial({ color: 0x28302d, metalness: 0.95, roughness: 0.36 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x121816, metalness: 0.9, roughness: 0.5 })
  const satin = new THREE.MeshStandardMaterial({ color: 0x3b4541, metalness: 1, roughness: 0.27 })
  const glow = (k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(GREEN).multiplyScalar(k), toneMapped: true })
  const seam = glow(1.6), trim = glow(0.75), tip = glow(2.2)

  const add = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = scene) => { const o = new THREE.Mesh(g, m); parent.add(o); return o }
  const moving: Moving[] = []

  // Wall with a round hole
  {
    const s = new THREE.Shape([new THREE.Vector2(-34, -20), new THREE.Vector2(34, -20), new THREE.Vector2(34, 20), new THREE.Vector2(-34, 20)])
    const hole = new THREE.Path(); hole.absarc(0, 0, 5.55, 0, TAU, true); s.holes.push(hole)
    add(new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, curveSegments: 72 }), dark).position.z = -1
    // Plates on the wall
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, g = 0.018
      add(arc(8.7, 12.6, a + g, a + TAU / 16 - g, 0.16), i % 4 === 1 ? steel : dark).position.z = 0.08
    }
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU
      if (i % 7 !== 3) add(arc(13.1, 17.5, a + 0.012, a + TAU / 28 - 0.012, 0.2), dark).position.z = 0.08
    }
  }
  // Frame
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, g = 0.022
    add(arc(5.75, 7.15, a + g, a + TAU / 12 - g, 0.46), i % 3 ? steel : satin).position.z = 0.05
    add(arc(7.32, 7.38, a + 0.05, a + TAU / 12 - 0.05, 0.05, 0), trim).position.z = 0.12
  }
  // Bolts
  const bolts: { node: THREE.Object3D; a: number }[] = []
  const boltG = new THREE.CylinderGeometry(0.24, 0.24, 1.7, 20), tipG = new THREE.CylinderGeometry(0.245, 0.245, 0.07, 20)
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU, n = new THREE.Group()
    add(boltG, satin, n)
    add(tipG, tip, n).position.y = 0.5
    n.rotation.z = a - Math.PI / 2
    scene.add(n); bolts.push({ node: n, a })
  }

  // Blades that close the hole
  const blades = new THREE.Group(); scene.add(blades)
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * TAU, a1 = a0 + TAU / 8, mid = (a0 + a1) / 2, n = new THREE.Group()
    add(arc(1.2, 5.8, a0 + 0.006, a1 - 0.006, 0.4), steel, n)
    add(arc(4.72, 4.78, a0 + 0.08, a1 - 0.08, 0.06, 0), trim, n).position.z = 0.42
    const edge = add(new THREE.BoxGeometry(4.2, 0.022, 0.03), seam, n)
    edge.position.set(Math.cos(a0) * 3.6, Math.sin(a0) * 3.6, 0.44); edge.rotation.z = a0
    n.position.z = -1.7; blades.add(n)
    moving.push({ node: n, dir: new THREE.Vector2(Math.cos(mid), Math.sin(mid)), travel: 5.6, delay: 0.12, z: -1.7 })
  }

  // Dial rings in front: turn while unlocking, then spread onto the wall
  const dials: { group: THREE.Group; speed: number }[] = []
  const dial = (r0: number, r1: number, count: number, skip: number, depth: number, z: number, travel: number, delay: number, speed: number) => {
    const group = new THREE.Group(); scene.add(group); dials.push({ group, speed })
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * TAU, w = TAU / count, mid = a0 + w / 2, n = new THREE.Group()
      const raised = i % skip === 0
      add(arc(r0, r1, a0 + 0.02, a0 + w - 0.02, raised ? depth + 0.16 : depth), raised ? satin : i % 2 ? steel : dark, n)
      if (raised) add(arc((r0 + r1) / 2 - 0.035, (r0 + r1) / 2 + 0.035, a0 + w * 0.25, a0 + w * 0.75, 0.05, 0), seam, n).position.z = depth + 0.18
      n.position.z = z; group.add(n)
      moving.push({ node: n, dir: new THREE.Vector2(Math.cos(mid), Math.sin(mid)), travel, delay, z })
    }
  }
  dial(4.15, 5.3, 24, 3, 0.4, -0.9, 3.3, 0.02, 0.5)
  dial(2.95, 3.95, 18, 6, 0.55, -0.85, 4.4, 0.08, -0.85)
  dial(1.95, 2.78, 12, 4, 0.7, -0.8, 5.3, 0.14, 1.3)

  // Hub with the logo. It moves ahead of you to the end of the hall.
  const hub = new THREE.Group(); scene.add(hub)
  {
    const body = new THREE.CylinderGeometry(1.8, 1.8, 0.9, 72); body.rotateX(Math.PI / 2)
    add(body, dark, hub)
    add(new THREE.TorusGeometry(1.8, 0.05, 12, 96), trim, hub).position.z = 0.45
    const data = new SVGLoader().parse(logoSvg), shapes = data.paths.flatMap((p) => p.toShapes())
    const g = new THREE.ExtrudeGeometry(shapes, { depth: 3, bevelEnabled: false, curveSegments: 24 })
    g.translate(-32, -33, 0); g.scale(0.0385, -0.0385, 0.0385); g.computeVertexNormals()
    const mark = add(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(GREEN).multiplyScalar(1), side: THREE.DoubleSide }), hub)
    mark.position.z = 0.47
  }

  // The hall behind the door
  const hall = new THREE.Group(); scene.add(hall)
  {
    const ribs: number[] = []
    const w = 5.4, h = 3.7, c = 1.1
    const outline = [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]]
    for (let z = -4; z > -62; z -= 2.9) for (let i = 0; i < 8; i++) { const p = outline[i], q = outline[(i + 1) % 8]; ribs.push(p[0], p[1], z, q[0], q[1], z) }
    for (const p of outline) ribs.push(p[0], p[1], -4, p[0], p[1], -62)
    for (let x = -3.6; x <= 3.7; x += 1.2) ribs.push(x, -h, -4, x, -h, -62)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ribs, 3))
    hall.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2f7d58, transparent: true, opacity: 0.55 })))
  }
  // Vaults: glass cells, each with its own disk
  const platters: THREE.Object3D[] = []
  const boxG = new THREE.BoxGeometry(2.7, 3.9, 3), edgeG = new THREE.EdgesGeometry(boxG)
  const glass = new THREE.MeshBasicMaterial({ color: 0x07150f, transparent: true, opacity: 0.55, depthWrite: false })
  const plate = new THREE.CylinderGeometry(0.82, 0.82, 0.13, 48), plateRim = new THREE.TorusGeometry(0.83, 0.018, 8, 64); plateRim.rotateX(Math.PI / 2)
  const cells = vaults.map((vault, i) => {
    const n = new THREE.Group(); n.position.set(i % 2 ? 3.5 : -3.5, -0.7, -9.5 - i * 5.1); hall.add(n)
    add(boxG, glass, n)
    const edge = new THREE.LineBasicMaterial(), rim = new THREE.MeshBasicMaterial()
    n.add(new THREE.LineSegments(edgeG, edge))
    for (let k = 0; k < 2; k++) {
      const p = new THREE.Group(); p.position.y = -1.7 + k * 0.32; n.add(p)
      add(plate, satin, p); add(plateRim, rim, p); platters.push(p)
    }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
    const face = add(new THREE.PlaneGeometry(2.5, 2.5 * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), n)
    face.position.set(0, 0.5, 1.53)
    return { vault, x: cv.getContext('2d')!, tex, edge, rim, z: n.position.z, seen: '' }
  })
  // The disk at the end
  const core = new THREE.Group(); core.position.z = -50; scene.add(core)
  for (let i = 0; i < 5; i++) {
    const r = 2.3 + i * 0.36, t = add(new THREE.TorusGeometry(r, i % 2 ? 0.03 : 0.075, 10, 120, TAU * (0.62 + 0.09 * i)), i % 2 ? trim : satin, core)
    t.rotation.z = i * 1.3
  }

  // Dust
  {
    const p: number[] = []
    for (let i = 0; i < 900; i++) p.push((random() - 0.5) * 34, (random() - 0.5) * 20, 16 - random() * 74)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8fe8bd, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false })))
  }

  // Agents: streams of light. A locked door turns them away; an open one lets them through.
  const COUNT = 84, TRAIL = 16
  const agents = Array.from({ length: COUNT }, () => ({
    a: random() * TAU, r0: 6 + random() * 11, hit: 2 + random() * 3.4, inner: random() * 1.5 + 1.95, off: random(), speed: 0.075 + random() * 0.07, turn: (random() - 0.5) * 1.6,
  }))
  const pos = new Float32Array(COUNT * TRAIL * 6), col = new Float32Array(COUNT * TRAIL * 6)
  const streamG = new THREE.BufferGeometry()
  streamG.setAttribute('position', new THREE.BufferAttribute(pos, 3)); streamG.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const streams = new THREE.LineSegments(streamG, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
  streams.frustumCulled = false; scene.add(streams)
  const cAsk = new THREE.Color(0xd9f5e7).multiplyScalar(0.95), cNo = new THREE.Color(0xf2a43a).multiplyScalar(1.3), cYes = new THREE.Color(GREEN).multiplyScalar(1.7), c = new THREE.Color()
  const at = (g: (typeof agents)[number], u: number, pass: number, out: THREE.Vector3) => {
    const k = clamp(u / 0.58), inward = k * k * (3 - 2 * k), v = clamp((u - 0.58) / 0.42)
    const angle = g.a + g.turn * u
    const target = mix(g.hit, g.inner, pass)
    const r = mix(g.r0, target, inward) + v * 7 * (1 - pass)
    const z = mix(19, mix(1.15, 1.15, pass), k) + (1 - pass) * Math.sin(v * Math.PI) * 1.3 - pass * v * 48
    return out.set(Math.cos(angle) * r, Math.sin(angle) * r * mix(1, 0.8, pass), z)
  }

  // Lights
  const key = new THREE.SpotLight(0xe6fff3, 1900, 70, 0.75, 0.9); key.position.set(-13, 13, 17); scene.add(key, key.target)
  const rimL = new THREE.PointLight(GREEN, 300, 44); rimL.position.set(11, -5, 7); scene.add(rimL)
  const inside = new THREE.PointLight(GREEN, 0, 60); inside.position.set(0, 0, -5); scene.add(inside)
  const follow = new THREE.PointLight(0xc8ffe3, 0, 26); scene.add(follow)

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.6, 0.82); composer.addPass(bloom)
  composer.addPass(new OutputPass())

  let width = 1, height = 1
  const a = new THREE.Vector3(), b = new THREE.Vector3(), look = new THREE.Vector3()

  return {
    world: scene,
    resize(w, h, dpr) {
      width = w; height = h
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false)
      composer.setPixelRatio(dpr); composer.setSize(w, h)
      camera.aspect = w / h
    },
    render(film, scroll, pointer, shot) {
      const open = shot ? shot.open : Math.max(openness(film) * 0.5 * (1 - smooth(0.04, 0.16, scroll)), smooth(0.32, 0.54, scroll))
      const work = shot ? shot.work : unlocking(film)
      for (const m of moving) {
        const t = smooth(m.delay, m.delay + 0.8, open) * m.travel
        m.node.position.set(m.dir.x * t, m.dir.y * t, m.z)
      }
      blades.rotation.z = open * 0.5
      for (const d of dials) d.group.rotation.z = d.speed * (film * 0.035 + work * 2.1 + scroll * 5)
      const pulled = shot ? shot.pulled : Math.max(work > 0.6 ? smooth(0.6, 1, work) : 0, smooth(0.26, 0.36, scroll))
      for (const p of bolts) { const r = 6.05 + pulled * 0.85; p.node.position.set(Math.cos(p.a) * r, Math.sin(p.a) * r, 0.62) }
      const lead = shot ? shot.lead : smooth(0.45, 0.74, scroll)
      hub.position.z = -0.35 - open * 1.8 - lead * 47.6
      core.rotation.z = film * 0.12 + scroll * 4
      platters.forEach((p, i) => { p.rotation.y = film * (0.4 + (i % 4) * 0.2) })

      // Camera
      const wide = width / height, tall = smooth(1.15, 0.6, wide)
      const sway = 1 - smooth(0.34, 0.56, scroll)
      let z = mix(15.4, 9.5, smooth(0, 0.3, scroll))
      z = mix(z, -4, smooth(0.44, 0.64, scroll)); z = mix(z, -40.5, smooth(0.6, 0.98, scroll))
      z += tall * 11 * sway
      camera.position.set((Math.sin(film * 0.16) * 1.1 - 2.1) * sway + pointer.x * 0.7, (Math.cos(film * 0.13) * 0.45 + 0.5) * sway - pointer.y * 0.45, z)
      look.set(pointer.x * 0.25, 0, z - 14); camera.lookAt(sway > 0 ? look.lerp(b.set(0, 0, Math.min(0, z - 12)), sway) : look)
      // Keep the door beside the words: right of them on a wide screen, above them on a tall one.
      const beside = 1 - smooth(0.28, 0.46, scroll) * 1.7 + smooth(0.52, 0.68, scroll) * 1.6 - smooth(0.78, 0.92, scroll) * 0.9
      camera.setViewOffset(width, height, -width * 0.2 * (1 - tall) * beside, height * 0.2 * tall, width, height)
      if (shot) {
        z = shot.p[2]
        camera.position.fromArray(shot.p); camera.lookAt(look.fromArray(shot.l)); camera.rotateZ(shot.roll)
        camera.fov = shot.fov; camera.clearViewOffset(); bloom.strength = shot.bloom
      }
      camera.updateProjectionMatrix()

      // Only the vaults in view are redrawn, 30 times a second at most.
      const tick = Math.floor(film * 30)
      for (const v of cells) {
        if (z < v.z - (shot ? 8 : 0) || z - v.z > 34 || open < 0.01) continue
        const s = v.vault.state(film, scroll), seen = `${tick} ${s.open}`
        if (seen === v.seen) continue
        v.seen = seen; drawCell(v.x, v.vault, s, film); v.tex.needsUpdate = true
        const color = tone(s), power = 0.45 + s.open * 0.8
        v.edge.color.set(color).multiplyScalar(power); v.rim.color.set(color).multiplyScalar(power)
      }

      inside.intensity = open * 300 * (1 - lead * 0.8); inside.position.set(0, 3, -6 - lead * 30)
      follow.position.set(0, 1.2, z - 3); follow.intensity = shot ? shot.follow : smooth(0.5, 0.6, scroll) * 22
      seam.color.setHex(GREEN).multiplyScalar(1.1 + work * 1.1 + open * 1.2)

      const pass = smooth(0.22, 0.42, open)
      const quiet = shot ? shot.streams : 1 - smooth(0.9, 1, scroll) * 0.6
      let o = 0
      for (const g of agents) {
        const head = (film * g.speed + g.off) % 1
        for (let k = 0; k < TRAIL; k++) {
          const u0 = Math.max(0, head - k * 0.0052), u1 = Math.max(0, head - (k + 1) * 0.0052)
          at(g, u0, pass, a); at(g, u1, pass, b)
          pos.set([a.x, a.y, a.z, b.x, b.y, b.z], o)
          const fade = (1 - k / TRAIL) ** 1.8 * smooth(0, 0.12, head) * (1 - smooth(0.86, 1, head)) * quiet
          c.copy(cAsk).lerp(pass > 0.5 ? cYes : cNo, smooth(0.52, 0.6, u0)).multiplyScalar(fade)
          col.set([c.r, c.g, c.b, c.r * 0.8, c.g * 0.8, c.b * 0.8], o); o += 6
        }
      }
      streamG.attributes.position.needsUpdate = true; streamG.attributes.color.needsUpdate = true
      composer.render()
    },
    dispose() { composer.dispose(); pmrem.dispose(); renderer.dispose() },
  }
}
