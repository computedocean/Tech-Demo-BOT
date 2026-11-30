import { hueToRgba, type Rgba } from './color.ts'

export const PRESET_ORDER = ['sparks', 'trails', 'embers', 'magic-burst'] as const

export type PresetId = (typeof PRESET_ORDER)[number]

export const DOCUMENTED_RENDER_MODES = ['BillBoard', 'StretchedBillBoard', 'Mesh', 'Trail'] as const
export const DOCUMENTED_SHAPE_TYPES = ['point', 'cone', 'sphere'] as const

export type RenderModeName = (typeof DOCUMENTED_RENDER_MODES)[number]
export type ShapeType = (typeof DOCUMENTED_SHAPE_TYPES)[number]

export interface LabControls {
  emission: number
  hue: number
  size: number
  lifetime: number
  burstCount: number
}

export interface BurstConfig {
  time: number
  count: number
  cycle: number
  interval: number
  probability: number
}

export type ShapeConfig =
  | { type: 'point' }
  | { type: 'cone'; angle: number; radius: number; arc: number }
  | { type: 'sphere'; radius: number; thickness: number }

export type BehaviorConfig =
  | { type: 'sizeOverLife'; curve: [number, number, number, number] }
  | { type: 'speedOverLife'; curve: [number, number, number, number] }
  | {
      type: 'colorOverLife'
      colors: Array<[number, number, number]>
      alphas: number[]
      times: number[]
    }

/**
 * Plain config that maps onto documented ParticleSystem / useParticleSystem props.
 * Emitter classes and behaviors are constructed from these fields at render time.
 */
export interface ParticleSystemConfig {
  duration: number
  looping: boolean
  startLife: number | [number, number]
  startSpeed: number | [number, number]
  startSize: number | [number, number]
  startColor: Rgba
  emissionOverTime: number
  emissionBursts?: BurstConfig[]
  shape: ShapeConfig
  renderMode: RenderModeName
  worldSpace: boolean
  position: [number, number, number]
  rotation: [number, number, number]
  trail?: { startLength: number; followLocalOrigin: boolean }
  behaviors: BehaviorConfig[]
}

interface PresetSpec {
  id: PresetId
  name: string
  summary: string
  defaults: LabControls
  duration: number
  startSpeed: number | [number, number]
  shape: ShapeConfig
  renderMode: RenderModeName
  worldSpace: boolean
  position: [number, number, number]
  rotation: [number, number, number]
  trail?: { startLength: number; followLocalOrigin: boolean }
  behaviors: BehaviorConfig[]
  burst?: Omit<BurstConfig, 'count'>
}

const fade = (
  times: number[],
  colors: Array<[number, number, number]>,
  alphas: number[],
): BehaviorConfig => ({ type: 'colorOverLife', times, colors, alphas })

const PRESETS: Record<PresetId, PresetSpec> = {
  sparks: {
    id: 'sparks',
    name: 'sparks',
    summary: 'Narrow cone, short life, camera-facing sprites.',
    defaults: { emission: 56, hue: 38, size: 0.11, lifetime: 0.55, burstCount: 36 },
    duration: 3,
    startSpeed: [4.5, 8],
    shape: { type: 'cone', angle: 0.16, radius: 0.05, arc: Math.PI * 2 },
    renderMode: 'BillBoard',
    worldSpace: true,
    position: [0, 0.2, 0],
    rotation: [-Math.PI / 2, 0, 0],
    behaviors: [
      { type: 'sizeOverLife', curve: [1, 0.72, 0.28, 0] },
      { type: 'speedOverLife', curve: [1, 0.55, 0.18, 0] },
      fade([0, 0.35, 1], [[1, 1, 1], [1, 0.92, 0.75], [0.35, 0.35, 0.35]], [1, 0.55, 0]),
    ],
  },
  trails: {
    id: 'trails',
    name: 'trails',
    summary: 'Ribbon trails from a rising cone.',
    defaults: { emission: 14, hue: 198, size: 0.22, lifetime: 1.8, burstCount: 36 },
    duration: 5,
    startSpeed: [1.3, 2.4],
    shape: { type: 'cone', angle: 0.42, radius: 0.12, arc: Math.PI * 2 },
    renderMode: 'Trail',
    worldSpace: true,
    position: [0, 0.25, 0],
    rotation: [-Math.PI / 2, 0, 0],
    trail: { startLength: 24, followLocalOrigin: false },
    behaviors: [
      { type: 'sizeOverLife', curve: [0.45, 0.85, 1, 0.65] },
      fade([0, 0.62, 1], [[1, 1, 1], [0.85, 0.95, 1], [0.25, 0.3, 0.4]], [0.95, 0.7, 0]),
    ],
  },
  embers: {
    id: 'embers',
    name: 'embers',
    summary: 'Slow cone with a long fade.',
    defaults: { emission: 18, hue: 16, size: 0.2, lifetime: 2.6, burstCount: 36 },
    duration: 6,
    startSpeed: [0.35, 0.95],
    shape: { type: 'cone', angle: 0.28, radius: 0.18, arc: Math.PI * 2 },
    renderMode: 'BillBoard',
    worldSpace: true,
    position: [0, 0.18, 0],
    rotation: [-Math.PI / 2, 0, 0],
    behaviors: [
      { type: 'sizeOverLife', curve: [0.55, 1, 0.62, 0.04] },
      { type: 'speedOverLife', curve: [1, 0.8, 0.4, 0.08] },
      fade([0, 0.55, 1], [[1, 0.92, 0.8], [0.7, 0.45, 0.32], [0.15, 0.08, 0.06]], [0.9, 0.55, 0]),
    ],
  },
  'magic-burst': {
    id: 'magic-burst',
    name: 'magic burst',
    summary: 'Sphere burst on a short loop.',
    defaults: { emission: 8, hue: 278, size: 0.26, lifetime: 1.15, burstCount: 48 },
    duration: 1.2,
    startSpeed: [1.8, 4.2],
    shape: { type: 'sphere', radius: 0.28, thickness: 0.35 },
    renderMode: 'BillBoard',
    worldSpace: true,
    position: [0, 0.95, 0],
    rotation: [0, 0, 0],
    behaviors: [
      { type: 'sizeOverLife', curve: [0.2, 1, 0.55, 0] },
      fade([0, 0.25, 1], [[1, 1, 1], [0.9, 0.85, 1], [0.2, 0.15, 0.35]], [1, 0.7, 0]),
    ],
    burst: { time: 0, cycle: 1, interval: 0.01, probability: 1 },
  },
}

export function presetName(id: PresetId) {
  return PRESETS[id].name
}

export function presetSummary(id: PresetId) {
  return PRESETS[id].summary
}

export function defaultControls(id: PresetId): LabControls {
  return { ...PRESETS[id].defaults }
}

export function presetCatalog() {
  return PRESET_ORDER.map((id) => {
    const controls = defaultControls(id)
    return {
      id,
      name: presetName(id),
      summary: presetSummary(id),
      config: buildParticleSystemConfig(id, controls),
    }
  })
}

function lifeRange(lifetime: number): [number, number] {
  const max = Math.max(0.05, lifetime)
  const min = Math.max(0.04, Math.round(max * 0.72 * 1000) / 1000)
  return [Math.min(min, max), max]
}

export function buildParticleSystemConfig(id: PresetId, controls: LabControls): ParticleSystemConfig {
  const preset = PRESETS[id]
  const config: ParticleSystemConfig = {
    duration: preset.duration,
    looping: true,
    startLife: lifeRange(controls.lifetime),
    startSpeed: preset.startSpeed,
    startSize: Math.max(0.01, controls.size),
    startColor: hueToRgba(controls.hue, 1),
    emissionOverTime: Math.max(0, controls.emission),
    shape: preset.shape,
    renderMode: preset.renderMode,
    worldSpace: preset.worldSpace,
    position: preset.position,
    rotation: preset.rotation,
    behaviors: preset.behaviors,
  }
  if (preset.trail) config.trail = { ...preset.trail }
  if (preset.burst) {
    config.emissionBursts = [
      {
        time: preset.burst.time,
        count: Math.max(0, Math.round(controls.burstCount)),
        cycle: preset.burst.cycle,
        interval: preset.burst.interval,
        probability: preset.burst.probability,
      },
    ]
  }
  return config
}

function isUnitColor(color: Rgba) {
  return [color.r, color.g, color.b, color.a].every((channel) => channel >= 0 && channel <= 1)
}

function isFlexibleValue(value: number | [number, number]) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0
  return value.length === 2 && value.every((entry) => Number.isFinite(entry) && entry > 0) && value[0] <= value[1]
}

export function isDocumentedConfig(config: ParticleSystemConfig) {
  if (!DOCUMENTED_RENDER_MODES.includes(config.renderMode)) return false
  if (!DOCUMENTED_SHAPE_TYPES.includes(config.shape.type)) return false
  if (!Number.isFinite(config.emissionOverTime) || config.emissionOverTime < 0) return false
  if (!isUnitColor(config.startColor)) return false
  if (!isFlexibleValue(config.startSize)) return false
  if (!isFlexibleValue(config.startLife)) return false
  if (!Number.isFinite(config.duration) || config.duration <= 0) return false
  if (config.renderMode === 'Trail') {
    if (!config.trail || !Number.isFinite(config.trail.startLength) || config.trail.startLength <= 0) return false
  }
  if (config.emissionBursts) {
    for (const burst of config.emissionBursts) {
      if (!Number.isFinite(burst.time) || burst.time < 0) return false
      if (!Number.isFinite(burst.count) || burst.count < 0) return false
      if (!Number.isFinite(burst.cycle)) return false
      if (!Number.isFinite(burst.interval) || burst.interval < 0) return false
      if (!Number.isFinite(burst.probability) || burst.probability < 0 || burst.probability > 1) return false
    }
  }
  return true
}
