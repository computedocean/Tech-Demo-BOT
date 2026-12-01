# Optional live sidecar

The lab runs offline by default. `bun install` and `bun run dev` do not install Python, `langextract`, or model weights, and they do not read an API key.

Live extraction starts only when both of these are true:

- The user turns on **Try live extraction** and clicks **Run extraction**.
- The dev server process has a non-empty `GEMINI_API_KEY` or `LANGEXTRACT_API_KEY`.

Those names are server-only. Do not put them in `VITE_*` variables. The browser never receives the key.

## Setup

Requires Python >= 3.10.

```bash
python3 -m venv .sidecar
source .sidecar/bin/activate
pip install langextract
export GEMINI_API_KEY="your key"
```

`LANGEXTRACT_API_KEY` is the other name the library checks. If both are set, the sidecar uses `GEMINI_API_KEY` first, matching `langextract.factory`.

Restart `bun run dev` from `apps/langextract-grounding-lab/` so the server process sees the variable. The route `POST /api/extract` then runs `server/sidecar.py`, which calls:

```python
lx.extract(
    text_or_documents=...,
    prompt_description=...,
    examples=...,
    model_id="gemini-3.5-flash",
    api_key=...,
)
```

`gemini-3.5-flash` is the default `model_id` argument of `lx.extract` in the upstream README and `langextract/extraction.py` as of 2026-12-01. It is the library default, not a paid-plan selection.

The sidecar serializes the result with `data_lib.annotated_document_to_dict`, the same dict `lx.io.save_annotated_documents` writes. `token_interval` is omitted.

If the key is unset, Python is missing, or `langextract` is not installed, the route returns an error and the page keeps the offline fixture or literal fallback.

Health-related use of a live model is outside this demo. Anyone who enables the sidecar for health text is responsible for the provider terms, including the [Health AI Developer Foundations Terms of Use](https://developers.google.com/health-ai-developer-foundations/terms). The bundled clinical-style note is fictional and is not for clinical use.
