export type PackStyle = 'xml' | 'markdown' | 'plain'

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

export type PackView = {
  origin: 'precomputed' | 'live'
  source: 'sample' | 'drop'
  style: PackStyle
  include: string
  ignore: string
  compressRequested: boolean
  compressApplied: boolean
  filename: string
  output: string
  totalFiles: number
  totalCharacters: number
  totalTokens: number
  fileCharCounts: Record<string, number>
  fileTokenCounts: Record<string, number>
  skippedFiles: SkippedPackFile[]
  suspiciousFiles: SuspiciousPackFile[]
  savings: TokenSavings | null
  compressError: string | null
  stagedSignature: string
}

export type StagedFile = {
  path: string
  content: string
}
