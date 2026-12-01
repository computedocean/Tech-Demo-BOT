# Pack desk

A single-screen desk that packs a bundled synthetic sample, or files you drop, with the local [`repomix`](https://github.com/yamadashy/repomix) package (MIT).

This demo is not affiliated with Repomix or repomix.com and is not a clone of the official web UI. It does not fetch remote repositories.

```bash
bun install
bun run dev
```

Open the printed local URL. The file tree, token counts, and XML preview render from a committed precomputed pack of `sample-repo/` before any live pack. **Pack sample** calls documented `runCli` on that directory.

The official Repomix engine asks for Node >= 22. In this app the pack endpoint runs inside the Vite process started by `bun run dev` (verified with Bun and with Node 22). If `repomix` fails to load under Bun, that endpoint shells out to `node server/pack-worker.mjs` and the rest of `bun run dev` stays the same. Compress uses Repomix’s experimental Tree-sitter extraction; if the WASM step fails, the desk shows the error and keeps the uncompressed pack.

No API keys. Nothing is deployed from this folder.
