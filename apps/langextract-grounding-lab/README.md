# Grounding lab

Independent one-screen desk for source-grounded extractions. It is not official LangExtract and it is not affiliated with Google. [LangExtract](https://github.com/google/langextract) is Apache-2.0 and is not an officially supported Google product.

The default path is offline. Bundled synthetic samples (meeting notes, a job post, and a fictional clinical-style note) load precomputed fixtures. Pasted text is aligned locally to example literals. No API key, Python, or network model is required.

```bash
bun install
bun run dev
```

Open the URL Vite prints (port 5194). Tests:

```bash
bun test
```

Optional live extraction is documented in [docs/SIDECAR.md](docs/SIDECAR.md).
