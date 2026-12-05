# pqc-readiness-desk

## Goal
Ship a single-user Bun + Vite React **post-quantum TLS readiness desk**: rate a handful of authorized hostnames (or a built-in example dataset) as quantum-vulnerable, hybrid-ready, or PQ-safe from a polite TLS 443 handshake, and import/export a CBOM-style `crypto-bom.json` that matches the verified AC-Scanner shape — default path fully offline, no secrets, no port sweeps.

## Reality check
Verified 2026-12-04 from [qubitac/AC-Scanner](https://github.com/qubitac/AC-Scanner) (homepage [qubitac.com/acscanner](https://qubitac.com/acscanner), README version **1.0.1**). GitHub SPDX and the repo `LICENSE` are **AGPL-3.0** (GNU Affero General Public License v3.0; copyright header: QubitAC, Inc., 2026). About **15** GitHub stars at verification. Last push on `main`: **2026-07-27T20:16:11Z** (Mon Jul 27, 2026, 3:16 PM America/Chicago). Language: Python. Description: open-source TLS & SSH post-quantum cryptography scanner that generates a Cryptographic Bill of Materials (CBOM) aligned to NIST IR 8547. Official sources used: the README, `LICENSE`, sample `qubitac.com/.../cbom/crypto-bom.json` (`cbom_version` **1.0**), `pqc_cbom.py`, and `openssl_scanner.py`.

**This demo is an independent implementation inspired by AC-Scanner, not a port or copy of its source.** AGPL-3.0 is an OSI open-source license, but it is a strong copyleft (network-use) license. Do **not** copy, vendor, or transcribe AC-Scanner Python (or `scan.sh`) into this app. Re-implement the TLS probe and rating rules in original TypeScript, and match the **published `crypto-bom.json` field names** only so an existing AC-Scanner CBOM can be imported and a compatible file can be exported. Do not imply affiliation with QubitAC, AC-Scanner, or NIST. Do not use their sample `qubitac.com` scan output as this app’s example fixture — write original, clearly labeled synthetic data in the same schema.

**CBOM shape (verified, not CycloneDX).** AC-Scanner’s CBOM is a custom JSON document (not a CycloneDX CryptoBOM). Export and import must use this shape. Top-level keys in the v1.0 sample:

- `cbom_version` (string, `"1.0"`)
- `generated_at` (ISO-8601 timestamp)
- `standard` (string, sample value `"NIST PQC (FIPS 203, 204, 205, 206)"`)
- `total_assets` (integer)
- `scoring`: `health_score` (0–100), `scan_model` (`"web"` / `"full"` / `"ssh"`; this TLS-only demo uses `"web"`), `grade` (see below), `components` (`tls` / `cert` / `pqc` / `ssh`, each with `score`, `weight`, `nist_ref`), `pqc_detail` (`kex_pct`, `sig_pct`, `inv_pct`), `penalty` (`high`, `moderate`, `low`, `total`)
- `migration_timeline`: `nist_reference` (`"NIST IR 8547"`), `nist_deprecation_year` (`2030`), `nist_disallowment_year` (`2035`), `scoring_model`, `tls_override_note`, `tiers` (CRITICAL / HIGH / MEDIUM / LOW with `score_range`, `timeline`, `nist_deadline`, `nist_ref`, `action`), `distribution` (counts per tier)
- `assets`: array of per-endpoint objects

Verified overall `scoring.grade` strings (from the CBOM engine, not invented): **`"Good posture"`** if `health_score >= 80`, **`"Needs improvement"`** if `>= 50`, otherwise **`"Critical issues found"`**.

Verified TLS asset fields (HTTPS example): `_host`, `_port`, `probe_status`, `asset` (`host`, `port`, `timestamp`), `tls_enabled`, `os`, `tls_configuration` (`version` such as `"TLS13"`, `cipher_suite`, `has_forward_secrecy`), `cryptographic_primitives` (`key_exchange`, `authentication`, `encryption`, `mac`, `mode`, `curve`, `curve_bits`, `pqc_hybrid`), `key_exchange` (`curve`, `server_temp_key`, `pqc_hybrid`, `pqc_safe`, `details`), `certificate_curve`, `curve_information` (includes `key_exchange_group`, which may be `null` in older scans), `quantum_vulnerability` (`pqc_ready`, `key_exchange_safe`, `certificate_safe`, `vulnerable_components[]`, `total_vulnerable`), `certificate`, `pqc_migration` (`priority`, `priority_score`, `timeline`, `complexity`, `effort`), `recommendations[]`, `detailed_certificate_analysis`, `openssl_pqc_assessment`. Importer must tolerate missing optional keys and HTTP-only assets (`tls_enabled: false`, `probe_status` such as `"redirect"`, `pqc_migration.priority` `"INFO"`). This demo’s live probe is TLS/443 only and need not emit HTTP/SSH assets, but import must still render them if present.

**AC-Scanner scoring (document faithfully; do not invent).** Per-endpoint migration priority for TLS 1.3 is a 0–100 risk score: **+70** if the key exchange is not a PQC/hybrid group, **+30** if the certificate signature is not PQC-safe. Tiers: **CRITICAL** 80–100 (timeline 2026–2027), **HIGH** 60–79 (2026–2028), **MEDIUM** 20–59 (2028–2030), **LOW** 0–19 (2030–2032). TLS 1.0 / 1.1 / 1.2 are forced to CRITICAL (TLS 1.2 cannot negotiate the hybrid groups). Known hybrid group name set used by AC-Scanner (case-insensitive): `X25519MLKEM768`, `SecP256r1MLKEM768`, `X25519Kyber768`, `SecP384r1MLKEM1024`, `X448MLKEM1024`, plus keyword matches (`mlkem`, `kyber`, `ntru`, `saber`, `frodo`). Their `quantum_vulnerability.pqc_ready` is primarily **KEX-based** (true when the group is hybrid/PQC; a classical certificate does not by itself flip `pqc_ready` to false). Stats treat `pqc_ready === true` as PQC-ready and `pqc_ready === false` as quantum-vulnerable. Export should fill these fields as AC-Scanner does. **The UI’s three-way readiness label is stricter and must be documented in the footer or a short help note**, so hybrid-only endpoints are not called “PQ-safe”:

| UI rating | When | Typical AC-Scanner fields |
|---|---|---|
| **quantum-vulnerable** | TLS &lt; 1.3, classical KEX (X25519, P-256, …), legacy cipher, or failed/no TLS | `pqc_hybrid: false`, `pqc_ready: false`, priority often CRITICAL |
| **hybrid-ready** | Negotiated group is a known PQ/T hybrid or pure ML-KEM group, but the certificate key/signature is still classical (RSA / ECDSA / Ed25519 / …) | `pqc_hybrid` / `key_exchange_safe: true`, `certificate_safe: false`, priority often MEDIUM (score 30) |
| **PQ-safe** | PQC or hybrid KEX **and** a PQC certificate signature (ML-DSA / SLH-DSA / FN-DSA) | `pqc_ready: true`, `certificate_safe: true`, priority LOW (score 0) |
| **unknown** | Handshake succeeded but the negotiated group could not be read | do **not** set `pqc_hybrid` / `pqc_ready` true; record the group as `"unknown"`; do not guess |

Each rating must show reasons and next steps (upgrade to TLS 1.3, enable a hybrid group such as X25519MLKEM768, migrate the certificate to ML-DSA when CAs support it, or “group not reported by this runtime”).

**IANA / OpenSSL hybrid group name.** The official IANA TLS Supported Groups name is **`X25519MLKEM768`**, value **4588** (`0x11EC`), Recommended **Y**, reference **RFC 10024** (Post-Quantum Traditional hybrid key agreement for TLS 1.3). Related registered hybrids: `SecP256r1MLKEM768` (4587), `SecP384r1MLKEM1024` (4589). Pure FIPS 203 groups `MLKEM512` / `MLKEM768` / `MLKEM1024` are also registered (Recommended N). OpenSSL 3.5’s `openssl list -tls-groups` includes `X25519MLKEM768` with that exact spelling. `X25519Kyber768` is a pre-standard draft name (deprecated); do not treat it as the current recommended IANA group. Prefer IANA spellings on the wire and in the UI; do not invent aliases.

**Bun / Node TLS and the negotiated group — honest fallback required.** A local OpenSSL 3.5 `s_server` offering only `X25519MLKEM768` was used on 2026-12-04 to check runtimes (no third-party hosts):

- **Node.js v24.22.1** (bundled OpenSSL 3.5.9) reported `getProtocol() === "TLSv1.3"` and `getEphemeralKeyInfo() === { type: "TLSGroup", name: "X25519MLKEM768" }`. This `TLSGroup` result shipped in Node 24.19.0 / 26.5.0 (nodejs/node#64119). Older Node versions often return `{}` even when a hybrid group was negotiated.
- **Bun 1.4.4** uses **BoringSSL** (`process.versions.boringssl` is set; `process.versions.openssl` is a `"1.1.0"` compatibility shim, not OpenSSL 3.5). On the same local handshake, `getEphemeralKeyInfo()` returned **`{}`**. Do not treat an empty object as X25519, and do not infer the group from the TLS 1.3 cipher suite (the cipher does not encode the group).

The local Bun server must probe with `tls.connect` (set `servername` / SNI), then read `getProtocol()`, `getCipher()`, `getPeerCertificate()` / `getPeerX509Certificate()`, and `getEphemeralKeyInfo()`. Use `info.name` only when present (`ECDH` curve name or `TLSGroup` name). If the result is `null`, `{}`, or missing `name`, set the key-exchange group to **`"unknown"`** and the UI rating to **unknown**. Optional, clearly labeled enrichment: if a system `openssl` ≥ 3.5 is on `PATH`, the server may run a polite `openssl s_client` and parse `Negotiated TLS1.3 group: …` to fill the group; show that the value came from OpenSSL, and keep the default path working when OpenSSL is absent. Never invent a group. Never mark hybrid-ready or PQ-safe when the group is unknown. Certificate validity issues should still be recorded (the probe may use `rejectUnauthorized: false` so an expired or untrusted cert can be inspected, not silently trusted).

## Single-user MVP
- Scaffold with `bunx create-vite` (React + TypeScript). Add `bunfig.toml` with `[install]` and `minimumReleaseAge = 259200` **before** any install, then `bun install`.
- Init shadcn/ui with a minimalist preset (Nova or the closest available preset).
- Self-contained `package.json`; no monorepo workspace dependencies.
- Add a `.gitignore` covering `node_modules`, `dist`, `.vite`, `.env`, and `.env.local`. No API keys; do not add `VITE_*` secrets.
- **`bun install && bun run dev` starts the UI and a small local Bun server** in one command (Vite middleware or a Bun server proxied by Vite). The server owns live TLS probes; the browser must not open raw TLS sockets to user-entered hosts.
- One-page **PQC readiness desk**:
  1. **Default path is offline.** On load, show a **built-in example dataset** of synthetic hosts (for example `app.example.test`, `legacy.example.test`, `hybrid.example.test`, `pq-safe.example.test`) with protocol, cipher, group, cert key type/size, and signature algorithm already filled. Banner the dashboard **“Example data — not a live scan.”** This path needs no network and no authorization checkbox.
  2. **Live scan is opt-in.** The user may enter a few hostnames they own or are authorized to scan (port **443** default, no port field required). An **explicit authorization checkbox** (“I am authorized to probe these hosts”) is required before any live scan. The server must reject scans when the box is unchecked, the host list is empty, or the list exceeds a **hard cap of 10 hosts**. Polite timeouts (on the order of 5–10 seconds per host, a small concurrency limit). **Passive TLS handshake only** — no port sweeps, no extra ports, no subdomain enumeration, no SSH, no HTTP fallback crawling, no brute force, no exploit or vulnerability-payload checks, no directory busting.
  3. **Probe report** per asset: TLS protocol, cipher, key exchange / group (or `"unknown"`), certificate key type and size, signature algorithm, plus the UI rating (quantum-vulnerable / hybrid-ready / PQ-safe / unknown) with reasons and next steps. Also show AC-Scanner-compatible `pqc_migration.priority` (CRITICAL / HIGH / MEDIUM / LOW).
  4. **Export** a CBOM-style `crypto-bom.json` matching the verified AC-Scanner v1.0 top-level and asset field names above (`cbom_version: "1.0"`, `scan_model: "web"`).
  5. **Import** an existing AC-Scanner `crypto-bom.json` and render it on the same dashboard (tolerate extra or missing fields; do not require a live rescan).
  6. Footer: **independent demo, not affiliated with AC-Scanner, QubitAC, or NIST**; default path is synthetic example data; live scan is an authorized, opt-in, passive TLS 443 check only. Link https://github.com/qubitac/AC-Scanner and state the upstream license is **AGPL-3.0**. State that this app’s code is an independent implementation and is not a copy of AC-Scanner. Mention IANA `X25519MLKEM768` (RFC 10024) and that the negotiated group is reported as `unknown` when the runtime cannot read it.
- `bun install && bun run dev` from `apps/pqc-readiness-desk/` must run with **no secrets**, no paid APIs, and a fully usable offline example path.
- **Tests (required):** `bun test` covering at least: (a) rating rules for classical KEX → quantum-vulnerable, hybrid KEX + classical cert → hybrid-ready, hybrid/PQC KEX + PQC cert → PQ-safe, and missing group → unknown (never guessed); (b) CBOM export/import round trip against the verified AC-Scanner v1.0 field names (including `cbom_version`, `scoring.grade`, `assets[].quantum_vulnerability`, `pqc_migration.priority`); (c) the authorization gate **blocks** a live scan when the checkbox is missing/false; (d) the host cap is enforced (an 11th host is rejected); (e) no secrets or `VITE_*` keys in the client bundle; default path does not contact the network.
- **Validation:** Playwright captures **at least one screenshot** of the running UI on the **example dataset** (or a localhost probe). The PR also includes **at least one video** (under 15 MB) of the example dashboard, a rating/reason view, and an export or import. Screenshots and video must use the **example dataset or localhost only — no third-party hosts**. Attach both to **exactly one PR**. Do not commit large videos. **Do not merge the PR.**

## Explicitly out of scope
- Copying or vendoring AC-Scanner / QubitAC source, their `qubitac.com` sample CBOM, or implying affiliation with AC-Scanner, QubitAC, or NIST.
- Subdomain enumeration, port sweeps, SSH auditing, CDN bypass, HTTP-only crawling, brute force, exploit checks, or scanning hosts without the authorization gate.
- Guessing the TLS group from a cipher suite or an empty `getEphemeralKeyInfo()`.
- Paid APIs, `VITE_*` secrets, or a required OpenSSL install (OpenSSL enrichment is optional).
- Auth, deploy, a new GitHub repo, or changes outside `apps/pqc-readiness-desk/`.
- Shared monorepo workspace deps. Merging the PR.

## Outcome-oriented tasks
1. Scaffold Vite React-TS under `apps/pqc-readiness-desk/`, add `bunfig.toml` and `.gitignore`, install with Bun (after the bunfig), init shadcn, and wire `bun run dev` to start the UI plus a small local Bun probe server.
2. Build the offline example dashboard (synthetic AC-Scanner-shaped CBOM), the three-way rating + priority view, and import/export of `crypto-bom.json`.
3. Implement the authorized, capped, port-443 TLS probe with honest `"unknown"` group fallback (optional OpenSSL enrichment), and map results into the verified CBOM fields plus UI ratings and next steps.
4. Write `bun test` coverage for rating rules, CBOM round trip, authorization gate, host cap, and “no keys / offline default.”
5. Add Playwright screenshot capture on the example dataset or localhost, record a short video (under 15 MB, no third-party hosts), and open exactly one PR with both artifacts attached. Do not merge.

## Stack
- **Bun** — runtime, package manager, scripts, tests, and the local probe server (repo rule). Use `node:tls` / Bun `tls` for the handshake; do not require Node as the app runtime.
- **Vite + React + TypeScript** — official one-screen scaffold; one `bun run dev` command for UI + server.
- **shadcn/ui + Tailwind** — host list, authorization gate, ratings, and CBOM import/export.
- **Playwright** — screenshot validation of the running UI on example data or localhost (plus a video attached to the PR).

## Secrets
None required. Do not add API keys, `VITE_*` secrets, or a default list of third-party scan targets. Do not commit tokens.

## License limits
Upstream AC-Scanner is **AGPL-3.0**. That license is open source, but this desk must remain an **independent implementation**: do not copy their code, and do not ship their sample scan of qubitac.com as the built-in dataset. Matching published JSON field names for CBOM interoperability is fine. This demo is **not** an official AC-Scanner, QubitAC, or NIST product. Attribute the inspiration, link the repo, and state AGPL-3.0 for upstream. NIST IR 8547 / FIPS 203–206 are cited as public standards, not as an endorsement.

## Deferred
- SSH scoring, multi-port `--web` presets, and subdomain discovery — out of scope on purpose (authorization and politeness).
- Reproducing AC-Scanner’s full weighted health-score arithmetic in every detail — export may compute a simplified `health_score` consistent with the documented grade thresholds and component keys; if a simplified score is used, label it as this demo’s score, not “official AC-Scanner output.”
- Requiring OpenSSL or a specific Node version to report groups — keep the Bun `"unknown"` fallback as the honest default.

## Source
https://github.com/qubitac/AC-Scanner  
IANA TLS Supported Groups: https://www.iana.org/assignments/tls-parameters/tls-parameters.xhtml  
RFC 10024 (X25519MLKEM768): https://www.rfc-editor.org/info/rfc10024  
Bookmark (approval source): https://x.com/three_cube/status/2128279276902650222
