export function glbFilename(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'mesh'}.glb`
}

export function isGlb(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 12 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46
}

export function decodeBase64(value: string): Uint8Array {
  const cleaned = value.replace(/^data:.*?;base64,/, '')
  const binary = atob(cleaned)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export async function readMeshBytes(meshRef: string, fetchImpl: typeof fetch = fetch): Promise<Uint8Array> {
  if (meshRef.startsWith('data:')) return decodeBase64(meshRef)
  const response = await fetchImpl(meshRef)
  if (!response.ok) throw new Error(`Could not read mesh (${response.status}).`)
  return new Uint8Array(await response.arrayBuffer())
}

export async function exportGlb(options: {
  label: string
  meshRef: string
  read: (meshRef: string) => Promise<Uint8Array>
}): Promise<{ filename: string; bytes: Uint8Array }> {
  const bytes = await options.read(options.meshRef)
  if (!isGlb(bytes)) throw new Error('Mesh is not a GLB file.')
  return { filename: glbFilename(options.label), bytes }
}

export function downloadBlob(filename: string, bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const url = URL.createObjectURL(new Blob([copy], { type: 'model/gltf-binary' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
