/**
 * Writes the original mock fixtures in public/samples/.
 * Procedural geometry and textures only — no third-party meshes.
 */
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

type Vec = [number, number, number]

type Mesh = {
  positions: number[]
  normals: number[]
  uvs: number[]
  indices: number[]
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'public', 'samples')

function sub(a: Vec, b: Vec): Vec {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function cross(a: Vec, b: Vec): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function dot(a: Vec, b: Vec): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function normalize(a: Vec): Vec {
  const length = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}

function addFace(mesh: Mesh, a: Vec, b: Vec, c: Vec) {
  const mid: Vec = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
  let normal = normalize(cross(sub(b, a), sub(c, a)))
  let left = b
  let right = c
  if (dot(normal, mid) < 0) {
    left = c
    right = b
    normal = [-normal[0], -normal[1], -normal[2]]
  }
  const base = mesh.positions.length / 3
  for (const point of [a, left, right]) {
    mesh.positions.push(point[0], point[1], point[2])
    mesh.normals.push(normal[0], normal[1], normal[2])
  }
  mesh.uvs.push(0, 0, 1, 0, 0.5, 1)
  mesh.indices.push(base, base + 1, base + 2)
}

function facetedPrism(): Mesh {
  const mesh: Mesh = { positions: [], normals: [], uvs: [], indices: [] }
  const top: Vec = [0, 1.05, 0]
  const bottom: Vec = [0, -0.95, 0]
  const upper: Vec[] = []
  const lower: Vec[] = []
  const sides = 6
  for (let index = 0; index < sides; index += 1) {
    const angle = (index / sides) * Math.PI * 2
    upper.push([Math.cos(angle) * 0.72, 0.18, Math.sin(angle) * 0.72])
    const lowerAngle = angle + Math.PI / sides
    lower.push([Math.cos(lowerAngle) * 0.5, -0.36, Math.sin(lowerAngle) * 0.5])
  }
  for (let index = 0; index < sides; index += 1) {
    const next = (index + 1) % sides
    addFace(mesh, top, upper[index]!, upper[next]!)
    addFace(mesh, upper[index]!, lower[index]!, upper[next]!)
    addFace(mesh, lower[index]!, lower[next]!, upper[next]!)
    addFace(mesh, lower[index]!, bottom, lower[next]!)
  }
  return mesh
}

function pushGrid(mesh: Mesh, columns: number, rows: number, pointAt: (column: number, row: number) => { position: Vec; normal: Vec; uv: [number, number] }) {
  const rowStride = rows + 1
  for (let column = 0; column <= columns; column += 1) {
    for (let row = 0; row <= rows; row += 1) {
      const point = pointAt(column, row)
      mesh.positions.push(...point.position)
      mesh.normals.push(...point.normal)
      mesh.uvs.push(point.uv[0], point.uv[1])
    }
  }
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < rows; row += 1) {
      const a = column * rowStride + row
      const b = a + rowStride
      mesh.indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
}

function bandedKnot(): Mesh {
  const mesh: Mesh = { positions: [], normals: [], uvs: [], indices: [] }
  const major = 0.74
  const minor = 0.26
  const columns = 28
  const rows = 12
  pushGrid(mesh, columns, rows, (column, row) => {
    const u = (column / columns) * Math.PI * 2
    const v = (row / rows) * Math.PI * 2
    const cosU = Math.cos(u)
    const sinU = Math.sin(u)
    const cosV = Math.cos(v)
    const sinV = Math.sin(v)
    const normal: Vec = [cosU * cosV, sinV, sinU * cosV]
    const position: Vec = [(major + minor * cosV) * cosU, minor * sinV, (major + minor * cosV) * sinU]
    return { position, normal, uv: [column / columns, row / rows] }
  })
  return mesh
}

function paintedCapsule(): Mesh {
  const mesh: Mesh = { positions: [], normals: [], uvs: [], indices: [] }
  const radius = 0.42
  const halfBody = 0.48
  const stacks = 5
  const segments = 16
  const rings: Array<{ y: number; radial: number; ny: number }> = []
  for (let stack = 0; stack <= stacks; stack += 1) {
    const theta = Math.PI - (Math.PI / 2) * (stack / stacks)
    rings.push({
      y: -halfBody + Math.cos(theta) * radius,
      radial: Math.sin(theta) * radius,
      ny: Math.cos(theta),
    })
  }
  rings.push({ y: halfBody, radial: radius, ny: 0 })
  for (let stack = 1; stack <= stacks; stack += 1) {
    const theta = (Math.PI / 2) * (1 - stack / stacks)
    rings.push({
      y: halfBody + Math.cos(theta) * radius,
      radial: Math.sin(theta) * radius,
      ny: Math.cos(theta),
    })
  }
  const columns = segments
  const rows = rings.length - 1
  pushGrid(mesh, columns, rows, (column, row) => {
    const ring = rings[row]!
    const phi = (column / columns) * Math.PI * 2
    const radialNormal = Math.sin(Math.acos(Math.min(1, Math.max(-1, ring.ny))))
    const normal = normalize([
      Math.cos(phi) * radialNormal,
      ring.ny,
      Math.sin(phi) * radialNormal,
    ])
    return {
      position: [Math.cos(phi) * ring.radial, ring.y, Math.sin(phi) * ring.radial],
      normal,
      uv: [column / columns, row / rows],
    }
  })
  return mesh
}

const crcTable = new Uint32Array(256)
for (let index = 0; index < 256; index += 1) {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  }
  crcTable[index] = value
}

function crc32(buffer: Buffer): number {
  let value = 0xffffffff
  for (let index = 0; index < buffer.length; index += 1) {
    value = crcTable[(value ^ buffer[index]!) & 0xff]! ^ (value >>> 8)
  }
  return (value ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const name = Buffer.from(type)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([length, name, data, checksum])
}

function pngRgb(width: number, height: number, pixel: (x: number, y: number) => [number, number, number]): Uint8Array {
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1)
    raw[row] = 0
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue] = pixel(x, y)
      const offset = row + 1 + x * 3
      raw[offset] = red
      raw[offset + 1] = green
      raw[offset + 2] = blue
    }
  }
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const png = Buffer.concat([
    signature,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
  return new Uint8Array(png)
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.byteLength
  }
  return out
}

function buildGlb(name: string, mesh: Mesh, png: Uint8Array): Uint8Array {
  const positions = Float32Array.from(mesh.positions)
  const normals = Float32Array.from(mesh.normals)
  const uvs = Float32Array.from(mesh.uvs)
  const indices = Uint16Array.from(mesh.indices)
  if (indices.length > 0 && Math.max(...indices) >= positions.length / 3) {
    throw new Error(`${name} has an index outside the vertex list`)
  }
  const chunks = [
    new Uint8Array(positions.buffer),
    new Uint8Array(normals.buffer),
    new Uint8Array(uvs.buffer),
    new Uint8Array(indices.buffer),
    png,
  ]
  const targets = [34962, 34962, 34962, 34963, 0]
  const binParts: Uint8Array[] = []
  const views: Array<{ byteOffset: number; byteLength: number; target: number }> = []
  let offset = 0
  for (let index = 0; index < chunks.length; index += 1) {
    const pad = (4 - (offset % 4)) % 4
    if (pad) {
      binParts.push(new Uint8Array(pad))
      offset += pad
    }
    const chunk = chunks[index]!
    views.push({ byteOffset: offset, byteLength: chunk.byteLength, target: targets[index]! })
    binParts.push(chunk)
    offset += chunk.byteLength
  }
  const tail = (4 - (offset % 4)) % 4
  if (tail) binParts.push(new Uint8Array(tail))
  const bin = concatBytes(binParts)

  let min: Vec = [Infinity, Infinity, Infinity]
  let max: Vec = [-Infinity, -Infinity, -Infinity]
  for (let index = 0; index < positions.length; index += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = positions[index + axis]!
      min[axis] = Math.min(min[axis], value)
      max[axis] = Math.max(max[axis], value)
    }
  }

  const json = {
    asset: { version: '2.0', generator: 'hunyuan3d-forge/scripts/generate-samples.ts' },
    scene: 0,
    scenes: [{ nodes: [0], name: 'Fixture' }],
    nodes: [{ mesh: 0, name }],
    meshes: [
      {
        name,
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name: 'fixture-paint',
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicFactor: 0.04,
          roughnessFactor: 0.68,
        },
      },
    ],
    textures: [{ sampler: 0, source: 0 }],
    images: [{ mimeType: 'image/png', bufferView: 4 }],
    samplers: [{ magFilter: 9729, minFilter: 9729, wrapS: 10497, wrapT: 10497 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: uvs.length / 2, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: indices.length, type: 'SCALAR' },
    ],
    bufferViews: views.map((view) => {
      const row: { buffer: number; byteOffset: number; byteLength: number; target?: number } = {
        buffer: 0,
        byteOffset: view.byteOffset,
        byteLength: view.byteLength,
      }
      if (view.target) row.target = view.target
      return row
    }),
    buffers: [{ byteLength: bin.byteLength }],
  }

  let jsonBytes = Buffer.from(JSON.stringify(json))
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4
  if (jsonPad) jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(jsonPad, 0x20)])
  const total = 12 + 8 + jsonBytes.length + 8 + bin.byteLength
  const out = Buffer.alloc(total)
  out.writeUInt32LE(0x46546c67, 0)
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(total, 8)
  out.writeUInt32LE(jsonBytes.length, 12)
  out.writeUInt32LE(0x4e4f534a, 16)
  jsonBytes.copy(out, 20)
  const binHeader = 20 + jsonBytes.length
  out.writeUInt32LE(bin.byteLength, binHeader)
  out.writeUInt32LE(0x004e4942, binHeader + 4)
  Buffer.from(bin).copy(out, binHeader + 8)
  return new Uint8Array(out)
}

const samples: Array<{ file: string; name: string; mesh: Mesh; png: Uint8Array }> = [
  {
    file: 'prism.glb',
    name: 'Faceted prism',
    mesh: facetedPrism(),
    png: pngRgb(32, 32, (x, y) => {
      const band = Math.floor((x + y * 2) / 8) % 3
      return [
        [186, 112, 68],
        [232, 206, 168],
        [92, 58, 46],
      ][band]!
    }),
  },
  {
    file: 'banded-knot.glb',
    name: 'Banded knot',
    mesh: bandedKnot(),
    png: pngRgb(32, 32, (_x, y) => (Math.floor(y / 4) % 2 === 0 ? [214, 186, 140] : [36, 64, 92])),
  },
  {
    file: 'painted-capsule.glb',
    name: 'Painted capsule',
    mesh: paintedCapsule(),
    png: pngRgb(32, 32, (x, y) => {
      const on = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0
      return on ? [226, 230, 214] : [74, 122, 96]
    }),
  },
]

mkdirSync(outDir, { recursive: true })
for (const sample of samples) {
  const glb = buildGlb(sample.name, sample.mesh, sample.png)
  const file = path.join(outDir, sample.file)
  writeFileSync(file, glb)
  console.log(`${sample.file} ${glb.byteLength} bytes`)
}

writeFileSync(
  path.join(outDir, 'SOURCE.txt'),
  [
    'Original fixtures for Hunyuan3D Forge.',
    'Generated by scripts/generate-samples.ts in this repository.',
    'Procedural meshes and textures. These are not model Outputs, not official Hunyuan demo assets,',
    'and not third-party, Sketchfab, Mixamo, or stock models.',
    '',
  ].join('\n'),
)
