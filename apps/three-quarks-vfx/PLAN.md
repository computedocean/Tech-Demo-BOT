# three-quarks-vfx

## Goal
Ship a single-user Bun + Vite React **particle lab**: the user picks an original offline preset (sparks, trails, embers, magic burst), tweaks emission, color, size, and lifetime with shadcn controls, orbits the scene, and captures a screenshot or a short clip — fully offline, using **three.quarks** and **three.js** only, with no paid keys.

## Reality check
Verified 2026-11-29 from [Alchemist0823/three.quarks](https://github.com/Alchemist0823/three.quarks) (homepage [quarks.art](https://quarks.art), npm [three.quarks](https://www.npmjs.com/package/three.quarks) **0.18.0**). GitHub SPDX and the repo `LICENSE` are **MIT** (copyright Forrest Sun). Last push on `master`: **2026-11-18T08:04:52Z**. About **1,355** GitHub stars at verification. Description: a general-purpose particle system / VFX engine for three.js. Peer dependency: **`three` >= 0.182.0**. Runtime dependency: `quarks.core` (pulled in by `three.quarks`). Official docs used for this plan: the [README](https://github.com/Alchemist0823/three.quarks/blob/master/README.md) and the in-repo [quarks.r3f README](https://github.com/Alchemist0823/three.quarks/blob/master/packages/quarks.r3f/README.md).

The documented **vanilla** path is: create a `BatchedRenderer`, construct a `ParticleSystem` with value generators (`ConstantValue`, `IntervalValue`, `ConstantColor`, …), an emitter shape (`PointEmitter`, `ConeEmitter`, `SphereEmitter`, …), a three.js material, and a `RenderMode` (`BillBoard`, `StretchedBillBoard`, `Mesh`, `Trail`); `scene.add(particles.emitter)`, `batchRenderer.addSystem(particles)`, and `batchRenderer.update(delta)` in the animation loop.

The documented **React** path — the natural fit here, and the same family as sibling r3f apps — is the official **`quarks.r3f`** package (npm **0.18.0**, MIT, peers `three.quarks` >= 0.18.0, `@react-three/fiber` >= 8, `react` >= 18, `three` >= 0.182.0):

- Wrap the R3F `<Canvas>` tree in `<QuarksProvider>` (it owns the `BatchedRenderer`).
- Declare `<ParticleSystem>` from `quarks.r3f` (or `useParticleSystem`) with the documented flexible props: `duration`, `looping`, `startLife` / `startSpeed` / `startSize` as a number, `[min, max]`, or a `ValueGenerator`, `startColor` as `{r,g,b,a}` or a `ColorGenerator`, `emissionOverTime`, `shape`, `renderMode`, `behaviors`, `position` / `rotation` / `scale`, `material`, `autoPlay`.
- Behaviors and shapes come from `three.quarks` itself, e.g. `SizeOverLife` + `PiecewiseBezier` / `Bezier`, `ColorOverLife` + `Gradient`, `SpeedOverLife`, `ConeEmitter({ angle, radius, arc })`, `SphereEmitter({ radius, thickness })`, `PointEmitter()`.
- Refs expose `play()`, `pause()`, `restart()`, `stop()`, plus `.system` and `.emitter`.

Vanilla `ParticleSystemParameters` also include **`emissionBursts`** (`BurstParameters`: `time`, `count`, `cycle`, `interval`, `probability`). `quarks.r3f`’s `useParticleSystem` forwards that field even though the r3f README props table omits it — use it for the magic-burst preset rather than inventing a new API. Do **not** invent other flags, node-graph types, or editor APIs.

A WebGPU path (`three.quarks/webgpu`, `WebGPUBatchedRenderer`, optional `QuarksCompositor`) exists; it is **not** required for this MVP. Default to the documented WebGL `<Canvas>` + `<QuarksProvider>`.

The library can import Unity Shuriken systems and can load JSON exported from the [quarks.art visual editor](https://quarks.art/create) via `QuarksLoader` / `<QuarksEffect>`. **This demo must not do that.** Do not load official demo JSON, copy quarks.art editor UI or demo scenes, or use Unity / third-party VFX assets.

**This demo is not the quarks.art editor and is not affiliated with the three.quarks author.** It is an independent one-screen lab over a small original preset catalog. All particle textures and color ramps must be original (procedural sprites, original gradients).

## Single-user MVP
- Scaffold with `bunx create-vite` (React + TypeScript). Add `bunfig.toml` with `[install]` and `minimumReleaseAge = 259200` **before** any install, then `bun install`.
- Init shadcn/ui with a minimalist preset (Nova or the closest available preset).
- Add **three** (a version that satisfies `>= 0.182.0`), **three.quarks**, **quarks.r3f**, **@react-three/fiber**, and **@react-three/drei**. Self-contained `package.json`; no monorepo workspace dependencies.
- Add a `.gitignore` covering `node_modules`, `dist`, `.vite`, `.env`, `.env.local`, and local capture output. No API keys; do not add `VITE_*` secrets or a live-model path.
- One-page **particle lab**:
  1. **Preset catalog (original, offline).** Four presets built only from documented three.quarks / quarks.r3f APIs and original materials — **sparks**, **trails**, **embers**, **magic burst**. Suggested, non-binding mappings that stay on documented types: sparks as a `PointEmitter` or narrow `ConeEmitter` with `RenderMode.BillBoard` and a short `startLife`; trails as `RenderMode.Trail` or `StretchedBillBoard`; embers as a slower cone/point emit with `ColorOverLife` / `SizeOverLife` fade; magic burst as a `SphereEmitter` plus documented `emissionBursts` (and/or a short `duration` with `restart()`). Each preset is a serializable config (emission, color, size, lifetime, shape, render mode, behaviors) so tests can assert it without WebGL.
  2. **shadcn controls.** After picking a preset, the user can tweak at least **emission** (`emissionOverTime` and, for burst, burst count/time if used), **color** (`startColor` and/or a simple `ColorOverLife` gradient), **size** (`startSize`), and **lifetime** (`startLife`). Apply changes through the documented props / `ParticleSystem` parameters (recreate or restart the system if live mutation of a given field is not a documented API). Include play / pause / restart using the documented ref methods. Keep the control panel original — do not clone the quarks.art editor chrome.
  3. **Orbit the scene.** An `@react-three/drei` `OrbitControls` camera around a modest, original ground or empty stage (no third-party HDRIs or kitbashes required). Particles use a **procedural** sprite or gradient (e.g. a canvas-drawn soft disk) via `MeshBasicMaterial` `map` / transparent blending — no copyrighted textures, no Unity or quarks.art demo atlases.
  4. **Capture a screenshot or short clip.** A button captures the R3F / three.js canvas to a PNG (e.g. `toDataURL` / `toBlob` on the WebGL canvas). A second control records a **short** clip with `MediaRecorder` (or a documented canvas capture stream), then offers a local download. Keep recordings short so a PR video stays under 15 MB. Nothing is uploaded.
  5. Footer: **independent demo, not affiliated with the three.quarks author or quarks.art**, not a clone of the official visual editor, fully offline, presets and textures are original. Attribute **three.quarks, MIT**, and link https://github.com/Alchemist0823/three.quarks.
- `bun install && bun run dev` from `apps/three-quarks-vfx/` must run with **no secrets**, no network requirement after install, and no extra system deps. Offline by default.
- **Tests (required):** `bun test` covering at least: (a) the **preset catalog** exposes the four named presets, each with a valid documented config (shape / render mode / emission / color / size / lifetime fields present); (b) **parameter application** — changing emission, color, size, or lifetime in the control model updates the particle-system config object that would be passed to `ParticleSystem` / `useParticleSystem` (pure function, no WebGL required); (c) **capture helpers** — a screenshot helper returns a PNG-type blob or data URL from a stub canvas, and a clip helper starts from a stub stream or is safely skippable when `MediaRecorder` is absent, without throwing; (d) **no secrets** in client bundles (`VITE_*` keys absent; no paid API clients in the default app).
- **Validation:** Playwright captures **at least one screenshot** of the running UI (preset picker, controls, and the live particle scene visible). The PR also includes **at least one video** (under 15 MB) of switching presets, dragging emission/color/size/lifetime controls, orbiting the camera, and triggering a screenshot or short clip capture. Attach both to **exactly one PR**. Do not commit large videos. **Do not merge the PR.**

## Explicitly out of scope
- Cloning the quarks.art visual editor, or a full-fidelity particle-graph / `quarks.nodes` editor (a small honest subset, if any, must be clearly labeled as such and is not required).
- Loading official demo JSON, Unity Shuriken imports, or any third-party / copyrighted textures or effects.
- WebGPU renderer, `QuarksCompositor`, and GPU compute paths as a requirement.
- Paid APIs, `VITE_*` secrets, auth, routing, deploy, a new GitHub repo, or changes outside `apps/three-quarks-vfx/`.
- Shared monorepo workspace deps. Merging the PR. Implying this app is official three.quarks or quarks.art.

## Outcome-oriented tasks
1. Scaffold Vite React-TS under `apps/three-quarks-vfx/`, add `bunfig.toml` and `.gitignore`, install with Bun (after the bunfig), init shadcn, and add three / three.quarks / quarks.r3f / r3f / drei with a three.js version that meets the peer range.
2. Build the four original presets, the orbiting canvas with `QuarksProvider` + `ParticleSystem`, procedural particle textures, and shadcn controls for emission, color, size, and lifetime (plus play / pause / restart).
3. Add local screenshot and short-clip capture (canvas PNG + MediaRecorder), with downloads only — no upload.
4. Write `bun test` coverage for the preset catalog, parameter application to a particle-system config, capture helpers, and “no secrets in the client bundle.”
5. Add Playwright screenshot capture of the running app, record a short video (under 15 MB), and open exactly one PR with both artifacts attached. Do not merge.

## Stack
- **Bun** — runtime, package manager, scripts, and tests (repo rule).
- **Vite + React + TypeScript** — official one-screen scaffold.
- **shadcn/ui + Tailwind** — preset picker and emission / color / size / lifetime controls.
- **three.js + three.quarks + quarks.r3f + @react-three/fiber + drei** — documented particle runtime, provider, orbit camera, and canvas. Pin `three` to a version `>= 0.182.0`.
- **Playwright** — screenshot validation of the running UI (plus a manually or script-recorded video attached to the PR).

## Secrets
None required. Do not add API keys, `VITE_*` secrets, or a remote VFX service. Do not commit tokens.

## License limits
three.quarks, quarks.r3f, and quarks.core are **MIT**. This lab is original work in the monorepo and is **not** the official quarks.art editor. Reuse upstream source only with attribution and the MIT notice. Presets, gradients, and particle sprites must be original. Do not copy official demo scenes, editor UI, or Unity assets. The demo is not affiliated with Forrest Sun / Alchemist0823 or quarks.art.

## Deferred
- WebGPU / `three.quarks/webgpu`, soft particles, lit mesh particles, and texture-atlas animation — not needed for the four presets.
- JSON export/import compatible with the official editor, Unity Shuriken import, and a node graph — out of scope on purpose.
- Cloudflare Pages preview wiring — optional later.

## Source
https://github.com/Alchemist0823/three.quarks  
npm: https://www.npmjs.com/package/three.quarks  
React bindings: https://www.npmjs.com/package/quarks.r3f  
Bookmark (approval source): https://x.com/0xCarrera/status/2126685074389159995
