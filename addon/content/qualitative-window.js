/* Qualitative Studio Standalone Zotero 7–11 CAQDAS Studio UI — Pure DOM Builders (MIT) */
/* global window, document, DOMParser, Blob, URL, Audio, Components, IOUtils, AporiaPipelineGuideZotero */
(function () {
  "use strict";

  const XHTML_NS = "http://www.w3.org/1999/xhtml";

  const TAB_BANNERS = {
    codebook: {
      id: "codebook",
      label: "🌳 Codebook & segments",
      guideTab: "codebook",
      kicker: "LAYER 1.5 · HIERARCHICAL CODING",
      title: "Codebook tree and coded segments",
      desc: "Inspect nested #parent/child codes and Note-Taker marks across Zotero notes and PDF highlights, then rename, merge, or split codes with dry-run diffs.",
      accent: "#e879f9",
    },
    memos: {
      id: "memos",
      label: "📝 Analytical memos",
      guideTab: "memos",
      kicker: "REFLEXIVE INTERPRETATION",
      title: "Analytical memos and Lincoln & Guba dependability",
      desc: "Author and browse #qualitative-memo Zotero notes linked directly to hierarchical #codes and source items.",
      accent: "#c084fc",
    },
    media: {
      id: "media",
      label: "🎙️ Media & transcript",
      guideTab: "media",
      kicker: "TIME-ALIGNED AUDIO & VIDEO",
      title: "Waveform and transcript coding",
      desc: "Import .vtt / .srt / Whisper .json transcripts as Zotero notes, sync playback with local audio/video, scrub the waveform, and code cues in one click.",
      accent: "#38bdf8",
    },
    analytics: {
      id: "analytics",
      label: "📊 Matrix & saturation",
      guideTab: "matrix",
      kicker: "STRUCTURE & NOVELTY TRACKING",
      title: "Co-occurrence matrix and theoretical saturation",
      desc: "Explore segment- or document-level co-occurrence heatmaps, inspect paired excerpts, track saturation plateaus, and export RFC-4180 CSV excerpts.",
      accent: "#34d399",
    },
    triangulation: {
      id: "triangulation",
      label: "⚖️ Triangulation",
      guideTab: "triangulation",
      kicker: "EMPIRICAL × LITERATURE SYNTHESIS",
      title: "Empirical × Literature Triangulation Split Matrix",
      desc: "Place participant quotes and [HH:MM:SS] cues directly beside Confirming, Extending, and Discrepant Zotero literature, then send blocks directly to Evidence Loom.",
      accent: "#38bdf8",
    },
    qdpx: {
      id: "qdpx",
      label: "📦 REFI-QDA (.qdpx)",
      guideTab: "irb-qdpx",
      kicker: "INSTITUTIONAL INTEROPERABILITY",
      title: "REFI-QDA project and codebook exchange",
      desc: "Export and import .qdpx projects or .qdc codebooks compatible with NVivo, ATLAS.ti, MAXQDA, and Taguette — 100% pure JS offline.",
      accent: "#f472b6",
    },
  };

  function el(doc, tag, cls, text) {
    const node = doc.createElementNS(XHTML_NS, tag);
    if (cls) node.setAttribute("class", cls);
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function appendSafeSvg(doc, host, svgMarkup) {
    if (!host || !svgMarkup || typeof DOMParser !== "function") return;
    try {
      const parser = new DOMParser();
      const parsed = parser.parseFromString(svgMarkup, "image/svg+xml");
      const svgRoot = parsed && parsed.documentElement;
      if (svgRoot && svgRoot.nodeName && svgRoot.nodeName.toLowerCase() === "svg") {
        host.appendChild(doc.importNode(svgRoot, true));
      }
    } catch (_) {}
  }

  function renderStudioLogoBentoSVG(theme) {
    const isLight = theme === "light";
    const bg = isLight ? "#f8fafc" : "#0b101b";
    const border = isLight ? "#cbd5e1" : "#24324a";
    const card = isLight ? "#ffffff" : "#111827";
    const bar = isLight ? "#64748b" : "#94a3b8";
    const gid = `zqs-logo-hub-${isLight ? "light" : "dark"}`;
    const stopA = isLight ? "#d946ef" : "#e879f9";
    const stopB = isLight ? "#86198f" : "#a21caf";
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 46" width="76" height="46" role="img" aria-label="Qualitative Studio logo">`,
      `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${stopA}"/><stop offset="100%" stop-color="${stopB}"/></linearGradient></defs>`,
      `<rect x="0.5" y="0.5" width="75" height="45" rx="10" fill="${bg}" stroke="${border}" stroke-width="1"/>`,
      `<rect x="5" y="5" width="28" height="36" rx="7" fill="url(#${gid})"/>`,
      `<circle cx="19" cy="16" r="3.4" fill="#ffffff" opacity="0.96"/>`,
      `<circle cx="13" cy="28" r="2.7" fill="#ffffff" opacity="0.9"/>`,
      `<circle cx="25" cy="28" r="2.7" fill="#ffffff" opacity="0.9"/>`,
      `<line x1="19" y1="19.4" x2="13" y2="25.3" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>`,
      `<line x1="19" y1="19.4" x2="25" y2="25.3" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>`,
      `<path d="M 33 14 C 36.5 14, 36.5 10.2, 40 10.2" fill="none" stroke="${stopA}" stroke-opacity="0.7" stroke-width="1.1"/>`,
      `<path d="M 33 23 L 40 23" fill="none" stroke="#38bdf8" stroke-opacity="0.7" stroke-width="1.1"/>`,
      `<path d="M 33 32 C 36.5 32, 36.5 35.8, 40 35.8" fill="none" stroke="#34d399" stroke-opacity="0.7" stroke-width="1.1"/>`,
      `<rect x="40" y="5" width="31" height="10.5" rx="3.5" fill="${card}" stroke="${stopA}" stroke-opacity="0.55" stroke-width="0.9"/>`,
      `<circle cx="45.5" cy="10.25" r="2.1" fill="${stopA}"/>`,
      `<rect x="50" y="8.8" width="17" height="3" rx="1.5" fill="${bar}" opacity="0.68"/>`,
      `<rect x="40" y="17.75" width="31" height="10.5" rx="3.5" fill="${card}" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="0.9"/>`,
      `<circle cx="45.5" cy="23" r="2.1" fill="#38bdf8"/>`,
      `<rect x="50" y="21.5" width="14" height="3" rx="1.5" fill="${bar}" opacity="0.68"/>`,
      `<rect x="40" y="30.5" width="31" height="10.5" rx="3.5" fill="${card}" stroke="#34d399" stroke-opacity="0.55" stroke-width="0.9"/>`,
      `<circle cx="45.5" cy="35.75" r="2.1" fill="#34d399"/>`,
      `<rect x="50" y="34.25" width="16" height="3" rx="1.5" fill="${bar}" opacity="0.68"/>`,
      `</svg>`,
    ].join("");
  }

  function renderStudioTabBentoSVG(tabId, theme) {
    const isLight = theme === "light";
    const meta = TAB_BANNERS[tabId] || TAB_BANNERS.codebook;
    const bg = isLight ? "#f8fafc" : "#0b101b";
    const cell = isLight ? "#ffffff" : "#111827";
    const stroke = isLight ? "#cbd5e1" : "#24324a";
    const bar = isLight ? "#64748b" : "#94a3b8";
    const acc = meta.accent;
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Tab graphic">`,
      `<rect x="0.5" y="0.5" width="143" height="55" rx="9" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
    ];
    if (tabId === "codebook") {
      parts.push(
        `<line x1="20" y1="15" x2="20" y2="41" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.3"/>`,
        `<line x1="20" y1="28" x2="34" y2="28" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.3"/>`,
        `<line x1="20" y1="41" x2="34" y2="41" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.3"/>`,
        `<rect x="12" y="9" width="60" height="11" rx="3.5" fill="${cell}" stroke="${acc}" stroke-opacity="0.7"/>`,
        `<circle cx="19" cy="14.5" r="2.6" fill="${acc}"/>`,
        `<rect x="25" y="13" width="38" height="3" rx="1.5" fill="${bar}" opacity="0.75"/>`,
        `<rect x="34" y="23" width="54" height="10" rx="3" fill="${cell}" stroke="#38bdf8" stroke-opacity="0.65"/>`,
        `<circle cx="40.5" cy="28" r="2.3" fill="#38bdf8"/>`,
        `<rect x="46" y="26.5" width="34" height="3" rx="1.5" fill="${bar}" opacity="0.65"/>`,
        `<rect x="34" y="36" width="54" height="10" rx="3" fill="${cell}" stroke="#34d399" stroke-opacity="0.65"/>`,
        `<circle cx="40.5" cy="41" r="2.3" fill="#34d399"/>`,
        `<rect x="46" y="39.5" width="28" height="3" rx="1.5" fill="${bar}" opacity="0.65"/>`,
        `<rect x="96" y="9" width="38" height="37" rx="5" fill="${cell}" stroke="${stroke}"/>`,
        `<rect x="102" y="16" width="26" height="4" rx="2" fill="${acc}" opacity="0.35"/>`,
        `<rect x="102" y="24" width="22" height="4" rx="2" fill="#38bdf8" opacity="0.35"/>`,
        `<rect x="102" y="32" width="24" height="4" rx="2" fill="#34d399" opacity="0.35"/>`
      );
    } else if (tabId === "memos") {
      parts.push(
        `<rect x="10" y="8" width="58" height="40" rx="6" fill="${cell}" stroke="${acc}" stroke-opacity="0.65"/>`,
        `<rect x="17" y="15" width="32" height="3.5" rx="1.7" fill="${acc}" opacity="0.8"/>`,
        `<rect x="17" y="23" width="44" height="2.8" rx="1.4" fill="${bar}" opacity="0.55"/>`,
        `<rect x="17" y="30" width="39" height="2.8" rx="1.4" fill="${bar}" opacity="0.45"/>`,
        `<rect x="17" y="37" width="26" height="2.8" rx="1.4" fill="#34d399" opacity="0.6"/>`,
        `<rect x="76" y="10" width="58" height="17" rx="5" fill="${cell}" stroke="#38bdf8" stroke-opacity="0.6"/>`,
        `<circle cx="84" cy="18.5" r="2.6" fill="#38bdf8"/>`,
        `<rect x="91" y="17" width="34" height="3" rx="1.5" fill="${bar}" opacity="0.65"/>`,
        `<rect x="76" y="31" width="58" height="17" rx="5" fill="${cell}" stroke="#34d399" stroke-opacity="0.6"/>`,
        `<circle cx="84" cy="39.5" r="2.6" fill="#34d399"/>`,
        `<rect x="91" y="38" width="28" height="3" rx="1.5" fill="${bar}" opacity="0.65"/>`
      );
    } else if (tabId === "media") {
      const heights = [10, 18, 28, 16, 32, 22, 14, 30, 24, 12, 20, 26, 15, 29, 18, 11];
      parts.push(`<rect x="10" y="9" width="124" height="38" rx="6" fill="${cell}" stroke="${stroke}"/>`);
      parts.push(`<rect x="38" y="11" width="34" height="34" rx="3" fill="#e879f9" opacity="0.18"/>`);
      for (let i = 0; i < heights.length; i++) {
        const h = heights[i];
        const x = 18 + i * 7;
        const y = 28 - h / 2;
        const col = i < 7 ? "#38bdf8" : bar;
        parts.push(`<rect x="${x}" y="${y}" width="3.5" height="${h}" rx="1.5" fill="${col}" opacity="${i < 7 ? "0.9" : "0.45"}"/>`);
      }
      parts.push(`<line x1="65" y1="9" x2="65" y2="47" stroke="${acc}" stroke-width="1.8"/>`);
    } else if (tabId === "analytics") {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const op = r === c ? 0.65 : (r + c) % 2 === 0 ? 0.38 : 0.16;
          parts.push(`<rect x="${12 + c * 14}" y="${10 + r * 12}" width="11" height="9" rx="2" fill="${r === c ? "#a855f7" : "#e879f9"}" opacity="${op}"/>`);
        }
      }
      parts.push(
        `<rect x="64" y="9" width="70" height="38" rx="5" fill="${cell}" stroke="${stroke}"/>`,
        `<polyline points="72,41 84,31 96,23 108,19 120,18 128,18" fill="none" stroke="${acc}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<line x1="112" y1="12" x2="112" y2="44" stroke="#34d399" stroke-width="1.4" stroke-dasharray="3 2"/>`,
        `<circle cx="112" cy="19" r="2.6" fill="#34d399"/>`
      );
    } else if (tabId === "triangulation") {
      parts.push(
        `<rect x="10" y="9" width="52" height="38" rx="6" fill="${cell}" stroke="#e879f9" stroke-opacity="0.7"/>`,
        `<rect x="16" y="16" width="28" height="3.5" rx="1.7" fill="#e879f9" opacity="0.85"/>`,
        `<rect x="16" y="24" width="38" height="2.6" rx="1.3" fill="${bar}" opacity="0.65"/>`,
        `<rect x="16" y="31" width="34" height="2.6" rx="1.3" fill="${bar}" opacity="0.5"/>`,
        `<rect x="16" y="38" width="22" height="3" rx="1.5" fill="#38bdf8" opacity="0.75"/>`,
        `<path d="M 64 28 L 78 28" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/>`,
        `<circle cx="71" cy="28" r="2.6" fill="${acc}"/>`,
        `<rect x="80" y="8" width="54" height="11" rx="4" fill="${cell}" stroke="#34d399" stroke-opacity="0.7"/>`,
        `<circle cx="88" cy="13.5" r="2.4" fill="#34d399"/>`,
        `<rect x="94" y="12" width="32" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`,
        `<rect x="80" y="22.5" width="54" height="11" rx="4" fill="${cell}" stroke="#38bdf8" stroke-opacity="0.7"/>`,
        `<circle cx="88" cy="28" r="2.4" fill="#38bdf8"/>`,
        `<rect x="94" y="26.5" width="28" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`,
        `<rect x="80" y="37" width="54" height="11" rx="4" fill="${cell}" stroke="#fb923c" stroke-opacity="0.7"/>`,
        `<circle cx="88" cy="42.5" r="2.4" fill="#fb923c"/>`,
        `<rect x="94" y="41" width="30" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`
      );
    } else {
      parts.push(
        `<rect x="12" y="10" width="44" height="36" rx="6" fill="${cell}" stroke="${acc}" stroke-opacity="0.7"/>`,
        `<rect x="20" y="19" width="28" height="4" rx="2" fill="${acc}" opacity="0.65"/>`,
        `<rect x="20" y="27" width="20" height="3.5" rx="1.7" fill="${bar}" opacity="0.6"/>`,
        `<rect x="20" y="34" width="24" height="3.5" rx="1.7" fill="#34d399" opacity="0.6"/>`,
        `<path d="M 60 22 L 82 22" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/>`,
        `<path d="M 82 34 L 60 34" stroke="#34d399" stroke-width="1.8" stroke-linecap="round"/>`,
        `<rect x="86" y="10" width="46" height="36" rx="6" fill="${cell}" stroke="#34d399" stroke-opacity="0.7"/>`,
        `<circle cx="96" cy="20" r="2.6" fill="#34d399"/>`,
        `<rect x="102" y="18.5" width="22" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`,
        `<circle cx="96" cy="29" r="2.6" fill="#38bdf8"/>`,
        `<rect x="102" y="27.5" width="18" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`,
        `<circle cx="96" cy="38" r="2.6" fill="${acc}"/>`,
        `<rect x="102" y="36.5" width="20" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`
      );
    }
    parts.push(`</svg>`);
    return parts.join("");
  }

  function getZotero() {
    try {
      return (window.opener && window.opener.Zotero) || window.Zotero || null;
    } catch (_) {
      return null;
    }
  }

  function getApi() {
    const z = getZotero();
    return z && z.QualitativeStudio ? z.QualitativeStudio : null;
  }

  const _bootApi = getApi();
  const qdaCore = window.QualitativeStudioCore || window.QdaCore || window.AporiaQdaCore || (_bootApi && _bootApi.qdaCore) || null;
  const trCore = window.QualitativeTranscriptCore || window.TranscriptCore || window.AporiaTranscriptCore || (_bootApi && _bootApi.trCore) || null;
  const qdpxCore = window.QualitativeQdpxCore || window.QdpxCore || window.AporiaQdpxCore || (_bootApi && _bootApi.qdpxCore) || null;

  function detectInitialTheme() {
    try {
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.detectTheme === "function") {
        return AporiaPipelineGuideZotero.detectTheme(document);
      }
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
        return "light";
      }
    } catch (_) {}
    return "dark";
  }

  const state = {
    tab: "codebook",
    theme: detectInitialTheme(),
    scopeMode: "library",
    searchQuery: "",
    selectedCode: "",
    coocScope: "segment",
    selectedPair: null,
    triBucket: "all",
    showSankey: false,
    isDemoActive: false,
    index: {
      segments: [],
      codeTree: [],
      flatCodes: [],
      memos: [],
      transcripts: [],
      mediaFiles: [],
      literatureRecords: [],
      docContents: new Map(),
      codeDefs: {},
    },
    irbStore: { enabled: false, entries: [] },
    mediaId: "",
    transcriptId: "",
    demoAudioUrl: "",
    demoBundle: null,
    audioEl: null,
    playbackRate: 1,
    currentTimeSec: 0,
    durationSec: 24,
    isPlaying: false,
    importedPreview: null,
    statusMsg: "",
    statusErr: false,
    activeModal: null,
    scrollPos: { codeList: 0, segList: 0, cueList: 0, empList: 0, litList: 0 },
    _searchTimer: null,
    _audioTickMs: 0,
  };

  const PROGRESSIVE_BATCH = 60;

  /**
   * Mounts items into a scrollable list in 60-item batches using DocumentFragment and
   * automatically appends the next batch when scrolling near the bottom (`{ passive: true }`).
   */
  function mountProgressiveList(doc, listEl, items, buildRowFn, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const batchSize = o.batchSize || PROGRESSIVE_BATCH;
    const total = Array.isArray(items) ? items.length : 0;
    let rendered = 0;
    let moreBtn = null;

    const appendNextBatch = () => {
      if (rendered >= total) {
        if (moreBtn && moreBtn.parentNode) moreBtn.remove();
        moreBtn = null;
        return;
      }
      if (moreBtn && moreBtn.parentNode) moreBtn.remove();
      const end = Math.min(total, rendered + batchSize);
      const frag = doc.createDocumentFragment();
      for (let i = rendered; i < end; i++) {
        const node = buildRowFn(items[i], i);
        if (node) frag.appendChild(node);
      }
      rendered = end;
      if (rendered < total) {
        moreBtn = el(
          doc,
          "button",
          "zqs-btn is-sm zqs-load-more-btn",
          `Showing ${rendered} of ${total} — Load ${Math.min(batchSize, total - rendered)} more`
        );
        moreBtn.addEventListener("click", () => appendNextBatch());
        frag.appendChild(moreBtn);
      } else {
        moreBtn = null;
      }
      listEl.appendChild(frag);
    };

    appendNextBatch();
    if (total > batchSize) {
      listEl.addEventListener(
        "scroll",
        () => {
          if (o.scrollKey) state.scrollPos[o.scrollKey] = listEl.scrollTop;
          if (rendered < total && listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 320) {
            appendNextBatch();
          }
        },
        { passive: true }
      );
    } else if (o.scrollKey) {
      listEl.addEventListener(
        "scroll",
        () => {
          state.scrollPos[o.scrollKey] = listEl.scrollTop;
        },
        { passive: true }
      );
    }
    if (o.scrollKey && state.scrollPos[o.scrollKey] > 0) {
      const saved = state.scrollPos[o.scrollKey];
      window.requestAnimationFrame(() => {
        listEl.scrollTop = saved;
      });
    }
  }

  /**
   * Renders a joined Dual-Open button cluster (`[NOTE] [⧉]` or `[JUMP PDF] [⧉]`) matching
   * Obsidian's Tab + New Window popout ergonomics.
   */
  function appendDualOpenButtons(doc, host, spec) {
    const s = spec && typeof spec === "object" ? spec : {};
    const group = el(doc, "span", "zqs-dual-open");
    const mainCls = "zqs-btn is-sm" + (s.outline ? " is-outline" : "");
    const mainBtn = el(doc, "button", mainCls, s.label || "NOTE");
    mainBtn.setAttribute("type", "button");
    if (s.tabTip) mainBtn.setAttribute("title", s.tabTip);
    mainBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (typeof s.onOpen === "function") s.onOpen(false);
    });
    const winBtn = el(doc, "button", mainCls + " is-popwin", "⧉");
    winBtn.setAttribute("type", "button");
    winBtn.setAttribute("title", s.winTip || "Open in a standalone New Window (keeps Qualitative Studio in view)");
    winBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (typeof s.onOpen === "function") s.onOpen(true);
    });
    group.append(mainBtn, winBtn);
    host.appendChild(group);
    return group;
  }

  function appendSegmentSourceButtons(doc, actRow, seg, api) {
    const hasNote = Boolean(
      seg &&
      (seg.noteKey ||
        seg.noteItemID ||
        seg.sourceKind === "zotero-note" ||
        (api && api.extractReferencedNoteKey && api.extractReferencedNoteKey([seg.docPath, ...(seg.codes || [])])))
    );
    if (hasNote) {
      appendDualOpenButtons(doc, actRow, {
        label: "NOTE",
        tabTip: "Open Zotero Note in a Tab and highlight this excerpt",
        winTip: "Open Zotero Note in a standalone New Window (keeps Qualitative Studio in view)",
        onOpen: (inWin) => {
          if (state.isDemoActive) {
            setStatus(`Demo excerpt (${seg.docTitle || "Synthetic Note"}): "${String(seg.text || "").slice(0, 90)}…"`, false);
            render();
            return;
          }
          if (api && typeof api.openZoteroNote === "function") {
            void api.openZoteroNote(seg, { openInWindow: inWin, excerptText: seg.text || "" });
          } else if (api && seg.docPath) {
            api.openZoteroUri(seg.docPath, { openInWindow: inWin, preferNote: true, excerptText: seg.text || "" });
          }
        },
      });
    }
    if (seg && seg.pdfUri) {
      appendDualOpenButtons(doc, actRow, {
        label: "JUMP PDF",
        outline: true,
        tabTip: "Open PDF at this page and highlight in a Zotero Reader Tab",
        winTip: "Open PDF at this page and highlight in a standalone Zotero Reader Window",
        onOpen: (inWin) => {
          if (api) api.openZoteroUri(seg.pdfUri, { openInWindow: inWin });
        },
      });
    }
    if (!hasNote && !(seg && seg.pdfUri) && seg && seg.docPath && seg.docPath.startsWith("zotero://")) {
      const itemBtn = el(doc, "button", "zqs-btn is-sm", "ITEM ↗");
      itemBtn.setAttribute("type", "button");
      itemBtn.setAttribute("title", "Select bibliographic item in Zotero Library");
      itemBtn.addEventListener("click", () => api && api.openZoteroUri(seg.docPath));
      actRow.appendChild(itemBtn);
    }
  }

  function setStatus(msg, isErr) {
    state.statusMsg = String(msg || "");
    state.statusErr = Boolean(isErr);
  }

  function copyToClipboard(txt) {
    try {
      const ch = Components.classes["@mozilla.org/widget/clipboardhelper;1"]
        .getService(Components.interfaces.nsIClipboardHelper);
      ch.copyString(String(txt || ""));
      return true;
    } catch (_) {
      return false;
    }
  }

  function buildDemoMicroStudyIndex() {
    const bundle = trCore && typeof trCore.buildDemoInterviewBundle === "function"
      ? trCore.buildDemoInterviewBundle()
      : null;
    state.demoBundle = bundle;
    if (bundle && bundle.wavBytes && !state.demoAudioUrl && typeof Blob === "function" && typeof URL !== "undefined") {
      try {
        const blob = new Blob([bundle.wavBytes], { type: "audio/wav" });
        state.demoAudioUrl = URL.createObjectURL(blob);
      } catch (_) {}
    }
    const demoMd = bundle
      ? bundle.transcriptMarkdown
      : [
          "# Demo Interview — Curatorial Trust",
          "- [00:00:04.100 - 00:00:07.800] **Participant P01:** ==First I inspect the provenance ledger to confirm unbroken custodial lineage.== #provenance/custody/ledger #authenticity/origin",
          "- [00:00:08.300 - 00:00:11.700] **Participant P01:** ==Perceptual verisimilitude and gallery framing still anchor my intuition.== #authenticity/perceptual/framing",
          "- [00:00:16.100 - 00:00:19.800] **Participant P01:** ==Whenever exhibition history is missing, collectors experience an authenticity aporia.== #authenticity/tension/aporia #provenance/custody/ledger",
        ].join("\n");
    const segs = qdaCore ? qdaCore.extractCodedSegmentsFromMarkdown(demoMd, "demo://Curatorial_Trust_Interview.md", { docTitle: "Demo Interview — Curatorial Trust" }) : [];
    const defs = {
      "provenance/custody/ledger": { color: "#38bdf8", description: "Custodial lineage & provenance verification" },
      "authenticity/perceptual/framing": { color: "#e879f9", description: "Gallery & perceptual framing signals" },
      "authenticity/tension/aporia": { color: "#fb923c", description: "Tension between technical hash and studio history" },
      "provenance/bridge/curatorial": { color: "#34d399", description: "Curatorial notes bridging credibility gaps" },
    };
    const tree = qdaCore ? qdaCore.buildCodebookTree(segs, defs) : [];
    const flat = qdaCore ? qdaCore.flattenCodebookTree(tree) : [];
    const cues = trCore ? trCore.parseMarkdownTranscriptCues(demoMd) : [];
    return {
      segments: segs,
      codeTree: tree,
      flatCodes: flat,
      memos: [
        {
          title: "Reflexive Memo — Cryptographic Proof vs. Curatorial Aura",
          codes: ["authenticity/tension/aporia", "provenance/custody/ledger"],
          body: "Informants treat ledger verification as a necessary floor rather than a sufficient condition for artistic authenticity.",
          docPath: "demo://Memo_Cryptographic_Aura.md",
        },
      ],
      transcripts: [
        {
          id: "demo-transcript",
          itemID: null,
          title: "Demo Interview — Curatorial Trust & Provenance",
          docPath: "demo://Curatorial_Trust_Interview.md",
          markdown: demoMd,
          cues,
        },
      ],
      mediaFiles: [
        {
          id: "demo-wav",
          title: "Demo_Interview_Curatorial_Trust.wav (Synthetic 16-bit PCM)",
          filePath: "",
          fileUrl: state.demoAudioUrl,
          contentType: "audio/wav",
        },
      ],
      literatureRecords: [
        {
          citekey: "newman2019authenticity",
          title: "The Psychology of Authenticity",
          year: "2019",
          docPath: "demo://newman2019",
          tags: ["provenance/custody/ledger", "authenticity"],
          fullTextLower: "the psychology of authenticity historical authenticity evaluations rely on unbroken custodial provenance and perceived contagion from the creator's studio provenance/custody/ledger",
          excerpts: [
            {
              text: "Historical authenticity evaluations rely on unbroken custodial provenance and perceived contagion from the creator's studio.",
              slot: 4,
              page: "14",
            },
          ],
        },
        {
          citekey: "lehman2019authenticity",
          title: "Authenticity as Meaning and Perceptual Framing",
          year: "2019",
          docPath: "demo://lehman2019",
          tags: ["authenticity/perceptual/framing", "authenticity/tension/aporia"],
          fullTextLower: "authenticity as meaning and perceptual framing however discrepant market observations indicate institutional gallery framing can override absent provenance metadata authenticity/tension/aporia",
          excerpts: [
            {
              text: "However, discrepant market observations indicate institutional gallery framing can override absent provenance metadata.",
              slot: 6,
              page: "29",
            },
          ],
        },
      ],
      docContents: new Map([["demo://Curatorial_Trust_Interview.md", demoMd]]),
      codeDefs: defs,
    };
  }

  async function refreshIndex() {
    const api = getApi();
    if (state.isDemoActive) {
      state.index = buildDemoMicroStudyIndex();
      state.transcriptId = "demo-transcript";
      state.mediaId = "demo-wav";
      render();
      return;
    }
    if (!api) {
      render();
      return;
    }
    try {
      state.irbStore = await api.loadIrbStore();
      state.index = await api.harvestLibraryIndex({ scopeMode: state.scopeMode });
      if (!state.transcriptId && state.index.transcripts.length) {
        state.transcriptId = state.index.transcripts[0].id;
      }
      if (!state.mediaId && state.index.mediaFiles.length) {
        state.mediaId = state.index.mediaFiles[0].id;
      }
    } catch (e) {
      setStatus("Scan error: " + String((e && e.message) || e), true);
    }
    render();
  }

  function openGuideForTab(guideTabId) {
    if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openStudioGuideDialog === "function") {
      AporiaPipelineGuideZotero.openStudioGuideDialog(document, "qualitative-studio", {
        initialTab: guideTabId || (TAB_BANNERS[state.tab] && TAB_BANNERS[state.tab].guideTab) || "codebook",
        actions: [
          {
            label: state.isDemoActive ? "Clear Demo" : "🎙️ Try Media & Transcript Demo ($0.00)",
            accent: true,
            closeOnClick: true,
            onClick: () => {
              state.isDemoActive = !state.isDemoActive;
              if (state.isDemoActive) state.tab = "media";
              refreshIndex();
            },
          },
        ],
      });
    }
  }

  // ── Overlay Modals (Each with Unified Bento Header + [BETA] [🛒] [🩺] [?] [Ⓐ]) ──

  function buildModalShell(doc, titleText, guideTabId, onClose) {
    const backdrop = el(doc, "div", "zqs-modal-backdrop");
    const modal = el(doc, "div", "zqs-modal");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    const head = el(doc, "div", "zqs-modal-head aa-uhead is-modal");
    head.setAttribute("data-aa-tone", "qual");
    const left = el(doc, "div", "zqs-brand");
    const logoHost = el(doc, "span", "zqs-logo aa-uhead-bento");
    appendSafeSvg(doc, logoHost, renderStudioLogoBentoSVG(state.theme));
    left.appendChild(logoHost);
    const tStack = el(doc, "div", "");
    tStack.appendChild(el(doc, "h3", "zqs-title", titleText));
    if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.appendStagePill === "function") {
      AporiaPipelineGuideZotero.appendStagePill(doc, tStack, "l15", { tone: "qual" });
    }
    left.appendChild(tStack);
    head.appendChild(left);

    const right = el(doc, "div", "zqs-brand-right");
    if (typeof AporiaPipelineGuideZotero !== "undefined") {
      if (AporiaPipelineGuideZotero.createBetaBadge) {
        right.appendChild(AporiaPipelineGuideZotero.createBetaBadge(doc, {
          stageId: "l15",
          sourcePluginId: "zotero-qualitative-studio@asstrole",
          sourcePluginName: "Qualitative Studio (Zotero)",
        }));
      }
      if (AporiaPipelineGuideZotero.createCaptureCartButton) {
        right.appendChild(AporiaPipelineGuideZotero.createCaptureCartButton(doc));
      }
      if (AporiaPipelineGuideZotero.createDoctorIconButton) {
        right.appendChild(AporiaPipelineGuideZotero.createDoctorIconButton(doc, {
          stageId: "l15",
          sourcePluginId: "zotero-qualitative-studio@asstrole",
          sourcePluginName: "Qualitative Studio (Zotero)",
        }));
      }
      if (AporiaPipelineGuideZotero.createGuideIconButton) {
        right.appendChild(AporiaPipelineGuideZotero.createGuideIconButton(doc, {
          title: "Open Qualitative Studio Visual Guide for this dialog",
          onClick: () => openGuideForTab(guideTabId),
        }));
      }
    }
    const orbBtn = el(doc, "button", "zqs-aa-corner-seal");
    orbBtn.setAttribute("type", "button");
    const orbImg = el(doc, "img", "");
    orbImg.setAttribute("src", "chrome://qualitative-studio/content/icons/aporia-atelier.svg");
    orbImg.setAttribute("width", "22");
    orbImg.setAttribute("height", "22");
    orbImg.setAttribute("alt", "");
    orbBtn.appendChild(orbImg);
    right.appendChild(orbBtn);

    const closeBtn = el(doc, "button", "zqs-btn is-sm", "✕");
    closeBtn.setAttribute("type", "button");
    closeBtn.addEventListener("click", onClose);
    right.appendChild(closeBtn);

    head.appendChild(right);
    modal.appendChild(head);
    backdrop.appendChild(modal);
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) onClose();
    });
    return { backdrop, modal };
  }

  function renderActiveModal(doc, root) {
    if (!state.activeModal) return;
    const mSpec = state.activeModal;
    const closeModal = () => {
      state.activeModal = null;
      render();
    };
    const api = getApi();

    if (mSpec.kind === "register-code") {
      const { backdrop, modal } = buildModalShell(doc, "Register Code in Codebook", "register-code", closeModal);
      modal.appendChild(el(doc, "label", "", "Code path (#parent/child):"));
      const inp = el(doc, "input", "zqs-input");
      inp.setAttribute("type", "text");
      inp.setAttribute("placeholder", "e.g. authenticity/origin/temporal-anchor");
      inp.value = mSpec.initialCode || "";
      modal.appendChild(inp);

      const chipWrap = el(doc, "div", "zqs-row");
      const existing = state.index.flatCodes.slice(0, 18);
      for (let i = 0; i < existing.length; i++) {
        const cPath = existing[i].path || existing[i];
        const chip = el(doc, "button", "zqs-chip", "#" + cPath);
        chip.setAttribute("type", "button");
        chip.addEventListener("click", () => { inp.value = cPath; });
        chipWrap.appendChild(chip);
      }
      if (existing.length) modal.appendChild(chipWrap);

      const foot = el(doc, "div", "zqs-row");
      foot.style.justifyContent = "flex-end";
      const cancelBtn = el(doc, "button", "zqs-btn", "Cancel");
      cancelBtn.addEventListener("click", closeModal);
      const applyBtn = el(doc, "button", "zqs-btn is-primary", "Apply code");
      applyBtn.addEventListener("click", async () => {
        const codeVal = inp.value.trim();
        if (!codeVal) return;
        if (mSpec.onPick) {
          await mSpec.onPick(codeVal);
        } else if (api) {
          const res = api.registerCodeDefinition(codeVal, {});
          if (res.ok) setStatus(`Registered #${res.codePath} in Qualitative Codebook.`, false);
          else setStatus(res.error || "Invalid code.", true);
        }
        state.activeModal = null;
        await refreshIndex();
      });
      foot.append(cancelBtn, applyBtn);
      modal.appendChild(foot);
      root.appendChild(backdrop);
      return;
    }

    if (mSpec.kind === "rename-code") {
      const srcCode = mSpec.sourceCode || state.selectedCode || "authenticity";
      const { backdrop, modal } = buildModalShell(doc, `Rename or Merge #${srcCode}`, "refactor", closeModal);
      modal.appendChild(el(doc, "div", "zqs-banner-desc", "Preview-first refactoring across Zotero notes and hierarchical item tags."));
      modal.appendChild(el(doc, "label", "", "Target code path (parent/child):"));
      const inp = el(doc, "input", "zqs-input");
      inp.setAttribute("type", "text");
      inp.setAttribute("placeholder", "e.g. themes/" + srcCode);
      modal.appendChild(inp);

      const chkRow = el(doc, "label", "zqs-row");
      const chk = el(doc, "input", "");
      chk.setAttribute("type", "checkbox");
      chk.checked = true;
      chkRow.append(chk, doc.createTextNode(" Cascade rename/merge to child sub-codes"));
      modal.appendChild(chkRow);

      const diffBox = el(doc, "div", "zqs-diff-box", "Enter a valid target code path different from the source to inspect the dry-run diff.");
      modal.appendChild(diffBox);

      const updateDiff = () => {
        const dst = qdaCore ? qdaCore.normalizeCodePath(inp.value) : inp.value.trim();
        if (!dst || dst.toLowerCase() === srcCode.toLowerCase()) {
          diffBox.textContent = "Enter a valid target code path different from the source to inspect the dry-run diff.";
          return;
        }
        const affected = state.index.segments.filter((s) =>
          (s.codes || []).some((c) => {
            const cl = c.toLowerCase();
            const sl = srcCode.toLowerCase();
            return cl === sl || (chk.checked && cl.startsWith(sl + "/"));
          })
        );
        diffBox.textContent = `Dry-Run Preview: #${srcCode} → #${dst}\nAffected coded segments: ${affected.length}\n` +
          affected.slice(0, 6).map((s) => `• [${s.docTitle}] "${String(s.text || "").slice(0, 72)}"`).join("\n");
      };
      inp.addEventListener("input", updateDiff);
      chk.addEventListener("change", updateDiff);

      const foot = el(doc, "div", "zqs-row");
      foot.style.justifyContent = "flex-end";
      const cancelBtn = el(doc, "button", "zqs-btn", "Cancel");
      cancelBtn.addEventListener("click", closeModal);
      const applyBtn = el(doc, "button", "zqs-btn is-primary", "Apply refactor");
      applyBtn.addEventListener("click", async () => {
        if (!api) return;
        const res = await api.executeCodeRenameOrMergeInZotero(srcCode, inp.value, { cascade: chk.checked, scopeMode: state.scopeMode });
        if (res.ok) {
          state.selectedCode = qdaCore ? qdaCore.normalizeCodePath(inp.value) : inp.value.trim();
          setStatus(`Refactored #${srcCode} → #${state.selectedCode} (${res.updatedNotes} note(s), ${res.updatedTags} tag(s)).`, false);
          state.activeModal = null;
          await refreshIndex();
        } else {
          setStatus(res.error || "Refactor failed.", true);
          render();
        }
      });
      foot.append(cancelBtn, applyBtn);
      modal.appendChild(foot);
      root.appendChild(backdrop);
      return;
    }

    if (mSpec.kind === "new-memo") {
      const { backdrop, modal } = buildModalShell(doc, "New Analytical Memo", "memos", closeModal);
      modal.appendChild(el(doc, "label", "", "Memo title:"));
      const titleInp = el(doc, "input", "zqs-input");
      titleInp.value = mSpec.defaultTitle || (state.selectedCode ? `Memo on #${state.selectedCode}` : "Reflexive Analytical Memo");
      modal.appendChild(titleInp);

      modal.appendChild(el(doc, "label", "", "Linked #codes (comma-separated):"));
      const codesInp = el(doc, "input", "zqs-input");
      codesInp.value = state.selectedCode || "";
      modal.appendChild(codesInp);

      modal.appendChild(el(doc, "label", "", "Reflexive interpretation & theoretical notes:"));
      const bodyArea = el(doc, "textarea", "zqs-textarea");
      bodyArea.setAttribute("placeholder", "Record theoretical tension, negative cases, or category boundary decisions…");
      modal.appendChild(bodyArea);

      const foot = el(doc, "div", "zqs-row");
      foot.style.justifyContent = "flex-end";
      const cancelBtn = el(doc, "button", "zqs-btn", "Cancel");
      cancelBtn.addEventListener("click", closeModal);
      const saveBtn = el(doc, "button", "zqs-btn is-primary", "Save Zotero Memo Note");
      saveBtn.addEventListener("click", async () => {
        if (!api) return;
        const codes = codesInp.value.split(",").map((s) => s.trim()).filter(Boolean);
        const res = await api.createAnalyticalMemoNote({
          title: titleInp.value,
          codes,
          body: bodyArea.value,
        });
        if (res.ok) {
          setStatus(`Saved analytical memo note (${res.key}) in Zotero.`, false);
          state.activeModal = null;
          state.isDemoActive = false;
          await refreshIndex();
        } else {
          setStatus(res.error || "Could not save memo.", true);
        }
      });
      foot.append(cancelBtn, saveBtn);
      modal.appendChild(foot);
      root.appendChild(backdrop);
      return;
    }

    if (mSpec.kind === "irb-shield") {
      const { backdrop, modal } = buildModalShell(doc, "IRB Pseudonym Shield (Local Profile Only)", "irb-qdpx", closeModal);
      modal.appendChild(el(doc, "div", "zqs-banner-desc", "Stored strictly in aporia-irb-shield-local-only.json inside your local Zotero profile directory — never synced to Zotero Cloud. Fail-closed across REFI-QDA, CSV, Evidence Loom, and Share Kit exports."));

      const armRow = el(doc, "label", "zqs-row");
      const armChk = el(doc, "input", "");
      armChk.setAttribute("type", "checkbox");
      armChk.checked = Boolean(state.irbStore.enabled);
      armRow.append(armChk, doc.createTextNode(" Arm IRB Pseudonym Shield on all outbound exports"));
      modal.appendChild(armRow);

      modal.appendChild(el(doc, "label", "", "Sensitive Identifier → Pseudonym Rules (one per line: Real Name => Participant P01):"));
      const rulesArea = el(doc, "textarea", "zqs-textarea");
      rulesArea.value = (state.irbStore.entries || [])
        .map((e) => `${e.real || e.find || ""} => ${e.pseudonym || e.replace || ""}`)
        .join("\n");
      rulesArea.setAttribute("placeholder", "Jane Doe => Participant P01\nAcme Museum => Institution Alpha");
      modal.appendChild(rulesArea);

      const foot = el(doc, "div", "zqs-row");
      foot.style.justifyContent = "flex-end";
      const cancelBtn = el(doc, "button", "zqs-btn", "Cancel");
      cancelBtn.addEventListener("click", closeModal);
      const saveBtn = el(doc, "button", "zqs-btn is-primary", "Save Local IRB Shield");
      saveBtn.addEventListener("click", async () => {
        const entries = rulesArea.value
          .split(/\r?\n/)
          .map((ln) => ln.split("=>"))
          .filter((p) => p.length >= 2 && p[0].trim() && p[1].trim())
          .map((p) => ({ real: p[0].trim(), pseudonym: p.slice(1).join("=>").trim(), category: "person" }));
        if (api) {
          state.irbStore = await api.saveIrbStore({ enabled: armChk.checked, entries });
        } else {
          state.irbStore = { enabled: armChk.checked, entries };
        }
        setStatus(`IRB Pseudonym Shield ${state.irbStore.enabled ? "ARMED" : "updated"} (${entries.length} local rule(s)).`, false);
        state.activeModal = null;
        render();
      });
      foot.append(cancelBtn, saveBtn);
      modal.appendChild(foot);
      root.appendChild(backdrop);
    }
  }

  // ── Tab 1: Codebook & Segments ────────────────────────────────────────────

  function renderCodebookTab(doc, body) {
    const api = getApi();
    const toolbar = el(doc, "div", "zqs-toolbar-card");
    const left = el(doc, "div", "zqs-row");
    const searchInp = el(doc, "input", "zqs-input");
    searchInp.setAttribute("type", "search");
    searchInp.setAttribute("placeholder", "Filter #codes or coded excerpts…");
    searchInp.value = state.searchQuery;
    let populateCodebookLists = null;
    searchInp.addEventListener("input", () => {
      state.searchQuery = searchInp.value;
      state.scrollPos.codeList = 0;
      state.scrollPos.segList = 0;
      if (state._searchTimer) window.clearTimeout(state._searchTimer);
      state._searchTimer = window.setTimeout(() => {
        state._searchTimer = null;
        if (typeof populateCodebookLists === "function" && searchInp.isConnected) {
          populateCodebookLists();
        }
      }, 90);
    });
    left.appendChild(searchInp);

    const scopeSel = el(doc, "select", "zqs-select");
    for (const [val, lbl] of [
      ["library", "Scope: Active Library"],
      ["collection", "Scope: Selected Collection"],
      ["selection", "Scope: Selected Item(s)"],
    ]) {
      const opt = el(doc, "option", "", lbl);
      opt.value = val;
      if (state.scopeMode === val) opt.selected = true;
      scopeSel.appendChild(opt);
    }
    scopeSel.addEventListener("change", () => {
      state.scopeMode = scopeSel.value;
      state.isDemoActive = false;
      refreshIndex();
    });
    left.appendChild(scopeSel);
    toolbar.appendChild(left);

    const right = el(doc, "div", "zqs-row");
    const regBtn = el(doc, "button", "zqs-btn is-primary", "+ Register Code");
    regBtn.addEventListener("click", () => {
      state.activeModal = { kind: "register-code", initialCode: state.selectedCode };
      render();
    });
    right.appendChild(regBtn);

    const renBtn = el(doc, "button", "zqs-btn", "Rename / Merge");
    renBtn.addEventListener("click", () => {
      state.activeModal = { kind: "rename-code", sourceCode: state.selectedCode || (state.index.flatCodes[0] && state.index.flatCodes[0].path) || "authenticity" };
      render();
    });
    right.appendChild(renBtn);

    const sankeyBtn = el(doc, "button", "zqs-btn is-outline", state.showSankey ? "Hide Audit Sankey" : "🔀 Audit Sankey");
    sankeyBtn.addEventListener("click", () => {
      state.showSankey = !state.showSankey;
      render();
    });
    right.appendChild(sankeyBtn);
    toolbar.appendChild(right);
    body.appendChild(toolbar);

    if (state.showSankey && qdaCore && typeof qdaCore.renderCodebookEvolutionSankeySVG === "function") {
      const skPane = el(doc, "div", "zqs-pane");
      skPane.appendChild(el(doc, "div", "zqs-pane-head", "Lincoln & Guba Codebook Evolution Audit Trail (Sankey)"));
      const entries = api ? api.getAuditTrailEntries() : [];
      const model = qdaCore.buildCodebookEvolutionSankeyModel(entries);
      const box = el(doc, "div", "zqs-svg-box");
      appendSafeSvg(doc, box, qdaCore.renderCodebookEvolutionSankeySVG(model, { theme: state.theme }));
      skPane.appendChild(box);
      body.appendChild(skPane);
    }

    const split = el(doc, "div", "zqs-split-grid");
    const treePane = el(doc, "div", "zqs-pane");
    const treeHead = el(doc, "div", "zqs-pane-head");
    const treeTitleSpan = el(doc, "span", "", `Hierarchical Codebook (${state.index.flatCodes.length})`);
    const allCodesBtn = el(doc, "button", "zqs-btn is-sm", "All");
    treeHead.append(treeTitleSpan, allCodesBtn);
    allCodesBtn.addEventListener("click", () => {
      state.selectedCode = "";
      state.scrollPos.segList = 0;
      if (typeof populateCodebookLists === "function") populateCodebookLists();
      else render();
    });
    treePane.appendChild(treeHead);

    const codeList = el(doc, "div", "zqs-code-list");
    treePane.appendChild(codeList);
    split.appendChild(treePane);

    const segPane = el(doc, "div", "zqs-pane");
    const segHead = el(doc, "div", "zqs-pane-head");
    const segTitleSpan = el(doc, "span", "");
    const memoCta = el(doc, "button", "zqs-btn is-sm", "+ Analytical Memo");
    memoCta.addEventListener("click", () => {
      state.activeModal = { kind: "new-memo" };
      render();
    });
    segHead.append(segTitleSpan, memoCta);
    segPane.appendChild(segHead);

    const segList = el(doc, "div", "zqs-seg-list");
    segPane.appendChild(segList);
    split.appendChild(segPane);
    body.appendChild(split);

    populateCodebookLists = () => {
      codeList.textContent = "";
      segList.textContent = "";
      const q = state.searchQuery.trim().toLowerCase();
      const visibleCodes = state.index.flatCodes.filter((c) => !q || String(c.path || "").toLowerCase().includes(q));
      treeTitleSpan.textContent = `Hierarchical Codebook (${visibleCodes.length})`;

      if (!visibleCodes.length) {
        codeList.appendChild(
          el(doc, "div", "zqs-banner-desc", "No #parent/child codes indexed yet. Add #theme/subcode tags to Zotero notes or click 🧪 Demo above.")
        );
      } else {
        mountProgressiveList(
          doc,
          codeList,
          visibleCodes,
          (node) => {
            const row = el(doc, "div", "zqs-code-row" + (state.selectedCode === node.path ? " is-selected" : ""));
            row.style.paddingLeft = `${9 + Math.min(4, node.depth || 0) * 12}px`;
            const leftCluster = el(doc, "div", "zqs-row");
            const sw = el(doc, "span", "zqs-swatch");
            sw.style.background = node.color || "#e879f9";
            leftCluster.append(sw, el(doc, "span", "", "#" + node.path));
            row.append(leftCluster, el(doc, "span", "zqs-chip", String(node.totalCount ?? node.directCount ?? 0)));
            row.addEventListener("click", () => {
              state.scrollPos.codeList = codeList.scrollTop;
              state.scrollPos.segList = 0;
              state.selectedCode = state.selectedCode === node.path ? "" : node.path;
              populateCodebookLists();
            });
            return row;
          },
          { batchSize: 100, scrollKey: "codeList" }
        );
      }

      const filteredSegs = state.index.segments.filter((s) => {
        const codeOk = !state.selectedCode || (s.codes || []).some((c) => (qdaCore ? qdaCore.isDescendantOrSelf(c, state.selectedCode) : c === state.selectedCode));
        const qOk = !q || String(s.text || "").toLowerCase().includes(q) || String(s.docTitle || "").toLowerCase().includes(q) || (s.codes || []).some((c) => c.toLowerCase().includes(q));
        return codeOk && qOk;
      });
      segTitleSpan.textContent = `Coded Segments (${filteredSegs.length})${state.selectedCode ? ` · #${state.selectedCode}` : ""}`;

      if (!filteredSegs.length) {
        segList.appendChild(
          el(doc, "div", "zqs-banner-desc", "Select a code or click 🧪 Demo in the top bar to explore coded excerpts, waveform transcripts, and literature triangulation.")
        );
      } else {
        mountProgressiveList(
          doc,
          segList,
          filteredSegs,
          (seg) => {
            const card = el(doc, "div", "zqs-seg-card");
            const meta = el(doc, "div", "zqs-seg-meta");
            meta.appendChild(el(doc, "strong", "", seg.docTitle || seg.docPath || "Zotero Note"));
            const actRow = el(doc, "div", "zqs-row");
            appendSegmentSourceButtons(doc, actRow, seg, api);
            meta.appendChild(actRow);
            card.appendChild(meta);
            card.appendChild(el(doc, "div", "", `"${seg.text}"`));
            const tagsRow = el(doc, "div", "zqs-row");
            for (const c of seg.codes || []) {
              const ch = el(doc, "span", "zqs-chip", "#" + c);
              ch.style.cursor = "pointer";
              ch.addEventListener("click", () => {
                state.scrollPos.codeList = codeList.scrollTop;
                state.scrollPos.segList = 0;
                state.selectedCode = c;
                populateCodebookLists();
              });
              tagsRow.appendChild(ch);
            }
            card.appendChild(tagsRow);
            return card;
          },
          { batchSize: PROGRESSIVE_BATCH, scrollKey: "segList" }
        );
      }
    };

    populateCodebookLists();
  }

  // ── Tab 2: Analytical Memos ───────────────────────────────────────────────

  function renderMemosTab(doc, body) {
    const toolbar = el(doc, "div", "zqs-toolbar-card");
    toolbar.appendChild(el(doc, "span", "", `${state.index.memos.length} Analytical Memo(s) indexed from Zotero`));
    const addBtn = el(doc, "button", "zqs-btn is-primary", "+ New Analytical Memo");
    addBtn.addEventListener("click", () => {
      state.activeModal = { kind: "new-memo" };
      render();
    });
    toolbar.appendChild(addBtn);
    body.appendChild(toolbar);

    const list = el(doc, "div", "zqs-two-col");
    if (!state.index.memos.length) {
      const pane = el(doc, "div", "zqs-pane");
      pane.appendChild(el(doc, "div", "zqs-banner-desc", "No #qualitative-memo notes yet. Click + New Analytical Memo to record reflexive coding decisions as a Zotero note."));
      body.appendChild(pane);
      return;
    }
    const api = getApi();
    for (const m of state.index.memos) {
      const card = el(doc, "div", "zqs-seg-card");
      const meta = el(doc, "div", "zqs-seg-meta");
      meta.appendChild(el(doc, "strong", "", m.title || "Analytical Memo"));
      if (m.noteKey || m.noteItemID || (m.docPath && m.docPath.startsWith("zotero://"))) {
        appendDualOpenButtons(doc, meta, {
          label: "NOTE",
          tabTip: "Open Analytical Memo Note in a Zotero Tab",
          winTip: "Open Analytical Memo Note in a standalone Zotero New Window",
          onOpen: (inWin) => {
            if (state.isDemoActive) {
              setStatus(`Demo memo "${m.title || "Analytical Memo"}": ${String(m.body || m.excerpt || "").slice(0, 90)}`, false);
              render();
              return;
            }
            if (api && typeof api.openZoteroNote === "function") {
              void api.openZoteroNote(m, { openInWindow: inWin, excerptText: m.body || m.excerpt || "" });
            } else if (api && m.docPath) {
              api.openZoteroUri(m.docPath, { openInWindow: inWin, preferNote: true });
            }
          },
        });
      }
      card.appendChild(meta);
      card.appendChild(el(doc, "div", "", m.body || m.excerpt || ""));
      const tags = el(doc, "div", "zqs-row");
      for (const c of m.codes || []) {
        tags.appendChild(el(doc, "span", "zqs-chip", "#" + c));
      }
      card.appendChild(tags);
      list.appendChild(card);
    }
    body.appendChild(list);
  }

  // ── Tab 3: Media & Transcript ─────────────────────────────────────────────

  function ensureAudioElement(fileUrl) {
    if (!fileUrl || typeof Audio !== "function") return null;
    if (state.audioEl && state.audioEl._srcUrl === fileUrl) return state.audioEl;
    if (state.audioEl) {
      try { state.audioEl.pause(); } catch (_) {}
    }
    const a = new Audio(fileUrl);
    a._srcUrl = fileUrl;
    a.playbackRate = state.playbackRate;
    a.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(a.duration) && a.duration > 0) {
        state.durationSec = a.duration;
        render();
      }
    });
    a.addEventListener("timeupdate", () => {
      state.currentTimeSec = a.currentTime || 0;
      const now = Date.now();
      if (state.tab === "media" && now - (state._audioTickMs || 0) >= 250) {
        state._audioTickMs = now;
        render();
      }
    });
    a.addEventListener("ended", () => {
      state.isPlaying = false;
      render();
    });
    state.audioEl = a;
    return a;
  }

  function renderMediaTab(doc, body) {
    const api = getApi();
    const transport = el(doc, "div", "zqs-pane");
    const row1 = el(doc, "div", "zqs-row");

    const mediaSel = el(doc, "select", "zqs-select");
    mediaSel.appendChild(el(doc, "option", "", "Select media attachment…"));
    for (const mf of state.index.mediaFiles) {
      const opt = el(doc, "option", "", mf.title);
      opt.value = mf.id;
      if (state.mediaId === mf.id) opt.selected = true;
      mediaSel.appendChild(opt);
    }
    mediaSel.addEventListener("change", () => {
      state.mediaId = mediaSel.value;
      const found = state.index.mediaFiles.find((m) => m.id === state.mediaId);
      if (found && found.fileUrl) ensureAudioElement(found.fileUrl);
      render();
    });
    row1.appendChild(mediaSel);

    const trSel = el(doc, "select", "zqs-select");
    trSel.appendChild(el(doc, "option", "", "Select transcript note…"));
    for (const tr of state.index.transcripts) {
      const opt = el(doc, "option", "", tr.title);
      opt.value = tr.id;
      if (state.transcriptId === tr.id) opt.selected = true;
      trSel.appendChild(opt);
    }
    trSel.addEventListener("change", () => {
      state.transcriptId = trSel.value;
      render();
    });
    row1.appendChild(trSel);

    const activeMedia = state.index.mediaFiles.find((m) => m.id === state.mediaId);
    const playBtn = el(doc, "button", "zqs-btn is-primary", state.isPlaying ? "⏸ Pause" : "▶ Play");
    playBtn.addEventListener("click", () => {
      const url = (activeMedia && activeMedia.fileUrl) || state.demoAudioUrl;
      if (!url) {
        setStatus("Select an audio/video attachment or click Load Demo Interview.", true);
        render();
        return;
      }
      const a = ensureAudioElement(url);
      if (!a) return;
      if (state.isPlaying) {
        a.pause();
        state.isPlaying = false;
      } else {
        a.play().catch(() => {});
        state.isPlaying = true;
      }
      render();
    });
    row1.appendChild(playBtn);

    for (const rate of [0.75, 1, 1.25, 1.5, 2]) {
      const rb = el(doc, "button", "zqs-btn is-sm" + (state.playbackRate === rate ? " is-outline" : ""), `${rate}×`);
      rb.addEventListener("click", () => {
        state.playbackRate = rate;
        if (state.audioEl) state.audioEl.playbackRate = rate;
        render();
      });
      row1.appendChild(rb);
    }

    const impBtn = el(doc, "button", "zqs-btn", "📥 Import .vtt / .srt / .json…");
    impBtn.addEventListener("click", async () => {
      if (typeof AporiaPipelineGuideZotero === "undefined" || typeof AporiaPipelineGuideZotero.initZoteroFilePicker !== "function" || !api) return;
      const fp = AporiaPipelineGuideZotero.initZoteroFilePicker(window, "Import Transcript (.vtt, .srt, .json)", "open", [
        ["Transcripts (*.vtt; *.srt; *.json)", "*.vtt; *.srt; *.json"],
      ]);
      if (!fp) return;
      const res = await new Promise((resolve) => fp.open(resolve));
      if (res !== 0 || !fp.file) return;
      const content = await IOUtils.readUTF8(fp.file.path);
      const saved = await api.importTranscriptAsZoteroNote({ content, fileName: fp.file.leafName });
      if (saved.ok) {
        state.isDemoActive = false;
        setStatus(`Imported ${saved.cueCount} cues into Zotero note "${saved.title}".`, false);
        await refreshIndex();
      }
    });
    row1.appendChild(impBtn);

    const demoBtn = el(doc, "button", "zqs-btn is-outline", state.isDemoActive ? "Clear Demo" : "Load Demo Interview");
    demoBtn.addEventListener("click", () => {
      state.isDemoActive = !state.isDemoActive;
      if (!state.isDemoActive && state.audioEl) {
        try { state.audioEl.pause(); } catch (_) {}
        state.isPlaying = false;
      }
      refreshIndex();
    });
    row1.appendChild(demoBtn);
    transport.appendChild(row1);

    const activeTr = state.index.transcripts.find((t) => t.id === state.transcriptId) || state.index.transcripts[0] || null;
    if (activeTr && !state.isDemoActive && (activeTr.noteKey || activeTr.itemID || activeTr.docPath)) {
      appendDualOpenButtons(doc, row1, {
        label: "NOTE",
        tabTip: "Open Transcript Note in a Zotero Tab",
        winTip: "Open Transcript Note in a standalone Zotero New Window",
        onOpen: (inWin) => {
          if (api && typeof api.openZoteroNote === "function") {
            void api.openZoteroNote(activeTr, { openInWindow: inWin });
          }
        },
      });
    }
    const cues = (activeTr && activeTr.cues) || [];
    const maxEnd = cues.reduce((mx, c) => Math.max(mx, Number(c.endSec) || 0), 0);
    const dur = Math.max(state.durationSec || 24, maxEnd || 24);

    if (trCore && typeof trCore.renderWaveformSVG === "function") {
      const wfBox = el(doc, "div", "zqs-svg-box zqs-waveform-box");
      const coloredCues = cues.map((c) => Object.assign({}, c, {
        color: c.codes && c.codes[0] && qdaCore ? qdaCore.deterministicColor(c.codes[0]) : "#e879f9",
      }));
      appendSafeSvg(doc, wfBox, trCore.renderWaveformSVG(null, {
        theme: state.theme,
        durationSec: dur,
        currentTimeSec: state.currentTimeSec,
        cues: coloredCues,
      }));
      wfBox.addEventListener("click", (ev) => {
        const rect = wfBox.getBoundingClientRect();
        const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
        state.currentTimeSec = frac * dur;
        if (state.audioEl) state.audioEl.currentTime = state.currentTimeSec;
        render();
      });
      transport.appendChild(wfBox);
    }
    body.appendChild(transport);

    const cuePane = el(doc, "div", "zqs-pane is-fill-pane");
    cuePane.appendChild(el(doc, "div", "zqs-pane-head", `Transcript cues (${cues.length})`));
    if (!cues.length) {
      cuePane.appendChild(el(doc, "div", "zqs-banner-desc", "Select a timestamped Zotero transcript note above, import a .vtt/.srt/.json file, or click Load Demo Interview."));
    } else {
      const list = el(doc, "div", "zqs-seg-list");
      mountProgressiveList(
        doc,
        list,
        cues,
        (cue) => {
          const card = el(doc, "div", "zqs-seg-card");
          const meta = el(doc, "div", "zqs-seg-meta");
          const tsBtn = el(doc, "button", "zqs-btn is-sm is-outline", trCore ? trCore.formatSecondsToTimestamp(cue.startSec, false) : `${cue.startSec}s`);
          tsBtn.addEventListener("click", () => {
            state.currentTimeSec = cue.startSec;
            if (state.audioEl) state.audioEl.currentTime = cue.startSec;
            render();
          });
          const leftM = el(doc, "div", "zqs-row");
          leftM.append(tsBtn, el(doc, "strong", "", cue.speaker || "Speaker"));
          meta.appendChild(leftM);

          const rightM = el(doc, "div", "zqs-row");
          if (activeTr && !state.isDemoActive && (activeTr.noteKey || activeTr.itemID || activeTr.docPath)) {
            appendDualOpenButtons(doc, rightM, {
              label: "NOTE",
              tabTip: "Open Transcript Note at this cue in a Zotero Tab",
              winTip: "Open Transcript Note at this cue in a standalone New Window",
              onOpen: (inWin) => {
                if (api && typeof api.openZoteroNote === "function") {
                  void api.openZoteroNote(activeTr, { openInWindow: inWin, excerptText: cue.text || "" });
                }
              },
            });
          }
          const codeBtn = el(doc, "button", "zqs-btn is-sm", "+ Code cue");
          codeBtn.addEventListener("click", () => {
            state.scrollPos.cueList = list.scrollTop;
            state.activeModal = {
              kind: "register-code",
              onPick: async (pickedCode) => {
                if (state.isDemoActive && activeTr && trCore) {
                  activeTr.markdown = trCore.appendCodeToTranscriptLine(activeTr.markdown, cue.lineIndex, pickedCode);
                  activeTr.cues = trCore.parseMarkdownTranscriptCues(activeTr.markdown);
                  setStatus(`Coded demo cue with #${pickedCode}.`, false);
                } else if (api && activeTr && activeTr.itemID) {
                  await api.appendCodeToZoteroTranscriptNote(activeTr.itemID, cue.lineIndex, pickedCode);
                  setStatus(`Coded transcript cue with #${pickedCode}.`, false);
                }
              },
            };
            render();
          });
          rightM.appendChild(codeBtn);
          meta.appendChild(rightM);
          card.appendChild(meta);
          card.appendChild(el(doc, "div", "", cue.text));
          if (cue.codes && cue.codes.length) {
            const cr = el(doc, "div", "zqs-row");
            for (const c of cue.codes) cr.appendChild(el(doc, "span", "zqs-chip", "#" + c));
            card.appendChild(cr);
          }
          return card;
        },
        { batchSize: PROGRESSIVE_BATCH, scrollKey: "cueList" }
      );
      cuePane.appendChild(list);
    }
    body.appendChild(cuePane);
  }

  // ── Tab 4: Matrix & Saturation ────────────────────────────────────────────

  function renderAnalyticsTab(doc, body) {
    if (!qdaCore) return;
    const toolbar = el(doc, "div", "zqs-toolbar-card");
    const left = el(doc, "div", "zqs-row");
    for (const [sc, lbl] of [["segment", "Co-occurrence: Segment Level"], ["document", "Co-occurrence: Document Level"]]) {
      const b = el(doc, "button", "zqs-btn" + (state.coocScope === sc ? " is-outline" : ""), lbl);
      b.addEventListener("click", () => {
        state.coocScope = sc;
        render();
      });
      left.appendChild(b);
    }
    toolbar.appendChild(left);

    const csvBtn = el(doc, "button", "zqs-btn is-primary", "📤 Export Coded Excerpts (.csv)");
    csvBtn.addEventListener("click", async () => {
      const api = getApi();
      const rawCsv = qdaCore.exportCodedSegmentsCsv(state.index.segments);
      const safeCsv = api ? api.scrubIrbTextSync(rawCsv) : rawCsv;
      if (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero.initZoteroFilePicker) {
        const fp = AporiaPipelineGuideZotero.initZoteroFilePicker(window, "Export Coded Segments CSV", "save", [["CSV (*.csv)", "*.csv"]], "Qualitative_Coded_Segments.csv");
        if (fp) {
          const rv = await new Promise((r) => fp.open(r));
          if ((rv === 0 || rv === 2) && fp.file) {
            await IOUtils.writeUTF8(fp.file.path, safeCsv);
            setStatus(`Saved ${fp.file.leafName}.`, false);
            render();
          }
        }
      }
    });
    toolbar.appendChild(csvBtn);
    body.appendChild(toolbar);

    const matrix = qdaCore.computeCodeCooccurrence(state.index.segments, { scope: state.coocScope });
    const sat = qdaCore.computeSaturationCurve(state.index.segments);

    const two = el(doc, "div", "zqs-two-col");
    const hmPane = el(doc, "div", "zqs-pane");
    hmPane.appendChild(el(doc, "div", "zqs-pane-head", "Code Co-Occurrence Heatmap"));
    const hmBox = el(doc, "div", "zqs-svg-box");
    appendSafeSvg(doc, hmBox, qdaCore.renderCooccurrenceHeatmapSVG(matrix, { theme: state.theme }));
    hmPane.appendChild(hmBox);
    two.appendChild(hmPane);

    const satPane = el(doc, "div", "zqs-pane");
    satPane.appendChild(el(doc, "div", "zqs-pane-head", "Theoretical Saturation Curve"));
    const satBox = el(doc, "div", "zqs-svg-box");
    appendSafeSvg(doc, satBox, qdaCore.renderSaturationCurveSVG(sat, { theme: state.theme }));
    satPane.appendChild(satBox);
    two.appendChild(satPane);
    body.appendChild(two);
  }

  // ── Tab 5: Triangulation (`Send to Evidence Loom`) ────────────────────────

  function renderTriangulationTab(doc, body) {
    if (!qdaCore) return;
    const api = getApi();
    const tri = qdaCore.buildTriangulationMatrix(state.selectedCode || "", state.index.segments, state.index.literatureRecords);

    const toolbar = el(doc, "div", "zqs-toolbar-card");
    const left = el(doc, "div", "zqs-row");
    const codeSel = el(doc, "select", "zqs-select");
    const allOpt = el(doc, "option", "", `All codes (${state.index.segments.length})`);
    allOpt.value = "";
    codeSel.appendChild(allOpt);
    for (const fc of state.index.flatCodes) {
      const opt = el(doc, "option", "", `#${fc.path} (${fc.totalCount ?? fc.directCount ?? 0})`);
      opt.value = fc.path;
      if (state.selectedCode === fc.path) opt.selected = true;
      codeSel.appendChild(opt);
    }
    codeSel.addEventListener("change", () => {
      state.selectedCode = codeSel.value;
      render();
    });
    left.appendChild(codeSel);

    for (const [bId, lbl, cnt, cls] of [
      ["all", "All", tri.allMatches.length, ""],
      ["confirming", "Confirming", tri.confirming.length, "is-emerald"],
      ["extending", "Extending", tri.extending.length, "is-cyan"],
      ["discrepant", "Discrepant", tri.discrepant.length, "is-amber"],
    ]) {
      const pill = el(doc, "button", `zqs-btn is-sm ${state.triBucket === bId ? "is-primary" : cls}`, `${lbl} (${cnt})`);
      pill.addEventListener("click", () => {
        state.triBucket = bId;
        render();
      });
      left.appendChild(pill);
    }
    toolbar.appendChild(left);

    const right = el(doc, "div", "zqs-row");
    const blockMd = qdaCore.buildTriangulatedBlockMarkdown(tri);

    const copyBtn = el(doc, "button", "zqs-btn", "Copy Triangulated Block");
    copyBtn.addEventListener("click", () => {
      const scrubbed = api ? api.scrubIrbTextSync(blockMd) : blockMd;
      if (copyToClipboard(scrubbed)) setStatus("Copied IRB-scrubbed triangulated synthesis block to clipboard.", false);
      render();
    });
    right.appendChild(copyBtn);

    const loomBtn = el(doc, "button", "zqs-btn is-primary", "Send to Evidence Loom");
    loomBtn.addEventListener("click", async () => {
      if (!api) return;
      const res = await api.sendTriangulationToEvidenceLoom({
        codePath: tri.codePath,
        title: `Triangulated Synthesis — #${tri.codePath}`,
        markdown: blockMd,
        citekeys: tri.allMatches.map((m) => m.citekey).filter(Boolean),
        empiricalCount: tri.empiricalCount,
        literatureCount: tri.allMatches.length,
      }, window.opener || window);
      if (res && res.ok !== false) {
        setStatus(
          res.routedTo === "zotero-evidence-loom"
            ? `Sent #${tri.codePath} triangulated block directly into Evidence Loom.`
            : `Saved #${tri.codePath} triangulated block as Zotero staging note (${res.key || "OK"}).`,
          false
        );
      } else {
        setStatus((res && res.error) || "Could not hand off to Evidence Loom.", true);
      }
      render();
    });
    right.appendChild(loomBtn);

    const skBtn = el(doc, "button", "zqs-btn", "🎁 + Share Kit");
    skBtn.addEventListener("click", async () => {
      if (!api) return;
      const res = await api.stageInShareKit([
        {
          id: `zqs_tri_${tri.codePath}`,
          title: `Triangulation — #${tri.codePath}`,
          fileName: `Triangulation_${String(tri.codePath).replace(/[^A-Za-z0-9_-]+/g, "_")}.md`,
          ext: ".md",
          collection: "L1.5 Qualitative Studio",
          content: blockMd,
        },
      ], window.opener || window);
      setStatus(res.ok ? "Staged IRB-scrubbed triangulation memo into Share Kit." : res.error, !res.ok);
      render();
    });
    right.appendChild(skBtn);
    toolbar.appendChild(right);
    body.appendChild(toolbar);

    const litByDocPath = new Map((state.index.literatureRecords || []).map((r) => [r.docPath, r]));
    const two = el(doc, "div", "zqs-two-col is-fill-split");
    const empPane = el(doc, "div", "zqs-pane");
    empPane.appendChild(el(doc, "div", "zqs-pane-head", `Empirical Participant Quotes (${tri.empiricalSegments.length})`));
    const empList = el(doc, "div", "zqs-seg-list");
    if (!tri.empiricalSegments.length) {
      empList.appendChild(el(doc, "div", "zqs-banner-desc", "No coded quotes in current filter. Click 🧪 Demo to preview Empirical × Literature Triangulation."));
    } else {
      mountProgressiveList(
        doc,
        empList,
        tri.empiricalSegments,
        (seg) => {
          const c = el(doc, "div", "zqs-seg-card");
          const meta = el(doc, "div", "zqs-seg-meta");
          meta.appendChild(el(doc, "span", "", seg.speaker || seg.docTitle || "Participant"));
          const actRow = el(doc, "div", "zqs-row");
          appendSegmentSourceButtons(doc, actRow, seg, api);
          meta.appendChild(actRow);
          c.appendChild(meta);
          c.appendChild(el(doc, "div", "", `"${seg.text}"`));
          return c;
        },
        { batchSize: PROGRESSIVE_BATCH, scrollKey: "empList" }
      );
    }
    empPane.appendChild(empList);
    two.appendChild(empPane);

    const litPane = el(doc, "div", "zqs-pane");
    const litRows = state.triBucket === "confirming"
      ? tri.confirming
      : state.triBucket === "extending"
      ? tri.extending
      : state.triBucket === "discrepant"
      ? tri.discrepant
      : tri.allMatches;
    litPane.appendChild(el(doc, "div", "zqs-pane-head", `Triangulated Zotero Literature (${litRows.length})`));
    const litList = el(doc, "div", "zqs-seg-list");
    if (!litRows.length) {
      litList.appendChild(el(doc, "div", "zqs-banner-desc", "No matching Zotero literature records yet for this code."));
    } else {
      mountProgressiveList(
        doc,
        litList,
        litRows,
        (m) => {
          const srcRec = litByDocPath.get(m.docPath) || null;
          const c = el(doc, "div", "zqs-seg-card");
          const meta = el(doc, "div", "zqs-seg-meta");
          const bCls = m.bucket === "confirming" ? "is-emerald" : m.bucket === "extending" ? "is-cyan" : "is-amber";
          const leftMeta = el(doc, "div", "zqs-row");
          leftMeta.append(
            el(doc, "span", `zqs-chip ${bCls}`, String(m.bucket || "match").toUpperCase()),
            el(doc, "span", "", `@${m.citekey}${m.year ? ` (${m.year})` : ""}`),
            el(doc, "span", "zqs-chip", `Score: ${m.score}`)
          );
          meta.appendChild(leftMeta);
          const rightActs = el(doc, "div", "zqs-row");
          if (srcRec && !state.isDemoActive) {
            if (srcRec.noteKey || srcRec.noteItemID) {
              appendDualOpenButtons(doc, rightActs, {
                label: "NOTE",
                tabTip: "Open linked Zotero Note in a Tab",
                winTip: "Open linked Zotero Note in a standalone New Window",
                onOpen: (inWin) => {
                  if (api && typeof api.openZoteroNote === "function") {
                    void api.openZoteroNote(srcRec, { openInWindow: inWin, excerptText: m.excerpt || "" });
                  }
                },
              });
            }
            if (srcRec.pdfUri) {
              const pUri = m.page ? `${srcRec.pdfUri}?page=${encodeURIComponent(m.page)}` : srcRec.pdfUri;
              appendDualOpenButtons(doc, rightActs, {
                label: "PDF",
                outline: true,
                tabTip: "Open PDF in a Zotero Reader Tab",
                winTip: "Open PDF in a standalone Zotero Reader Window",
                onOpen: (inWin) => api && api.openZoteroUri(pUri, { openInWindow: inWin }),
              });
            } else if (!srcRec.noteKey && srcRec.itemKey) {
              const itBtn = el(doc, "button", "zqs-btn is-sm", "ITEM ↗");
              itBtn.setAttribute("title", "Select item in Zotero Library");
              itBtn.addEventListener("click", () => api && api.openZoteroUri(`zotero://select/library/items/${srcRec.itemKey}`));
              rightActs.appendChild(itBtn);
            }
          }
          meta.appendChild(rightActs);
          c.appendChild(meta);
          c.appendChild(el(doc, "strong", "", m.title || m.citekey));
          c.appendChild(el(doc, "div", "", `"${String(m.excerpt || "").slice(0, 260)}"`));
          return c;
        },
        { batchSize: PROGRESSIVE_BATCH, scrollKey: "litList" }
      );
    }
    litPane.appendChild(litList);
    two.appendChild(litPane);
    body.appendChild(two);
  }

  // ── Tab 6: REFI-QDA (.qdpx / .qdc) ────────────────────────────────────────

  function renderQdpxTab(doc, body) {
    if (!qdpxCore) return;
    const api = getApi();
    const statusStrip = el(doc, "div", "zqs-toolbar-card");
    statusStrip.append(
      el(doc, "span", "zqs-stat-pill", `${state.index.flatCodes.length} code(s) · ${state.index.segments.length} segment(s) · ${state.index.memos.length} memo(s)`),
      el(doc, "span", "zqs-chip is-emerald", state.irbStore.enabled ? "🛡️ IRB Shield Armed" : "🛡️ IRB Shield Ready")
    );
    body.appendChild(statusStrip);

    const two = el(doc, "div", "zqs-two-col");

    // Outbound
    const outPane = el(doc, "div", "zqs-pane");
    outPane.appendChild(el(doc, "div", "zqs-pane-head", "Outbound Export — NVivo · ATLAS.ti · MAXQDA · Taguette"));

    const qdpxCard = el(doc, "div", "zqs-seg-card");
    qdpxCard.appendChild(el(doc, "strong", "", ".QDPX · Full REFI-QDA Project Archive"));
    qdpxCard.appendChild(el(doc, "div", "zqs-banner-desc", "Packages project.qde + plain-text sources, character-offset coding selections, and analytical memos (IRB-scrubbed when armed)."));
    const qdpxActs = el(doc, "div", "zqs-row");
    const scrubNodeList = (nodes) => {
      if (!Array.isArray(nodes)) return [];
      return nodes.map((n) => {
        if (!n || typeof n !== "object") return n;
        const copy = Object.assign({}, n);
        if (typeof copy.description === "string") copy.description = api ? api.scrubIrbTextSync(copy.description) : copy.description;
        if (typeof copy.example === "string") copy.example = api ? api.scrubIrbTextSync(copy.example) : copy.example;
        if (typeof copy.memo === "string") copy.memo = api ? api.scrubIrbTextSync(copy.memo) : copy.memo;
        if (Array.isArray(copy.children)) copy.children = scrubNodeList(copy.children);
        return copy;
      });
    };
    const buildQdpxNow = () => {
      if (api && typeof api.exportQdpxBytes === "function") {
        return api.exportQdpxBytes({
          index: state.index,
          projectName: "Zotero_Qualitative_Study",
          origin: "Aporia Atelier Qualitative Studio (Zotero 7–11)",
        });
      }
      const scrubbedSegs = state.index.segments.map((s) => Object.assign({}, s, {
        text: api ? api.scrubIrbTextSync(s.text || "") : (s.text || ""),
        excerpt: typeof s.excerpt === "string" ? (api ? api.scrubIrbTextSync(s.excerpt) : s.excerpt) : s.excerpt,
        docTitle: typeof s.docTitle === "string" ? (api ? api.scrubIrbTextSync(s.docTitle) : s.docTitle) : s.docTitle,
        speaker: typeof s.speaker === "string" ? (api ? api.scrubIrbTextSync(s.speaker) : s.speaker) : s.speaker,
      }));
      const scrubbedMemos = state.index.memos.map((m) => Object.assign({}, m, {
        title: typeof m.title === "string" ? (api ? api.scrubIrbTextSync(m.title) : m.title) : m.title,
        body: api ? api.scrubIrbTextSync(m.body || "") : (m.body || ""),
        excerpt: typeof m.excerpt === "string" ? (api ? api.scrubIrbTextSync(m.excerpt) : m.excerpt) : m.excerpt,
      }));
      const scrubbedProj = api ? api.scrubIrbTextSync("Zotero_Qualitative_Study") : "Zotero_Qualitative_Study";
      return qdpxCore.exportQdpxArchive({
        projectName: scrubbedProj,
        origin: "Aporia Atelier Qualitative Studio (Zotero 7–11)",
        codeTree: scrubNodeList(state.index.codeTree),
        segments: scrubbedSegs,
        memos: scrubbedMemos,
      });
    };

    const expQdpxBtn = el(doc, "button", "zqs-btn is-primary", "Export project (.qdpx)");
    expQdpxBtn.addEventListener("click", async () => {
      try {
        const arch = buildQdpxNow();
        if (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero.initZoteroFilePicker) {
          const fp = AporiaPipelineGuideZotero.initZoteroFilePicker(window, "Export REFI-QDA Project (.qdpx)", "save", [["REFI-QDA Project (*.qdpx)", "*.qdpx"]], arch.fileName);
          if (fp) {
            const rv = await new Promise((r) => fp.open(r));
            if ((rv === 0 || rv === 2) && fp.file) {
              await IOUtils.write(fp.file.path, arch.bytes);
              setStatus(`Exported ${fp.file.leafName} (${arch.stats.codeCount} codes, ${arch.stats.selectionCount} selections).`, false);
              render();
            }
          }
        }
      } catch (e) {
        setStatus("Export blocked: " + String((e && e.message) || e), true);
        render();
      }
    });
    qdpxActs.appendChild(expQdpxBtn);

    const expQdpxSk = el(doc, "button", "zqs-btn", "🎁 Export .qdpx + Share Kit");
    expQdpxSk.addEventListener("click", async () => {
      if (!api) return;
      try {
        const arch = buildQdpxNow();
        const res = await api.stageInShareKit([
          {
            id: "zqs_qdpx_project",
            title: arch.fileName,
            fileName: arch.fileName,
            ext: ".qdpx",
            collection: "L1.5 Qualitative Studio",
            bytes: arch.bytes,
          },
        ], window.opener || window);
        setStatus(res.ok ? `Staged ${arch.fileName} into Colleague Share Kit.` : res.error, !res.ok);
      } catch (e) {
        setStatus("Share Kit staging blocked: " + String((e && e.message) || e), true);
      }
      render();
    });
    qdpxActs.appendChild(expQdpxSk);
    qdpxCard.appendChild(qdpxActs);
    outPane.appendChild(qdpxCard);

    const qdcCard = el(doc, "div", "zqs-seg-card");
    qdcCard.appendChild(el(doc, "strong", "", ".QDC · Inductive Hierarchical Codebook XML"));
    qdcCard.appendChild(el(doc, "div", "zqs-banner-desc", "Exports hierarchical codes, hex swatches, and descriptions without source transcripts — ideal for co-author codebook alignment."));
    const qdcActs = el(doc, "div", "zqs-row");
    const expQdcBtn = el(doc, "button", "zqs-btn", "Export codebook (.qdc)");
    expQdcBtn.addEventListener("click", async () => {
      try {
        const xml = api
          ? api.getQualitativeCodebookPayload(state.index).xml
          : qdpxCore.exportQdcCodebookXml(scrubNodeList(state.index.codeTree));
        if (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero.initZoteroFilePicker) {
          const fp = AporiaPipelineGuideZotero.initZoteroFilePicker(window, "Export REFI-QDA Codebook (.qdc)", "save", [["REFI-QDA Codebook (*.qdc)", "*.qdc"]], "Qualitative_Codebook.qdc");
          if (fp) {
            const rv = await new Promise((r) => fp.open(r));
            if ((rv === 0 || rv === 2) && fp.file) {
              await IOUtils.writeUTF8(fp.file.path, xml);
              setStatus(`Exported codebook ${fp.file.leafName}.`, false);
              render();
            }
          }
        }
      } catch (e) {
        setStatus("Codebook export blocked: " + String((e && e.message) || e), true);
        render();
      }
    });
    qdcActs.appendChild(expQdcBtn);

    const expQdcSk = el(doc, "button", "zqs-btn", "🎁 Export .qdc + Share Kit");
    expQdcSk.addEventListener("click", async () => {
      if (!api) return;
      try {
        const payload = api.getQualitativeCodebookPayload(state.index);
        const res = await api.stageInShareKit([
          {
            id: "zqs_qdc_codebook",
            title: payload.fileName,
            fileName: payload.fileName,
            ext: ".qdc",
            collection: "L1.5 Qualitative Studio",
            content: payload.xml,
          },
        ], window.opener || window);
        setStatus(res.ok ? `Staged ${payload.fileName} into Colleague Share Kit.` : res.error, !res.ok);
      } catch (e) {
        setStatus("Share Kit staging blocked: " + String((e && e.message) || e), true);
      }
      render();
    });
    qdcActs.appendChild(expQdcSk);
    qdcCard.appendChild(qdcActs);
    outPane.appendChild(qdcCard);
    two.appendChild(outPane);

    // Inbound
    const inPane = el(doc, "div", "zqs-pane");
    inPane.appendChild(el(doc, "div", "zqs-pane-head", "Inbound Import — Preview-First (.qdpx / .qdc / .qde)"));
    const inCard = el(doc, "div", "zqs-seg-card");
    inCard.appendChild(el(doc, "div", "zqs-banner-desc", "Inspect incoming codes, sources, and memos before merging Codebook Only or reconstructing coded Zotero notes."));
    const browseBtn = el(doc, "button", "zqs-btn is-primary", "Browse Disk (.qdpx / .qdc / .qde)…");
    browseBtn.addEventListener("click", async () => {
      if (typeof AporiaPipelineGuideZotero === "undefined" || !AporiaPipelineGuideZotero.initZoteroFilePicker) return;
      const fp = AporiaPipelineGuideZotero.initZoteroFilePicker(window, "Import REFI-QDA (.qdpx / .qdc / .qde)", "open", [
        ["REFI-QDA Files (*.qdpx; *.qdc; *.qde)", "*.qdpx; *.qdc; *.qde"],
      ]);
      if (!fp) return;
      const rv = await new Promise((r) => fp.open(r));
      if (rv !== 0 || !fp.file) return;
      try {
        const lower = fp.file.leafName.toLowerCase();
        if (lower.endsWith(".qdpx")) {
          const bytes = await IOUtils.read(fp.file.path);
          state.importedPreview = qdpxCore.importQdpxArchive(bytes);
        } else {
          const xml = await IOUtils.readUTF8(fp.file.path);
          state.importedPreview = qdpxCore.parseRefiQdaXml(xml);
        }
        setStatus(`Preview ready: ${(state.importedPreview.codes || []).length} code(s), ${(state.importedPreview.sources || []).length} source(s).`, false);
      } catch (e) {
        setStatus("Invalid REFI-QDA file: " + String((e && e.message) || e), true);
      }
      render();
    });
    inCard.appendChild(browseBtn);

    if (state.importedPreview) {
      const prev = state.importedPreview;
      inCard.appendChild(el(doc, "div", "zqs-diff-box", `Incoming REFI-QDA Summary:\n• Codes: ${(prev.codes || []).length}\n• Sources: ${(prev.sources || []).length}\n• Notes/Memos: ${(prev.notes || []).length}`));
      const mergeRow = el(doc, "div", "zqs-row");
      const mergeCodesBtn = el(doc, "button", "zqs-btn", "Merge Codebook Only");
      mergeCodesBtn.addEventListener("click", async () => {
        if (!api) return;
        for (const c of prev.flatCodes || prev.codes || []) {
          const p = c.path || c.name;
          if (p) api.registerCodeDefinition(p, { color: c.color, description: c.description });
        }
        state.importedPreview = null;
        setStatus("Merged REFI-QDA codebook into Zotero Qualitative Studio.", false);
        await refreshIndex();
      });
      mergeRow.appendChild(mergeCodesBtn);

      const mergeAllBtn = el(doc, "button", "zqs-btn is-primary", "Import Codebook + Coded Zotero Notes");
      mergeAllBtn.addEventListener("click", async () => {
        if (!api) return;
        for (const c of prev.flatCodes || prev.codes || []) {
          const p = c.path || c.name;
          if (p) api.registerCodeDefinition(p, { color: c.color, description: c.description });
        }
        let created = 0;
        for (const src of prev.sources || []) {
          const md = qdpxCore.reconstructCodedMarkdown(src);
          const r = await api.createZoteroNoteWithTags({
            title: src.name || "Imported REFI-QDA Source",
            markdown: md,
            tags: ["#qualitative-imported"],
          });
          if (r.ok) created++;
        }
        state.importedPreview = null;
        state.isDemoActive = false;
        setStatus(`Imported REFI-QDA codebook and ${created} coded Zotero note(s).`, false);
        await refreshIndex();
      });
      mergeRow.appendChild(mergeAllBtn);
      inCard.appendChild(mergeRow);
    }
    inPane.appendChild(inCard);
    two.appendChild(inPane);
    body.appendChild(two);
  }

  // ── Top-Level Render ──────────────────────────────────────────────────────

  function render() {
    const doc = document;
    const root = doc.getElementById("zqs-root");
    if (!root) return;
    root.setAttribute("data-theme", state.theme);
    root.textContent = "";

    const api = getApi();
    const pgz = window.AporiaPipelineGuideZotero || null;

    // Unified Header
    const header = el(doc, "div", "zqs-header");
    const brand = el(doc, "div", "zqs-brand aa-uhead is-workspace");
    brand.setAttribute("data-aa-tone", "qual");
    const logoHost = el(doc, "span", "zqs-logo aa-uhead-bento");
    appendSafeSvg(doc, logoHost, renderStudioLogoBentoSVG(state.theme));
    brand.appendChild(logoHost);
    const titleEl = el(doc, "h2", "zqs-title aa-zws-title aa-uhead-title", "Qualitative Studio");
    brand.appendChild(titleEl);
    if (pgz) {
      if (typeof pgz.recordZoteroWorkspaceNav === "function") {
        const curTab = state.tab;
        pgz.recordZoteroWorkspaceNav(doc, `tab:${curTab}`, () => {
          state.tab = curTab;
          render();
        });
      }
      if (typeof pgz.stackWorkspaceTitleAndStagePill === "function") {
        pgz.stackWorkspaceTitleAndStagePill(doc, titleEl, "l15", {
          tone: "qual",
          selfTarget: "qualitative-studio",
          showWorkspaceRow: true,
        });
      }
    }
    header.appendChild(brand);

    const hRight = el(doc, "div", "zqs-brand-right");
    hRight.appendChild(el(doc, "span", "zqs-stat-pill", `${state.index.flatCodes.length} codes · ${state.index.segments.length} segments`));

    const irbBtn = el(doc, "button", "zqs-btn is-sm" + (state.irbStore.enabled ? " is-outline" : ""), state.irbStore.enabled ? "🛡️ IRB Armed" : "IRB Shield");
    irbBtn.addEventListener("click", () => {
      state.activeModal = { kind: "irb-shield" };
      render();
    });
    hRight.appendChild(irbBtn);

    const rescanBtn = el(doc, "button", "zqs-btn is-sm", "↻ Rescan");
    rescanBtn.addEventListener("click", () => {
      state.isDemoActive = false;
      refreshIndex();
    });
    hRight.appendChild(rescanBtn);

    const demoBtn = el(doc, "button", "zqs-btn is-sm", state.isDemoActive ? "Clear Demo" : "🧪 Demo");
    demoBtn.addEventListener("click", () => {
      state.isDemoActive = !state.isDemoActive;
      refreshIndex();
    });
    hRight.appendChild(demoBtn);

    const themeBtn = el(doc, "button", "zqs-btn is-sm", state.theme === "dark" ? "Light" : "Dark");
    themeBtn.addEventListener("click", () => {
      state._userToggledTheme = true;
      state.theme = state.theme === "dark" ? "light" : "dark";
      if (doc.documentElement) doc.documentElement.setAttribute("data-user-theme", state.theme);
      if (api) api.setPref("themeMode", "user:" + state.theme);
      render();
    });
    hRight.appendChild(themeBtn);

    if (pgz) {
      if (pgz.createBetaBadge) {
        hRight.appendChild(pgz.createBetaBadge(doc, {
          stageId: "l15",
          sourcePluginId: "zotero-qualitative-studio@asstrole",
          sourcePluginName: "Qualitative Studio (Zotero)",
        }));
      }
      if (pgz.createCaptureCartButton) {
        hRight.appendChild(pgz.createCaptureCartButton(doc));
      }
      if (pgz.createDoctorIconButton) {
        hRight.appendChild(pgz.createDoctorIconButton(doc, {
          stageId: "l15",
          sourcePluginId: "zotero-qualitative-studio@asstrole",
          sourcePluginName: "Qualitative Studio (Zotero)",
        }));
      }
      if (pgz.createGuideIconButton) {
        hRight.appendChild(pgz.createGuideIconButton(doc, {
          title: "Open Qualitative Studio 8-Tab Visual Studio Guide",
          onClick: () => openGuideForTab(),
        }));
      }
    }

    const aaSeal = el(doc, "button", "zqs-aa-corner-seal");
    aaSeal.setAttribute("type", "button");
    aaSeal.setAttribute("title", "Aporia Atelier — Suite Menu or Command Center");
    const aaImg = el(doc, "img", "");
    aaImg.setAttribute("src", "chrome://qualitative-studio/content/icons/aporia-atelier.svg");
    aaImg.setAttribute("width", "22");
    aaImg.setAttribute("height", "22");
    aaImg.setAttribute("alt", "");
    aaSeal.appendChild(aaImg);
    aaSeal.addEventListener("click", () => api && api.openCommandCenterOrStudio(window));
    hRight.appendChild(aaSeal);

    header.appendChild(hRight);
    root.appendChild(header);

    // 6-Tab Strip
    const tabsBar = el(doc, "div", "zqs-tabs");
    const tRow = el(doc, "div", "zqs-tab-row");
    for (const tKey of Object.keys(TAB_BANNERS)) {
      const tb = TAB_BANNERS[tKey];
      const btn = el(doc, "button", "zqs-tab-btn" + (state.tab === tKey ? " is-active" : ""), tb.label);
      btn.addEventListener("click", () => {
        state.tab = tKey;
        render();
      });
      tRow.appendChild(btn);
    }
    tabsBar.appendChild(tRow);
    root.appendChild(tabsBar);

    if (state.statusMsg) {
      root.appendChild(el(doc, "div", "zqs-status" + (state.statusErr ? " is-err" : ""), state.statusMsg));
    }

    const isFillTab =
      (state.tab === "codebook" && !state.showSankey) ||
      state.tab === "media" ||
      state.tab === "triangulation";
    const body = el(doc, "div", "zqs-body" + (isFillTab ? " is-fill-body" : ""));
    const meta = TAB_BANNERS[state.tab] || TAB_BANNERS.codebook;
    const banner = el(doc, "div", "zqs-banner");
    banner.style.borderLeftColor = meta.accent;
    const bSvg = el(doc, "div", "zqs-banner-svg");
    appendSafeSvg(doc, bSvg, renderStudioTabBentoSVG(meta.id, state.theme));
    banner.appendChild(bSvg);
    const bCopy = el(doc, "div", "");
    bCopy.append(
      el(doc, "span", "zqs-banner-kicker", meta.kicker),
      el(doc, "h3", "zqs-banner-title", meta.title),
      el(doc, "p", "zqs-banner-desc", meta.desc)
    );
    banner.appendChild(bCopy);
    body.appendChild(banner);

    if (state.tab === "memos") renderMemosTab(doc, body);
    else if (state.tab === "media") renderMediaTab(doc, body);
    else if (state.tab === "analytics") renderAnalyticsTab(doc, body);
    else if (state.tab === "triangulation") renderTriangulationTab(doc, body);
    else if (state.tab === "qdpx") renderQdpxTab(doc, body);
    else renderCodebookTab(doc, body);

    root.appendChild(body);
    renderActiveModal(doc, root);

    if (pgz && typeof pgz.bindUnifiedZoteroOrbsInDoc === "function") {
      pgz.bindUnifiedZoteroOrbsInDoc(doc, window);
    }
  }

  async function applyLaunchRequest(opts) {
    const req = opts && typeof opts === "object" ? opts : {};
    const rawTab = String(req.tab || req.initialTab || "").toLowerCase();
    if (rawTab && TAB_BANNERS[rawTab]) state.tab = rawTab;
    else if (rawTab === "matrix") state.tab = "analytics";
    if (req.scopeMode) state.scopeMode = req.scopeMode;
    if (req.loadDemo) state.isDemoActive = true;
    await refreshIndex();
    if (req.showGuide) openGuideForTab(req.guideTab);
  }

  window.QualitativeStudioUI = {
    async init() {
      const api = getApi();
      const pgz = window.AporiaPipelineGuideZotero || null;
      if (pgz && typeof pgz.bindF4DoctorShortcut === "function") {
        pgz.bindF4DoctorShortcut(document, {
          stageId: "l15",
          sourcePluginId: "zotero-qualitative-studio@asstrole",
          sourcePluginName: "Qualitative Studio (Zotero)",
        });
      }
      if (api) {
        const savedTheme = String(api.getPref("themeMode", "auto") || "auto");
        state.theme =
          savedTheme === "user:light"
            ? "light"
            : savedTheme === "user:dark"
            ? "dark"
            : detectInitialTheme();
        state.coocScope = String(api.getPref("coocScope", "segment") || "segment");
      }
      try {
        if (window.matchMedia) {
          const mq = window.matchMedia("(prefers-color-scheme: light)");
          if (typeof mq.addEventListener === "function") {
            mq.addEventListener("change", () => {
              if (!state._userToggledTheme) {
                state.theme = detectInitialTheme();
                render();
              }
            });
          }
        }
      } catch (_) {}
      const args = window.arguments && window.arguments[0] ? window.arguments[0] : {};
      await applyLaunchRequest(args);
    },
    applyLaunchRequest,
  };
})();
