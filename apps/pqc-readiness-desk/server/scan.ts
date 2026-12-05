import { decideScan } from "../src/domain/gate.ts"
import type { HandshakeFacts } from "../src/domain/types.ts"
import { failedFacts, probeHost } from "./probe.ts"

export type ProbeFn = (host: string) => Promise<HandshakeFacts>

export type ScanResult =
  | { status: number; body: { ok: false; error: string } }
  | { status: 200; body: { ok: true; port: 443; facts: HandshakeFacts[] } }

async function pool(hosts: string[], limit: number, probe: ProbeFn): Promise<HandshakeFacts[]> {
  const results = new Array<HandshakeFacts>(hosts.length)
  let next = 0
  const worker = async () => {
    while (next < hosts.length) {
      const index = next
      next += 1
      const host = hosts[index]!
      try {
        results[index] = await probe(host)
      } catch (error) {
        const message = error instanceof Error ? error.message : "handshake failed"
        results[index] = failedFacts(host, message)
      }
    }
  }
  const workers = Math.min(limit, hosts.length)
  await Promise.all(Array.from({ length: workers }, () => worker()))
  return results
}

export async function runScan(body: unknown, probe: ProbeFn = probeHost): Promise<ScanResult> {
  const decision = decideScan(body)
  if (!decision.ok) return { status: decision.status, body: { ok: false, error: decision.error } }
  const facts = await pool(decision.hosts, 2, probe)
  return { status: 200, body: { ok: true, port: 443, facts } }
}
