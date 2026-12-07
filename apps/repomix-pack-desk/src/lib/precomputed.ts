import metrics from '../../precomputed/metrics.json'
import output from '../../precomputed/repomix-output.xml?raw'
import type { PackView } from './types.ts'

export const precomputedView: PackView = {
  origin: 'precomputed',
  source: 'sample',
  style: 'xml',
  include: '',
  ignore: '',
  compressRequested: false,
  compressApplied: false,
  filename: 'repomix-output.xml',
  output,
  totalFiles: metrics.totalFiles,
  totalCharacters: metrics.totalCharacters,
  totalTokens: metrics.totalTokens,
  fileCharCounts: metrics.fileCharCounts,
  fileTokenCounts: metrics.fileTokenCounts,
  skippedFiles: [],
  suspiciousFiles: [],
  savings: null,
  compressError: null,
  stagedSignature: '',
}
