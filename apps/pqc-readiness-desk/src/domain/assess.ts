import {
  authenticationName,
  canonicalTlsVersion,
  groupUnreadable,
  hasForwardSecrecy,
  isPqcGroup,
  isPqcSignature,
  isPureMlkem,
  parseCipher,
  protocolLabel,
  tlsBelow13,
} from "./groups.ts"
import type { GroupSource, HandshakeFacts, Priority, UiRating } from "./types.ts"

export type Assessment = {
  rating: UiRating
  reasons: string[]
  nextSteps: string[]
  priority: Priority
  priorityScore: number
  timeline: string
  complexity: string
  effort: string
  tlsVersion: string
  groupLabel: string
  kexIsPqc: boolean | null
  certIsPqc: boolean | null
  pqcReady: boolean | null
  pqcHybrid: boolean | null
  tlsOverride: boolean
  legacyCipher: boolean
  parsed: ReturnType<typeof parseCipher>
  forwardSecrecy: boolean | null
  scoreLines: string[]
  sourceNote: string
}

const TIMELINE: Record<Priority, string> = {
  CRITICAL: "2026-2027",
  HIGH: "2026-2028",
  MEDIUM: "2028-2030",
  LOW: "2030-2032",
  INFO: "N/A",
}

export function priorityForScore(score: number): Priority {
  if (score >= 80) return "CRITICAL"
  if (score >= 60) return "HIGH"
  if (score >= 20) return "MEDIUM"
  return "LOW"
}

function sourceNote(source: GroupSource, groupLabel: string): string {
  switch (source) {
    case "example":
      return "Synthetic example. Not a live scan."
    case "runtime":
      return `Group ${groupLabel} was reported by the TLS runtime.`
    case "openssl":
      return `Group ${groupLabel} was reported by OpenSSL s_client (“Negotiated TLS1.3 group”). The Bun runtime did not report a name.`
    case "import":
      return "Imported from a CBOM file and rated again from the recorded protocol, group name, and signature."
    default:
      return "No negotiated group name was reported. This desk does not guess one from the cipher suite."
  }
}

export function assessHandshake(facts: HandshakeFacts): Assessment {
  const tlsVersion = canonicalTlsVersion(facts.protocol)
  const parsed = parseCipher(facts.cipher)
  const unreadable = groupUnreadable(facts.group)
  const groupLabel = unreadable ? "unknown" : facts.group!.trim()
  const certIsPqc = facts.cert
    ? isPqcSignature(facts.cert.signatureAlgorithm, facts.cert.keyAlgorithm) || facts.cert.declaredPqc
    : false
  const below = tlsBelow13(tlsVersion)
  const failed = facts.probeStatus === "failed"

  const reasons: string[] = []
  const nextSteps: string[] = []
  let rating: UiRating
  let kexIsPqc: boolean | null
  let pqcHybrid: boolean | null
  let pqcReady: boolean | null
  let tlsOverride = false

  if (failed) {
    rating = "quantum-vulnerable"
    kexIsPqc = false
    pqcHybrid = false
    pqcReady = false
    tlsOverride = false
    reasons.push("The TLS handshake did not complete, so no protocol version or hybrid group was observed.")
    if (facts.error) reasons.push(facts.error)
    nextSteps.push("Confirm this hostname serves TLS on port 443, then probe it again.")
  } else if (tlsVersion === "NO_TLS") {
    rating = "quantum-vulnerable"
    kexIsPqc = false
    pqcHybrid = false
    pqcReady = false
    tlsOverride = false
    reasons.push("No TLS version was recorded, so this endpoint is not hybrid-ready.")
    nextSteps.push("Serve TLS 1.3, then enable a hybrid group such as X25519MLKEM768.")
  } else if (below || tlsVersion === "SSL") {
    rating = "quantum-vulnerable"
    kexIsPqc = false
    pqcHybrid = false
    pqcReady = false
    tlsOverride = true
    reasons.push(
      `${protocolLabel(tlsVersion)} cannot negotiate a hybrid group such as X25519MLKEM768. TLS 1.2 and below are rated quantum-vulnerable.`,
    )
    if (!unreadable && tlsVersion !== "NO_TLS") {
      reasons.push(`The recorded group name is ${groupLabel}. It is not treated as a negotiated hybrid on this protocol.`)
    }
    nextSteps.push("Upgrade the endpoint to TLS 1.3 before enabling a hybrid group.")
  } else if (parsed.legacy) {
    rating = "quantum-vulnerable"
    kexIsPqc = isPqcGroup(groupLabel)
    pqcHybrid = kexIsPqc
    pqcReady = kexIsPqc
    reasons.push(`Cipher suite ${facts.cipher} is a legacy suite.`)
    if (unreadable) {
      reasons.push("The negotiated group was not reported. This desk does not infer it from the cipher suite.")
      kexIsPqc = null
      pqcHybrid = null
      pqcReady = null
    }
    nextSteps.push("Replace the legacy cipher with a TLS 1.3 AEAD suite.")
  } else if (unreadable) {
    rating = "unknown"
    kexIsPqc = null
    pqcHybrid = null
    pqcReady = null
    reasons.push(
      "The handshake completed, but the negotiated group name was not reported. This desk does not guess the group from the cipher suite.",
    )
    reasons.push(
      "Priority still adds 70 because the key exchange is not a confirmed hybrid or ML-KEM group. The rating stays unknown.",
    )
    nextSteps.push(
      "Read the group on a runtime that returns it (Node.js 24.19+ reports TLSGroup.name). Optional OpenSSL 3.5+ s_client enrichment can fill the same name from “Negotiated TLS1.3 group”.",
    )
  } else if (isPqcGroup(groupLabel) && certIsPqc) {
    rating = "pq-safe"
    kexIsPqc = true
    pqcHybrid = true
    pqcReady = true
    const kind = isPureMlkem(groupLabel) ? "pure ML-KEM" : "hybrid"
    reasons.push(
      `Key exchange ${groupLabel} is ${kind}, and the certificate signature ${facts.cert?.signatureAlgorithm ?? "PQC"} is post-quantum.`,
    )
    nextSteps.push("Keep TLS 1.3, this group, and the post-quantum certificate. Re-check after library or CA changes.")
  } else if (isPqcGroup(groupLabel)) {
    rating = "hybrid-ready"
    kexIsPqc = true
    pqcHybrid = true
    pqcReady = true
    const kind = isPureMlkem(groupLabel) ? "a pure ML-KEM group" : "a hybrid group"
    reasons.push(`Key exchange ${groupLabel} is ${kind}. The certificate is still classical (${facts.cert?.signatureAlgorithm ?? facts.cert?.keyAlgorithm ?? "unknown signature"}).`)
    reasons.push("This desk does not call that PQ-safe. AC-Scanner’s pqc_ready flag is key-exchange based, so the exported pqc_ready value is true.")
    nextSteps.push("Keep the hybrid or ML-KEM key exchange.")
    nextSteps.push("Migrate the certificate to ML-DSA, SLH-DSA, or FN-DSA when a certificate authority can issue one.")
  } else {
    rating = "quantum-vulnerable"
    kexIsPqc = false
    pqcHybrid = false
    pqcReady = false
    reasons.push(`${groupLabel} is a classical key-exchange group.`)
    nextSteps.push("Enable the hybrid group X25519MLKEM768 (IANA 4588, RFC 10024). SecP256r1MLKEM768 and SecP384r1MLKEM1024 are the other registered hybrids this desk recognizes.")
  }

  if (facts.probeStatus === "success" && facts.cipher && rating !== "unknown") {
    reasons.unshift(`Handshake used ${protocolLabel(tlsVersion)} and ${facts.cipher}.`)
  } else if (facts.probeStatus === "success" && facts.cipher && rating === "unknown") {
    reasons.unshift(`Handshake used ${protocolLabel(tlsVersion)} and ${facts.cipher}. The cipher does not identify the group.`)
  }

  if (facts.cert && !certIsPqc && rating !== "quantum-vulnerable" && facts.probeStatus === "success" && !failed) {
    if (!nextSteps.some((step) => step.includes("ML-DSA"))) {
      nextSteps.push("Migrate the certificate to ML-DSA, SLH-DSA, or FN-DSA when a certificate authority can issue one.")
    }
  }
  if (facts.cert && certIsPqc === false && rating === "quantum-vulnerable" && !failed) {
    nextSteps.push("Plan a post-quantum certificate (ML-DSA, SLH-DSA, or FN-DSA) after the key exchange is hybrid.")
  }
  if (facts.cert?.valid === false) {
    reasons.push("The certificate was inspected and is not currently valid. It was not trusted.")
  }
  if (!facts.cert && facts.probeStatus === "success" && !failed) {
    reasons.push("No peer certificate was reported, so the signature is not treated as post-quantum.")
  }

  const kexPenalty = kexIsPqc === true ? 0 : 70
  const sigPenalty = certIsPqc === true ? 0 : 30
  let priorityScore = kexPenalty + sigPenalty
  let priority = priorityForScore(priorityScore)
  if (tlsOverride) {
    priority = "CRITICAL"
    priorityScore = Math.max(priorityScore, 80)
  }

  const scoreLines = [
    kexIsPqc === true
      ? "+0 key exchange is a known hybrid or ML-KEM group"
      : kexIsPqc === null
        ? "+70 key exchange is not a confirmed hybrid or ML-KEM group"
        : "+70 key exchange is not a hybrid or ML-KEM group",
    certIsPqc ? "+0 certificate signature is post-quantum" : "+30 certificate signature is not post-quantum",
    tlsOverride ? "TLS 1.2-or-below override: priority is CRITICAL" : `Score ${priorityScore} → ${priority}`,
  ]

  const timeline = TIMELINE[priority]
  let complexity = "MEDIUM"
  let effort = "Enable a hybrid group such as X25519MLKEM768 and plan a post-quantum certificate."
  if (failed) {
    complexity = "HIGH"
    effort = "The handshake did not finish. Confirm TLS is served on port 443, then probe again."
  } else if (rating === "unknown") {
    complexity = priority === "CRITICAL" ? "HIGH" : "MEDIUM"
    effort = "Report the negotiated group, then enable X25519MLKEM768 if it is still classical."
  } else if (priority === "LOW") {
    complexity = "LOW"
    effort = "Keep the post-quantum key exchange and certificate. Re-check after upgrades."
  } else if (priority === "CRITICAL" || tlsOverride) {
    complexity = "HIGH"
    effort = below
      ? "Move this endpoint to TLS 1.3, then enable a hybrid group such as X25519MLKEM768."
      : "Enable a hybrid group such as X25519MLKEM768 and migrate the certificate to ML-DSA when a CA can issue it."
  } else if (rating === "hybrid-ready") {
    complexity = "MEDIUM"
    effort = "Keep the hybrid or ML-KEM key exchange. Migrate the certificate to ML-DSA, SLH-DSA, or FN-DSA when a CA can issue it."
  }

  return {
    rating,
    reasons,
    nextSteps,
    priority,
    priorityScore,
    timeline,
    complexity,
    effort,
    tlsVersion: failed ? "NO_TLS" : tlsVersion,
    groupLabel,
    kexIsPqc,
    certIsPqc: facts.probeStatus === "failed" ? false : certIsPqc,
    pqcReady,
    pqcHybrid,
    tlsOverride,
    legacyCipher: parsed.legacy,
    parsed,
    forwardSecrecy: hasForwardSecrecy(failed ? "NO_TLS" : tlsVersion, facts.cipher),
    scoreLines,
    sourceNote: sourceNote(facts.groupSource, groupLabel),
  }
}

export function certDisplay(facts: HandshakeFacts, pqc: boolean): { certLabel: string; signatureLabel: string } {
  const cert = facts.cert
  if (!cert) return { certLabel: "No certificate", signatureLabel: "not reported" }
  const auth = authenticationName(cert.signatureAlgorithm, cert.keyAlgorithm)
  const size = cert.keySize ? ` ${cert.keySize}` : ""
  const curve = cert.curve && !pqc ? ` ${cert.curve}` : ""
  return {
    certLabel: `${auth ?? cert.keyAlgorithm ?? "Certificate"}${size}${curve}`.trim(),
    signatureLabel: cert.signatureAlgorithm ?? "not reported",
  }
}
