import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { buildDeskAsset, exportCbom, gradeFor, importCbom } from "./cbom.ts"
import { exampleAssets } from "./example.ts"
import { opensslSupportsGroups, parseNegotiatedGroup } from "./groups.ts"
import { EXAMPLE_AT, GRADE_BAD, GRADE_GOOD, GRADE_MID, type HandshakeFacts } from "./types.ts"

function asset(host: string, partial: Partial<HandshakeFacts>): HandshakeFacts {
  const base = exampleAssets().find((item) => item.host === "pq-safe.example.test")
  if (!base) throw new Error("missing example")
  return {
    host,
    port: 443,
    timestamp: EXAMPLE_AT,
    probeStatus: "success",
    error: null,
    protocol: "TLSv1.3",
    cipher: "TLS_AES_256_GCM_SHA384",
    group: "X25519MLKEM768",
    groupSource: "example",
    cert: {
      subject: `CN=${host}`,
      issuer: "CN=Example CA",
      san: [`DNS:${host}`],
      valid: true,
      notAfter: "2027-12-01T00:00:00.000Z",
      daysRemaining: 300,
      keyAlgorithm: "ML-DSA-65",
      keySize: null,
      signatureAlgorithm: "ML-DSA-65",
      curve: null,
      issues: [],
      declaredPqc: false,
    },
    httpNote: null,
    ...partial,
  }
}

describe("grades", () => {
  test("uses the published grade strings", () => {
    expect(gradeFor(80)).toBe(GRADE_GOOD)
    expect(gradeFor(100)).toBe(GRADE_GOOD)
    expect(gradeFor(50)).toBe(GRADE_MID)
    expect(gradeFor(79)).toBe(GRADE_MID)
    expect(gradeFor(49)).toBe(GRADE_BAD)
  })

  test("a fully post-quantum asset grades Good posture", () => {
    const doc = exportCbom([buildDeskAsset(asset("safe.example.test", {}))], EXAMPLE_AT)
    expect(doc.scoring.grade).toBe("Good posture")
    expect(doc.scoring.health_score).toBe(100)
  })

  test("TLS 1.2 alone grades Critical issues found", () => {
    const doc = exportCbom(
      [
        buildDeskAsset(
          asset("old.example.test", {
            protocol: "TLSv1.2",
            cipher: "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
            group: "X25519",
            cert: {
              subject: "CN=old.example.test",
              issuer: "CN=Example CA",
              san: [],
              valid: true,
              notAfter: "2027-01-01T00:00:00.000Z",
              daysRemaining: 10,
              keyAlgorithm: "rsaEncryption",
              keySize: 2048,
              signatureAlgorithm: "sha256WithRSAEncryption",
              curve: null,
              issues: [],
              declaredPqc: false,
            },
          }),
        ),
      ],
      EXAMPLE_AT,
    )
    expect(doc.scoring.grade).toBe("Critical issues found")
  })
})

describe("example crypto-bom", () => {
  test("exports the v1.0 shape and round-trips ratings", () => {
    const desk = exampleAssets()
    const doc = exportCbom(desk, EXAMPLE_AT)
    expect(doc.cbom_version).toBe("1.0")
    expect(doc.scoring.scan_model).toBe("web")
    expect(doc.scoring.grade).toBe("Needs improvement")
    expect(doc.scoring.health_score).toBe(72)
    expect(doc.total_assets).toBe(5)
    expect(doc.standard).toBe("NIST PQC (FIPS 203, 204, 205, 206)")
    expect(doc.migration_timeline.nist_reference).toBe("NIST IR 8547")
    expect(doc.assets).toHaveLength(5)

    const hybrid = doc.assets.find((item) => item._host === "hybrid.example.test")
    const qv = hybrid?.quantum_vulnerability as {
      pqc_ready: boolean
      certificate_safe: boolean
      key_exchange_safe: boolean
    }
    const migration = hybrid?.pqc_migration as { priority: string; priority_score: number }
    expect(qv.pqc_ready).toBe(true)
    expect(qv.key_exchange_safe).toBe(true)
    expect(qv.certificate_safe).toBe(false)
    expect(migration.priority).toBe("MEDIUM")
    expect(migration.priority_score).toBe(30)
    expect((hybrid?.curve_information as { key_exchange_group: string }).key_exchange_group).toBe("X25519MLKEM768")

    const unread = doc.assets.find((item) => item._host === "unread.example.test")
    const unreadQv = unread?.quantum_vulnerability as { pqc_ready: boolean | null }
    const unreadKex = unread?.key_exchange as { pqc_hybrid: boolean | null; curve: string }
    expect(unreadQv.pqc_ready).toBeNull()
    expect(unreadKex.pqc_hybrid).toBeNull()
    expect(unreadKex.curve).toBe("unknown")
    expect((unread?.curve_information as { key_exchange_group: string }).key_exchange_group).toBe("unknown")
    expect((unread?.pqc_migration as { priority: string }).priority).toBe("CRITICAL")

    const legacy = doc.assets.find((item) => item._host === "legacy.example.test")
    expect((legacy?.pqc_migration as { priority: string }).priority).toBe("CRITICAL")
    expect((legacy?.tls_configuration as { version: string }).version).toBe("TLS12")

    const pq = doc.assets.find((item) => item._host === "pq-safe.example.test")
    expect((pq?.pqc_migration as { priority: string; priority_score: number }).priority).toBe("LOW")
    expect((pq?.pqc_migration as { priority_score: number }).priority_score).toBe(0)
    expect((pq?.quantum_vulnerability as { certificate_safe: boolean }).certificate_safe).toBe(true)

    const imported = importCbom(doc)
    expect(imported.assets.map((item) => item.rating)).toEqual(desk.map((item) => item.rating))
    expect(imported.assets.map((item) => item.priority)).toEqual(desk.map((item) => item.priority))
    expect(imported.assets.map((item) => item.groupLabel)).toEqual(desk.map((item) => item.groupLabel))
  })
})

describe("import", () => {
  test("tolerates extra fields, missing fields, and an HTTP-only asset", () => {
    const partial = JSON.parse(readFileSync(new URL("../../fixtures/partial-cbom.json", import.meta.url), "utf8")) as {
      assets: Array<Record<string, unknown>>
    }
    const imported = importCbom({ ...partial, unused_top_level: true })
    expect(imported.warnings).toEqual([])
    expect(imported.assets[0]?.rating).toBe("no-tls")
    expect(imported.assets[0]?.priority).toBe("INFO")
    expect(imported.assets[0]?.host).toBe("plain.example.test")
    expect(imported.assets[0]?.cbom.extra_asset_field).toBe("kept")
    expect(imported.assets[1]?.rating).toBe("hybrid-ready")
    expect(imported.assets[1]?.groupLabel).toBe("SecP384r1MLKEM1024")
    expect(imported.assets[1]?.priority).toBe("MEDIUM")
    expect(imported.assets[1]?.cbom.bonus_field).toBe(true)
  })

  test("does not treat a cipher as a group when the CBOM omits the group", () => {
    const imported = importCbom({
      assets: [
        {
          _host: "guess.example.test",
          _port: 443,
          tls_enabled: true,
          probe_status: "success",
          tls_configuration: { version: "TLS13", cipher_suite: "TLS_AES_128_GCM_SHA256", has_forward_secrecy: true },
          curve_information: { key_exchange_group: null },
          key_exchange: { curve: null, pqc_hybrid: true, pqc_safe: true },
          quantum_vulnerability: { pqc_ready: true, key_exchange_safe: true, certificate_safe: false },
          pqc_migration: { priority: "LOW", priority_score: 0 },
          certificate: { valid: true, key_algorithm: "id-ecPublicKey" },
          detailed_certificate_analysis: { signature_algorithm: "ecdsa-with-SHA256", public_key_algorithm: "id-ecPublicKey" },
        },
      ],
    })
    expect(imported.assets[0]?.rating).toBe("unknown")
    expect(imported.assets[0]?.groupLabel).toBe("unknown")
    expect(imported.assets[0]?.priority).not.toBe("LOW")
  })
})

describe("openssl text", () => {
  test("requires OpenSSL 3.5 or newer and only the negotiated-group line", () => {
    expect(opensslSupportsGroups("OpenSSL 3.5.1 1 Jul 2025")).toBe(true)
    expect(opensslSupportsGroups("OpenSSL 3.0.13 30 Jan 2024")).toBe(false)
    expect(opensslSupportsGroups("LibreSSL 3.3.6")).toBe(false)
    const output = "Protocol version: TLSv1.3\nCiphersuite: TLS_AES_128_GCM_SHA256\nNegotiated TLS1.3 group: X25519MLKEM768\n"
    expect(parseNegotiatedGroup(output)).toBe("X25519MLKEM768")
    expect(parseNegotiatedGroup("Ciphersuite: TLS_AES_128_GCM_SHA256\n")).toBeNull()
    expect(parseNegotiatedGroup("Negotiated TLS1.3 group: X25519ML")).toBeNull()
    expect(parseNegotiatedGroup("Negotiated TLS1.3 group: X25519MLKEM768")).toBeNull()
    expect(parseNegotiatedGroup("Negotiated TLS1.3 group: X25519MLKEM768\n")).toBe("X25519MLKEM768")
    expect(parseNegotiatedGroup("Negotiated TLS1.3 group: X25519MLKEM768", true)).toBe("X25519MLKEM768")
    expect(parseNegotiatedGroup("Negotiated TLS1.3 group: X25519ML", true)).toBe("X25519ML")
  })
})
