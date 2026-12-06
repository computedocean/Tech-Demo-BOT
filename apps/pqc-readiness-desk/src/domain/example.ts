import { buildDeskAsset } from "./cbom.ts"
import { EXAMPLE_AT, type CertFacts, type DeskAsset, type HandshakeFacts } from "./types.ts"

function cert(partial: Partial<CertFacts> & Pick<CertFacts, "keyAlgorithm" | "signatureAlgorithm">): CertFacts {
  return {
    subject: partial.subject ?? null,
    issuer: partial.issuer ?? "CN=Example CA",
    san: partial.san ?? [],
    valid: partial.valid ?? true,
    notAfter: partial.notAfter ?? "2027-12-01T00:00:00.000Z",
    daysRemaining: partial.daysRemaining ?? 362,
    keyAlgorithm: partial.keyAlgorithm,
    keySize: partial.keySize ?? null,
    signatureAlgorithm: partial.signatureAlgorithm,
    curve: partial.curve ?? null,
    issues: partial.issues ?? [],
    declaredPqc: false,
  }
}

/** Original synthetic rows. Not a copy of any published scan. */
export function exampleFacts(): HandshakeFacts[] {
  return [
    {
      host: "legacy.example.test",
      port: 443,
      timestamp: EXAMPLE_AT,
      probeStatus: "success",
      error: null,
      protocol: "TLSv1.2",
      cipher: "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
      group: "X25519",
      groupSource: "example",
      httpNote: null,
      cert: cert({
        subject: "CN=legacy.example.test",
        san: ["DNS:legacy.example.test"],
        keyAlgorithm: "rsaEncryption",
        keySize: 2048,
        signatureAlgorithm: "sha256WithRSAEncryption",
      }),
    },
    {
      host: "app.example.test",
      port: 443,
      timestamp: EXAMPLE_AT,
      probeStatus: "success",
      error: null,
      protocol: "TLSv1.3",
      cipher: "TLS_AES_128_GCM_SHA256",
      group: "X25519",
      groupSource: "example",
      httpNote: null,
      cert: cert({
        subject: "CN=app.example.test",
        san: ["DNS:app.example.test"],
        keyAlgorithm: "id-ecPublicKey",
        keySize: 256,
        signatureAlgorithm: "ecdsa-with-SHA256",
        curve: "prime256v1",
      }),
    },
    {
      host: "hybrid.example.test",
      port: 443,
      timestamp: EXAMPLE_AT,
      probeStatus: "success",
      error: null,
      protocol: "TLSv1.3",
      cipher: "TLS_AES_256_GCM_SHA384",
      group: "X25519MLKEM768",
      groupSource: "example",
      httpNote: null,
      cert: cert({
        subject: "CN=hybrid.example.test",
        san: ["DNS:hybrid.example.test"],
        keyAlgorithm: "id-ecPublicKey",
        keySize: 256,
        signatureAlgorithm: "ecdsa-with-SHA384",
        curve: "prime256v1",
      }),
    },
    {
      host: "pq-safe.example.test",
      port: 443,
      timestamp: EXAMPLE_AT,
      probeStatus: "success",
      error: null,
      protocol: "TLSv1.3",
      cipher: "TLS_AES_256_GCM_SHA384",
      group: "X25519MLKEM768",
      groupSource: "example",
      httpNote: null,
      cert: cert({
        subject: "CN=pq-safe.example.test",
        san: ["DNS:pq-safe.example.test"],
        keyAlgorithm: "ML-DSA-65",
        signatureAlgorithm: "ML-DSA-65",
      }),
    },
    {
      host: "unread.example.test",
      port: 443,
      timestamp: EXAMPLE_AT,
      probeStatus: "success",
      error: null,
      protocol: "TLSv1.3",
      cipher: "TLS_AES_128_GCM_SHA256",
      group: null,
      groupSource: "example",
      httpNote: null,
      cert: cert({
        subject: "CN=unread.example.test",
        san: ["DNS:unread.example.test"],
        keyAlgorithm: "id-ecPublicKey",
        keySize: 256,
        signatureAlgorithm: "ecdsa-with-SHA256",
        curve: "prime256v1",
      }),
    },
  ]
}

export function exampleAssets(): DeskAsset[] {
  return exampleFacts().map((facts, index) => {
    const asset = buildDeskAsset(facts)
    asset.key = `${facts.host}:${facts.port}:${index}`
    return asset
  })
}
