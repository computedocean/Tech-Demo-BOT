# repomix-pack-desk

## Goal
Ship a single-user Bun + Vite React **pack desk**: the user loads a bundled original synthetic sample repo or drops local files, runs **Repomix locally** with documented style / compress / include / ignore controls, inspects a file tree with per-file and total token counts plus a packed-output preview, and downloads the packed file — fully offline, with no secrets and no remote repository fetching.

## Reality check
Verified 2026-12-01 from [yamadashy/repomix](https://github.com/yamadashy/repomix) (homepage [repomix.com](https://repomix.com), npm [repomix](https://www.npmjs.com/package/repomix) **1.19.0**). GitHub SPDX and the repo `LICENSE` are **MIT** (copyright Kazuki Yamada). Last push on `main` at verification: **2026-12-01T19:42:54Z** (Tue Dec 1, 2026, 1:42 PM America/Chicago). About **29,561** GitHub stars at verification. Official sources used for this plan: the [README](https://github.com/yamadashy/repomix/blob/main/README.md) “Using Repomix as a Library” and configuration sections, [src/index.ts](https://github.com/yamadashy/repomix/blob/main/src/index.ts), [src/core/packager.ts](https://github.com/yamadashy/repomix/blob/main/src/core/packager.ts), [src/cli/types.ts](https://github.com/yamadashy/repomix/blob/main/src/cli/types.ts), [src/config/configSchema.ts](https://github.com/yamadashy/repomix/blob/main/src/config/configSchema.ts), and [src/cli/actions/defaultAction.ts](https://github.com/yamadashy/repomix/blob/main/src/cli/actions/defaultAction.ts).

**Documented library API (do not invent names).** The official Node entry is:

```ts
import { runCli, type CliOptions } from 'repomix';
const result = await runCli(['.'], process.cwd(), options);
return result.packResult;
```

`runCli(directories, cwd, options)` is the documented high-level path (same options as the CLI). The package also exports **`pack(rootDirs, config, progressCallback?, overrideDeps?, explicitFiles?, options?)`**, which returns a **`PackResult`**. `runDefaultAction` wraps `pack` and returns `{ packResult }`. Prefer `runCli` with a `CliOptions` object, or `pack` plus `loadFileConfig` / `mergeConfigs` if a merged `RepomixConfigMerged` is required. Do not invent a different pack wrapper.

Documented `CliOptions` used by this demo (comma-separated strings, as the CLI documents):

- `style`: official `RepomixOutputStyle` picklist is **`xml` | `markdown` | `json` | `plain`** (default `xml`). Default output file names are `repomix-output.xml` / `.md` / `.txt` / `.json`.
- `compress`: boolean (default `false`). Tree-sitter “intelligent code extraction” of essential structure; README marks this **experimental**.
- `include`: glob patterns (CLI: comma-separated, e.g. `"src/**/*.js,*.md"`; config file: `include: string[]`).
- `ignore`: additional exclude globs (CLI: `-i, --ignore`; config: `ignore.customPatterns: string[]`). `ignore.useGitignore`, `useDotIgnore`, and `useDefaultPatterns` default to `true`.
- `output`: output file path (use a path inside the isolated work dir; `stdout: true` or `output: '-'` writes to process stdout — awkward for a server, so prefer a temp file and read it back).
- `quiet: true` is appropriate for a server call. `tokenCountEncoding` defaults to **`o200k_base`** (`tokenCount.encoding` in config).
- **Do not** pass `remote`, `mcp`, or skill-generation flags.

**`PackResult` fields to use (do not invent others):** `totalFiles`, `totalCharacters`, `totalTokens`, `fileCharCounts`, `fileTokenCounts` (a `Record<path, number>`), plus `skippedFiles` / `suspiciousFilesResults` if the UI wants to surface skipped or flagged paths. There is **no** official “token savings” field. To show savings when compress is enabled, run the pack **twice** (or compare a cached uncompressed `totalTokens` with the compressed run) and display the difference. Packed **text** is written to the output file, not returned as a `PackResult` property — read the file you set in `output`.

`pack` also accepts `PackOptions.confineToBaseDir` (drops discovered files that resolve outside the base dir). It is **off by default**; this demo **must turn it on** when packing user-dropped files in the sandbox.

Official engine is **`node: >=22.0.0`**. README lists Bun as a CLI install method; this monorepo uses Bun. Invoke `repomix` only from a **local dev-server** endpoint (do not import it in the browser bundle). Keep `tinypool` and Tree-sitter WASM unbundled on the server (compress needs `web-tree-sitter.wasm`). If compress fails because WASM cannot load, show a clear error and still allow an uncompressed pack.

The library can clone a remote GitHub repo via `CliOptions.remote` / `runRemoteAction`. **This demo must never do that.** No remote URLs, no shorthand repo clones, no network fetches of other projects.

**This demo is not affiliated with Repomix or repomix.com and is not a clone of the official web UI.** Bundled sample files must be original and synthetic.

## Single-user MVP
- Scaffold with `bunx create-vite` (React + TypeScript). Add `bunfig.toml` with `[install]` and `minimumReleaseAge = 259200` **before** any install, then `bun install`.
- Init shadcn/ui with a minimalist preset (Nova or the closest available preset).
- Add **`repomix`** as a **server-side** dependency of this app only. Add a `.gitignore` covering `node_modules`, `dist`, `.vite`, `.env`, `.env.local`, and local pack/temp dirs. No API keys; do not add `VITE_*` secrets.
- One-page **pack desk**:
  1. **Bundled sample repo.** Commit a small, original, synthetic multi-file TS/React project under the app (e.g. `sample-repo/`) — a handful of source files, not a real third-party codebase. Also commit a **precomputed pack** of that sample (at least the default XML style, uncompressed) so the UI can render the file tree, token counts, and packed preview **immediately** with zero network, zero secrets, and zero remote fetching. A “Pack now” / “Run Repomix” action still runs the real local `repomix` package against the sample directory so live packing is demonstrable.
  2. **Local file drop (optional).** The user may drop or pick files from their machine. Stage them only in an **isolated temp directory**, then pack that directory. **Never** read arbitrary paths outside the bundled sample dir or that staged temp dir.
  3. **Path sanitization (required).** For every dropped relative path: reject `..` segments, absolute paths, NUL bytes, and symlinks (or refuse to follow them). Resolve the staged path and confirm it stays inside the temp root. Enforce modest caps (keep them low — e.g. tens of files and a few megabytes total, well under Repomix’s default `input.maxFileSize` of 50 MB). After packing (and on error), **delete the temp directory**. When packing dropped files, pass documented `confineToBaseDir: true` if using `pack`, and never set `remote`.
  4. **Documented controls.** Output **style**: XML, Markdown, and plain (`xml` / `markdown` / `plain`; official `json` may be offered as a fourth documented style, but is not required). **Compress** toggle (`compress: true` / `output.compress`). When compress is on and both token totals are available, show **token savings** (uncompressed `totalTokens` minus compressed `totalTokens`) and a short note that compress is Repomix’s experimental Tree-sitter extraction. **Include** and **ignore** glob fields mapped to documented `include` and `ignore` / `ignore.customPatterns`. Re-running updates the tree, totals, and preview.
  5. **Results.** A file tree built from `fileTokenCounts` / `fileCharCounts` (and `totalTokens` / `totalFiles`). A packed-output preview of the file written to `output`. A one-click **local download** of that packed file (name it with the official default extension for the selected style). If official security check results or `skippedFiles` appear, they may be listed; do not ignore unsafe-path errors.
  6. Footer: **independent demo, not affiliated with Repomix or repomix.com**, not a clone of the official web UI, offline/local only, sample files are original/synthetic, **does not fetch remote repositories**. Attribute **Repomix, MIT**, and link https://github.com/yamadashy/repomix.
- `bun install && bun run dev` from `apps/repomix-pack-desk/` must run with **no secrets**, no paid APIs, and no network requirement after install (the precomputed pack must render even before a live pack). Self-contained `package.json`; no monorepo workspace dependencies.
- **Tests (required):** `bun test` covering at least: (a) **bundled sample + precomputed pack integrity and real local packing** — the committed sample repo and precomputed pack exist and parse; invoking the documented `runCli` or `pack` API on the sample directory returns a `PackResult` whose `totalTokens` / `fileTokenCounts` are present and whose output file is non-empty; (b) **include/ignore and compress** — include/ignore globs change which paths appear in `fileTokenCounts`; enabling compress changes packed output and `totalTokens`, and a savings figure can be computed from two documented totals when both runs succeed; (c) **dropped-file path sanitization and temp cleanup** — `..`, absolute paths, and oversized inputs are rejected; a valid drop is staged only under the temp root; the temp dir is removed after the pack (or after a failed attempt); (d) **no secrets or `VITE_*` keys in the client bundle**, and the default path performs **no remote fetch** (no `remote` option, no GitHub clone).
- **Validation:** Playwright captures **at least one screenshot** of the running UI (sample repo loaded, file tree with token counts, and packed preview visible). The PR also includes **at least one video** (under 15 MB) of loading the sample repo, inspecting the tree and token counts, toggling compress or include/ignore filters, dropping/adding a local file or switching output style, and downloading the packed output. Attach both to **exactly one PR**. Do not commit large videos. **Do not merge the PR.**

## Explicitly out of scope
- Remote GitHub URL cloning/fetching (`remote`, shorthand repos, `runRemoteAction`).
- Hosting the official MCP server, Agent Skills generation, watch mode, or a clone of the repomix.com UI.
- Auth, deploy, a new GitHub repo, or changes outside `apps/repomix-pack-desk/`.
- Shared monorepo workspace deps. Merging the PR. Implying affiliation with Repomix.

## Outcome-oriented tasks
1. Scaffold Vite React-TS under `apps/repomix-pack-desk/`, add `bunfig.toml` and `.gitignore`, install with Bun (after the bunfig), init shadcn, add `repomix` as a server dependency, and commit the original sample repo plus a precomputed pack.
2. Build the pack desk UI (tree + token counts, style / compress / include / ignore controls, preview, download) and a local server endpoint that calls documented `runCli` or `pack` only on the sample dir or a sanitized temp dir (`confineToBaseDir: true` for drops).
3. Implement dropped-file validation, size/count caps, isolated staging, and temp cleanup. Never accept `remote`.
4. Write `bun test` coverage for sample/precomputed integrity and live packing, include/ignore/compress behavior, path sanitization and temp cleanup, and “no keys / no remote fetch.”
5. Add Playwright screenshot capture of the running app, record a short video (under 15 MB), and open exactly one PR with both artifacts attached. Do not merge.

## Stack
- **Bun** — runtime, package manager, scripts, tests, and the local pack endpoint (repo rule). Official `repomix` engine is Node >= 22; if the package fails to load under Bun, run that endpoint with Node 22+ without changing the app’s `bun install && bun run dev` workflow more than necessary, and document it.
- **Vite + React + TypeScript** — official one-screen scaffold.
- **shadcn/ui + Tailwind** — tree, controls, preview, and download.
- **repomix (server-side only)** — documented `runCli` / `pack`, `PackResult` metrics, styles, compress, include/ignore.
- **Playwright** — screenshot validation of the running UI (plus a manually or script-recorded video attached to the PR).

## Secrets
None required. Do not add API keys, `VITE_*` secrets, or a remote packing service. Do not commit tokens.

## License limits
Repomix is **MIT**. This desk is original work in the monorepo and is **not** the official repomix.com product. Reuse upstream source only with attribution and the MIT notice. Bundled sample files must be original and synthetic. Do not copy the official website UI. The demo is not affiliated with Kazuki Yamada / yamadashy or repomix.com.

## Deferred
- Official `json` style (documented but not required if XML / Markdown / plain are complete), `output.patterns` per-file compress, token budgets, git diffs/logs, and `--token-count-tree` CLI formatting — a tree from `fileTokenCounts` is enough.
- MCP, remote packing, VS Code / browser extensions, and Docker — out of scope on purpose.
- Cloudflare Pages preview wiring — optional later.

## Source
https://github.com/yamadashy/repomix  
npm: https://www.npmjs.com/package/repomix  
Homepage: https://repomix.com  
Bookmark (approval source): https://x.com/shmidtqq/status/2127416913332482111
