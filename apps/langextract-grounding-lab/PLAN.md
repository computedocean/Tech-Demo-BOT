# langextract-grounding-lab

## Goal
Ship a single-user Bun + Vite React **grounding lab**: the user pastes messy text or picks a bundled synthetic sample, defines or edits a few-shot schema, runs extraction, inspects **source-grounded character spans** in the original text with an interactive entity sidebar, and exports **LangExtract JSONL** — fully usable offline on fixtures and a deterministic local fallback, with no API key and no Python required on the default path.

## Reality check
Verified 2026-11-30 from [google/langextract](https://github.com/google/langextract) (PyPI [langextract](https://pypi.org/project/langextract/) **1.7.2**, Python >= 3.10). GitHub SPDX and the repo `LICENSE` are **Apache-2.0**. Last push on `main` at verification: **2026-12-01T02:45:21Z** (Mon Nov 30, 2026, 8:45 PM America/Chicago). About **39,412** GitHub stars at verification. Description: a Python library for extracting structured information from unstructured text using LLMs with precise source grounding and interactive visualization. Official sources used for this plan: the [README](https://github.com/google/langextract/blob/main/README.md), [langextract/core/data.py](https://github.com/google/langextract/blob/main/langextract/core/data.py), [langextract/data_lib.py](https://github.com/google/langextract/blob/main/langextract/data_lib.py), [langextract/io.py](https://github.com/google/langextract/blob/main/langextract/io.py), [langextract/visualization.py](https://github.com/google/langextract/blob/main/langextract/visualization.py), and [langextract/factory.py](https://github.com/google/langextract/blob/main/langextract/factory.py).

**Documented Python API (do not invent names).** Import `langextract as lx`. A task is a `prompt_description` string plus `examples: list[lx.data.ExampleData]`. Each `ExampleData` has `text` and `extractions: list[lx.data.Extraction]`. Each `Extraction` is constructed with `extraction_class`, `extraction_text`, and optional `attributes` (a `dict[str, str | list[str]]`). Examples should use **verbatim** `extraction_text` from the example `text`, in order of appearance (LangExtract warns on prompt alignment otherwise). Run:

`result = lx.extract(text_or_documents=..., prompt_description=..., examples=..., model_id=...)`

`lx.extract` also accepts optional `api_key=...`. The result is an `lx.data.AnnotatedDocument` with `document_id`, `text`, and `extractions`. Each extraction may carry `char_interval`, `alignment_status`, `extraction_index`, `group_index`, `description`, and `attributes`.

**Grounding.** `char_interval` is an `lx.data.CharInterval` with **`start_pos` inclusive** and **`end_pos` exclusive**, or **`None`** when the extraction could not be located in the source (paraphrase, hallucination, or alignment miss). Keep grounded rows with `[e for e in result.extractions if e.char_interval]`. Visualization further requires both `start_pos` and `end_pos` to be non-`None`. For exact matches, `text[start_pos:end_pos]` equals the aligned span; official `alignment_status` values are `match_exact`, `match_greater`, `match_lesser`, and `match_fuzzy`.

**JSONL.** `lx.io.save_annotated_documents([result], output_name=..., output_dir=...)` writes one `AnnotatedDocument` JSON object per line via `data_lib.annotated_document_to_dict`. Private fields (including `token_interval`) are **omitted**. A line has this shape (nulls included when unset), as locked by `tests/data_lib_test.py`:

```json
{
  "document_id": "docA",
  "text": "…",
  "extractions": [
    {
      "extraction_class": "symptom",
      "extraction_text": "headache",
      "char_interval": {"start_pos": 24, "end_pos": 32},
      "alignment_status": "match_exact",
      "extraction_index": 2,
      "group_index": 0,
      "description": null,
      "attributes": null
    }
  ]
}
```

`lx.visualize("results.jsonl")` (or an `AnnotatedDocument`) builds official interactive HTML from the **first** JSONL document, highlighting only valid grounded spans. This demo should **reimplement the idea in shadcn/React** (source highlights + sidebar), not ship or clone the official HTML/CSS/JS. The official visualization payload uses `class`, `text`, `startPos`, `endPos`, and attributes — useful as a concept, not a required JS contract for our UI.

**Live models.** Cloud Gemini/OpenAI need a key; Ollama does not. README documents `LANGEXTRACT_API_KEY`. `langextract.factory` also resolves Gemini keys from **`GEMINI_API_KEY` first**, then `LANGEXTRACT_API_KEY`. This demo’s optional sidecar must keep keys **server-side only**. Default path stays offline.

**This demo is not official LangExtract and is not affiliated with Google.** The README disclaimer states LangExtract is **not an officially supported Google product**. Health-related use is also subject to the [Health AI Developer Foundations Terms of Use](https://developers.google.com/health-ai-developer-foundations/terms). Bundled texts must be **original and synthetic**. Any clinical-style sample must be clearly fictional, contain **no real PHI**, and must not be presented as a medical device or real patient record. Do not copy official Romeo and Juliet / Gutenberg passages or upstream example corpora into the app.

## Single-user MVP
- Scaffold with `bunx create-vite` (React + TypeScript). Add `bunfig.toml` with `[install]` and `minimumReleaseAge = 259200` **before** any install, then `bun install`.
- Init shadcn/ui with a minimalist preset (Nova or the closest available preset).
- Add a `.gitignore` covering `node_modules`, `dist`, `.vite`, `.env`, `.env.local`, and local sidecar caches. Commit `.env.example` with **empty** server-only names only (no values), including `GEMINI_API_KEY=` and `LANGEXTRACT_API_KEY=` — never `VITE_*` keys.
- One-page **grounding lab**:
  1. **Source text.** A paste area, plus bundled **original synthetic** samples (at least a meeting-notes snippet, a job post, and a clearly labeled fictional clinical-style note). No copyrighted literature, no third-party datasets, no real PHI.
  2. **Schema + examples.** The user can view and edit a `prompt_description` and a small list of `ExampleData`-shaped examples (`text` + `extractions` with `extraction_class`, `extraction_text`, optional `attributes`). Ship a few starter schemas (e.g. people / companies / dates / action items, or similar) as original examples whose `extraction_text` is verbatim in the example `text` and listed in appearance order. Validate: require a prompt, at least one example, non-empty `extraction_class` / `extraction_text`; warn when an example `extraction_text` is not a verbatim substring of that example’s `text` (prompt-alignment idea, not an invented API).
  3. **Run extraction.** Default is **Offline / Mock**, clearly labeled. For a bundled sample, load a **precomputed LangExtract-format fixture** (`AnnotatedDocument` / JSONL fields above) that already has exact `char_interval` grounding. For custom pasted text, run a **deterministic local fallback**: find verbatim occurrences of example `extraction_text` values (and/or simple class-consistent literal patterns derived from the examples) in the source, set `char_interval.start_pos` / `end_pos` (exclusive end) and `alignment_status: "match_exact"` when a span is found, and leave `char_interval` **null** when it is not. Do not call a network model on this path. No Python is required.
  4. **Grounded view + entity sidebar.** Highlight grounded spans in the source (`char_interval` with both positions set). A sidebar lists entities by `extraction_class` (filter/toggle classes), shows `extraction_text`, `attributes`, and the interval, and click-to-inspect / highlight the corresponding span. Do not highlight ungrounded rows (`char_interval` null or missing positions); they may appear in the list as ungrounded. For exact fixtures, `text.slice(start_pos, end_pos)` must equal the source slice used for the highlight.
  5. **JSONL export.** Download one or more documents as `.jsonl` matching the documented `save_annotated_documents` dict: `document_id`, `text`, `extractions[]` with `extraction_class`, `extraction_text`, `char_interval` (`{start_pos, end_pos}` or `null`), `alignment_status` (official enum string or `null`), `extraction_index`, `group_index`, `description`, `attributes`. Omit `token_interval`.
  6. **Optional live sidecar, off by default.** Only when a **server-side** `GEMINI_API_KEY` or `LANGEXTRACT_API_KEY` is set may a small Python sidecar (or a Bun server route that invokes it) call documented `lx.extract` and return an `AnnotatedDocument`. Never put either key in `VITE_*` or the client bundle. If the keys are unset or the sidecar / Python / `langextract` package is missing, **stay on the offline path** or show a clear error and fall back cleanly — `bun install && bun run dev` must not require Python. Do not vendor LLM weights or add `langextract` to the Bun `package.json` install. Document sidecar setup separately (Python >= 3.10, `pip install langextract`, env vars). Prefer the official `model_id` documented in the README at implementation time; do not hard-code a paid plan.
  7. Footer: **independent demo, not affiliated with Google**, not official LangExtract, **not an officially supported Google product**, offline/mock by default, sample texts are synthetic (clinical-style notes are fictional; not for clinical use). Attribute **LangExtract, Apache-2.0**, and link https://github.com/google/langextract. No Google logos or endorsement branding.
- `bun install && bun run dev` from `apps/langextract-grounding-lab/` must run with **no secrets**, **no Python**, and no network requirement after install. Self-contained `package.json`; no monorepo workspace dependencies.
- **Tests (required):** `bun test` covering at least: (a) **offline fixture extraction and exact character-span grounding** — loading a bundled fixture yields extractions whose `char_interval.start_pos` / `end_pos` satisfy `text.slice(start, end) ===` the expected grounded substrings (exclusive end); ungrounded rows have `char_interval` null and are not treated as highlightable; (b) **schema/example validation and custom-text offline handling** — invalid schema/examples are rejected or warned as specified; a custom source that contains a verbatim example `extraction_text` gets a `match_exact` interval; a source that does not gets a null interval without calling a live API; (c) **JSONL export** serializes documented fields only (including nulls for unset `char_interval` / `alignment_status` / `attributes` as in the official dict), one document per line, no `token_interval`; (d) **no secrets / `VITE_*` keys in the client bundle**, and the live adapter is **off by default** when `GEMINI_API_KEY` (and `LANGEXTRACT_API_KEY`) is unset (no network call on the default path).
- **Validation:** Playwright captures **at least one screenshot** of the running UI (source with highlighted spans, entity sidebar, and schema or export controls visible). The PR also includes **at least one video** (under 15 MB) of switching samples or pasting text, editing the schema or examples, inspecting highlighted spans and the entity sidebar, and exporting JSONL. Attach both to **exactly one PR**. Do not commit large videos. **Do not merge the PR.**

## Explicitly out of scope
- Bundling Python, pip, Ollama, or LLM weights into `bun install`, or requiring Python for the default dev path.
- Using official literary/clinical example corpora, real PHI, or copyrighted source text.
- Cloning the official `lx.visualize` HTML skin, auth, multi-user storage, deploy, a new GitHub repo, or changes outside `apps/langextract-grounding-lab/`.
- Implying Google affiliation or clinical fitness. Shared monorepo workspace deps. Merging the PR.

## Outcome-oriented tasks
1. Scaffold Vite React-TS under `apps/langextract-grounding-lab/`, add `bunfig.toml` and `.gitignore`, install with Bun (after the bunfig), init shadcn, and vendor original synthetic samples plus precomputed LangExtract-format JSONL fixtures.
2. Build the paste/sample picker, schema/example editor with validation, offline fixture runner, deterministic custom-text aligner, source-span highlights, entity sidebar, and JSONL export.
3. Add an optional server-side-only Python sidecar / route gated on `GEMINI_API_KEY` or `LANGEXTRACT_API_KEY` (off by default), with clean fallback when unset or unavailable. Commit empty `.env.example` names only.
4. Write `bun test` coverage for fixture span alignment, schema validation and custom-text fallback, JSONL field serialization, and “no keys / live adapter off by default.”
5. Add Playwright screenshot capture of the running app, record a short video (under 15 MB), and open exactly one PR with both artifacts attached. Do not merge.

## Stack
- **Bun** — runtime, package manager, scripts, and tests (repo rule).
- **Vite + React + TypeScript** — official one-screen scaffold.
- **shadcn/ui + Tailwind** — source pane, schema editor, span highlights, sidebar, and export controls.
- **Optional Python 3.10+ sidecar** (`langextract` / `lx.extract`) — live path only, not part of `bun install`.
- **Playwright** — screenshot validation of the running UI (plus a manually or script-recorded video attached to the PR).

## Secrets
None required for the default path. Optional `GEMINI_API_KEY` and/or `LANGEXTRACT_API_KEY` stay in the **server** environment, are off by default, and are never `VITE_*` or present in client bundles. Do not commit tokens. Do not pass `api_key` from the browser.

## License limits
LangExtract is **Apache-2.0**. This lab is original work in the monorepo and is **not** an official Google product. Reuse upstream source only with attribution and the Apache-2.0 notice. Bundled texts and fixtures must be original and synthetic. Do not imply Google affiliation. Do not present the clinical-style sample as real medical data. Anyone who enables the live sidecar must comply with Gemini / provider terms and, for health-related use, the Health AI Developer Foundations Terms of Use.

## Deferred
- Ollama / OpenAI / Vertex live providers, `output_schema` constrained decoding, and long-document chunking / multi-pass recall — a single env-gated Gemini sidecar is enough if implemented.
- Shipping official `lx.visualize` HTML, batched Vertex jobs, and persistent multi-doc workspaces — out of scope on purpose.
- Cloudflare Pages preview wiring — optional later.

## Source
https://github.com/google/langextract  
PyPI: https://pypi.org/project/langextract/  
Bookmark (approval source): https://x.com/RoundtableSpace/status/2126620868013109740
