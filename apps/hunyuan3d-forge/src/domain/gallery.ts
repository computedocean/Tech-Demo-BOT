import { decodeBase64 } from './export.ts'
import { selectSample } from './samples.ts'

export const GALLERY_KEY = 'hunyuan3d-forge.gallery'
export const GALLERY_GLB_LIMIT = 120_000

export type GalleryRecord = {
  id: string
  prompt: string
  imageName: string | null
  mode: 'mock' | 'live'
  createdAt: string
  meshRef: string
  meshLabel: string
  note: string | null
}

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function memoryStore(): KeyValueStore {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

function isRecord(value: unknown): value is GalleryRecord {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<GalleryRecord>
  return (
    typeof row.id === 'string' &&
    typeof row.prompt === 'string' &&
    (row.imageName === null || typeof row.imageName === 'string') &&
    (row.mode === 'mock' || row.mode === 'live') &&
    typeof row.createdAt === 'string' &&
    typeof row.meshRef === 'string' &&
    typeof row.meshLabel === 'string' &&
    (row.note === null || typeof row.note === 'string')
  )
}

export function readGallery(store: KeyValueStore): GalleryRecord[] {
  const raw = store.getItem(GALLERY_KEY)
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isRecord)
  } catch {
    return []
  }
}

export function saveGalleryItem(store: KeyValueStore, item: GalleryRecord): GalleryRecord[] {
  const next = [item, ...readGallery(store).filter((row) => row.id !== item.id)].slice(0, 24)
  store.setItem(GALLERY_KEY, JSON.stringify(next))
  return next
}

export function removeGalleryItem(store: KeyValueStore, id: string): GalleryRecord[] {
  const next = readGallery(store).filter((row) => row.id !== id)
  store.setItem(GALLERY_KEY, JSON.stringify(next))
  return next
}

export function galleryMeshFor(
  view: { mode: 'mock' | 'live'; prompt: string; meshRef: string; notice: string | null },
  limit = GALLERY_GLB_LIMIT,
): { meshRef: string; note: string | null; mode: 'mock' | 'live' } {
  if (view.mode !== 'live' || !view.meshRef.startsWith('data:')) {
    return { meshRef: view.meshRef, note: view.notice, mode: view.mode }
  }
  const stored = persistableMesh({
    mode: 'live',
    bundledRef: selectSample(view.prompt).src,
    liveBytes: decodeBase64(view.meshRef),
    limit,
  })
  const replaced = !stored.meshRef.startsWith('data:')
  return {
    meshRef: stored.meshRef,
    note: stored.note ?? view.notice,
    mode: replaced ? 'mock' : 'live',
  }
}

export function pruneSessionMeshes(session: Map<string, string>, records: { id: string }[]) {
  const ids = new Set(records.map((row) => row.id))
  for (const id of session.keys()) {
    if (!ids.has(id)) session.delete(id)
  }
}

export function bytesToDataUrl(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return `data:model/gltf-binary;base64,${btoa(binary)}`
}

export function persistableMesh(options: {
  mode: 'mock' | 'live'
  bundledRef: string
  liveBytes?: Uint8Array | null
  limit?: number
}): { meshRef: string; note: string | null } {
  if (options.mode === 'mock' || !options.liveBytes) {
    return { meshRef: options.bundledRef, note: null }
  }
  const limit = options.limit ?? GALLERY_GLB_LIMIT
  if (options.liveBytes.byteLength > limit) {
    return {
      meshRef: options.bundledRef,
      note: 'This live mesh is too large to keep in local storage. After a reload, this entry opens the original mock fixture for this prompt.',
    }
  }
  return { meshRef: bytesToDataUrl(options.liveBytes), note: null }
}
