/**
 * IANA / OpenSSL hybrid names this desk recognizes.
 * X25519Kyber768 is a pre-standard draft spelling. It is not rewritten to X25519MLKEM768.
 * Keyword matches follow the published hybrid/PQC set (mlkem, kyber, ntru, saber, frodo).
 */
const PQC_GROUP_KEYWORDS = ["mlkem", "kyber", "ntru", "saber", "frodo"] as const

export function readGroupName(info: unknown): string | null {
  if (!info || typeof info !== "object") return null
  if (!("name" in info)) return null
  const name = (info as { name?: unknown }).name
  if (typeof name !== "string") return null
  const trimmed = name.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function groupUnreadable(group: string | null | undefined): boolean {
  if (group == null) return true
  const trimmed = group.trim()
  return trimmed.length === 0 || trimmed.toLowerCase() === "unknown"
}

export function isPqcGroup(group: string | null | undefined): boolean {
  if (groupUnreadable(group)) return false
  const compact = group!.toLowerCase().replace(/[\s_-]/g, "")
  return PQC_GROUP_KEYWORDS.some((keyword) => compact.includes(keyword))
}

export function isPureMlkem(group: string | null | undefined): boolean {
  if (groupUnreadable(group)) return false
  return /^mlkem(512|768|1024)$/i.test(group!.replace(/[\s_-]/g, ""))
}

export function isPqcSignature(signature: string | null | undefined, keyAlgorithm: string | null | undefined): boolean {
  const blob = `${signature ?? ""} ${keyAlgorithm ?? ""}`.toLowerCase()
  if (!blob.trim()) return false
  return /ml-?dsa|mldsa|dilithium|slh-?dsa|slhdsa|sphincs|fn-?dsa|fndsa|falcon/.test(blob)
}

export type ParsedCipher = {
  encryption: string | null
  mac: string | null
  mode: string | null
  legacy: boolean
}

export function parseCipher(cipher: string | null | undefined): ParsedCipher {
  if (!cipher) return { encryption: null, mac: null, mode: null, legacy: false }
  const upper = cipher.toUpperCase()
  const legacy = /CBC|RC4|3DES|_DES_|_NULL_|EXPORT|_MD5|TLS_RSA_WITH_/.test(upper)
  let encryption: string | null = null
  if (upper.includes("AES_256") || upper.includes("AES-256") || upper.includes("AES256")) encryption = "AES-256"
  else if (upper.includes("AES_128") || upper.includes("AES-128") || upper.includes("AES128")) encryption = "AES-128"
  else if (upper.includes("CHACHA20")) encryption = "CHACHA20"
  else if (upper.includes("3DES")) encryption = "3DES"
  let mode: string | null = null
  if (upper.includes("GCM")) mode = "GCM"
  else if (upper.includes("CCM")) mode = "CCM"
  else if (upper.includes("POLY1305")) mode = "POLY1305"
  else if (upper.includes("CBC")) mode = "CBC"
  let mac: string | null = null
  if (upper.includes("SHA384") || upper.includes("SHA-384")) mac = "SHA-384"
  else if (upper.includes("SHA256") || upper.includes("SHA-256")) mac = "SHA-256"
  else if (upper.includes("SHA1") || upper.includes("SHA-1")) mac = "SHA-1"
  return { encryption, mac, mode, legacy }
}

/** Map Node/OpenSSL/CBOM version strings onto the short tokens used in crypto-bom.json. */
export function canonicalTlsVersion(input: string | null | undefined): string {
  if (!input) return "NO_TLS"
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "")
  if (compact.includes("TLSV13") || compact === "TLS13") return "TLS13"
  if (compact.includes("TLSV12") || compact === "TLS12") return "TLS12"
  if (compact.includes("TLSV11") || compact === "TLS11") return "TLS11"
  if (compact === "TLSV1" || compact === "TLS1" || compact === "TLSV10" || compact === "TLS10") return "TLS10"
  if (compact.includes("SSL")) return "SSL"
  if (compact === "NOTLS" || compact === "FAILED") return "NO_TLS"
  return "NO_TLS"
}

export function tlsBelow13(version: string): boolean {
  return version === "TLS12" || version === "TLS11" || version === "TLS10" || version === "SSL"
}

export function protocolLabel(version: string): string {
  switch (version) {
    case "TLS13":
      return "TLS 1.3"
    case "TLS12":
      return "TLS 1.2"
    case "TLS11":
      return "TLS 1.1"
    case "TLS10":
      return "TLS 1.0"
    case "SSL":
      return "SSL"
    case "NO_TLS":
      return "No TLS"
    default:
      return version
  }
}

const CURVE_BITS: Record<string, number> = {
  x25519: 253,
  x448: 448,
  secp256r1: 256,
  prime256v1: 256,
  p256: 256,
  secp384r1: 384,
  p384: 384,
  secp521r1: 521,
  p521: 521,
}

export function groupBits(group: string | null | undefined): number | null {
  if (groupUnreadable(group) || isPqcGroup(group)) return null
  const compact = group!.toLowerCase().replace(/[\s_-]/g, "")
  return CURVE_BITS[compact] ?? null
}

export function authenticationName(signature: string | null, keyAlgorithm: string | null, pqc: boolean): string | null {
  const blob = `${signature ?? ""} ${keyAlgorithm ?? ""}`
  if (!blob.trim()) return null
  if (pqc) {
    if (/slh|sphincs/i.test(blob)) return "SLH-DSA"
    if (/fn-?dsa|falcon/i.test(blob)) return "FN-DSA"
    return "ML-DSA"
  }
  const lower = blob.toLowerCase()
  if (lower.includes("rsa")) return "RSA"
  if (lower.includes("ed25519")) return "Ed25519"
  if (lower.includes("ed448")) return "Ed448"
  if (lower.includes("ec") || lower.includes("ecdsa") || lower.includes("dsa")) return "ECDSA"
  return keyAlgorithm
}

export function hasForwardSecrecy(version: string, cipher: string | null): boolean | null {
  if (version === "TLS13") return true
  if (!cipher) return version === "NO_TLS" ? null : false
  const upper = cipher.toUpperCase()
  if (upper.includes("ECDHE") || upper.includes("DHE") || upper.includes("TLS_AES") || upper.includes("CHACHA20")) {
    return true
  }
  return false
}

export function opensslSupportsGroups(versionText: string): boolean {
  const match = /OpenSSL\s+(\d+)\.(\d+)\.(\d+)/.exec(versionText)
  if (!match) return false
  const major = Number(match[1])
  const minor = Number(match[2])
  return major > 3 || (major === 3 && minor >= 5)
}

/** Read only the published OpenSSL 3.5 line. Never infer a group from a cipher line. */
export function parseNegotiatedGroup(output: string): string | null {
  const match = /Negotiated TLS1\.3 group:\s*([A-Za-z0-9_]+)/.exec(output)
  return match?.[1] ?? null
}
