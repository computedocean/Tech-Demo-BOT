import { spawn } from "node:child_process"
import tls from "node:tls"
import { readGroupName, canonicalTlsVersion, opensslSupportsGroups, parseNegotiatedGroup } from "../src/domain/groups.ts"
import { TLS_PORT, type CertFacts, type HandshakeFacts } from "../src/domain/types.ts"

const HANDSHAKE_MS = 8_000

export function failedFacts(host: string, error: string): HandshakeFacts {
  return {
    host,
    port: TLS_PORT,
    timestamp: new Date().toISOString(),
    probeStatus: "failed",
    error: error.slice(0, 300),
    protocol: null,
    cipher: null,
    group: null,
    groupSource: "none",
    cert: null,
    httpNote: null,
  }
}

function formatName(name: unknown): string | null {
  if (!name || typeof name !== "object") return null
  const parts = Object.entries(name as Record<string, unknown>).map(([key, value]) => {
    const text = Array.isArray(value) ? value.map(String).join("+") : String(value)
    return `${key}=${text}`
  })
  return parts.length > 0 ? parts.join(", ") : null
}

function readCert(socket: tls.TLSSocket): CertFacts | null {
  const peer = socket.getPeerCertificate(false) as tls.PeerCertificate & {
    asn1Curve?: string
    nistCurve?: string
    sigalg?: string
    signatureAlgorithm?: string
    bits?: number
    subjectaltname?: string
  }
  if (!peer || Object.keys(peer).length === 0) return null
  const detailed = socket as tls.TLSSocket & {
    getPeerX509Certificate?: () =>
      | {
          signatureAlgorithm?: string
          publicKey?: {
            asymmetricKeyType?: string
            asymmetricKeyDetails?: { modulusLength?: number; namedCurve?: string }
          }
        }
      | undefined
  }
  const x509 = detailed.getPeerX509Certificate?.()
  const key = x509?.publicKey
  const signature =
    x509?.signatureAlgorithm ??
    (typeof peer.signatureAlgorithm === "string" ? peer.signatureAlgorithm : null) ??
    (typeof peer.sigalg === "string" ? peer.sigalg : null)
  const notAfter = typeof peer.valid_to === "string" ? new Date(peer.valid_to) : null
  const notBefore = typeof peer.valid_from === "string" ? new Date(peer.valid_from) : null
  const afterOk = notAfter !== null && !Number.isNaN(notAfter.getTime())
  const beforeOk = notBefore !== null && !Number.isNaN(notBefore.getTime())
  const now = Date.now()
  const issues: string[] = []
  if (beforeOk && notBefore!.getTime() > now) issues.push("Certificate is not yet valid.")
  if (afterOk && notAfter!.getTime() < now) issues.push("Certificate is expired.")
  const daysRemaining = afterOk ? Math.floor((notAfter!.getTime() - now) / 86_400_000) : null
  const san = typeof peer.subjectaltname === "string"
    ? peer.subjectaltname.split(",").map((item) => item.trim()).filter(Boolean)
    : []
  return {
    subject: formatName(peer.subject),
    issuer: formatName(peer.issuer),
    san,
    valid: issues.length === 0,
    notAfter: afterOk ? notAfter!.toISOString() : typeof peer.valid_to === "string" ? peer.valid_to : null,
    daysRemaining,
    keyAlgorithm: key?.asymmetricKeyType ?? null,
    keySize: key?.asymmetricKeyDetails?.modulusLength ?? (typeof peer.bits === "number" ? peer.bits : null),
    signatureAlgorithm: signature,
    curve: key?.asymmetricKeyDetails?.namedCurve ?? peer.nistCurve ?? peer.asn1Curve ?? null,
    issues,
    declaredPqc: false,
  }
}

function readSocket(socket: tls.TLSSocket, host: string): HandshakeFacts {
  const protocol = socket.getProtocol()
  const cipher = socket.getCipher()
  const info: unknown = socket.getEphemeralKeyInfo()
  const group = readGroupName(info)
  return {
    host,
    port: TLS_PORT,
    timestamp: new Date().toISOString(),
    probeStatus: "success",
    error: null,
    protocol,
    cipher: cipher?.standardName || cipher?.name || null,
    group,
    groupSource: group ? "runtime" : "none",
    cert: readCert(socket),
    httpNote: null,
  }
}

function handshake(host: string): Promise<HandshakeFacts> {
  return new Promise((resolve, reject) => {
    let settled = false
    const socket = tls.connect({
      host,
      port: TLS_PORT,
      servername: host,
      rejectUnauthorized: false,
    })
    const fail = (error: Error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      socket.destroy()
      reject(error)
    }
    const timer = setTimeout(() => fail(new Error("timed out")), HANDSHAKE_MS)
    socket.once("error", fail)
    socket.once("timeout", () => fail(new Error("timed out")))
    socket.setTimeout(HANDSHAKE_MS)
    socket.once("secureConnect", () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        const facts = readSocket(socket, host)
        socket.end()
        resolve(facts)
      } catch (error) {
        socket.destroy()
        reject(error instanceof Error ? error : new Error("Could not read the handshake."))
      }
    })
  })
}

function runOpenssl(args: string[], timeoutMs: number): Promise<{ output: string; allowEndOfOutput: boolean }> {
  return new Promise((resolve, reject) => {
    const child = spawn("openssl", args, { stdio: ["ignore", "pipe", "pipe"] })
    let out = ""
    let settled = false
    let stopped = false
    const finish = (value: { output: string; allowEndOfOutput: boolean } | Error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (value instanceof Error) reject(value)
      else resolve(value)
    }
    const timer = setTimeout(() => {
      stopped = true
      child.kill("SIGKILL")
      finish({ output: out, allowEndOfOutput: false })
    }, timeoutMs)
    const take = (chunk: Buffer) => {
      out += chunk.toString("utf8")
      if (parseNegotiatedGroup(out) || out.length > 200_000) {
        stopped = true
        child.kill("SIGTERM")
      }
    }
    child.stdout.on("data", take)
    child.stderr.on("data", take)
    child.once("error", (error) => finish(error))
    child.once("close", () => finish({ output: out, allowEndOfOutput: !stopped }))
  })
}

let opensslReady: Promise<boolean> | null = null

function canUseOpenssl(): Promise<boolean> {
  opensslReady ??= runOpenssl(["version"], 3_000).then((result) => opensslSupportsGroups(result.output)).catch(() => false)
  return opensslReady
}

async function opensslGroup(host: string): Promise<string | null> {
  if (!(await canUseOpenssl())) return null
  try {
    const output = await runOpenssl(
      ["s_client", "-connect", `${host}:${TLS_PORT}`, "-servername", host, "-tls1_3"],
      HANDSHAKE_MS,
    )
    return parseNegotiatedGroup(output.output, output.allowEndOfOutput)
  } catch {
    return null
  }
}

/** Passive TLS 1.3/443 handshake. One host, one port, no HTTP request. */
export async function probeHost(host: string): Promise<HandshakeFacts> {
  try {
    const facts = await handshake(host)
    if (facts.group === null && canonicalTlsVersion(facts.protocol) === "TLS13") {
      const named = await opensslGroup(host)
      if (named) {
        facts.group = named
        facts.groupSource = "openssl"
      }
    }
    return facts
  } catch (error) {
    const message = error instanceof Error ? error.message : "handshake failed"
    return failedFacts(host, message)
  }
}
