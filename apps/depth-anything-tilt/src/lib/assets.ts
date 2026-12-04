const BUNDLED_SCENE = /^\/scenes\/[a-z0-9-]+\.png$/

/** Default loads may only read the bundled scene files shipped with this app. */
export function assertBundledAssetUrl(url: string): void {
  if (!BUNDLED_SCENE.test(url)) {
    throw new Error("Only bundled scene files can load on the default path")
  }
}

export const ATTRIBUTION_URL = "https://github.com/DepthAnything/Depth-Anything-V2"

export const ALLOWED_PAGE_URLS = [ATTRIBUTION_URL] as const
