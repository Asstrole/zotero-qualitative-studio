<div align="center">

<img src="docs/aporia-atelier-pill.svg" width="308" alt="Aporia Atelier">
<br>
<img src="docs/aporia-atelier-orb.svg" width="140" alt="Aporia Atelier Emblem (Beta)">
<br>
<img src="docs/release-date-badge.svg" height="26" alt="Public Beta · Zotero 7–11 &amp; Obsidian">

<h1>Qualitative Studio</h1>

<img src="docs/layer-badge.svg" height="26" alt="L1.5 · CAQDAS">

<p><strong>Layer 1.5 · CAQDAS Workbench Suite Plugin for Aporia Atelier</strong><br>
<sub>Zotero 7–11 · <code>v1.0.8</code> · Local-First · Verbatim-Grounded · Companion: <a href="https://github.com/Asstrole/obsidian-qualitative-studio">Obsidian Edition</a></sub></p>

<p><sub><a href="https://github.com/Asstrole/obsidian-taxonomy-zotero-sync">L0 · Zotero Desk</a> · <a href="https://github.com/Asstrole/zotero-library-sentinel">L0 · Sentinel</a> · <a href="https://github.com/Asstrole/zotero-taxonomy-notetaker">L1 · Note-Taker</a> · <strong>L1.5 · Qualitative</strong> · <a href="https://github.com/Asstrole/zotero-taxonomy-triage">L2 · Triage</a> · <a href="https://github.com/Asstrole/zotero-taxonomy-constellation">L3 · Constellation</a> · <a href="https://github.com/Asstrole/zotero-evidence-loom">L3.5 · Loom</a> · <a href="https://github.com/Asstrole/zotero-citation-provenance">L4 · Provenance</a> · <a href="https://github.com/Asstrole/zotero-atelier-organon">L5 · Organon</a> · <a href="https://github.com/Asstrole/obsidian-vault-fleet-sync">Fleet Sync</a> · <a href="https://github.com/Asstrole/aporia-atelier-mcp">MCP</a></sub></p>

<p><sub><strong>Jump to:</strong> <a href="#whats-new-in-v107">What's New</a> · <a href="#key-capabilities">Features</a> · <a href="#60-second-quick-start">60s Demo &amp; Quick Start</a> · <a href="#zotero-only-vs-hybrid-zotero--obsidian">Zotero vs. Hybrid</a> · <a href="#privacy--network-disclosure">Privacy &amp; Security</a> · <a href="TESTING.md">Testing &amp; Status</a> · <a href="#citing-in-academic-work-apa-7th--bibtex">Cite (APA 7)</a> · <a href="CHANGELOG.md">Changelog</a></sub></p>

</div>

<!-- AA_BETA_CALLOUTS_START -->
<table>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-beta-alert.svg" width="72" alt="Beta Alert"></td>
    <td valign="middle"><strong>ALERT:</strong> This software is in <strong>Public Beta</strong>. Core workflows are feature-complete and heavily tested, though rough edges may remain: back up your vault and Zotero library first, and press <code>F4</code> (<strong>Organon Suite Doctor</strong>) or use the built-in reporting tools to file PII-scrubbed feedback effortlessly.</td>
  </tr>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-suite-install.svg" width="72" alt="Suite Quick Install"></td>
    <td valign="middle"><strong>NOTE:</strong> Bootstrap <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage</strong> via <strong>BRAT</strong> (or a GitHub Release <code>.xpi</code> / <code>.zip</code>), then copy companion BRAT slugs in 1 click (or download Zotero <code>.xpi</code> releases) from <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage&#39;s Command Center (Cockpit Tab)</strong>. Suggestions and feedback are encouraged for future updates.</td>
  </tr>
</table>
<!-- AA_BETA_CALLOUTS_END -->

**Layer 1.5 of the Aporia Atelier Suite**: bring 100% offline **CAQDAS** (Computer-Assisted Qualitative Data Analysis) directly inside **Zotero 7–11** with a 6-tab qualitative studio (`Codebook & segments`, `Analytical memos`, `Media & transcript`, `Matrix & saturation`, `Triangulation`, and `REFI-QDA (.qdpx)`).

Shares byte-identical pure-JS engines (`qda-core.js`, `transcript-core.js`, `qdpx-core.js`, `irb-shield-core.js`) with [`obsidian-qualitative-studio`](https://github.com/Asstrole/obsidian-qualitative-studio) (`cmp -s` verified).

### What's New in v1.0.8

- **`Codebook` & Sparse `Triangulation` Theme `🧭 Search Literature`:** Pivot any selected `#code/subcode` branch in **`Codebook & segments`** or zero/sparse literature theme in **`Triangulation`** straight into **[Library Sentinel (`zotero-library-sentinel`)](https://github.com/Asstrole/zotero-library-sentinel)** OpenAlex literature discovery.
- **2-Way `🟣 + UV Skim` Optical Lens (`aporia-uv-lens.json`) & Synced `[?]` Studio Guide (`api._rev = 10`):** Pin or unpin active `#code` themes into the portable 4-channel **`UV Skim`** Optical Lens (`aporia-uv-lens.json`, shared across Zotero PDF/Snapshot Readers, Note-Taker, Taxonomy Triage, and Obsidian via `:23119`), toggle default-OFF 4-channel UV Skim inside the **Transcript Reader**, and browse the refreshed `17`-way `[?]` Studio & Pipeline Architecture Guide (`35`-tool / `8`-resource companion MCP parity).
- **`100%` Zero-`<select>`/`<menulist>` Zotero Avionics Selectors, Live Dark ↔ Light Theme Watcher & 4-Archetype De-Pilling:** Replaced all native `<select>`/`<menulist>` menus across the 6-tab CAQDAS workbench with Dark/Light Zotero Avionics selectors, bound live `bindZoteroThemeWatcher` repainting, and upgraded controls to `5.5px` tactile keys, `4.5px` recessed LCD telemetry chips, and `[● Label | ON/OFF]` LED rockers.
- **Live `.qdc` `6-Bay` Share Kit Synthesis, Hardened IRB Scrubbing, Atomic `.tmp`/`.bak` Atelier Cart & Upgraded `[?]` Studio Guides:** Exposed 0-arg `getQualitativeCodebookPayload()` for instant `/01_Codebook/*.qdc` Share Kit packaging, hardened `irb-shield-core.js` against camelCase & digit-suffixed `@citekey` tokens, synced atomic `.tmp`/`.bak` cross-session `[🛒]` Atelier Cart persistence & the `41`-module in-suite Organon Component Picker, and refreshed `[?]` Visual Studio Guides.

---

## Key Capabilities

1. **Hierarchical `#parent/child` Codebook & Dry-Run Refactoring:** Harvests `<mark>` highlights, `#subcode` chips, Zotero PDF annotations, and child/standalone notes into a 6-level codebook tree with preview-first **Rename / Merge** refactoring, 1-click **`🧭 Search Literature`** OpenAlex discovery in **Library Sentinel**, 2-way **`🟣 + UV Skim`** Optical Lens pinning (`aporia-uv-lens.json`), joined **`[NOTE] [⧉]`** + **`[JUMP PDF] [⧉]`** Dual-Open navigation (opening notes in a tab or new Zotero window with automatic excerpt highlighting), and a **Lincoln & Guba Codebook Evolution Sankey** audit trail.
2. **Waveform-Synced Media & Transcript Coding:** Imports `.vtt`, `.srt`, and Whisper `.json` transcripts into Zotero notes, plays local audio/video attachments at `0.75×–2×` with an interactive SVG waveform scrubber, colored `#code` cue bands, and optional default-OFF 4-channel **`UV Skim`** transcript dimming, plus a `$0.00` synthetic 16-bit PCM Demo Interview.
3. **Co-Occurrence Heatmap & Theoretical Saturation:** Segment- and document-level Jaccard/count co-occurrence heatmaps, saturation plateau tracking, and RFC-4180 CSV export.
4. **Empirical × Literature Triangulation (`Send to Evidence Loom`):** Aligns coded participant quotes alongside **Confirming**, **Extending**, and **Discrepant** Zotero library literature, with **`🧭 Search Literature`** on sparse/zero-literature themes and 1-click handoff directly into **[Evidence Loom (`zotero-evidence-loom`)](https://github.com/Asstrole/zotero-evidence-loom)** and **Colleague Share Kits**.
5. **Air-Gapped Local IRB Pseudonym Shield & REFI-QDA 1.0 (`.qdpx` / `.qdc`):** Keeps participant pseudonym rules strictly inside your local Zotero profile directory (`aporia-irb-shield-local-only.json`, never synced to Zotero Cloud) and exports/imports `.qdpx` projects and `.qdc` codebooks compatible with NVivo, ATLAS.ti, MAXQDA, and Taguette.

---

## 60-Second Quick Start

1. Download **`zotero-qualitative-studio.xpi`** from the [latest GitHub Release](https://github.com/Asstrole/zotero-qualitative-studio/releases/latest).
2. In Zotero 7–11, open **Tools → Plugins → ⚙️ → Install Plugin From File…** and select `zotero-qualitative-studio.xpi`.
3. Open **Qualitative Studio** from the **Aporia Orb** status menu, **`Tools → Aporia Atelier Suite`**, the **`[Orb] Atelier`** item-tree column, or **`Ctrl+Shift+K`**, and click **`🧪 Demo`** (or **`Media & transcript → Load Demo Interview`**) to test hierarchical coding, audio waveform scrubbing, triangulation, and `.qdpx` export immediately with zero configuration.

---

## Zotero-Only vs. Hybrid Zotero + Obsidian

| Workflow | Requirements | What You Get |
|---|---|---|
| **Zotero-Only** | `zotero-qualitative-studio.xpi` | Full 6-tab CAQDAS studio over Zotero notes & PDF highlights, `[NOTE] [⧉]` Dual-Open excerpt jumping, waveform-synced media transcripts, saturation matrices, literature triangulation, local IRB Pseudonym Shield, and REFI-QDA `.qdpx` / `.qdc` exchange. |
| **Hybrid Zotero + Obsidian** | + `obsidian-qualitative-studio` | Byte-identical `qda-core.js`, `transcript-core.js`, `qdpx-core.js` & `irb-shield-core.js` engines (`cmp -s`), round-trip `.qdpx` / `.qdc` codebook portability, and synced `#parent/child` coding via Zotero Desk (`:23119`). |

---

## Privacy & Network Disclosure

| Component | Network Traffic | Data Transmitted |
|---|---|---|
| Codebook indexing, refactoring, co-occurrence matrices, saturation curves, triangulation | **None** (100% local pure JS) | None |
| Media waveform rendering, `.vtt`/`.srt`/Whisper `.json` parsing, synthetic demo `.wav` | **None** (100% local Web Audio / pure JS) | None |
| IRB Pseudonym Shield (`aporia-irb-shield-local-only.json`) | **None** (air-gapped inside local Zotero profile; excluded from Zotero Cloud) | None |
| REFI-QDA 1.0 `.qdpx` & `.qdc` export/import | **None** (pure-JS PKZIP DEFLATE) | None |
| Zotero add-on updater (`manifest.json` `update_url`) | Standard Zotero update check | Standard add-on version check only |

---

## Aporia Atelier Suite

| Layer | Zotero 7–11 Plugin | Obsidian / MCP Companion |
| :---: | :--- | :--- |
| **L0** — Library & Hygiene | [zotero-library-sentinel](https://github.com/Asstrole/zotero-library-sentinel) (`v1.3.15`) | [obsidian-taxonomy-zotero-sync](https://github.com/Asstrole/obsidian-taxonomy-zotero-sync) (`v1.18.16`) |
| **L1** — Coding & Note Highlights | [zotero-taxonomy-notetaker](https://github.com/Asstrole/zotero-taxonomy-notetaker) (`v1.16.12`) | [obsidian-taxonomy-notetaker](https://github.com/Asstrole/obsidian-taxonomy-notetaker) (`v1.16.13`) |
| **L1.5** — Plain-Markdown & Zotero CAQDAS | **zotero-qualitative-studio** (`v1.0.8`, *this repo*) | [obsidian-qualitative-studio](https://github.com/Asstrole/obsidian-qualitative-studio) (`v1.3.13`) |
| **L2** — Verbatim Taxonomy Triage & Command Center | [zotero-taxonomy-triage](https://github.com/Asstrole/zotero-taxonomy-triage) (`v1.32.13`) | [obsidian-taxonomy-triage](https://github.com/Asstrole/obsidian-taxonomy-triage) (`v1.33.13`) |
| **L3** — Cross-Corpus Epistemic Synthesis | [zotero-taxonomy-constellation](https://github.com/Asstrole/zotero-taxonomy-constellation) (`v1.6.13`) | [obsidian-taxonomy-constellation](https://github.com/Asstrole/obsidian-taxonomy-constellation) (`v1.12.14`) |
| **L3.5** — Manuscript Loom & R&R Studio | [zotero-evidence-loom](https://github.com/Asstrole/zotero-evidence-loom) (`v1.0.8`) | [obsidian-evidence-loom](https://github.com/Asstrole/obsidian-evidence-loom) (`v1.4.13`) |
| **L4** — Citation Provenance & Retraction Shield | [zotero-citation-provenance](https://github.com/Asstrole/zotero-citation-provenance) (`v1.1.13`) | [obsidian-citation-provenance](https://github.com/Asstrole/obsidian-citation-provenance) (`v1.7.13`) |
| **L5** — AI Workbench, Fleet & MCP | [zotero-atelier-organon](https://github.com/Asstrole/zotero-atelier-organon) (`v1.1.12`) | [obsidian-atelier-organon](https://github.com/Asstrole/obsidian-atelier-organon) (`v1.0.13`) · [Vault Fleet Sync](https://github.com/Asstrole/obsidian-vault-fleet-sync) (`v2.0.13` · 7 channels) · [MCP](https://github.com/Asstrole/aporia-atelier-mcp) (`v1.2.1` · 35 tools · 8 resources) |

---

## Citing in Academic Work (APA 7th & BibTeX)

Machine-readable citation metadata is available in [`CITATION.cff`](CITATION.cff) (used by GitHub's *Cite this repository* sidebar), and offline test scope plus Public Beta limitations are documented in [`TESTING.md`](TESTING.md).

**APA 7th Edition (§10.10 Computer Software):**
> Aporia Atelier. (2026). *Qualitative Studio for Zotero 7–11* (Version 1.0.8) [Computer software]. https://github.com/Asstrole/zotero-qualitative-studio

**BibTeX:**
```bibtex
@software{aporia_atelier_zotero_qualitative_studio_2026,
  author  = {{Aporia Atelier}},
  title   = {Qualitative Studio for Zotero 7--11},
  version = {1.0.8},
  year    = {2026},
  url     = {https://github.com/Asstrole/zotero-qualitative-studio},
  license = {MIT}
}
```

**Sample Methods-Section Transparency Note (adapt as needed):**
> Qualitative coding, reflexive analytical memoing, and literature triangulation were conducted locally inside Zotero using *Qualitative Studio for Zotero 7–11* (Aporia Atelier, 2026) with local participant pseudonymization, codebook evolution audit logging, and REFI-QDA 1.0 (`.qdpx`) archival export.

## Development & Verification

```bash
node --test test/*.test.js
PII_PATTERNS_FILE=/path/to/.pii-patterns python3 build.py
```

Licensed under the [MIT License](LICENSE).
