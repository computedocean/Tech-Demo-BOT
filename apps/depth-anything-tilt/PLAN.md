# depth-anything-tilt

## Goal
Ship a single-user Bun + Vite React **depth-tilt studio**: the user switches among a few original bundled sample scenes, inspects the source image beside a precomputed depth map, and tilts or orbits a real-time Three.js mesh displaced by that depth — fully offline by default, with no paid keys and no heavy model downloads.

## Reality check
Verified 2026-12-02 from [DepthAnything/Depth-Anything-V2](https://github.com/DepthAnything/Depth-Anything-V2) (homepage [depth-anything-v2.github.io](https://depth-anything-v2.github.io)). GitHub SPDX and the repo `LICENSE` are **Apache-2.0**. Last push on `main` at verification: **2026-03-24T10:59:06Z**. About **9,255** GitHub stars at verification. NeurIPS 2024 monocular depth foundation model (`DepthAnythingV2`, `infer_image` → an HxW raw **relative** depth map). Official sources used for this plan: the [README](https://github.com/DepthAnything/Depth-Anything-V2/blob/main/README.md) and [run.py](https://github.com/DepthAnything/Depth-Anything-V2/blob/main/run.py) visualization flags.

**Licenses are split.** All source code is Apache-2.0. **Depth-Anything-V2-Small** weights are Apache-2.0. **Base / Large / Giant** weights are **CC-BY-NC-4.0** (non-commercial). This demo must **not** vendor or download those checkpoints. The default experience is **precomputed fixtures**, not live model inference. If a later optional live path is ever added, only the Small (Apache-2.0) weights would be eligible, and even that is **out of scope** here because it requires a heavy download.

**Documented usage (do not invent model APIs).** Official Python: construct `DepthAnythingV2` with a documented encoder config (`vits` / `vitb` / `vitl` / `vitg`), `load_state_dict` from a `.pth` checkpoint, then `depth = model.infer_image(raw_img)` (HxW numpy relative depth). Hugging Face Transformers and a Gradio / Space demo also exist. Official `run.py` visualizes depth as **grayscale** (`--grayscale`) or with matplotlib **`Spectral_r`**, and can write a side-by-side `hconcat` of the RGB image and the colorized depth. This app may also offer **inferno** and **turbo** as extra viewer palettes; those are UI choices, not official Depth Anything APIs.

**This is not `apps/parallax-studio`.** That existing demo is a different product (an AI image/video/audio studio). Do **not** name this app “parallax,” and do not reuse that folder or its branding.

**This demo is not official Depth Anything and is not affiliated** with the authors, HKU, TikTok, or Hugging Face. Bundled scenes must be **original** (procedurally generated, canvas-rendered, or otherwise authored in-repo). Do not use copyrighted photos, official `assets/examples` images, or external hotlinks. Precomputed depth maps should be produced from the same original scenes (for example, a matching camera-space depth render). Label them as **precomputed fixtures** in the style of a monocular relative-depth map; do not claim they are official model outputs unless they were actually produced by Depth Anything V2 and that provenance is stated.

## Single-user MVP
- Scaffold with `bunx create-vite` (React + TypeScript). Add `bunfig.toml` with `[install]` and `minimumReleaseAge = 259200` **before** any install, then `bun install`.
- Init shadcn/ui with a minimalist preset (Nova or the closest available preset).
- Add **three** (WebGL) for the displaced-mesh viewer. Self-contained `package.json`; no monorepo workspace dependencies.
- Add a `.gitignore` covering `node_modules`, `dist`, `.vite`, `.env`, `.env.local`, and local upload caches. No API keys; do not add `VITE_*` secrets or a model-download path.
- One-page **tilt studio** (do not title or slug this app “parallax”):
  1. **3–4 original bundled sample scenes.** Each scene is a pair: an original RGB still (procedural / canvas-rendered / in-repo artwork) and a matching **precomputed** single-channel depth map (same resolution, stored as a compact PNG or similar). No copyrighted photos, no hotlinked images, no official repo examples. Switching scenes updates the inspector and the 3D view immediately. This precomputed path is the **default offline experience** and must work with zero network after install.
  2. **Source + depth inspector.** Show the RGB image and the depth map as **grayscale**, official-style **`Spectral_r`**, and additional **inferno** / **turbo** colormaps, with a **split wipe** and/or **side-by-side** compare (the official script’s side-by-side idea, reimplemented in the app — do not copy official demo HTML/CSS). Depth values are relative; normalize for display and say so.
  3. **Three.js depth-displaced view.** Build a subdivided plane (or equivalent) whose vertices (or a displacement shader) are driven by the depth map. The user can **pointer-tilt** (cursor / pointer offsets a light tilt) or **orbit** (standard orbit controls). Expose controls for **displacement strength**, **focus plane** (what depth stays anchored / least shifted), **mesh subdivisions**, and a **wireframe overlay**. Keep the scene modest; no third-party 3D kits or HDRIs required.
  4. **Optional user image upload.** Accept a modest local still (size-capped). Run an **in-browser heuristic depth-map estimator** (for example, luminance / edge / blur-based cues). Clearly label the result as a **local approximation**, not Depth Anything V2. The bundled precomputed maps remain the default quality path. Do **not** download PyTorch weights, Transformers, or ONNX/WebGPU model files for this MVP. If the heuristic fails, keep the last bundled scene and show a clear error. Uploads stay on the machine; nothing is sent to a remote API.
  5. Footer: **independent demo, not affiliated** with the Depth Anything authors, HKU, TikTok, or Hugging Face; **offline / precomputed by default**; bundled scenes are original; upload depth is a local heuristic, not the official model; no heavy checkpoints are shipped. Attribute **Depth Anything V2** (code and Small weights Apache-2.0; Base/Large/Giant weights CC-BY-NC-4.0, not used here) and link https://github.com/DepthAnything/Depth-Anything-V2.
- `bun install && bun run dev` from `apps/depth-anything-tilt/` must run with **no secrets**, no paid APIs, no model downloads, and no network requirement after install.
- **Tests (required):** `bun test` covering at least: (a) the bundled catalog has 3–4 scenes, each with a matching RGB and depth fixture of equal dimensions, and depth is single-channel / scalar; (b) colormap helpers produce grayscale, Spectral_r-style, inferno, and turbo outputs without throwing, and a split/side-by-side layout helper can be applied; (c) displacement-strength, focus-plane, and subdivision values update a pure view-config object used by the mesh (no WebGL required in the unit test); (d) the heuristic estimator, given a small synthetic image fixture, returns a same-sized depth map and is documented/labeled as a local approximation (no network, no keys); (e) no secrets or `VITE_*` keys in the client bundle, and the default path does not fetch models or remote images.
- **Validation:** Playwright captures **at least one screenshot** of the running UI (sample scene, source/depth inspector, and the 3D tilt/orbit view visible). The PR also includes **at least one video** (under 15 MB) of switching sample scenes, changing colormap or split/side-by-side, tilting or orbiting the displaced mesh, adjusting strength / focus / wireframe, and optionally uploading an image to show the labeled local heuristic. Attach both to **exactly one PR**. Do not commit large videos. **Do not merge the PR.**

## Explicitly out of scope
- Downloading or vendoring Depth Anything V2 / DINOv2 checkpoints (including Small), Transformers, ONNX, TensorRT, or Core ML runtimes.
- Using official `assets/examples` photos, copyrighted stock, or external image URLs.
- Naming this app or folder “parallax,” or changing `apps/parallax-studio/`.
- A live Python / CUDA / Hugging Face Space backend, video-depth, or metric-depth fine-tunes.
- Auth, deploy, a new GitHub repo, or changes outside `apps/depth-anything-tilt/`.
- Shared monorepo workspace deps. Merging the PR. Implying official affiliation.

## Outcome-oriented tasks
1. Scaffold Vite React-TS under `apps/depth-anything-tilt/`, add `bunfig.toml` and `.gitignore`, install with Bun (after the bunfig), init shadcn, add `three`, and commit 3–4 original sample scenes plus matching precomputed depth maps (and a small generator script if the scenes are procedural).
2. Build the scene switcher, source/depth inspector (colormaps + split or side-by-side), and the Three.js displaced-mesh viewer with pointer-tilt, orbit, displacement strength, focus plane, subdivisions, and wireframe.
3. Add an optional, clearly labeled in-browser heuristic depth estimator for user uploads, size-capped, with no model download and no remote API.
4. Write `bun test` coverage for fixture integrity, colormaps, view-config updates, the heuristic (local only), and “no keys / no remote model fetch.”
5. Add Playwright screenshot capture of the running app, record a short video (under 15 MB), and open exactly one PR with both artifacts attached. Do not merge.

## Stack
- **Bun** — runtime, package manager, scripts, and tests (repo rule).
- **Vite + React + TypeScript** — official one-screen scaffold.
- **shadcn/ui + Tailwind** — scene picker, inspector, and mesh controls.
- **three (WebGL)** — real-time depth-displaced mesh / shader view and orbit/tilt camera.
- **Playwright** — screenshot validation of the running UI (plus a manually or script-recorded video attached to the PR).

## Secrets
None required. Do not add API keys, `VITE_*` secrets, Hugging Face tokens, or a model-host endpoint. Do not commit tokens.

## License limits
Upstream **code** is Apache-2.0. **Small** weights are Apache-2.0; **Base / Large / Giant** weights are CC-BY-NC-4.0 and must not be used or redistributed here. This desk is original work in the monorepo, ships only original scenes and precomputed fixtures, and is **not** the official project. Reuse upstream source only with attribution and the Apache-2.0 notice. Do not copy official example photos. The demo is not affiliated with the Depth Anything authors, HKU, TikTok, or Hugging Face.

## Deferred
- An optional, clearly gated in-browser Small model (Transformers.js / ONNX / WebGPU) — heavy, not required, and must stay off by default if ever added.
- Metric depth, video depth, and Prompt Depth Anything — out of scope on purpose.
- Cloudflare Pages preview wiring — optional later.

## Source
https://github.com/DepthAnything/Depth-Anything-V2  
Homepage: https://depth-anything-v2.github.io  
Bookmark (approval source): https://x.com/choopyplug1/status/2122098298295054387
