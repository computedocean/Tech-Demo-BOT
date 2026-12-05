import { assessHandshake, certDisplay } from "./assess.ts"
import {
  authenticationName,
  canonicalTlsVersion,
  groupBits,
  groupUnreadable,
  isPureMlkem,
  protocolLabel,
} from "./groups.ts"
import {
  EXAMPLE_AT,
  GRADE_BAD,
  GRADE_GOOD,
  GRADE_MID,
  type DeskAsset,
  type GradeLabel,
  type HandshakeFacts,
  type Priority,
} from "./types.ts"

const RESOURCES = [
  "RFC 10024: https://www.rfc-editor.org/info/rfc10024",
  "IANA TLS Supported Groups: https://www.iana.org/assignments/tls-parameters/tls-parameters.xhtml",
  "NIST IR 8547 and FIPS 203, 204, 205, 206 (public standards)",
]

const TIERS = [
  {
    priority: "CRITICAL",
    score_range: "80-100",
    timeline: "2026-2027",
    nist_deadline: "Deprecated after 2030 · Disallowed after 2035",
    nist_ref: "NIST IR 8547",
    action: "Act immediately",
  },
  {
    priority: "HIGH",
    score_range: "60-79",
    timeline: "2026-2028",
    nist_deadline: "Deprecated after 2030 · Disallowed after 2035",
    nist_ref: "NIST IR 8547",
    action: "Begin now",
  },
  {
    priority: "MEDIUM",
    score_range: "20-59",
    timeline: "2028-2030",
    nist_deadline: "Must complete before 2030 deprecation",
    nist_ref: "NIST IR 8547",
    action: "Plan and execute",
  },
  {
    priority: "LOW",
    score_range: "0-19",
    timeline: "2030-2032",
    nist_deadline: "Must complete before 2035 disallowment",
    nist_ref: "NIST IR 8547",
    action: "Monitor and prepare",
  },
] as const

export function gradeFor(score: number): GradeLabel {
  if (score >= 80) return GRADE_GOOD
  if (score >= 50) return GRADE_MID
  return GRADE_BAD
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function kexDetails(name: string, pqc: boolean | null) {
  if (groupUnreadable(name) || pqc === null) {
    return {
      name: "unknown",
      bits: null,
      quantum_vulnerable: null,
      also_known_as: null,
      nist_replacement: "X25519MLKEM768 (IANA 4588, RFC 10024) after the group can be read",
      broken_by: null,
      security_level_classical: null,
      security_level_quantum: null,
    }
  }
  const bits = groupBits(name)
  if (pqc) {
    return {
      name,
      bits,
      quantum_vulnerable: false,
      also_known_as: isPureMlkem(name) ? "FIPS 203 ML-KEM" : "Post-quantum hybrid key agreement",
      nist_replacement: "Already hybrid or ML-KEM (FIPS 203)",
      broken_by: null,
      security_level_classical: "Hybrid or ML-KEM",
      security_level_quantum: "Designed to resist Shor's algorithm",
    }
  }
  return {
    name,
    bits,
    quantum_vulnerable: true,
    also_known_as: name.toLowerCase() === "x25519" ? "Curve25519" : name,
    nist_replacement: "ML-KEM (FIPS 203), commonly negotiated as X25519MLKEM768",
    broken_by: "Shor's algorithm",
    security_level_classical: bits ? `${bits}-bit class coordinate` : "Classical",
    security_level_quantum: "Not secure against a cryptographically relevant quantum computer",
  }
}

function vulnerableComponents(facts: HandshakeFacts, assessment: ReturnType<typeof assessHandshake>) {
  const rows: Array<Record<string, unknown>> = []
  if (assessment.kexIsPqc === false && !groupUnreadable(assessment.groupLabel)) {
    rows.push({
      component: "Key Exchange",
      algorithm: assessment.groupLabel,
      quantum_vulnerable: true,
      algorithm_type: "Elliptic Curve Diffie-Hellman",
      broken_by: "Shor's algorithm",
      security_level_classical: "Classical",
      security_level_quantum: "Not secure against a cryptographically relevant quantum computer",
      replacement: "ML-KEM (FIPS 203) via X25519MLKEM768",
      nist_standard: "FIPS 203",
    })
  } else if (assessment.kexIsPqc === true) {
    rows.push({
      component: "Key Exchange",
      algorithm: assessment.groupLabel,
      quantum_vulnerable: false,
      algorithm_type: isPureMlkem(assessment.groupLabel) ? "ML-KEM" : "Hybrid key agreement",
      broken_by: null,
      security_level_classical: "Hybrid or ML-KEM",
      security_level_quantum: "Designed to resist Shor's algorithm",
      replacement: "Already hybrid or ML-KEM",
      nist_standard: "FIPS 203",
    })
  }
  if (facts.cert) {
    const algorithm = facts.cert.signatureAlgorithm ?? facts.cert.keyAlgorithm ?? "unknown"
    const pqc = assessment.certIsPqc === true
    rows.push({
      component: "Authentication/Signature",
      algorithm,
      quantum_vulnerable: !pqc,
      algorithm_type: pqc ? "Post-quantum signature" : authenticationName(facts.cert.signatureAlgorithm, facts.cert.keyAlgorithm, false) === "RSA" ? "RSA" : "Elliptic Curve Cryptography",
      broken_by: pqc ? null : "Shor's algorithm",
      security_level_classical: pqc ? "Post-quantum" : "Classical",
      security_level_quantum: pqc ? "Designed to resist Shor's algorithm" : "Not secure against a cryptographically relevant quantum computer",
      replacement: pqc ? "Already a post-quantum signature" : "ML-DSA (FIPS 204), SLH-DSA (FIPS 205), or FN-DSA (FIPS 206)",
      nist_standard: pqc ? "FIPS 204 / 205 / 206" : "FIPS 204 or FIPS 206",
    })
  }
  if (assessment.parsed.encryption) {
    const aes256 = assessment.parsed.encryption === "AES-256"
    rows.push({
      component: "Symmetric Encryption",
      algorithm: assessment.parsed.encryption,
      quantum_vulnerable: false,
      algorithm_type: "Symmetric Cipher",
      broken_by: null,
      security_level_classical: aes256 ? "256-bit" : "Classical symmetric",
      security_level_quantum: "Grover's algorithm reduces the margin; Shor's algorithm does not break AES",
      replacement: aes256 ? "AES-256 remains the symmetric choice" : "Prefer AES-256",
      nist_standard: "FIPS 197",
    })
  }
  return rows
}

function opensslRows(rows: Array<Record<string, unknown>>) {
  return rows
    .filter((row) => row.component !== "Symmetric Encryption")
    .map((row) => ({
      component: row.component === "Key Exchange" ? "Key Exchange Curve" : row.component === "Authentication/Signature" ? "Certificate Signature" : "Public Key",
      algorithm: row.algorithm,
      quantum_vulnerable: row.quantum_vulnerable,
      broken_by: row.broken_by,
      nist_replacement: row.replacement,
      details: row.quantum_vulnerable
        ? "Classical algorithm recorded by this desk."
        : "Post-quantum or hybrid algorithm recorded by this desk.",
      standard: row.nist_standard,
    }))
}

export function buildDeskAsset(facts: HandshakeFacts): DeskAsset {
  const assessment = assessHandshake(facts)
  const labels = certDisplay(facts, assessment.certIsPqc === true)
  const bits = groupBits(assessment.groupLabel)
  const tempBits = bits ? `, ${bits} bits` : ""
  const temp =
    assessment.groupLabel === "unknown"
      ? "unknown"
      : facts.groupSource === "openssl"
        ? `${assessment.groupLabel}${tempBits} (OpenSSL s_client)`
        : facts.groupSource === "runtime"
          ? `${assessment.groupLabel}${tempBits} (TLS runtime)`
          : bits
            ? `${assessment.groupLabel}, ${bits} bits`
            : assessment.groupLabel
  const components = vulnerableComponents(facts, assessment)
  const confirmed = components.filter((row) => row.quantum_vulnerable === true)
  const auth = authenticationName(facts.cert?.signatureAlgorithm ?? null, facts.cert?.keyAlgorithm ?? null, assessment.certIsPqc === true)
  const cbom: Record<string, unknown> = {
    _host: facts.host,
    _port: facts.port,
    probe_status: facts.probeStatus === "success" ? "success" : "failed",
    asset: { host: facts.host, port: facts.port, timestamp: facts.timestamp },
    tls_enabled: facts.probeStatus === "success" && assessment.tlsVersion !== "NO_TLS",
    os: null,
    tls_configuration: {
      version: assessment.tlsVersion,
      cipher_suite: facts.cipher,
      has_forward_secrecy: assessment.forwardSecrecy,
    },
    cryptographic_primitives: {
      key_exchange: assessment.groupLabel === "unknown" ? "unknown" : assessment.groupLabel,
      authentication: auth,
      encryption: assessment.parsed.encryption,
      mac: assessment.parsed.mac,
      mode: assessment.parsed.mode,
      curve: assessment.groupLabel,
      curve_bits: bits,
      pqc_hybrid: assessment.pqcHybrid,
    },
    key_exchange: {
      curve: assessment.groupLabel,
      server_temp_key: temp,
      pqc_hybrid: assessment.pqcHybrid,
      pqc_safe: assessment.kexIsPqc,
      details: kexDetails(assessment.groupLabel, assessment.kexIsPqc),
    },
    certificate_curve: {
      curve: facts.cert?.curve ?? null,
      display: facts.cert?.curve ?? facts.cert?.keyAlgorithm ?? null,
      public_key_algorithm: facts.cert?.keyAlgorithm ?? null,
      signature_algorithm: facts.cert?.signatureAlgorithm ?? null,
      key_size: facts.cert?.keySize ?? null,
      pqc_safe: assessment.certIsPqc,
      note: assessment.certIsPqc
        ? "Certificate signature is a post-quantum algorithm."
        : "Certificate signature is classical, or was not shown to be ML-DSA, SLH-DSA, or FN-DSA.",
    },
    curve_information: {
      curve: assessment.groupLabel,
      curve_bits: bits,
      curve_details: kexDetails(assessment.groupLabel, assessment.kexIsPqc),
      server_temp_key: temp,
      key_exchange_group: assessment.groupLabel,
      pqc_hybrid: assessment.pqcHybrid,
    },
    quantum_vulnerability: {
      pqc_ready: assessment.pqcReady,
      key_exchange_safe: assessment.kexIsPqc,
      certificate_safe: assessment.certIsPqc,
      vulnerable_components: components,
      total_vulnerable: confirmed.length,
    },
    certificate: {
      subject: facts.cert?.subject ?? null,
      subject_alternative_names: facts.cert?.san ?? [],
      issuer: facts.cert?.issuer ?? null,
      valid: facts.cert?.valid ?? null,
      not_after: facts.cert?.notAfter ?? null,
      days_remaining: facts.cert?.daysRemaining ?? null,
      key_algorithm: facts.cert?.keyAlgorithm ?? null,
      issues: facts.cert?.issues ?? [],
      has_issues: (facts.cert?.issues.length ?? 0) > 0,
    },
    pqc_migration: {
      priority: assessment.priority,
      priority_score: assessment.priorityScore,
      timeline: assessment.timeline,
      complexity: assessment.complexity,
      effort: assessment.effort,
    },
    recommendations: [
      {
        action: assessment.effort,
        priority: assessment.priority,
        steps: assessment.nextSteps,
        resources: RESOURCES,
      },
    ],
    detailed_certificate_analysis: {
      public_key_algorithm: facts.cert?.keyAlgorithm ?? null,
      signature_algorithm: facts.cert?.signatureAlgorithm ?? null,
      key_size_bits: facts.cert?.keySize ?? null,
      ec_curve: facts.cert?.curve ?? null,
    },
    openssl_pqc_assessment: {
      pqc_ready: assessment.pqcReady,
      vulnerabilities: opensslRows(components),
      vulnerability_count: confirmed.length,
      migration_priority: assessment.priority,
    },
  }

  return {
    key: `${facts.host}:${facts.port}`,
    host: facts.host,
    port: facts.port,
    rating: assessment.rating,
    reasons: assessment.reasons,
    nextSteps: assessment.nextSteps,
    priority: assessment.priority,
    priorityScore: assessment.priorityScore,
    timeline: assessment.timeline,
    complexity: assessment.complexity,
    effort: assessment.effort,
    protocolLabel: protocolLabel(assessment.tlsVersion),
    cipherLabel: facts.cipher ?? "—",
    groupLabel: assessment.groupLabel,
    groupSource: facts.groupSource,
    sourceNote: assessment.sourceNote,
    certLabel: labels.certLabel,
    signatureLabel: labels.signatureLabel,
    probeStatus: facts.probeStatus,
    tlsEnabled: facts.probeStatus === "success" && assessment.tlsVersion !== "NO_TLS",
    scoreLines: assessment.scoreLines,
    httpNote: facts.httpNote,
    cbom,
  }
}

function storedPriority(value: unknown): Priority | null {
  return value === "CRITICAL" || value === "HIGH" || value === "MEDIUM" || value === "LOW" || value === "INFO"
    ? value
    : null
}

function httpDesk(original: Record<string, unknown>, index: number): DeskAsset {
  const host = text(original._host) ?? text(obj(original.asset).host) ?? "unknown-host"
  const port = num(original._port) ?? num(obj(original.asset).port) ?? 80
  const migration = obj(original.pqc_migration)
  const priority = storedPriority(migration.priority) ?? "INFO"
  const http = obj(original.http_service)
  const note =
    text(obj(original.certificate).note) ??
    text(http.status_description) ??
    text(obj(original.quantum_vulnerability).note) ??
    "No TLS handshake was recorded for this asset."
  const cbom = { ...original }
  return {
    key: `${host}:${port}:${index}`,
    host,
    port,
    rating: "no-tls",
    reasons: [
      "There is no TLS handshake to rate. Unencrypted HTTP is not post-quantum safe.",
      note,
    ],
    nextSteps: ["Serve TLS on port 443, then look for a hybrid group such as X25519MLKEM768."],
    priority,
    priorityScore: num(migration.priority_score) ?? 0,
    timeline: text(migration.timeline) ?? "N/A",
    complexity: text(migration.complexity) ?? "LOW",
    effort: text(migration.effort) ?? "Enable TLS before judging post-quantum readiness.",
    protocolLabel: "No TLS",
    cipherLabel: "—",
    groupLabel: "—",
    groupSource: "import",
    sourceNote: "Imported HTTP asset. This desk did not probe it.",
    certLabel: "No TLS certificate",
    signatureLabel: "—",
    probeStatus: text(original.probe_status) ?? "redirect",
    tlsEnabled: false,
    scoreLines: ["HTTP assets are not given a TLS priority score by this desk."],
    httpNote: note,
    cbom,
  }
}

export function factsFromCbomAsset(asset: Record<string, unknown>): HandshakeFacts {
  const host = text(asset._host) ?? text(obj(asset.asset).host) ?? "unknown-host"
  const port = num(asset._port) ?? num(obj(asset.asset).port) ?? 443
  const tls = obj(asset.tls_configuration)
  const curve = obj(asset.curve_information)
  const kex = obj(asset.key_exchange)
  const prims = obj(asset.cryptographic_primitives)
  const group =
    text(curve.key_exchange_group) ?? text(kex.curve) ?? text(prims.curve)
  const certBlock = obj(asset.certificate)
  const detail = obj(asset.detailed_certificate_analysis)
  const certCurve = obj(asset.certificate_curve)
  const signature = text(detail.signature_algorithm) ?? text(certCurve.signature_algorithm)
  const keyAlgorithm = text(detail.public_key_algorithm) ?? text(certCurve.public_key_algorithm) ?? text(certBlock.key_algorithm)
  const status = text(asset.probe_status)
  const version = text(tls.version)
  return {
    host,
    port,
    timestamp: text(obj(asset.asset).timestamp) ?? EXAMPLE_AT,
    probeStatus: status === "failed" ? "failed" : "success",
    error: null,
    protocol: version,
    cipher: text(tls.cipher_suite),
    group: groupUnreadable(group) ? null : group,
    groupSource: "import",
    cert: {
      subject: text(certBlock.subject),
      issuer: text(certBlock.issuer),
      san: Array.isArray(certBlock.subject_alternative_names)
        ? certBlock.subject_alternative_names.filter((item): item is string => typeof item === "string")
        : [],
      valid: typeof certBlock.valid === "boolean" ? certBlock.valid : null,
      notAfter: text(certBlock.not_after),
      daysRemaining: num(certBlock.days_remaining),
      keyAlgorithm,
      keySize: num(detail.key_size_bits) ?? num(certCurve.key_size),
      signatureAlgorithm: signature,
      curve: text(detail.ec_curve) ?? text(certCurve.curve),
      issues: Array.isArray(certBlock.issues) ? certBlock.issues.filter((item): item is string => typeof item === "string") : [],
      declaredPqc: !signature && !keyAlgorithm && obj(asset.quantum_vulnerability).certificate_safe === true,
    },
    httpNote: null,
  }
}

function isHttpAsset(asset: Record<string, unknown>): boolean {
  if (asset.probe_status === "failed") return false
  if (asset.tls_enabled === false) return true
  const version = canonicalTlsVersion(text(obj(asset.tls_configuration).version))
  return version === "NO_TLS" && asset.tls_enabled !== true
}

export function importCbom(input: unknown): { assets: DeskAsset[]; warnings: string[] } {
  const warnings: string[] = []
  const root = Array.isArray(input) ? { assets: input } : obj(input)
  const list = Array.isArray(input) ? input : root.assets
  if (!Array.isArray(list)) throw new Error("CBOM is missing an assets array.")
  const assets: DeskAsset[] = []
  list.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      warnings.push(`Skipped asset ${index + 1}: not an object.`)
      return
    }
    const original = item as Record<string, unknown>
    if (isHttpAsset(original)) {
      assets.push(httpDesk(original, index))
      return
    }
    const facts = factsFromCbomAsset(original)
    const desk = buildDeskAsset(facts)
    desk.key = `${desk.host}:${desk.port}:${index}`
    desk.cbom = { ...original, ...desk.cbom }
    assets.push(desk)
  })
  return { assets, warnings }
}

function countsTowardTls(cbom: Record<string, unknown>): boolean {
  if (cbom.probe_status === "redirect") return false
  if (cbom.probe_status === "failed") return true
  if (cbom.tls_enabled === false) return false
  return true
}

function percent(part: number, whole: number): number {
  if (whole === 0) return 0
  return Math.round((100 * part) / whole)
}

export function exportCbom(assets: DeskAsset[], generatedAt = new Date().toISOString()) {
  const scored = assets.filter((asset) => countsTowardTls(asset.cbom))
  let tls13 = 0
  let validCerts = 0
  let kexReady = 0
  let sigReady = 0
  let bothReady = 0
  for (const asset of scored) {
    const tls = obj(asset.cbom.tls_configuration)
    const cert = obj(asset.cbom.certificate)
    const qv = obj(asset.cbom.quantum_vulnerability)
    if (canonicalTlsVersion(text(tls.version)) === "TLS13") tls13 += 1
    if (cert.valid === true) validCerts += 1
    if (qv.key_exchange_safe === true) kexReady += 1
    if (qv.certificate_safe === true) sigReady += 1
    if (qv.key_exchange_safe === true && qv.certificate_safe === true) bothReady += 1
  }
  const whole = scored.length
  const tlsScore = percent(tls13, whole)
  const certScore = percent(validCerts, whole)
  const pqcScore = percent(kexReady, whole)
  const health = Math.round((tlsScore * 35 + certScore * 30 + pqcScore * 35) / 100)
  const distribution = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }
  for (const asset of assets) {
    if (asset.priority === "INFO") continue
    distribution[asset.priority] += 1
  }
  return {
    cbom_version: "1.0" as const,
    generated_at: generatedAt,
    standard: "NIST PQC (FIPS 203, 204, 205, 206)",
    total_assets: assets.length,
    scoring: {
      health_score: health,
      scan_model: "web" as const,
      grade: gradeFor(health),
      components: {
        tls: { score: tlsScore, weight: 35, nist_ref: "SP 800-52 Rev.2" },
        cert: { score: certScore, weight: 30, nist_ref: "SP 800-52 Rev.2" },
        pqc: { score: pqcScore, weight: 35, nist_ref: "IR 8547 / FIPS 203" },
        ssh: { score: null, weight: null, nist_ref: "SP 800-131A" },
      },
      pqc_detail: {
        kex_pct: percent(kexReady, whole),
        sig_pct: percent(sigReady, whole),
        inv_pct: percent(bothReady, whole),
      },
      penalty: {
        high: distribution.CRITICAL,
        moderate: distribution.HIGH,
        low: distribution.MEDIUM,
        total: distribution.CRITICAL + distribution.HIGH + distribution.MEDIUM,
      },
    },
    migration_timeline: {
      nist_reference: "NIST IR 8547",
      nist_deprecation_year: 2030,
      nist_disallowment_year: 2035,
      scoring_model: "Priority score derived from quantum risk: KEX not hybrid (+70) + Sig not PQC (+30)",
      tls_override_note:
        "TLS 1.0/1.1 always CRITICAL (classically broken — NIST SP 800-52 Rev.2). TLS 1.2 always CRITICAL (blocks PQC hybrid KEX)",
      tiers: TIERS.map((tier) => ({ ...tier })),
      distribution,
    },
    assets: assets.map((asset) => asset.cbom),
  }
}

export function ratingLabel(rating: DeskAsset["rating"]): string {
  if (rating === "pq-safe") return "PQ-safe"
  if (rating === "no-tls") return "No TLS"
  return rating
}
