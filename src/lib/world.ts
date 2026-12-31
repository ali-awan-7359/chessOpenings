import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DodecahedronGeometry,
  ExtrudeGeometry, Fog, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, LatheGeometry, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OctahedronGeometry, PCFShadowMap, PerspectiveCamera, Points, PointsMaterial, Quaternion, Euler, Scene, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { LANDS, TOP, type PieceName } from './puzzle'

/** The path in three dimensions: tile `i` is level `i`. Lands are islands, with a bridge from one to the next. */
const TILES = Array.from({ length: TOP + 1 }, (_, i) => new Vector3(i * 2.1 + Math.floor(i / 10) * 2.6, i * 0.13 + Math.floor(i / 10) * 0.5, Math.sin(i * 0.75) * 1.45))
/** Any place on the path, with a fraction for being between two levels. */
export function placeAt(at: number, out = new Vector3()): Vector3 {
  const t = Math.max(0, Math.min(TOP, at)), i = Math.min(TOP - 1, Math.floor(t))
  return out.lerpVectors(TILES[i], TILES[i + 1], t - i)
}
/** Which level a spot is nearest to, going by how far along the path it is. */
const levelAtX = (x: number) => { let i = 0; while (i < TOP - 1 && TILES[i + 1].x < x) i++; return Math.max(0, Math.min(TOP, i + (x - TILES[i].x) / (TILES[i + 1].x - TILES[i].x))) }

/** Morning at the start, a starry night at the top. */
const LOOKS = [
  { sky: '#a9dcec', low: '#e6f3dc', ground: '#7fb75a', rock: '#8c7257', sun: '#fff3d6', light: 2.5 },
  { sky: '#7fbfb4', low: '#d3e8c8', ground: '#4f8f58', rock: '#6d6152', sun: '#fff0cf', light: 2.3 },
  { sky: '#f0b27f', low: '#fbe0b4', ground: '#c2a35e', rock: '#95714d', sun: '#ffd9a0', light: 2.4 },
  { sky: '#d97f6d', low: '#f6c199', ground: '#8d8a74', rock: '#6b5a55', sun: '#ffbf8f', light: 2.2 },
  { sky: '#6a55a0', low: '#d99ac0', ground: '#7d6bb0', rock: '#4c3f72', sun: '#ffc9ea', light: 2 },
  { sky: '#16214a', low: '#4a5fa3', ground: '#dfe8f7', rock: '#596a94', sun: '#c9d8ff', light: 1.9 },
].map((l) => ({ sky: new Color(l.sky), low: new Color(l.low), ground: l.ground, rock: l.rock, sun: new Color(l.sun), light: l.light }))

const lathe = (points: number[][], round = 28) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), round)
const FOOT = [[0, 0], [0.44, 0], [0.46, 0.06], [0.44, 0.13], [0.36, 0.17], [0.37, 0.22], [0.3, 0.27]]
function shapes(): Record<PieceName, BufferGeometry[]> {
  const at = (g: BufferGeometry, x: number, y: number, z = 0) => g.translate(x, y, z)
  const ring = (n: number, r: number, y: number, make: () => BufferGeometry) => Array.from({ length: n }, (_, i) => at(make(), Math.cos((i / n) * 2 * Math.PI) * r, y, Math.sin((i / n) * 2 * Math.PI) * r))
  const head = new Shape()
  const nose: [number, number][] = [[-0.25, 0.24], [-0.33, 0.56], [-0.27, 0.9], [-0.1, 1.14], [-0.05, 1.32], [0.04, 1.17], [0.22, 1.06], [0.44, 0.84], [0.42, 0.72], [0.3, 0.68], [0.12, 0.76], [0.2, 0.56], [0.28, 0.38], [0.28, 0.24]]
  nose.forEach(([x, y], i) => (i ? head.lineTo(x, y) : head.moveTo(x, y)))
  head.closePath()
  const eye = () => new SphereGeometry(0.035, 8, 6)
  return {
    pawn: [lathe([...FOOT, [0.18, 0.42], [0.14, 0.62], [0.25, 0.67], [0.25, 0.71], [0.12, 0.74]]), at(new SphereGeometry(0.235, 24, 18), 0, 0.9)],
    knight: [lathe([...FOOT, [0.27, 0.32], [0, 0.32]]), at(new ExtrudeGeometry(head, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.045, bevelSegments: 3 }), 0, 0, -0.09), at(eye(), 0.1, 0.97, 0.15), at(eye(), 0.1, 0.97, -0.15)],
    bishop: [lathe([...FOOT, [0.17, 0.5], [0.13, 0.78], [0.25, 0.83], [0.25, 0.87], [0.14, 0.9], [0.23, 1.02], [0.22, 1.14], [0.12, 1.3], [0, 1.38]]), at(new SphereGeometry(0.07, 14, 10), 0, 1.43)],
    rook: [lathe([...FOOT, [0.24, 0.42], [0.21, 0.78], [0.31, 0.86], [0.33, 0.9], [0.33, 1.05], [0.22, 1.05], [0.22, 0.98], [0, 0.98]]), ...ring(6, 0.275, 1.11, () => new BoxGeometry(0.13, 0.15, 0.13))],
    queen: [lathe([...FOOT, [0.19, 0.5], [0.14, 0.92], [0.27, 0.98], [0.27, 1.02], [0.15, 1.06], [0.29, 1.36], [0.2, 1.33], [0, 1.4]]), ...ring(8, 0.275, 1.4, () => new SphereGeometry(0.055, 10, 8)), at(new SphereGeometry(0.09, 14, 10), 0, 1.46)],
    king: [lathe([...FOOT, [0.21, 0.52], [0.16, 0.98], [0.29, 1.04], [0.29, 1.09], [0.17, 1.13], [0.29, 1.4], [0.2, 1.46], [0, 1.5]]), at(new BoxGeometry(0.075, 0.32, 0.075), 0, 1.64), at(new BoxGeometry(0.24, 0.075, 0.075), 0, 1.67)],
  }
}

/** The same scenery every visit. */
function dice(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

type Block = 'cyl' | 'cone' | 'ball' | 'box' | 'gem' | 'rock' | 'disc' | 'root'
const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export interface WorldOptions {
  at: number
  /** The big view: closer to a landscape, with gentle movement and dragging to look around. */
  big: boolean
  onAway?: (away: boolean) => void
}

export class World {
  private gl: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(36, 2, 0.1, 90)
  private sun = new DirectionalLight('#fff', 2.4)
  private sky = new HemisphereLight('#fff', '#8a9a70', 1.5)
  private hero = new Group()
  private body = new Group()
  private rank = -1
  private parts = shapes()
  private skin = new MeshStandardMaterial({ color: '#fbf3df', roughness: 0.32 })
  private gold = new MeshStandardMaterial({ color: '#f0b93a', roughness: 0.28, metalness: 0.35 })
  private tiles!: InstancedMesh
  private pips!: InstancedMesh
  private pipAt: number[] = []
  private halo: Mesh
  private bits: InstancedMesh
  private sparks: { p: Vector3; v: Vector3; spin: number }[] = []
  private clouds: InstancedMesh
  private stars: Points
  private haze = new Color()
  private at: number
  private trip?: { from: number; to: number; t: number; hops: number; time: number }
  private cheer = 0
  /** Where the camera looks, as a level. */
  private view: number
  private goal: number
  private pull?: { x: number; from: number }
  private away = false
  private frame = 0
  private last = 0
  private clock = 0
  /** 0 is everything, 1 is plainer drawing, 2 also stops the idle movement. */
  private thrift = 0
  private slow = 0
  private seen = true
  private dead = false
  private watch: ResizeObserver
  private sight: IntersectionObserver
  private canvas: HTMLCanvasElement

  constructor(private host: HTMLElement, private opts: WorldOptions) {
    this.gl = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    this.canvas = this.gl.domElement
    host.append(this.canvas)
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = PCFShadowMap
    this.at = this.view = this.goal = opts.at

    this.scene.fog = new Fog('#fff', 16, 46)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.bias = -0.0012
    this.sun.shadow.normalBias = 0.03
    Object.assign(this.sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 1, far: 40 })
    this.scene.add(this.sun, this.sun.target, this.sky, new AmbientLight('#fff', 0.35))
    this.build()

    this.halo = new Mesh(new TorusGeometry(0.86, 0.05, 8, 48), new MeshBasicMaterial({ color: '#ffd23f', transparent: true }))
    this.halo.rotation.x = Math.PI / 2
    this.scene.add(this.halo)
    this.hero.add(this.body)
    this.scene.add(this.hero)
    this.dress(this.landOf(this.at))

    this.bits = new InstancedMesh(new BoxGeometry(0.11, 0.02, 0.16), new MeshBasicMaterial(), 90)
    const colors = ['#ff5d5d', '#ffd23f', '#5dd39e', '#4ea8ff', '#c77dff', '#ffffff']
    for (let i = 0; i < 90; i++) this.bits.setColorAt(i, new Color(colors[i % colors.length]))
    this.bits.visible = false
    this.bits.frustumCulled = false
    this.scene.add(this.bits)

    this.clouds = this.makeClouds()
    this.stars = this.makeStars()
    this.paint()
    this.place(0)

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
    this.resize()
  }

  private landOf = (at: number) => Math.min(LANDS.length - 1, Math.floor(at / 10 + 1e-9))

  /* Building */

  private build() {
    const kit = new Map<Block, { m: Matrix4; c: Color }[]>()
    const add = (b: Block, color: string, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, turn = 0, lean = 0) => {
      const list = kit.get(b) ?? kit.set(b, []).get(b)!
      list.push({ m: new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(lean, turn, 0)), new Vector3(sx, sy, sz)), c: new Color(color) })
    }
    const path: Vector3[] = []
    for (let t = 0; t <= TOP; t += 0.25) path.push(placeAt(t))
    const clear = (x: number, z: number, r: number) => path.every((p) => Math.hypot(p.x - x, p.z - z) > 0.85 + r)

    for (let i = 0; i <= TOP; i++) {
      const land = this.landOf(i), look = LOOKS[land], p = TILES[i], r = dice(i * 97 + 5)
      // The island: a green cap on a rock that narrows underneath. Neighbours overlap into one piece of land.
      const wide = 2.35 + r() * 0.5, dz = (r() - 0.5) * 0.7, top = p.y - 0.16
      add('disc', look.ground, p.x, top - 0.2, p.z + dz, wide, 0.4, wide, r() * 3)
      const deep = 2.2 + r() * 1.2
      add('root', look.rock, p.x, top - 0.36 - deep / 2, p.z + dz, wide * 0.93, deep, wide * 0.93, r() * 3)
      for (let n = 0; n < 9; n++) {
        const a = r() * Math.PI * 2, d = 1.1 + r() * (wide - 1.35), x = p.x + Math.cos(a) * d, z = p.z + dz + Math.sin(a) * d * 0.95, s = 0.75 + r() * 0.5
        // Anything between the path and the camera stays small, so it never hides a level.
        const front = path.some((q) => Math.abs(q.x - x) < 1 && z > q.z)
        if (!clear(x, z, 0.22)) continue
        this.scenery(land, add, x, top, z, front ? s * 0.4 : s, r)
      }
    }
    // What waits at the end of each land: the piece you are about to become.
    LANDS.forEach(({ piece }, w) => {
      if (!w) return
      const p = TILES[w * 10]
      const g = new Group()
      for (const geo of this.parts[piece]) { const m = new Mesh(geo, this.gold); m.castShadow = true; g.add(m) }
      g.position.set(p.x + 0.2, p.y + 0.55, p.z - 2)
      g.scale.setScalar(1.45)
      this.scene.add(g)
      add('cyl', '#efe7d6', p.x + 0.2, p.y + 0.12, p.z - 2, 1.05, 0.85, 1.05)
      add('disc', '#d8ccb4', p.x + 0.2, p.y + 0.5, p.z - 2, 1.15, 0.12, 1.15)
      add('disc', LOOKS[w].ground, p.x + 0.2, p.y - 0.5, p.z - 1.9, 1.9, 0.6, 1.9)
    })

    const geo: Record<Block, BufferGeometry> = {
      cyl: new CylinderGeometry(0.5, 0.5, 1, 14), cone: new ConeGeometry(0.5, 1, 9), ball: new IcosahedronGeometry(0.5, 1), box: new BoxGeometry(1, 1, 1),
      gem: new OctahedronGeometry(0.5), rock: new DodecahedronGeometry(0.5), disc: new CylinderGeometry(1, 0.97, 1, 11), root: new CylinderGeometry(1, 0.35, 1, 8),
    }
    for (const [b, list] of kit) {
      const mesh = new InstancedMesh(geo[b], new MeshStandardMaterial({ roughness: b === 'gem' ? 0.25 : 0.85, flatShading: b !== 'cyl' }), list.length)
      list.forEach(({ m, c }, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c) })
      mesh.castShadow = b !== 'root' && b !== 'disc'
      mesh.receiveShadow = true
      this.scene.add(mesh)
    }

    this.tiles = new InstancedMesh(new BoxGeometry(1.24, 0.24, 1.24), new MeshStandardMaterial({ roughness: 0.55 }), TOP + 1)
    TILES.forEach((p, i) => this.tiles.setMatrixAt(i, new Matrix4().makeTranslation(p.x, p.y - 0.12, p.z)))
    this.tiles.receiveShadow = this.tiles.castShadow = true
    this.scene.add(this.tiles)
    // Stepping stones between the tiles, more of them where a bridge has to reach further.
    const spots: Vector3[] = []
    for (let i = 0; i < TOP; i++) {
      const far = i % 10 === 9, n = far ? 6 : 2, start = far ? 0.2 : 0.4, step = far ? 0.12 : 0.2
      for (let k = 0; k < n; k++) { this.pipAt.push(i + start + k * step); spots.push(placeAt(i + start + k * step)) }
    }
    this.pips = new InstancedMesh(new CylinderGeometry(0.15, 0.17, 0.12, 14), new MeshStandardMaterial({ roughness: 0.6 }), spots.length)
    spots.forEach((p, i) => this.pips.setMatrixAt(i, new Matrix4().makeTranslation(p.x, p.y - 0.07, p.z)))
    this.pips.receiveShadow = true
    this.scene.add(this.pips)
    this.numbers()
  }

  private scenery(land: number, add: (b: Block, c: string, x: number, y: number, z: number, sx: number, sy?: number, sz?: number, turn?: number, lean?: number) => void, x: number, y: number, z: number, s: number, r: () => number) {
    const k = r(), of = (...c: string[]) => c[Math.floor(r() * c.length)], turn = r() * 6
    if (land === 0) {
      if (k < 0.4) { add('cyl', '#8a5a3a', x, y + 0.25 * s, z, 0.14 * s, 0.55 * s, 0.14 * s); add('ball', of('#5fa845', '#74bb4e', '#8cc95a'), x, y + 0.85 * s, z, 0.95 * s, 0.9 * s, 0.95 * s, turn) }
      else if (k < 0.65) add('ball', of('#6db04c', '#83c057'), x, y + 0.1, z, 0.5 * s, 0.38 * s, 0.5 * s, turn)
      else { add('cyl', '#5b9a45', x, y + 0.1, z, 0.03, 0.25, 0.03); add('ball', of('#ff7d8f', '#ffd54d', '#ffffff', '#c690ff'), x, y + 0.24, z, 0.16) }
    } else if (land === 1) {
      if (k < 0.75) { const c = of('#2f6d48', '#3a7f50', '#285c43'); add('cyl', '#6b4a35', x, y + 0.15, z, 0.14 * s, 0.4, 0.14 * s); add('cone', c, x, y + 0.7 * s, z, 1.05 * s, 0.95 * s, 1.05 * s, turn); add('cone', c, x, y + 1.2 * s, z, 0.78 * s, 0.85 * s, 0.78 * s, turn) }
      else if (k < 0.9) add('rock', '#8b958c', x, y + 0.1, z, 0.55 * s, 0.4 * s, 0.5 * s, turn)
      else { add('cyl', '#f3ead7', x, y + 0.09, z, 0.09, 0.24, 0.09); add('cone', '#d9534a', x, y + 0.26, z, 0.32, 0.17, 0.32) }
    } else if (land === 2) {
      if (k < 0.4) { const h = (0.6 + r() * 1.1) * s; add('cyl', '#eadcbf', x, y + h / 2, z, 0.3 * s, h, 0.3 * s); add('box', '#f5ead2', x, y + h, z, 0.46 * s, 0.12, 0.46 * s, turn) }
      else if (k < 0.7) add('cone', of('#6f8a45', '#5f7a3e'), x, y + 0.65 * s, z, 0.42 * s, 1.5 * s, 0.42 * s, turn)
      else add('box', '#dcc9a3', x, y + 0.06, z, 0.5 * s, 0.26 * s, 0.32 * s, turn, 0.2)
    } else if (land === 3) {
      if (k < 0.42) { const h = (0.95 + r() * 0.8) * s; add('cyl', '#b3aa9f', x, y + h / 2, z, 0.62 * s, h, 0.62 * s); add('cyl', '#c4bbb0', x, y + h, z, 0.76 * s, 0.16, 0.76 * s); add('cone', of('#a63d3d', '#33518a'), x, y + h + 0.4 * s, z, 0.78 * s, 0.7 * s, 0.78 * s, turn) }
      else if (k < 0.7) add('box', '#a39a8f', x, y + 0.2 * s, z, 0.8 * s, 0.5 * s, 0.3 * s, turn)
      else { add('cyl', '#5a4636', x, y + 0.4 * s, z, 0.05, 0.95 * s, 0.05); add('box', of('#d6483f', '#f0b93a'), x + 0.17 * s, y + 0.72 * s, z, 0.32 * s, 0.22 * s, 0.03) }
    } else if (land === 4) {
      if (k < 0.55) { const c = of('#e58bd0', '#9d86ff', '#6fd3ff', '#ffb3da'); add('gem', c, x, y + 0.5 * s, z, 0.42 * s, 1.4 * s, 0.42 * s, turn, 0.12); add('gem', c, x + 0.22 * s, y + 0.25 * s, z + 0.08, 0.26 * s, 0.75 * s, 0.26 * s, turn, -0.25) }
      else if (k < 0.85) { add('cyl', '#5c4a86', x, y + 0.25 * s, z, 0.12 * s, 0.55 * s, 0.12 * s); add('ball', of('#f2a6d8', '#c99bff'), x, y + 0.8 * s, z, 0.9 * s, 0.75 * s, 0.9 * s, turn) }
      else add('ball', '#fff2b8', x, y + 0.12, z, 0.16)
    } else {
      if (k < 0.45) { const h = (1.2 + r() * 1.2) * s; add('cone', '#7f92bd', x, y + h / 2 - 0.05, z, 1.3 * s, h, 1.3 * s, turn); add('cone', '#ffffff', x, y + h * 0.8 - 0.04, z, 0.56 * s, h * 0.43, 0.56 * s, turn) }
      else if (k < 0.75) { add('cyl', '#5a4a48', x, y + 0.1, z, 0.12 * s, 0.3, 0.12 * s); add('cone', '#eaf2ff', x, y + 0.68 * s, z, 0.85 * s, 1.15 * s, 0.85 * s, turn) }
      else add('gem', '#a8dcff', x, y + 0.2 * s, z, 0.26 * s, 0.75 * s, 0.26 * s, turn, 0.2)
    }
  }

  /** Level numbers, all drawn on one picture and laid flat on the tiles. */
  private numbers() {
    const cell = 128, c = Object.assign(document.createElement('canvas'), { width: cell * 8, height: cell * 8 }), x = c.getContext('2d')!
    x.font = `800 62px 'Archivo Variable', system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'
    const pos: number[] = [], uv: number[] = [], index: number[] = [], h = 0.5
    TILES.slice(0, TOP).forEach((p, i) => {
      const u = i % 8, v = Math.floor(i / 8)
      x.fillText(String(i + 1), (u + 0.5) * cell, (v + 0.54) * cell)
      for (const [dx, dz, a, b] of [[-h, h, 0, 1], [h, h, 1, 1], [h, -h, 1, 0], [-h, -h, 0, 0]]) { pos.push(p.x + dx, p.y + 0.006, p.z + dz); uv.push((u + a) / 8, 1 - (v + b) / 8) }
      index.push(...[0, 1, 2, 0, 2, 3].map((n) => i * 4 + n))
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index)
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace; t.minFilter = LinearFilter; t.generateMipmaps = false
    this.scene.add(new Mesh(g, new MeshBasicMaterial({ map: t, transparent: true, color: '#1c1a16', opacity: 0.62, depthWrite: false })))
  }

  private makeClouds() {
    const seeds: Vector3[] = [], r = dice(11), parts: Vector3[] = [], size: number[] = []
    for (let i = 0; i < 24; i++) { const s = new Vector3(-12 + (i / 24) * 176 + r() * 4, -2.5 + (i / 24) * 11 + r() * 4, -9 - r() * 9); for (let k = 0; k < 4; k++) { seeds.push(s); parts.push(new Vector3((k - 1.5) * 0.95, r() * 0.25, r() * 0.5)); size.push(k === 1 || k === 2 ? 1.7 + r() * 0.7 : 0.9 + r() * 0.5) } }
    const mesh = new InstancedMesh(new IcosahedronGeometry(0.6, 1), new MeshStandardMaterial({ color: '#fff', roughness: 1  }), seeds.length)
    seeds.forEach((s, i) => mesh.setMatrixAt(i, new Matrix4().makeScale(size[i] * 1.2, size[i] * 0.75, size[i]).setPosition(s.x + parts[i].x, s.y + parts[i].y, s.z + parts[i].z)))
    this.scene.add(mesh)
    return mesh
  }
  private makeStars() {
    const r = dice(3), p = new Float32Array(500 * 3)
    for (let i = 0; i < 500; i++) { p[i * 3] = (r() - 0.5) * 90; p[i * 3 + 1] = -14 + r() * 34; p[i * 3 + 2] = -34 - r() * 8 }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3))
    const s = new Points(g, new PointsMaterial({ color: '#fff', size: 0.16, transparent: true, opacity: 0, fog: false, depthWrite: false }))
    this.scene.add(s)
    return s
  }

  /** Put the right piece on the board for this land. */
  private dress(land: number) {
    if (land === this.rank) return
    this.rank = land
    this.body.clear()
    for (const g of this.parts[LANDS[land].piece]) { const m = new Mesh(g, this.skin); m.castShadow = true; this.body.add(m) }
  }
  /** Colour in the tiles behind you. */
  private paint() {
    const now = Math.floor(this.at + 1e-9), c = new Color()
    for (let i = 0; i <= TOP; i++) this.tiles.setColorAt(i, c.set(i === now ? '#ffd23f' : i < now ? (i % 2 ? '#7fb765' : '#f7edd3') : i % 2 ? '#8f9a92' : '#d5d8d0'))
    this.pipAt.forEach((t, i) => this.pips.setColorAt(i, c.set(t <= this.at ? '#ffd23f' : '#c3c8c0')))
    this.tiles.instanceColor!.needsUpdate = this.pips.instanceColor!.needsUpdate = true
    const p = TILES[Math.min(TOP, now)]
    this.halo.position.set(p.x, p.y + 0.02, p.z)
    this.host.dataset.at = this.at.toFixed(2)
  }

  /* Moving */

  /** Hop to a new place on the path. */
  travel(to: number) {
    if (this.dead || Math.abs(to - (this.trip?.to ?? this.at)) < 1e-6) return
    this.goal = to
    this.setAway()
    if (still()) { this.at = this.view = to; this.trip = undefined; this.dress(this.landOf(to)); this.paint(); this.wake(); return }
    const from = this.at, hops = Math.max(1, Math.min(6, Math.ceil(Math.abs(to - from) * 2)))
    this.trip = { from, to, t: 0, hops, time: hops * 0.46 }
    this.wake()
  }
  /** Look at a land without moving the piece, or back at the piece. */
  look(land?: number) { this.goal = land === undefined ? (this.trip?.to ?? this.at) : land * 10 + 4; if (still()) this.view = this.goal; this.setAway(); this.wake() }
  private setAway() { const a = Math.abs(this.goal - (this.trip?.to ?? this.at)) > 2.5; if (a !== this.away) { this.away = a; this.opts.onAway?.(a) } }

  private grab = (e: PointerEvent) => { this.pull = { x: e.clientX, from: this.view }; this.canvas.setPointerCapture(e.pointerId); this.canvas.style.cursor = 'grabbing' }
  private drag = (e: PointerEvent) => {
    if (!this.pull) return
    const start = placeAt(this.pull.from).x
    this.goal = levelAtX(start - ((e.clientX - this.pull.x) / this.canvas.clientWidth) * 17 * Math.min(1.4, this.camera.aspect / 1.9))
    this.setAway()
    this.wake()
  }
  private drop = () => { this.pull = undefined; this.canvas.style.cursor = 'grab' }

  private party(big: boolean) {
    this.cheer = 1
    const n = big ? 90 : 50
    this.sparks = Array.from({ length: n }, () => { const a = Math.random() * 6.3, s = 1 + Math.random() * 2.2; return { p: this.hero.position.clone().add(new Vector3(0, 1, 0)), v: new Vector3(Math.cos(a) * s, 3 + Math.random() * 3, Math.sin(a) * s), spin: Math.random() * 6 } })
    this.bits.count = n
    this.bits.visible = true
  }

  /** Put everything where it belongs for this moment. */
  private place(dt: number) {
    const spot = placeAt(this.at)
    let lift = 0, squash = 1, turn = 0
    if (this.trip) {
      const k = this.trip.t / this.trip.time * this.trip.hops, f = k % 1
      lift = Math.sin(f * Math.PI) * 0.85
      squash = f < 0.12 ? 0.86 + f : f > 0.88 ? 0.86 + (1 - f) : 1.05
    } else if (this.opts.big && !still()) squash = 1 + Math.sin(this.clock * 2.2) * 0.012
    if (this.cheer > 0) { turn = (1 - this.cheer) * Math.PI * 2; lift += Math.sin((1 - this.cheer) * Math.PI) * 1.1 }
    this.hero.position.set(spot.x, spot.y + lift, spot.z)
    this.hero.rotation.y = turn + (this.rank === 1 ? -0.35 : 0)
    this.hero.scale.set(1.15 / Math.sqrt(squash), 1.15 * squash, 1.15 / Math.sqrt(squash))
    ;(this.halo.material as MeshBasicMaterial).opacity = 0.65 + Math.sin(this.clock * 3) * 0.3
    if (this.sparks.length) {
      const m = new Matrix4(), q = new Quaternion(), e = new Euler(), one = new Vector3(1, 1, 1)
      this.sparks.forEach((s, i) => { s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); this.bits.setMatrixAt(i, m.compose(s.p, q.setFromEuler(e.set(s.spin + this.clock * 9, s.spin, this.clock * 6)), one)) })
      this.bits.instanceMatrix.needsUpdate = true
      if (this.sparks.every((s) => s.v.y < -9)) { this.sparks = []; this.bits.visible = false }
    }
    this.clouds.position.x = Math.sin(this.clock * 0.08) * 1.6

    const eye = placeAt(this.view), narrow = Math.max(1, 1.55 / this.camera.aspect), zoom = this.opts.big ? narrow : Math.min(1.5, narrow)
    eye.z *= 0.4
    const back = this.opts.big ? new Vector3(-1.2, 5.6, 10.8) : new Vector3(-1, 3.4, 6.6)
    this.camera.position.copy(eye).addScaledVector(back, zoom)
    // In the big view the card covers the lower left on a wide screen and the whole foot on a narrow one, so look past it.
    const wide = this.camera.aspect > 1.3
    this.camera.lookAt(eye.x + (this.opts.big ? (wide ? -0.7 : 0.5) : 0.5), eye.y + (this.opts.big ? (wide ? -0.15 : -1.1) : 0.65), eye.z - (this.opts.big ? 0.5 : 0.2))
    this.sun.position.set(eye.x - 7, eye.y + 13, eye.z + 6)
    this.sun.target.position.copy(eye)
    this.stars.position.set(eye.x, eye.y, 0)
    // The time of day follows the camera.
    const w = Math.max(0, Math.min(LANDS.length - 1, (this.view - 5) / 10)), a = LOOKS[Math.floor(w)], b = LOOKS[Math.min(LANDS.length - 1, Math.floor(w) + 1)], f = w % 1
    const fog = this.scene.fog as Fog
    fog.color.lerpColors(a.sky, b.sky, f)
    // The sky is a gradient behind the drawing, lighter towards the horizon.
    const low = this.haze.lerpColors(a.low, b.low, f)
    this.host.style.background = `linear-gradient(#${fog.color.getHexString()} 15%, #${low.getHexString()} 95%)`
    fog.color.lerp(low, 0.35)
    this.sun.color.lerpColors(a.sun, b.sun, f)
    this.sun.intensity = a.light + (b.light - a.light) * f
    this.sky.color.lerpColors(a.low, b.low, f)
    ;(this.stars.material as PointsMaterial).opacity = Math.max(0, w - 3.4) / 1.6
    ;(this.clouds.material as MeshStandardMaterial).color.set('#fff').lerp(low, 0.25 + w * 0.12)
  }

  private step = (now: number) => {
    this.frame = 0
    if (this.dead || !this.seen || document.hidden) return
    const busy = !!this.trip || this.cheer > 0 || this.sparks.length > 0 || Math.abs(this.goal - this.view) > 0.002
    // Nothing going on: the big view idles at a low frame rate, the small one stops until it is needed.
    if (!busy && this.last && now - this.last < 32) { this.frame = requestAnimationFrame(this.step); return }
    this.pace(this.last ? now - this.last : 0)
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016)
    this.last = now
    this.clock += dt
    if (this.trip) {
      const j = this.trip, before = Math.floor(this.at + 1e-9)
      j.t = Math.min(j.time, j.t + dt)
      const done = j.t >= j.time
      this.at = done ? j.to : j.from + (j.to - j.from) * (j.t / j.time)
      const after = Math.floor(this.at + 1e-9)
      if (after !== before || done) this.paint()
      if (done) {
        this.trip = undefined
        const up = Math.floor(j.to + 1e-9) > Math.floor(j.from + 1e-9), rank = this.landOf(j.to)
        const promoted = rank > this.rank
        this.dress(rank)
        if (up) this.party(promoted)
      }
    }
    if (this.cheer > 0) this.cheer = Math.max(0, this.cheer - dt / 0.8)
    this.view += (this.goal - this.view) * Math.min(1, dt * (this.pull ? 14 : 4))
    if (Math.abs(this.goal - this.view) < 0.002) this.view = this.goal
    this.place(dt)
    this.gl.render(this.scene, this.camera)
    if (busy || (this.opts.big && !still() && this.thrift < 2)) this.frame = requestAnimationFrame(this.step)
    else this.last = 0
  }
  /** On a device that cannot keep up, give up looks before smoothness. */
  private pace(gap: number) {
    if (!gap || this.thrift === 2) return
    this.slow = gap > 50 ? this.slow + 1 : Math.max(0, this.slow - 0.5)
    if (this.slow < 6) return
    this.slow = 0
    this.thrift++
    this.sun.castShadow = false
    this.resize()
  }
  private wake = () => { if (!this.frame && !this.dead) this.frame = requestAnimationFrame(this.step) }
  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight
    if (!w || !h) return
    this.gl.setPixelRatio(this.thrift ? 1 : Math.min(devicePixelRatio, 2))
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
    this.scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) if (x) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
    this.gl.dispose()
    this.gl.forceContextLoss()
    this.canvas.remove()
  }
}
