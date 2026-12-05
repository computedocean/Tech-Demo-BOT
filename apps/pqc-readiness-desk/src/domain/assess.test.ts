import { describe, expect, test } from "bun:test"
import { assessHandshake } from "./assess.ts"
import { buildDeskAsset } from "./cbom.ts"
import { authenticationName, readGroupName } from "./groups.ts"
import { EXAMPLE_AT, type CertFacts, type HandshakeFacts } from "./types.ts"

function certificate(partial: Partial<CertFacts> = {}): CertFacts {
  return {
    subject: "CN=unit.example.test",
    issuer: "CN=Example CA",
    san: ["DNS:unit.example.test"],
    valid: true,
    notAfter: "2027-12-01T00:00:00.000Z",
    daysRemaining: 300,
    keyAlgorithm: "id-ecPublicKey",
    keySize: 256,
    signatureAlgorithm: "ecdsa-with-SHA256",
    curve: "prime256v1",
    issues: [],
    declaredPqc: false,
    ...partial,
  }
}

function facts(partial: Partial<HandshakeFacts> = {}): HandshakeFacts {
  return {
    host: "unit.example.test",
    port: 443,
    timestamp: EXAMPLE_AT,
    probeStatus: "success",
    error: null,
    protocol: "TLSv1.3",
    cipher: "TLS_AES_128_GCM_SHA256",
    group: "X25519",
    groupSource: "runtime",
    cert: certificate(),
    httpNote: null,
    ...partial,
  }
}

describe("negotiated group", () => {
  test("uses a reported name and nothing else", () => {
    expect(readGroupName(null)).toBeNull()
    expect(readGroupName({})).toBeNull()
    expect(readGroupName({ type: "TLSGroup" })).toBeNull()
    expect(readGroupName({ type: "ECDH", size: 253 })).toBeNull()
    expect(readGroupName({ type: "TLSGroup", name: "X25519MLKEM768" })).toBe("X25519MLKEM768")
    expect(readGroupName({ type: "ECDH", name: "X25519" })).toBe("X25519")
  })

  test("does not guess a group from a TLS 1.3 cipher", () => {
    const rated = assessHandshake(facts({ group: null, groupSource: "none" }))
    expect(rated.rating).toBe("unknown")
    expect(rated.groupLabel).toBe("unknown")
    expect(rated.pqcReady).not.toBe(true)
    expect(rated.pqcHybrid).not.toBe(true)
    expect(rated.reasons.join(" ")).toContain("does not guess")
    expect(rated.priorityScore).toBe(100)
  })
})

describe("ratings", () => {
  test("classical key exchange is quantum-vulnerable", () => {
    const rated = assessHandshake(facts({ group: "X25519" }))
    expect(rated.rating).toBe("quantum-vulnerable")
    expect(rated.priority).toBe("CRITICAL")
    expect(rated.priorityScore).toBe(100)
    expect(rated.pqcReady).toBe(false)
    expect(rated.pqcHybrid).toBe(false)
  })

  test("hybrid key exchange with a classical certificate is hybrid-ready", () => {
    for (const group of ["X25519MLKEM768", "SecP256r1MLKEM768", "SecP384r1MLKEM1024", "MLKEM768"]) {
      const rated = assessHandshake(facts({ group, cipher: "TLS_AES_256_GCM_SHA384" }))
      expect(rated.rating).toBe("hybrid-ready")
      expect(rated.priority).toBe("MEDIUM")
      expect(rated.priorityScore).toBe(30)
      expect(rated.pqcReady).toBe(true)
      expect(rated.certIsPqc).toBe(false)
      expect(rated.groupLabel).toBe(group)
    }
  })

  test("keeps the draft Kyber spelling instead of rewriting it", () => {
    const rated = assessHandshake(facts({ group: "X25519Kyber768" }))
    expect(rated.rating).toBe("hybrid-ready")
    expect(rated.groupLabel).toBe("X25519Kyber768")
  })

  test("hybrid key exchange plus a PQC certificate is PQ-safe", () => {
    for (const signature of ["ML-DSA-65", "SLH-DSA-SHAKE-128s", "FN-DSA-512"]) {
      const rated = assessHandshake(
        facts({
          group: "X25519MLKEM768",
          cipher: "TLS_AES_256_GCM_SHA384",
          cert: certificate({ keyAlgorithm: signature, signatureAlgorithm: signature, curve: null, keySize: null }),
        }),
      )
      expect(rated.rating).toBe("pq-safe")
      expect(rated.priority).toBe("LOW")
      expect(rated.priorityScore).toBe(0)
      expect(rated.certIsPqc).toBe(true)
      expect(rated.pqcReady).toBe(true)
    }
  })

  test("TLS 1.2 is quantum-vulnerable and CRITICAL even if a hybrid name is present", () => {
    const rated = assessHandshake(
      facts({ protocol: "TLSv1.2", cipher: "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256", group: "X25519MLKEM768" }),
    )
    expect(rated.rating).toBe("quantum-vulnerable")
    expect(rated.priority).toBe("CRITICAL")
    expect(rated.tlsOverride).toBe(true)
    expect(rated.pqcReady).toBe(false)
    expect(rated.groupLabel).toBe("X25519MLKEM768")
  })

  test("an EC leaf keeps its key type when the issuer signature is RSA", () => {
    expect(authenticationName("sha256WithRSAEncryption", "id-ecPublicKey")).toBe("ECDSA")
    const desk = buildDeskAsset(
      facts({
        cert: certificate({ keyAlgorithm: "id-ecPublicKey", signatureAlgorithm: "sha256WithRSAEncryption" }),
      }),
    )
    expect(desk.certLabel.startsWith("ECDSA")).toBe(true)
    expect((desk.cbom.cryptographic_primitives as { authentication: string }).authentication).toBe("ECDSA")
  })

  test("a failed handshake is not described as a TLS 1.2 override", () => {
    const rated = assessHandshake(
      facts({ probeStatus: "failed", protocol: null, cipher: null, group: null, cert: null, error: "connect ECONNREFUSED" }),
    )
    expect(rated.rating).toBe("quantum-vulnerable")
    expect(rated.tlsOverride).toBe(false)
    expect(rated.priority).toBe("CRITICAL")
    expect(rated.scoreLines.join(" ")).not.toContain("TLS 1.2-or-below override")
    expect(rated.effort.toLowerCase()).not.toContain("hybrid group")
    expect(rated.effort).toContain("port 443")
  })

  test("a legacy cipher is quantum-vulnerable", () => {
    const rated = assessHandshake(
      facts({ cipher: "TLS_ECDHE_RSA_WITH_AES_128_CBC_SHA", group: "X25519" }),
    )
    expect(rated.rating).toBe("quantum-vulnerable")
    expect(rated.legacyCipher).toBe(true)
  })
})
