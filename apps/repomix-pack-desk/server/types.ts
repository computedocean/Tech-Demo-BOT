export const PACK_STYLES = ['xml', 'markdown', 'plain'] as const

export type PackStyle = (typeof PACK_STYLES)[number]

export type TokenSavings = {
  uncompressedTokens: number
  compressedTokens: number
  savedTokens: number
}

export type SkippedPackFile = {
  path: string
  reason: string
}

export type SuspiciousPackFile = {
  path: string
  messages: string[]
}

export type PackMetrics = {
  totalFiles: number
  totalCharacters: number
  totalTokens: number
  fileCharCounts: Record<string, number>
  fileTokenCounts: Record<string, number>
  skippedFiles: SkippedPackFile[]
  suspiciousFiles: SuspiciousPackFile[]
}

export type PackPayload = PackMetrics & {
  style: PackStyle
  filename: string
  output: string
  compressApplied: boolean
  savings: TokenSavings | null
  compressError: string | null
}

export type PackControls = {
  style: PackStyle
  compress: boolean
  include: string
  ignore: string
}

export type DroppedFile = {
  path: string
  content: string
}
