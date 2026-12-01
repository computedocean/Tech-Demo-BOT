"""Optional LangExtract sidecar.

The default lab path never starts this process. It runs only when the dev
server has GEMINI_API_KEY or LANGEXTRACT_API_KEY set and the user opts in.

Setup (not part of bun install):
  Python >= 3.10
  pip install langextract

model_id is the library default documented in lx.extract at implementation
time (gemini-3.5-flash). That is the current default parameter, not a paid plan.
"""

from __future__ import annotations

import json
import os
import sys

# Current default argument of lx.extract, README model selection, 2026-12-01.
DEFAULT_MODEL_ID = "gemini-3.5-flash"


def main() -> int:
    # Drain stdin before any early exit so the parent write does not hit EPIPE.
    try:
        payload = json.load(sys.stdin)
    except Exception:
        payload = None

    key = (os.environ.get("GEMINI_API_KEY") or "").strip() or (
        os.environ.get("LANGEXTRACT_API_KEY") or ""
    ).strip()
    if not key:
        print(json.dumps({"ok": False, "error": "No server API key is configured."}))
        return 2
    try:
        import langextract as lx
        from langextract import data_lib
    except ImportError:
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": "Python package langextract is not installed. Stay on the offline path.",
                }
            )
        )
        return 3

    try:
        if not isinstance(payload, dict):
            raise ValueError("missing request")
        examples = []
        for example in payload["examples"]:
            extractions = []
            for item in example["extractions"]:
                kwargs = {
                    "extraction_class": item["extraction_class"],
                    "extraction_text": item["extraction_text"],
                }
                attributes = item.get("attributes")
                if attributes is not None:
                    kwargs["attributes"] = attributes
                extractions.append(lx.data.Extraction(**kwargs))
            examples.append(lx.data.ExampleData(text=example["text"], extractions=extractions))
        result = lx.extract(
            text_or_documents=payload["text"],
            prompt_description=payload["prompt_description"],
            examples=examples,
            model_id=DEFAULT_MODEL_ID,
            api_key=key,
        )
        document = data_lib.annotated_document_to_dict(result)
        print(json.dumps({"ok": True, "document": document}))
        return 0
    except Exception as exc:  # noqa: BLE001 — surface a redacted message to the lab
        message = str(exc).replace(key, "[redacted]")
        print(json.dumps({"ok": False, "error": message[:500] or "Live extraction failed."}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
