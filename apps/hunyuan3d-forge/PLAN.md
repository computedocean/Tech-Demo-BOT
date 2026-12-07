# hunyuan3d-forge

## Goal
Ship a single-user Bun + Vite React **prompt-to-3D studio**: the user types a prompt or drops a reference image, watches a generation job move through status stages, and inspects a textured GLB in an orbit / turntable viewer, with a local gallery and a GLB download — fully usable in a clearly labeled **mock mode** with no keys and no remote model.

## Reality check
Verified 2026-11-28 from [Tencent-Hunyuan/Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2) (homepage [3d.hunyuan.tencent.com](https://3d.hunyuan.tencent.com), Hugging Face model [tencent/Hunyuan3D-2](https://huggingface.co/tencent/Hunyuan3D-2), Space [huggingface.co/spaces/tencent/Hunyuan3D-2](https://huggingface.co/spaces/tencent/Hunyuan3D-2)). GitHub SPDX is **NOASSERTION** (“Other”). The project is licensed under the **Tencent Hunyuan 3D 2.0 Community License Agreement** (release date January 21, 2025): https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/main/LICENSE

That license is **not** MIT or Apache-2.0. Material facts to surface in the app footer (and not to violate):

- It **does not apply in the European Union, the United Kingdom, or South Korea**. The licensed Territory is the rest of the world. Use, reproduction, distribution, or display of the Hunyuan3D 2.0 Works **or their Outputs** outside the Territory is unlicensed.
- In the Territory it is a royalty-free, limited license, subject to the Acceptable Use Policy. If, on the version release date, the licensee’s products or services had **more than 1 million monthly active users**, a separate license must be requested from Tencent (`hunyuan3d@tencent.com`) before exercising the rights.
- Outputs must not be used to improve any other AI model (other than Hunyuan3D 2.0 or its Model Derivatives). Tencent claims no rights in Outputs you generate; the user is responsible for them.
- No Tencent trademark license beyond reasonable description. This demo must **not** imply affiliation, sponsorship, or endorsement, and must not use Tencent or Hunyuan logos. Section 3(e) of the license requires a clear statement that Tencent is not affiliated with or endorsing the service.

Hunyuan3D 2.0 is a text/image-to-**textured 3D mesh** system: **Hunyuan3D-DiT** builds a shape (typically from an image condition) and **Hunyuan3D-Paint** adds a high-resolution texture. A self-hosted `api_server.py` accepts Image/Text-to-3D (and texturing) via `POST /generate` (JSON with `image` and/or `text`, optional `texture`, output type `glb`) and `GET /status/{uid}` (`processing` or `completed` with `model_base64`). Official Gradio / Space UIs also exist. Running the real model needs a heavy local or hosted GPU stack; this demo must **not** vendor weights or require that stack.

**This demo is not Hunyuan3D Studio and is not affiliated with Tencent.** It is an independent one-screen studio that models the **prompt or image → job stages → textured GLB** loop. Mock mode is the default and must be enough for `bun install && bun run dev`, screenshots, and video. Bundled meshes must be **original, self-made** (procedurally generated or authored in-repo). Do not use third-party, Sketchfab, Mixamo, or copyrighted models, and do not copy official Hunyuan demo assets.

## Single-user MVP
- Scaffold with `bunx create-vite` (React + TypeScript). Add `bunfig.toml` with `[install]` and `minimumReleaseAge = 259200` **before** any install, then `bun install`.
- Init shadcn/ui with a minimalist preset (Nova or the closest available preset).
- Add **react-three-fiber** and **@react-three/drei** for the viewer.
- Add a `.gitignore` covering `node_modules`, `dist`, `.vite`, `.env`, `.env.local`, and local output caches. Commit `.env.example` with **empty** server-only names (no values), for example `HUNYUAN3D_API_BASE=` and `HUNYUAN3D_API_TOKEN=` — never `VITE_*` keys.
- One-page **forge**:
  1. **Input.** A prompt box and/or a reference-image drop / file picker. Require at least one of prompt or image; reject empty submissions. Cap image size (keep the cap modest — a couple of megabytes) and accept common still types (png/jpeg/webp). Show a thumbnail when an image is present.
  2. **Generation job with status stages.** Starting a job shows a progress panel with explicit stages, e.g. **Queued → Shape (DiT) → Texture (Paint) → Ready** (and a clear **Error** state). In mock mode, advance these on a short, deterministic timer and then load a bundled sample GLB (optionally chosen by a stable hash of the prompt, or a default sample when only an image is given). Label the job and the result **Mock** in the UI. Do not pretend a remote model ran.
  3. **Viewer.** Load the textured GLB in an orbit-control viewer with an optional **turntable** auto-orbit. Toggles for **wireframe**, **texture** (textured vs unlit / base-color off), and **lighting** (e.g. studio lights on/off or a simple environment intensity). Fit the camera to the mesh. Keep the scene modest; no extra asset packs required.
  4. **Gallery.** Persist finished jobs (prompt and/or image name, stage/result, mock vs live, timestamp, and a way to reload the GLB) in **`localStorage`**. Clicking a gallery item restores it in the viewer. Keep stored payloads small (the bundled samples are tiny; if a live GLB is too large for `localStorage`, persist metadata plus a documented fallback such as a session Object URL, and say so). A clear/remove control is required.
  5. **GLB download.** A button downloads the currently displayed mesh as a `.glb` (the bundled mock file or the last live result). The download must work in mock mode.
  6. **Optional live adapter, off by default.** If a **server-side** env var points at a real Hunyuan3D-2 endpoint (self-hosted `api_server.py` as documented, or a Hugging Face Space / compatible HTTP API), a server route may forward prompt/image and poll job status, then return a GLB. **Never** put the base URL token or any secret in `VITE_*` or in client bundles. If the env is unset, or the user has not opted in, **always mock**. A live failure must surface an error and may fall back to mock with a clear notice — it must not hang the UI. Do not download model weights, and do not call any endpoint unless the server env is set. Remind the operator that live use of Hunyuan3D-2 is subject to the Community License (Territory and AUP).
  7. Footer: **independent demo, not affiliated with Tencent**, not official Hunyuan3D Studio, **mock by default**, bundled meshes are original fixtures (not model Outputs). Name the **Tencent Hunyuan 3D 2.0 Community License**, link the LICENSE file, and briefly note the **EU / UK / South Korea** territorial limit and that live model use is the operator’s responsibility. Do not use Tencent or Hunyuan logos or “Powered by” branding that could imply endorsement.
- Vendor **at least two or three tiny self-made sample GLBs** (for example a colored primitive, a simple textured object, a second shape) generated procedurally (a script in the app folder using three.js / a minimal glTF writer) or authored in-repo. Commit the files **and** the generator script. No third-party or copyrighted models.
- `bun install && bun run dev` from `apps/hunyuan3d-forge/` must run with **no secrets**, no GPU, no Hugging Face account, and no network requirement after install. Self-contained `package.json`; no monorepo workspace dependencies.
- **Tests (required):** `bun test` covering at least: (a) **mock job lifecycle** — a valid prompt (and a valid image-only fixture) starts a job, walks the documented stages, and resolves to a bundled GLB without any live endpoint; (b) **prompt/image input validation** — empty input is rejected; oversized or unsupported image types are rejected; a short valid prompt is accepted; (c) **gallery persistence** — saving and reading back a finished job from a `localStorage` (or injected storage) stub restores prompt/metadata and a mesh reference; (d) **GLB export** — the download helper yields a `.glb` payload for a mock result; (e) **no keys in the client bundle** and the **adapter is off by default** when env is unset (no network call in the default path).
- **Validation:** Playwright captures **at least one screenshot** of the running UI (prompt, job stages or ready state, viewer, and gallery visible). The PR also includes **at least one video** (under 15 MB) of entering a prompt or dropping an image, watching the stage progression, orbiting / toggling wireframe-texture-lighting, opening a gallery item, and downloading a GLB. Attach both to **exactly one PR**. Do not commit large videos or large meshes. **Do not merge the PR.**

## Explicitly out of scope
- Vendoring Hunyuan3D-2 weights, PyTorch, or a local GPU inference stack.
- Using official Hunyuan demo meshes or any third-party / copyrighted 3D assets.
- Implying Tencent affiliation or redistributing the Materials outside the license terms.
- A full DCC, rigging, animation, or multi-user backend.
- Auth, routing, deploy, a new GitHub repo, or changes outside `apps/hunyuan3d-forge/`.
- Shared monorepo workspace deps. Merging the PR.

## Outcome-oriented tasks
1. Scaffold Vite React-TS under `apps/hunyuan3d-forge/`, add `bunfig.toml` and `.gitignore`, install with Bun, init shadcn, add r3f/drei, and generate plus commit tiny original sample GLBs.
2. Build the prompt/image form, staged mock job runner, orbit/turntable viewer with wireframe/texture/lighting toggles, `localStorage` gallery, and GLB download.
3. Add an optional server-side-only adapter (env-gated, off by default) to a Hunyuan3D-2 HTTP endpoint, with failure handling and no secrets in the client.
4. Write `bun test` coverage for mock job lifecycle, input validation, gallery persistence, GLB export, and “no keys / adapter off by default.”
5. Add Playwright screenshot capture of the running app, record a short video (under 15 MB), and open exactly one PR with both artifacts attached. Do not merge.

## Stack
- **Bun** — runtime, package manager, scripts, and tests (repo rule).
- **Vite + React + TypeScript** — official one-screen scaffold.
- **shadcn/ui + Tailwind** — prompt, job stages, gallery, and download controls.
- **react-three-fiber + drei** — orbit / turntable GLB viewer and display toggles.
- **Playwright** — screenshot validation of the running UI (plus a manually or script-recorded video attached to the PR).

## Secrets
None required. Optional endpoint base URL and token, if implemented, stay in the **server** environment, are off by default, and are never `VITE_*` or present in client bundles. Do not commit tokens.

## License limits
Hunyuan3D-2 is under the **Tencent Hunyuan 3D 2.0 Community License Agreement**, not a permissive OSI license. This desk is original work in the monorepo, ships only original mock meshes, and is **not** the official product. Do not vendor model weights or Tencent Materials. Do not imply affiliation. Anyone who enables the live adapter must comply with that license (Territory, AUP, 1M-MAU commercial term, no training other models on Outputs). Mock fixtures are not model Outputs.

## Deferred
- A production-grade Space client, queue UI for long GPU jobs, and PBR / turbo / multiview model switches — a single env-gated adapter is enough.
- In-viewer mesh editing, UV unwrap, or animation — out of scope on purpose.
- Cloudflare Pages preview wiring — optional later.

## Source
https://github.com/Tencent-Hunyuan/Hunyuan3D-2  
License: https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/main/LICENSE  
Bookmark (approval source): https://x.com/0x_rody/status/2124569189570498823
