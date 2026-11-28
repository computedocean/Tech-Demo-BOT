export type SampleMesh = {
  id: string
  label: string
  src: string
}

export const SAMPLE_MESHES: readonly SampleMesh[] = [
  { id: 'prism', label: 'Faceted prism', src: '/samples/prism.glb' },
  { id: 'banded-knot', label: 'Banded knot', src: '/samples/banded-knot.glb' },
  { id: 'painted-capsule', label: 'Painted capsule', src: '/samples/painted-capsule.glb' },
]

export function selectSample(prompt: string, samples: readonly SampleMesh[] = SAMPLE_MESHES): SampleMesh {
  const trimmed = prompt.trim()
  const fallback = samples[0]
  if (!fallback) throw new Error('No sample meshes are bundled.')
  if (!trimmed || samples.length === 1) return fallback
  let hash = 2166136261
  for (let index = 0; index < trimmed.length; index += 1) {
    hash ^= trimmed.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return samples[(hash >>> 0) % samples.length] ?? fallback
}
