# Qualitative Studio for Zotero 7–11

<p align="center">
  <img src="docs/aporia-atelier-pill.svg" alt="Aporia Atelier · Layer 1.5 CAQDAS" height="28"/>
  <img src="docs/layer-badge.svg" alt="Layer 1.5 · CAQDAS" height="28"/>
  <img src="docs/release-date-badge.svg" alt="Public Beta" height="28"/>
</p>

<p align="center">
  <img src="docs/bento-beta-alert.svg" alt="Public Beta Notice" width="100%"/>
</p>

**Qualitative Studio (`zotero-qualitative-studio@asstrole`)** brings full offline **Layer 1.5 CAQDAS** (Computer-Assisted Qualitative Data Analysis) directly inside **Zotero 7–11** — sharing byte-identical pure-JS engines (`qda-core.js`, `transcript-core.js`, `qdpx-core.js`, `irb-shield-core.js`) with `obsidian-qualitative-studio`.

## Key Capabilities

1. **Hierarchical `#parent/child` Codebook & Dry-Run Refactoring:** Harvests `<mark>` highlights, `#subcode` chips, PDF annotations, and Zotero child/standalone notes into a nested codebook tree with preview-first **Rename / Merge** refactoring and a **Lincoln & Guba Codebook Evolution Sankey** audit trail.
2. **Waveform-Synced Media & Transcript Coding:** Imports `.vtt`, `.srt`, and Whisper `.json` transcripts into Zotero notes, plays local audio/video attachments at `0.75×–2×` with an interactive SVG waveform scrubber and colored `#code` cue bands, and includes a `$0.00` synthetic 16-bit PCM Demo Interview.
3. **Co-Occurrence Heatmap & Theoretical Saturation:** Segment- and document-level Jaccard/count co-occurrence heatmaps, saturation plateau tracking, and RFC-4180 CSV export.
4. **Empirical × Literature Triangulation (`Send to Evidence Loom`):** Aligns coded participant quotes alongside **Confirming**, **Extending**, and **Discrepant** Zotero library literature, with 1-click handoff directly into **Evidence Loom (`zotero-evidence-loom`)** and **Colleague Share Kits**.
5. **Air-Gapped Local IRB Pseudonym Shield & REFI-QDA 1.0 (`.qdpx` / `.qdc`):** Keeps participant pseudonym rules strictly inside your local Zotero profile directory (`aporia-irb-shield-local-only.json`, never synced to Zotero Cloud) and exports/imports `.qdpx` projects and `.qdc` codebooks compatible with NVivo, ATLAS.ti, MAXQDA, and Taguette.

<p align="center">
  <img src="docs/bento-suite-install.svg" alt="Aporia Atelier Suite Architecture" width="100%"/>
</p>

## Build & Verification

```bash
node --test test/*.test.js
python3 build.py
```

## License

MIT © Aporia Atelier
