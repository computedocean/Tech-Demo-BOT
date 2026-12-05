export type UiRating =
  | "quantum-vulnerable"
  | "hybrid-ready"
  | "pq-safe"
  | "unknown"
  | "no-tls"

export type Priority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO"

export type GroupSource = "runtime" | "openssl" | "example" | "import" | "none"

export type CertFacts = {
  subject: string | null
  issuer: string | null
  san: string[]
  valid: boolean | null
  notAfter: string | null
  daysRemaining: number | null
  keyAlgorithm: string | null
  keySize: number | null
  signatureAlgorithm: string | null
  curve: string | null
  issues: string[]
  /** True only when an imported CBOM says certificate_safe and does not name a signature. */
  declaredPqc: boolean
}

/** What a passive TLS handshake actually yielded. `group` stays null when the runtime did not name one. */
export type HandshakeFacts = {
  host: string
  port: number
  timestamp: string
  probeStatus: "success" | "failed" | "redirect"
  error: string | null
  protocol: string | null
  cipher: string | null
  group: string | null
  groupSource: GroupSource
  cert: CertFacts | null
  httpNote: string | null
}

export type DeskAsset = {
  key: string
  host: string
  port: number
  rating: UiRating
  reasons: string[]
  nextSteps: string[]
  priority: Priority
  priorityScore: number
  timeline: string
  complexity: string
  effort: string
  protocolLabel: string
  cipherLabel: string
  groupLabel: string
  groupSource: GroupSource
  sourceNote: string
  certLabel: string
  signatureLabel: string
  probeStatus: string
  tlsEnabled: boolean
  scoreLines: string[]
  httpNote: string | null
  cbom: Record<string, unknown>
}

export type GradeLabel = "Good posture" | "Needs improvement" | "Critical issues found"

export const TLS_PORT = 443
export const HOST_CAP = 10
export const EXAMPLE_AT = "2026-12-04T15:00:00.000Z"
export const GRADE_GOOD = "Good posture"
export const GRADE_MID = "Needs improvement"
export const GRADE_BAD = "Critical issues found"
