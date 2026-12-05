import { HOST_CAP } from "./types.ts"

export type ScanDecision =
  | { ok: true; hosts: string[] }
  | { ok: false; status: number; error: string }

const HOSTNAME =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i

export function isHostname(host: string): boolean {
  if (host.length === 0 || host.length > 253) return false
  if (host.includes(":") || host.includes("/") || host.includes("*") || host.includes("\\")) return false
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return host.split(".").every((part) => {
      const value = Number(part)
      return part === String(value) && value >= 0 && value <= 255
    })
  }
  return HOSTNAME.test(host)
}

function tokens(value: string): string[] {
  return value
    .split(/[\s,]+/)
    .map((part) => part.trim().replace(/\.$/, ""))
    .filter((part) => part.length > 0)
}

function collectHosts(hosts: unknown): { list: string[] } | { error: string } {
  if (typeof hosts === "string") return { list: tokens(hosts) }
  if (!Array.isArray(hosts)) return { error: "Host list is missing." }
  const list: string[] = []
  for (const item of hosts) {
    if (typeof item !== "string") return { error: "Each host must be a string." }
    list.push(...tokens(item))
  }
  return { list }
}

/** Reject live scans before any handshake. Authorization must be boolean true. */
export function decideScan(body: unknown): ScanDecision {
  if (!body || typeof body !== "object") {
    return { ok: false, status: 400, error: "Expected a JSON object." }
  }
  const record = body as Record<string, unknown>
  if (record.authorized !== true) {
    return { ok: false, status: 403, error: "Authorization is required before any live probe." }
  }
  const collected = collectHosts(record.hosts)
  if ("error" in collected) return { ok: false, status: 400, error: collected.error }
  if (collected.list.length === 0) {
    return { ok: false, status: 400, error: "Enter at least one hostname." }
  }
  if (collected.list.length > HOST_CAP) {
    return { ok: false, status: 400, error: `Host cap is ${HOST_CAP}.` }
  }
  const invalid = collected.list.find((host) => !isHostname(host))
  if (invalid) return { ok: false, status: 400, error: `Not a hostname: ${invalid}` }
  const seen = new Set<string>()
  const unique: string[] = []
  for (const host of collected.list) {
    const key = host.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(host)
  }
  return { ok: true, hosts: unique }
}
