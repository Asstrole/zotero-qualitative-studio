# Testing & Quality Assurance — Qualitative Studio for Zotero 7–11

## Offline Unit & Static Compliance Suite

Run the zero-network Node.js test suite and static package validator:

```bash
node --test test/*.test.js
python3 build.py
```

### What Is Verified
- **Manifest & Zotero 7–11 Compatibility:** Verifies `zotero-qualitative-studio@asstrole`, `strict_min_version: "6.999"`, `strict_max_version: "11.*"`, and `update.json` SHA-512 integrity.
- **Static Security & Hygiene Gates (`build.py`):** Verifies valid XML across all `.xhtml` and `.svg` files, valid `prefs.js` syntax, zero unsafe HTML sinks, zero CSS `!important` or `text-decoration`, zero bare `fetch`, zero regex lookbehinds, and zero PII across all repository files.
- **Shared Core Parity:** Byte-identical `qda-core.js`, `transcript-core.js`, `qdpx-core.js`, `irb-shield-core.js`, `pipeline-guide-core.js`, and `pipeline-guide-zotero.js`.
- **End-to-End Functional Coverage:** Zotero Note HTML ↔ Coded Markdown conversion, cascade code rename/merge HTML rewriting, PDF annotation + transcript + memo harvesting, Empirical × Literature Triangulation, synthetic 16-bit PCM WAV demo generation, fail-closed IRB Pseudonym Shield scrubbing, and REFI-QDA 1.0 `.qdpx` / `.qdc` round-trip.
