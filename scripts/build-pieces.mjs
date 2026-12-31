// Packs the pieces of Poly Haven's marble "Chess Set" (Riley Queen, CC0) into one small file for the 3D path.
//   node scripts/build-pieces.mjs <folder with m.gltf and chess_set.bin>   from https://polyhaven.com/a/chess_set (1k glTF)
import { readFileSync, writeFileSync } from 'node:fs'
const dir = process.argv[2], g = JSON.parse(readFileSync(`${dir}/m.gltf`, 'utf8')), bin = readFileSync(`${dir}/chess_set.bin`)
const read = (i) => {
  const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType], n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]
  if (v.byteStride && v.byteStride !== n / a.count * T.BYTES_PER_ELEMENT) throw new Error('Interleaved data is not handled')
  const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
  return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * T.BYTES_PER_ELEMENT))
}
const UNIT = 0.03 // metres to one unit of the scene
const head = {}, parts = []
let size = 0
const put = (a) => { const at = size; parts.push(Buffer.from(a.buffer), Buffer.alloc((4 - (a.byteLength % 4)) % 4)); size += Math.ceil(a.byteLength / 4) * 4; return at }
for (const [name, node] of Object.entries({ pawn: 'piece_pawn_white_01', knight: 'piece_knight_white_01', bishop: 'piece_bishop_white_01', rook: 'piece_rook_white_01', queen: 'piece_queen_white', king: 'piece_king_white' })) {
  const p = g.meshes[g.nodes.find((n) => n.name === node).mesh].primitives[0], at = p.attributes
  const pos = read(at.POSITION), uv = read(at.TEXCOORD_0)
  if (uv.some((x) => x < 0 || x > 1)) throw new Error(name + ': texture coordinates outside the picture')
  head[name] = {
    vertices: pos.length / 3,
    pos: put(Int16Array.from(pos, (x) => Math.round((x / UNIT / 4) * 32767))),
    normal: put(Int8Array.from(read(at.NORMAL), (x) => Math.round(x * 127))),
    uv: put(Uint16Array.from(uv, (x) => Math.round(x * 65535))),
    index: put(Uint16Array.from(read(p.indices))), count: g.accessors[p.indices].count,
  }
}
let json = JSON.stringify(head); json += ' '.repeat((4 - (json.length % 4)) % 4)
writeFileSync('public/marble/pieces.bin', Buffer.concat([Buffer.from(Uint32Array.of(json.length).buffer), Buffer.from(json), ...parts]))
console.log((size / 1024).toFixed(0) + ' KB')
