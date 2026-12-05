import { describe, expect, test } from "bun:test"
import { decideScan } from "./gate.ts"
import { runScan } from "../../server/scan.ts"
import { failedFacts } from "../../server/probe.ts"

describe("authorization gate", () => {
  test("blocks a live scan when the checkbox is missing or false", async () => {
    let calls = 0
    const probe = async () => {
      calls += 1
      return failedFacts("localhost", "should not run")
    }
    const missing = await runScan({ hosts: ["localhost"] }, probe)
    const unchecked = await runScan({ authorized: false, hosts: ["localhost"] }, probe)
    const text = decideScan({ authorized: "true", hosts: ["localhost"] })
    expect(missing.status).toBe(403)
    expect(unchecked.status).toBe(403)
    expect(missing.body).toMatchObject({ ok: false })
    expect("error" in missing.body && missing.body.error).toContain("Authorization")
    expect(text.ok).toBe(false)
    expect(calls).toBe(0)
  })

  test("rejects an 11th host before probing", async () => {
    let calls = 0
    const hosts = Array.from({ length: 11 }, (_, index) => `h${index}.example.test`)
    const result = await runScan({ authorized: true, hosts }, async () => {
      calls += 1
      return failedFacts("h0.example.test", "should not run")
    })
    expect(result.status).toBe(400)
    expect("error" in result.body && result.body.error).toContain("10")
    expect(calls).toBe(0)
  })

  test("accepts ten authorized hostnames and rejects ports, schemes, and an empty list", async () => {
    const ten = Array.from({ length: 10 }, (_, index) => `h${index}.example.test`)
    const allowed = decideScan({ authorized: true, hosts: ten })
    expect(allowed.ok).toBe(true)
    if (allowed.ok) expect(allowed.hosts).toHaveLength(10)
    expect(decideScan({ authorized: true, hosts: [] }).ok).toBe(false)
    expect(decideScan({ authorized: true, hosts: ["https://app.example.test"] }).ok).toBe(false)
    expect(decideScan({ authorized: true, hosts: ["app.example.test:443"] }).ok).toBe(false)
    expect(decideScan({ authorized: true, hosts: ["app.example.test"] }).ok).toBe(true)

    let seen = ""
    const result = await runScan({ authorized: true, hosts: ["localhost"] }, async (host) => {
      seen = host
      return failedFacts(host, "connection refused")
    })
    expect(result.status).toBe(200)
    expect(seen).toBe("localhost")
    if (result.status === 200) {
      expect(result.body.port).toBe(443)
      expect(result.body.facts[0]?.probeStatus).toBe("failed")
    }
  })
})
