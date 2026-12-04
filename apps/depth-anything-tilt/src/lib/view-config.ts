export type NavigationMode = "tilt" | "orbit"

export type ViewConfig = {
  displacementStrength: number
  focusPlane: number
  subdivisions: number
  wireframe: boolean
  navigation: NavigationMode
}

export const VIEW_LIMITS = {
  displacementStrength: { min: 0, max: 1.4, step: 0.01 },
  focusPlane: { min: 0, max: 1, step: 0.01 },
  subdivisions: { min: 8, max: 80, step: 4 },
} as const

export const DEFAULT_VIEW_CONFIG: ViewConfig = {
  displacementStrength: 0.7,
  focusPlane: 0.42,
  subdivisions: 56,
  wireframe: false,
  navigation: "tilt",
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min
  if (value > max) return max
  return value
}

/**
 * Return a new view config. The mesh reads this object for displacement
 * strength, the anchored focus plane, and the subdivided plane resolution.
 */
export function updateViewConfig(
  config: ViewConfig,
  patch: Partial<ViewConfig>,
): ViewConfig {
  const navigation = patch.navigation ?? config.navigation
  return {
    displacementStrength: clamp(
      patch.displacementStrength ?? config.displacementStrength,
      VIEW_LIMITS.displacementStrength.min,
      VIEW_LIMITS.displacementStrength.max,
    ),
    focusPlane: clamp(
      patch.focusPlane ?? config.focusPlane,
      VIEW_LIMITS.focusPlane.min,
      VIEW_LIMITS.focusPlane.max,
    ),
    subdivisions: Math.round(
      clamp(
        patch.subdivisions ?? config.subdivisions,
        VIEW_LIMITS.subdivisions.min,
        VIEW_LIMITS.subdivisions.max,
      ),
    ),
    wireframe: patch.wireframe ?? config.wireframe,
    navigation: navigation === "orbit" ? "orbit" : "tilt",
  }
}

/** Width/height segment counts for a plane of the given image aspect. */
export function subdivisionSegments(
  subdivisions: number,
  aspect: number,
): { widthSegments: number; heightSegments: number } {
  const widthSegments = Math.round(
    clamp(subdivisions, VIEW_LIMITS.subdivisions.min, VIEW_LIMITS.subdivisions.max),
  )
  const safeAspect = aspect > 0 ? aspect : 1
  const heightSegments = Math.max(4, Math.round(widthSegments / safeAspect))
  return { widthSegments, heightSegments }
}
