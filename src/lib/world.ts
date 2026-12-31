import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Material, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, MeshMatcapMaterial, MeshStandardMaterial, type MeshStandardMaterialParameters, MirroredRepeatWrapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, RingGeometry, Scene, Shape, ShapeGeometry, Path,
  SpotLight, SRGBColorSpace, Texture, TextureLoader, Vector3, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { LANDS, TOP, type PieceName } from './puzzle'

/** The path: one marble column for each level, each a little higher than the last, with a wider gap between lands. */
const STEP = 2.1, SIZE = 1.8, TALL = 9
const TILES = Array.from({ length: TOP + 1 }, (_, i) => new Vector3(i * STEP + Math.floor(i / 10) * 1.1, i * 0.17 + Math.floor(i / 10) * 0.35, Math.sin(i * 0.62) * 1.25))
/** Where the piece stands: it crosses its square as you earn points, and steps up when you level up. */
export function placeAt(at: number, out = new Vector3()): Vector3 {
  const t = Math.max(0, Math.min(TOP, at)), i = Math.floor(t + 1e-9)
  if (i >= TOP) return out.copy(TILES[TOP])
  const to = TILES[i + 1], from = TILES[i], far = Math.hypot(to.x - from.x, to.z - from.z), k = ((t - i) * 0.7 - 0.35) / far
  return out.set(from.x + (to.x - from.x) * k, from.y, from.z + (to.z - from.z) * k)
}
/** The same line without steps, for the camera. */
function along(at: number, out = new Vector3()) {
  const t = Math.max(0, Math.min(TOP, at)), i = Math.min(TOP - 1, Math.floor(t))
  return out.lerpVectors(TILES[i], TILES[i + 1], t - i)
}
const levelAtX = (x: number) => { let i = 0; while (i < TOP - 1 && TILES[i + 1].x < x) i++; return Math.max(0, Math.min(TOP, i + (x - TILES[i].x) / (TILES[i + 1].x - TILES[i].x))) }

/** Each land is cut from its own stone. The numbers tint the two marbles and may go above 1. */
type Tint = [number, number, number]
const STONES: { room: string; light: Tint; dark: Tint }[] = [
  { room: '#1f2226', light: [1, 0.98, 0.95], dark: [1.1, 1.1, 1.15] }, // Carrara and Marquina
  { room: '#13201b', light: [0.9, 0.98, 0.88], dark: [0.75, 2.3, 1.55] }, // Verde
  { room: '#292018', light: [1.02, 0.86, 0.64], dark: [3.1, 1.9, 1.05] }, // Travertine
  { room: '#251412', light: [1, 0.87, 0.8], dark: [4.2, 1, 0.75] }, // Rosso
  { room: '#1f1728', light: [0.98, 0.86, 0.96], dark: [2.2, 1.15, 2.9] }, // Amethyst
  { room: '#0c101c', light: [1, 0.94, 0.8], dark: [0.65, 0.8, 1.35] }, // Midnight and gold
]

/** The same hall every visit. */
function dice(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

/** Is the processor doing the drawing, for want of a graphics card? */
function software() {
  const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info')
  const soft = !!info && /swiftshader|llvmpipe|software|basic render/i.test(String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)))
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return soft
}

/** A painted ball that stands in for reflections: what a polished piece shows on each of its sides. */
function polish(kind: 'brass' | 'ebony') {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), x = c.getContext('2d')!
  const fill = (g: CanvasGradient, stops: [number, string][]) => { for (const [at, colour] of stops) g.addColorStop(at, colour); x.fillStyle = g; x.fillRect(0, 0, 128, 128) }
  // The room from ceiling to floor, then the edge falling away, then a window up on the left and a small one on the right.
  fill(x.createLinearGradient(30, 0, 70, 128), kind === 'brass' ? [[0, '#e9bd72'], [0.3, '#b07c2e'], [0.5, '#5a3a12'], [0.62, '#3a240b'], [0.8, '#8a5d22'], [1, '#4a2f10']] : [[0, '#4a443e'], [0.35, '#1f1b18'], [0.6, '#0e0c0b'], [0.85, '#241d17'], [1, '#0e0c0b']])
  fill(x.createRadialGradient(64, 64, 40, 64, 64, 64), [[0, '#0000'], [1, kind === 'brass' ? '#1d1005b0' : '#6a625a50']])
  fill(x.createRadialGradient(42, 34, 2, 42, 34, 24), kind === 'brass' ? [[0, '#fff6dcff'], [0.35, '#ffe0a0b0'], [1, '#ffd08000']] : [[0, '#fff4e4e0'], [0.3, '#c9bba860'], [1, '#c9bba800']])
  fill(x.createRadialGradient(100, 58, 1, 100, 58, 15), [[0, kind === 'brass' ? '#ffe2a8a0' : '#d8cfc460'], [1, '#ffe2a800']])
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

interface Assets { pieces: Record<PieceName, BufferGeometry>; dark: Texture; light: Texture; white: Texture; black: Texture; normal: Texture; surface: Texture }
/** The marble set, packed by scripts/build-pieces.mjs. */
export async function loadAssets(): Promise<Assets> {
  const loader = new TextureLoader()
  const picture = async (name: string, colour: boolean, slab = false) => {
    const t = await loader.loadAsync(`/marble/${name}.webp`)
    if (colour) t.colorSpace = SRGBColorSpace
    if (slab) t.wrapS = t.wrapT = MirroredRepeatWrapping
    else t.flipY = false
    t.anisotropy = 4
    return t
  }
  const geometry = fetch('/marble/pieces.bin').then((r) => { if (!r.ok) throw new Error(`Pieces: ${r.status}`); return r.arrayBuffer() }).then((b) => {
    const size = new Uint32Array(b, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, size))) as Record<PieceName, Record<'vertices' | 'pos' | 'normal' | 'uv' | 'index' | 'count', number>>, at = 4 + size
    return Object.fromEntries(Object.entries(head).map(([name, h]) => {
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(Float32Array.from(new Int16Array(b, at + h.pos, h.vertices * 3), (v) => (v / 32767) * 4), 3))
      g.setAttribute('normal', new BufferAttribute(new Int8Array(b, at + h.normal, h.vertices * 3), 3, true))
      g.setAttribute('uv', new BufferAttribute(new Uint16Array(b, at + h.uv, h.vertices * 2), 2, true))
      g.setIndex(new BufferAttribute(new Uint16Array(b, at + h.index, h.count), 1))
      return [name, g]
    })) as Record<PieceName, BufferGeometry>
  })
  const [pieces, dark, light, white, black, normal, surface] = await Promise.all([geometry, picture('dark', true, true), picture('light', true, true), picture('white', true), picture('black', true), picture('normal', false), picture('surface', false)])
  return { pieces, dark, light, white, black, normal, surface }
}

export interface WorldOptions {
  at: number
  /** The large view: it drifts a little, and can be dragged to look around. */
  big: boolean
  onAway?: (away: boolean) => void
}

export class World {
  /** Settles when it can be drawn without holding up the page. */
  ready: Promise<unknown>
  private set = false
  private gl: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(32, 2, 0.5, 70)
  private key = new DirectionalLight('#fff1dc', 2.6)
  private lamp = new SpotLight('#ffe2b0', 90, 16, 0.42, 0.9, 1.6)
  private fill = new HemisphereLight('#cfd8e6', '#1a1512', 0.35)
  private hero = new Group()
  private body!: Mesh
  private rank = -1
  private marble: Material
  private brass: Material
  private frames!: InstancedMesh
  private glow: Mesh
  private at: number
  private trip?: { a: Vector3; b: Vector3; to: number; t: number; time: number; lift: number }
  /** A new piece coming down in place of the old one. */
  private swap?: { t: number; rank: number }
  private ring = 0
  /** Where the camera looks, as a level. */
  private view: number
  private goal: number
  private pull?: { x: number; from: number }
  private away = false
  private frame = 0
  private last = 0
  private clock = 0
  private seen = true
  private dead = false
  /** 0 is everything, 1 is plainer drawing, 2 also stops the drift, 3 is for no graphics card at all. */
  private thrift = 0
  private slow = 0
  private watch: ResizeObserver
  private sight: IntersectionObserver
  private canvas: HTMLCanvasElement

  constructor(private host: HTMLElement, private art: Assets, private opts: WorldOptions) {
    if (software()) this.thrift = 3
    this.gl = new WebGLRenderer({ antialias: !this.thrift, powerPreference: 'low-power' })
    this.canvas = this.gl.domElement
    host.append(this.canvas)
    this.gl.toneMapping = ACESFilmicToneMapping
    this.gl.toneMappingExposure = 1.05
    this.gl.shadowMap.enabled = !this.thrift
    this.gl.shadowMap.type = PCFShadowMap
    this.at = this.view = this.goal = opts.at

    if (this.thrift) this.fill.intensity = 1.5
    else {
      const studio = new PMREMGenerator(this.gl), room = new RoomEnvironment()
      this.scene.environment = studio.fromScene(room, 0.03).texture
      this.scene.environmentIntensity = 0.38
      room.dispose(); studio.dispose()
    }
    this.scene.background = new Color()
    this.scene.fog = new Fog('#000', 13, 34)
    this.key.castShadow = !this.thrift
    this.key.shadow.mapSize.set(2048, 2048)
    this.key.shadow.bias = -0.0006
    this.key.shadow.normalBias = 0.025
    this.key.shadow.radius = 5
    Object.assign(this.key.shadow.camera, { left: -13, right: 13, top: 9, bottom: -9, near: 1, far: 40 })
    this.scene.add(this.key, this.key.target, this.lamp, this.lamp.target, this.fill)

    this.marble = this.matter({ map: art.white, normalMap: art.normal, roughnessMap: art.surface, aoMap: art.surface })
    this.brass = this.matter({ color: '#c8973f', metalness: 1, roughness: 0.27, normalMap: art.normal, envMapIntensity: 2.6 }, 'brass')
    this.build()
    this.glow = new Mesh(new RingGeometry(0.9, 0.96, 64), new MeshBasicMaterial({ color: '#ffd68a', transparent: true, opacity: 0, depthWrite: false, fog: false }))
    this.glow.rotation.x = -Math.PI / 2
    this.scene.add(this.glow, this.hero)
    this.dress(this.landOf(this.at))
    this.paint()
    this.place()

    this.watch = new ResizeObserver(() => this.resize())
    this.watch.observe(host)
    this.sight = new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; if (this.seen) this.wake() })
    this.sight.observe(host)
    document.addEventListener('visibilitychange', this.wake)
    if (opts.big) {
      this.canvas.style.touchAction = 'pan-y'
      this.canvas.style.cursor = 'grab'
      this.canvas.addEventListener('pointerdown', this.grab)
      this.canvas.addEventListener('pointermove', this.drag)
      for (const e of ['pointerup', 'pointercancel'] as const) this.canvas.addEventListener(e, this.drop)
    }
    const aside = this.gl.getContext().getExtension('KHR_parallel_shader_compile')
    this.ready = (aside ? this.gl.compileAsync(this.scene, this.camera) : Promise.resolve()).then(() => { this.set = true; if (!this.dead) this.resize() })
  }

  private landOf = (at: number) => Math.min(LANDS.length - 1, Math.floor(at / 10 + 1e-9))

  /* Building */

  /** What things are made of. Without a graphics card, getting the real thing ready would freeze the page for seconds, so it is a plain material there. */
  private matter(m: MeshStandardMaterialParameters, shine?: 'brass' | 'ebony'): Material {
    if (this.thrift < 3) return new MeshStandardMaterial(m)
    if (shine) return new MeshMatcapMaterial({ matcap: polish(shine) })
    const { map, color, vertexColors, transparent, depthWrite } = m
    return new MeshLambertMaterial(Object.fromEntries(Object.entries({ map, color, vertexColors, transparent, depthWrite }).filter(([, v]) => v !== undefined)))
  }
  /** Polished stone whose veins run on from one column to the next, sinking into the dark towards its foot. */
  private stone(map: Texture) {
    const m = this.matter({ map, roughness: 0.24 })
    const plain = this.thrift === 3
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDeep;\nvarying float vUp;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vec3 far = (instanceMatrix * vec4(position, 1.0)).xyz;
          vMapUv = (abs(normal.y) > 0.5 ? far.xz : vec2(far.x + far.z, far.y)) * 0.21;
          vDeep = ${(TALL / 2).toFixed(1)} - position.y;
          vUp = normal.y;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep;\nvarying float vUp;')
        // Plain stone gets the light of the room on its top, and a bright line along its edge.
        .replace('#include <opaque_fragment>', `${plain ? 'outgoingLight += vec3(1.0, 0.97, 0.92) * (0.022 * smoothstep(0.5, 1.0, vUp) + 0.09 * smoothstep(0.1, 0.5, vUp) * (1.0 - smoothstep(0.6, 0.98, vUp)));' : ''}\n#include <opaque_fragment>`)
        .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(0.3, 5.2, vDeep));')
    }
    return m
  }
  private build() {
    const block = new RoundedBoxGeometry(SIZE, TALL, SIZE, 3, 0.045)
    const slabs: Record<'light' | 'dark', { p: Vector3; c: Color }[]> = { light: [], dark: [] }
    const crowd = new Map<PieceName, Matrix4[]>()
    const column = (kind: 'light' | 'dark', x: number, y: number, z: number, land: number, dim = 1) => slabs[kind].push({ p: new Vector3(x, y - TALL / 2, z), c: new Color(...STONES[land][kind]).multiplyScalar(dim) })
    TILES.forEach((p, i) => {
      const land = this.landOf(i), r = dice(i * 131 + 9)
      column(i % 2 ? 'dark' : 'light', p.x, p.y, p.z, land)
      if (i && i % 10 === 0) return // the statue stands here
      // Behind the path, rows of columns at uneven heights, some of them with a piece looking on.
      const back = p.y - 0.75 + r() * 0.95
      column('dark', p.x, back, p.z - STEP, land, 0.7)
      if (r() < 0.62) { const list = crowd.get(LANDS[land].piece) ?? crowd.set(LANDS[land].piece, []).get(LANDS[land].piece)!; list.push(new Matrix4().makeRotationY(r() * 0.5 - 0.25).setPosition(p.x, back, p.z - STEP)) }
      column('dark', p.x, p.y - 1 + r() * 2.4, p.z - STEP * 2, land, 0.5)
      if (r() < 0.8) column('dark', p.x, p.y - 0.2 + r() * 3.6, p.z - STEP * 3, land, 0.38)
      // In front they stay well below, so that they never hide a level.
      if (r() < 0.8) column('dark', p.x, p.y - 1.3 - r() * 1.3, p.z + STEP, land, 0.5)
    })
    for (const kind of ['light', 'dark'] as const) {
      const mesh = new InstancedMesh(block, this.stone(this.art[kind]), slabs[kind].length)
      slabs[kind].forEach(({ p, c }, i) => { mesh.setMatrixAt(i, new Matrix4().setPosition(p)); mesh.setColorAt(i, c) })
      mesh.castShadow = mesh.receiveShadow = true
      this.scene.add(mesh)
    }
    const ebony = this.matter({ map: this.art.black, normalMap: this.art.normal, roughnessMap: this.art.surface, aoMap: this.art.surface, envMapIntensity: 1.6 }, 'ebony')
    for (const [piece, list] of crowd) {
      const mesh = new InstancedMesh(this.art.pieces[piece], ebony, list.length)
      list.forEach((m, i) => mesh.setMatrixAt(i, m))
      mesh.castShadow = mesh.receiveShadow = true
      this.scene.add(mesh)
    }
    // At the end of each land stands, in brass, the piece you are about to become.
    LANDS.forEach(({ piece }, w) => {
      if (!w) return
      const p = TILES[w * 10], m = new Mesh(this.art.pieces[piece], this.brass)
      m.position.set(p.x, p.y + 0.35, p.z - STEP); m.scale.setScalar(1.55); m.rotation.y = piece === 'knight' ? 0.9 : 0
      m.castShadow = m.receiveShadow = true
      const foot = new InstancedMesh(block, this.stone(this.art.dark), 1)
      foot.setMatrixAt(0, new Matrix4().setPosition(p.x, p.y + 0.35 - TALL / 2, p.z - STEP)); foot.setColorAt(0, new Color(...STONES[w].dark))
      foot.receiveShadow = foot.castShadow = true
      this.scene.add(m, foot)
    })
    // An inlay round every square of the path. It turns to brass when you get there.
    const edge = SIZE / 2 - 0.09, rim = 0.045, line = new Shape(), hole = new Path()
    const box = (s: Shape | Path, e: number) => { s.moveTo(-e, -e); s.lineTo(e, -e); s.lineTo(e, e); s.lineTo(-e, e); s.lineTo(-e, -e) }
    box(line, edge); box(hole, edge - rim); line.holes.push(hole)
    this.frames = new InstancedMesh(new ShapeGeometry(line).rotateX(-Math.PI / 2), this.matter({ metalness: 1, roughness: 0.3, envMapIntensity: 3 }), TOP + 1)
    TILES.forEach((p, i) => this.frames.setMatrixAt(i, new Matrix4().setPosition(p.x, p.y + 0.006, p.z)))
    this.frames.frustumCulled = false
    this.frames.receiveShadow = true
    this.scene.add(this.frames)
    this.numbers()
  }

  /** Level numbers, brass on dark stone and bronze on light, all from one picture, set into the near corner of each square. */
  private numbers() {
    const cell = 128, c = Object.assign(document.createElement('canvas'), { width: cell * 8, height: cell * 8 }), x = c.getContext('2d')!
    x.font = `700 76px 'Archivo Variable', system-ui, sans-serif`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'
    const pos: number[] = [], uv: number[] = [], normal: number[] = [], tone: number[] = [], index: number[] = [], w = 0.74, left = -SIZE / 2 + 0.17, near = SIZE / 2 - 0.08
    TILES.slice(0, TOP).forEach((p, i) => {
      const u = i % 8, v = Math.floor(i / 8)
      x.fillText(String(i + 1), u * cell + 6, v * cell + 104)
      for (const [dx, dz, a, b] of [[left, near, 0, 1], [left + w, near, 1, 1], [left + w, near - w, 1, 0], [left, near - w, 0, 0]]) { pos.push(p.x + dx, p.y + 0.008, p.z + dz); uv.push((u + a) / 8, 1 - (v + b) / 8); normal.push(0, 1, 0); tone.push(...(i % 2 ? [0.75, 0.43, 0.1] : [0.09, 0.05, 0.02])) }
      index.push(...[0, 1, 2, 0, 2, 3].map((n) => i * 4 + n))
    })
    const g = new BufferGeometry()
    for (const [name, data, size] of [['position', pos, 3], ['uv', uv, 2], ['normal', normal, 3], ['color', tone, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(data), size))
    g.setIndex(index)
    const t = new CanvasTexture(c)
    t.anisotropy = 8
    this.scene.add(new Mesh(g, this.matter({ map: t, vertexColors: true, metalness: 0.6, roughness: 0.4, envMapIntensity: 2.5, transparent: true, depthWrite: false })))
  }

  /** Put the right piece on the path for this land. */
  private dress(land: number) {
    if (land === this.rank) return
    this.rank = land
    this.hero.clear()
    this.body = new Mesh(this.art.pieces[LANDS[land].piece], this.marble)
    this.body.rotation.y = LANDS[land].piece === 'knight' ? 0.9 : 0
    this.body.castShadow = this.body.receiveShadow = true
    this.hero.add(this.body)
  }
  private paint() {
    const now = Math.floor(this.at + 1e-9), c = new Color()
    for (let i = 0; i <= TOP; i++) this.frames.setColorAt(i, c.set(i <= now ? '#ffc65e' : '#3b3936'))
    this.frames.instanceColor!.needsUpdate = true
    this.host.dataset.at = this.at.toFixed(2)
  }

  /* Moving */

  /** Move the piece to a new place, the way a hand would. */
  travel(to: number) {
    if (this.dead || Math.abs(to - (this.trip?.to ?? this.at)) < 1e-6) return
    this.goal = to
    this.setAway()
    if (still()) { this.at = this.view = to; this.trip = undefined; this.dress(this.landOf(to)); this.paint(); this.wake(); return }
    const a = this.hero.position.clone(), b = placeAt(to), far = a.distanceTo(b), step = Math.floor(to + 1e-9) !== Math.floor(this.at + 1e-9)
    this.trip = { a, b, to, t: 0, time: Math.min(2.4, 0.55 + far * 0.22), lift: step ? 0.75 + Math.min(1.2, far * 0.08) : 0.12 }
    this.wake()
  }
  /** Look at a land without moving the piece, or back at the piece. */
  look(land?: number) { this.goal = land === undefined ? (this.trip?.to ?? this.at) : land * 10 + 4; if (still()) this.view = this.goal; this.setAway(); this.wake() }
  private setAway() { const a = Math.abs(this.goal - (this.trip?.to ?? this.at)) > 2.5; if (a !== this.away) { this.away = a; this.opts.onAway?.(a) } }

  private grab = (e: PointerEvent) => { this.pull = { x: e.clientX, from: this.view }; this.canvas.setPointerCapture(e.pointerId); this.canvas.style.cursor = 'grabbing' }
  private drag = (e: PointerEvent) => {
    if (!this.pull) return
    this.goal = levelAtX(along(this.pull.from).x - ((e.clientX - this.pull.x) / this.canvas.clientWidth) * 16 * Math.min(1.4, this.camera.aspect / 1.9))
    this.setAway()
    this.wake()
  }
  private drop = () => { this.pull = undefined; this.canvas.style.cursor = 'grab' }

  /** Put everything where it belongs for this moment. */
  private place() {
    if (this.trip) {
      const { a, b, t, time, lift } = this.trip, k = ease(t / time)
      this.hero.position.lerpVectors(a, b, k)
      // Up before it goes across, and down after, so it clears the edge of the next column.
      this.hero.position.y = a.y + (b.y - a.y) * Math.min(1, k * 1.6) + Math.sin(Math.min(1, (t / time) * 1.02) * Math.PI) ** 0.7 * lift
    } else placeAt(this.at, this.hero.position)
    const base = this.hero.position
    if (this.swap) { const t = this.swap.t; base.y += t < 0.45 ? 9 * (t / 0.45) ** 2 : 5 * (1 - (t - 0.45) / 0.55) ** 3 }
    const g = this.glow.material as MeshBasicMaterial, spot = TILES[Math.min(TOP, Math.floor(this.at + 1e-9))]
    g.opacity = this.ring * 0.9
    this.glow.scale.setScalar(1 + (1 - this.ring) * 2.6)
    this.glow.position.set(spot.x, spot.y + 0.03, spot.z)

    const { big } = this.opts, eye = along(this.view), wide = this.camera.aspect > 1.3, zoom = Math.max(1, (big ? 1.5 : 1.35) / this.camera.aspect) ** 0.8
    eye.z *= 0.35
    const drift = big && !still() ? Math.sin(this.clock * 0.22) * 0.35 : 0
    const back = big ? new Vector3(-3 + drift, 6.2, 12) : new Vector3(-2, 4.6, 8.6)
    this.camera.position.copy(eye).addScaledVector(back, zoom)
    // In the large view a card covers the lower left of a wide screen and the foot of a narrow one, so look past it.
    if (big) this.camera.lookAt(eye.x + (wide ? -0.9 : 0.3), eye.y + (wide ? 0.15 : -0.7), eye.z - 0.6)
    else this.camera.lookAt(eye.x + 0.35, eye.y + 0.75, eye.z - 0.3)
    this.key.position.set(eye.x - 6, eye.y + 11, eye.z + 5.5)
    this.key.target.position.copy(eye)
    // A lamp follows the piece, so the eye does too.
    const at = this.trip || this.swap ? base : placeAt(this.at)
    this.lamp.position.set(at.x + 1.6, spot.y + 8, at.z + 2.6)
    this.lamp.target.position.set(at.x, spot.y, at.z)
    const w = Math.max(0, Math.min(LANDS.length - 1, (this.view - 5) / 10)), i = Math.floor(w), room = this.scene.background as Color
    room.set(STONES[i].room).lerp(new Color(STONES[Math.min(LANDS.length - 1, i + 1)].room), w - i)
    ;(this.scene.fog as Fog).color.copy(room)
  }

  private step = (now: number) => {
    this.frame = 0
    if (this.dead || !this.seen || document.hidden) return
    const busy = !!this.trip || !!this.swap || this.ring > 0 || !!this.pull || Math.abs(this.goal - this.view) > 0.002
    // Nothing going on: the large view drifts at a low frame rate, the small one stops until it is needed.
    if (!busy && this.last && now - this.last < 32) { this.frame = requestAnimationFrame(this.step); return }
    this.pace(this.last ? now - this.last : 0)
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016)
    this.last = now
    this.clock += dt
    if (this.trip) {
      this.trip.t += dt
      if (this.trip.t >= this.trip.time) {
        const { to } = this.trip, up = Math.floor(to + 1e-9) > Math.floor(this.at + 1e-9), rank = this.landOf(to)
        this.at = to
        this.trip = undefined
        this.paint()
        if (rank > this.rank) this.swap = { t: 0, rank }
        else { this.dress(rank); if (up) this.ring = 1 }
      }
    } else if (this.swap) {
      this.swap.t += dt / 1.5
      if (this.swap.t >= 0.45) this.dress(this.swap.rank)
      if (this.swap.t >= 1) { this.swap = undefined; this.ring = 1 }
    }
    if (this.ring > 0 && !this.swap) this.ring = Math.max(0, this.ring - dt / 1.1)
    this.view += (this.goal - this.view) * Math.min(1, dt * (this.pull ? 14 : 3.2))
    if (Math.abs(this.goal - this.view) < 0.002) this.view = this.goal
    this.place()
    if (this.thrift === 3) this.sharpen(!busy)
    this.gl.render(this.scene, this.camera)
    if (busy || (this.opts.big && !still() && this.thrift < 2)) this.frame = requestAnimationFrame(this.step)
    else this.last = 0
  }
  /** On a device that cannot keep up, give up looks before smoothness. */
  private pace(gap: number) {
    if (!gap || this.thrift >= 2) return
    this.slow = gap > 50 ? this.slow + 1 : Math.max(0, this.slow - 0.5)
    if (this.slow < 6) return
    this.slow = 0
    this.thrift++
    this.key.castShadow = false
    this.resize()
  }
  /** Without a graphics card: coarse while things move, and one fine picture when they stop. */
  private sharpen(fine: boolean) {
    const { clientWidth: w, clientHeight: h } = this.host, ratio = fine ? Math.min(2, Math.sqrt(2.2e6 / (w * h || 1))) : 0.75
    if (this.gl.getPixelRatio() !== ratio) this.gl.setPixelRatio(ratio)
  }
  private wake = () => { if (this.set && !this.frame && !this.dead) this.frame = requestAnimationFrame(this.step) }
  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight
    if (!w || !h) return
    if (this.thrift === 3) this.sharpen(true)
    else this.gl.setPixelRatio(this.thrift ? 1 : Math.min(devicePixelRatio, 2))
    this.gl.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.last = 0
    this.wake()
  }
  dispose() {
    this.dead = true
    cancelAnimationFrame(this.frame)
    this.watch.disconnect(); this.sight.disconnect()
    document.removeEventListener('visibilitychange', this.wake)
    this.canvas.remove()
    // Not while it is still being prepared.
    void this.ready.finally(() => this.clear())
  }
  private clear() {
    this.scene.environment?.dispose()
    this.scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) if (x) { (x as MeshMatcapMaterial).matcap?.dispose(); x.dispose() } })
    for (const t of Object.values(this.art)) if (t instanceof Texture) t.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}
