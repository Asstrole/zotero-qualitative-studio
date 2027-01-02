/* Qualitative Studio Standalone Zotero 7–11 CAQDAS Studio UI — Pure DOM Builders (MIT) */
/* global window, document, DOMParser, Blob, URL, Audio, Components, IOUtils, AporiaPipelineGuideZotero */
(function () {
  "use strict";

  const XHTML_NS = "http://www.w3.org/1999/xhtml";

  const TAB_BANNERS = {
    codebook: {
      id: "codebook",
      label: "Codebook",
      guideTab: "codebook",
      kicker: "LAYER 1.5 · HIERARCHICAL CODING",
      title: "Codebook tree and coded segments",
      desc: "Inspect nested #parent/child codes and Note-Taker marks across Zotero notes and PDF highlights, then rename, merge, or split codes with dry-run diffs.",
      accent: "#e879f9",
    },
    memos: {
      id: "memos",
      label: "Memos",
      guideTab: "memos",
      kicker: "REFLEXIVE INTERPRETATION",
      title: "Analytical memos and Lincoln & Guba dependability",
      desc: "Author and browse #qualitative-memo Zotero notes linked directly to hierarchical #codes and source items.",
      accent: "#c084fc",
    },
    media: {
      id: "media",
      label: "Transcript",
      guideTab: "media",
      kicker: "TIME-ALIGNED AUDIO & VIDEO",
      title: "Waveform and transcript coding",
      desc: "Import .vtt / .srt / Whisper .json transcripts as Zotero notes, sync playback with local audio/video, scrub the waveform, and code cues in one click.",
      accent: "#38bdf8",
    },
    analytics: {
      id: "analytics",
      label: "Matrix & Saturation",
      guideTab: "matrix",
      kicker: "STRUCTURE & NOVELTY TRACKING",
      title: "Co-occurrence matrix and theoretical saturation",
      desc: "Explore segment- or document-level co-occurrence heatmaps, inspect paired excerpts, track saturation plateaus, and export RFC-4180 CSV excerpts.",
      accent: "#34d399",
    },
    triangulation: {
      id: "triangulation",
      label: "Triangulation",
      guideTab: "triangulation",
      kicker: "EMPIRICAL × LITERATURE SYNTHESIS",
      title: "Empirical × Literature Triangulation Split Matrix",
      desc: "Place participant quotes and [HH:MM:SS] cues directly beside Confirming, Extending, and Discrepant Zotero literature, then send blocks directly to Evidence Loom.",
      accent: "#38bdf8",
    },
    qdpx: {
      id: "qdpx",
      label: "REFI-QDA",
      guideTab: "irb-qdpx",
      kicker: "INSTITUTIONAL INTEROPERABILITY",
      title: "REFI-QDA project and codebook exchange",
      desc: "Export and import .qdpx projects or .qdc codebooks compatible with NVivo, ATLAS.ti, MAXQDA, and Taguette — 100% pure JS offline.",
      accent: "#f472b6",
    },
  };

  function sanitizeLiteratureExcerpt(raw) {
    let s = String(raw == null ? "" : raw);
    s = s
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<!--[^>]*$/g, " ")
      .replace(/<!--\s*TNT_META_START\s*--[^>]*?(?=[A-Z@])/g, " ")
      .replace(/<\/?[a-z][a-z0-9:-]*\b[^>]*>/gi, " ")
      .replace(/<\/?[a-z][^>]*$/i, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&amp;/gi, "&")
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = Number(dec);
        return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
      })
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
      })
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/\[![a-z0-9_-]+\][+-]?\s*/gi, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
      .trim();
    return s.length > 260 ? s.slice(0, 257).trimEnd() + "…" : s;
  }

  function createAvioSelect(doc, parentEl, opts) {
    const pgz =
      (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
      (window && window.AporiaPipelineGuideZotero) ||
      null;
    if (pgz && typeof pgz.createZoteroAvionicsSelect === "function") {
      return pgz.createZoteroAvionicsSelect(parentEl || doc, opts);
    }
    const o = opts && typeof opts === "object" ? opts : {};
    const list = Array.isArray(o.options) ? o.options : [];
    let curVal = String(o.value != null ? o.value : (list[0] && list[0].value) || "");
    const btn = el(doc, "button", "zqs-btn " + (o.cls || ""), "");
    btn.setAttribute("type", "button");
    const syncLbl = () => {
      const hit = list.find((x) => String(x.value) === curVal) || list[0];
      btn.textContent = (hit ? hit.label : curVal) + " ▾";
    };
    syncLbl();
    Object.defineProperty(btn, "value", {
      configurable: true,
      get: () => curVal,
      set: (v) => {
        curVal = String(v == null ? "" : v);
        syncLbl();
      },
    });
    if (parentEl) parentEl.appendChild(btn);
    return btn;
  }

  function buildScopeAvionicsOptions() {
    const base = [
      { value: "library", label: "Active Library", badge: "ALL" },
      { value: "collection", label: "Selected Zotero Collection", badge: "PANE" },
      { value: "selection", label: "Selected Zotero Item(s)", badge: "SEL" },
    ];
    try {
      const z = getZotero();
      if (z && z.Collections && typeof z.Collections.getByLibrary === "function") {
        let libID = (z.Libraries && z.Libraries.userLibraryID) || 1;
        const zp = typeof z.getActiveZoteroPane === "function" ? z.getActiveZoteroPane() : null;
        if (zp && typeof zp.getSelectedLibraryID === "function") {
          const lid = zp.getSelectedLibraryID();
          if (lid) libID = lid;
        }
        const cols = z.Collections.getByLibrary(libID) || [];
        const byId = new Map();
        for (let i = 0; i < cols.length; i++) {
          const c = cols[i];
          if (c && c.id) byId.set(c.id, c);
        }
        const pathOf = (c) => {
          const names = [];
          let cur = c;
          let guard = 0;
          while (cur && guard++ < 8) {
            names.unshift(String(cur.name || "Collection"));
            const pid = cur.parentID || cur.parentCollectionID || null;
            cur = pid && byId.has(pid) ? byId.get(pid) : null;
          }
          return names.join(" / ");
        };
        const sorted = cols
          .filter((c) => c && !c.deleted && c.id)
          .map((c) => ({ id: c.id, name: String(c.name || "Collection"), fullPath: pathOf(c) }))
          .sort((a, b) => a.fullPath.localeCompare(b.fullPath));
        for (let i = 0; i < Math.min(80, sorted.length); i++) {
          const c = sorted[i];
          base.push({
            value: "col:" + c.id,
            label: "📁 " + c.name,
            desc: c.fullPath !== c.name ? c.fullPath : "",
          });
        }
      }
    } catch (_) {}
    return base;
  }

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
    scopeValue: "library",
    collectionID: null,
    searchQuery: "",
    selectedCode: "",
    coocScope: "segment",
    coocTopN: 16,
    satWindow: 3,
    analyticsLayout: "bento",
    analyticsCardOrder: ["heatmap", "saturation", "sankey"],
    analyticsSplits: { twoCol: 50, heatmap: 54, sat: 56 },
    analyticsCardHeights: {},
    analyticsInnerHeights: { heatmap: 0, sat: 0 },
    inspectorTabs: [],
    activeInspectorKey: "",
    _activeSplitterTeardown: null,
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
    uvReaderEnabled: false,
    uvNavHitIndex: -1,
    _uvHitNodes: [],
    _unsubUvReader: null,
  };

  function buildActiveCodebookCodesFromState() {
    const flat = state.index && Array.isArray(state.index.flatCodes) ? state.index.flatCodes : [];
    return flat
      .map((c) => {
        const rawPath = String((c && c.path) || (c && c.name) || "").trim();
        const rawName = String((c && c.name) || rawPath).trim();
        if (!rawPath && !rawName) return null;
        return {
          code: rawPath || rawName,
          id: rawPath || rawName,
          path: rawPath || rawName,
          name: (rawPath || rawName).replace(/_/g, " "),
          label: rawName.replace(/_/g, " "),
          color: String((c && c.color) || "#e879f9"),
        };
      })
      .filter(Boolean);
  }

  function syncActiveCodebookBridgeToZoteroApi() {
    const codes = buildActiveCodebookCodesFromState();
    const api = getApi();
    if (api && typeof api === "object") {
      api.getActiveCodebookCodes = () => buildActiveCodebookCodesFromState();
      api.getActiveProject = () => ({
        name: "Qualitative Studio Codebook",
        codes: buildActiveCodebookCodesFromState(),
      });
      api.activeProject = {
        name: "Qualitative Studio Codebook",
        codes,
      };
    }
    return codes;
  }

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

  function resolveZoteroUvGuide() {
    const z = getZotero();
    return (
      (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
      (typeof window !== "undefined" && window.AporiaPipelineGuideZotero) ||
      (z && z.AporiaPipelineGuideZotero) ||
      null
    );
  }

  function resolveCodeDescriptionFromState(codePath) {
    if (!codePath) return "";
    const defs = (state.index && state.index.codeDefs) || {};
    const entry = defs[codePath] || null;
    return entry && typeof entry.description === "string" ? entry.description : "";
  }

  function isZoteroCodePinnedInUvLens(codePath, codeDesc) {
    if (!codePath || !qdaCore || typeof qdaCore.codeTagToLiteratureQuery !== "function") return false;
    const pgz = resolveZoteroUvGuide();
    if (!pgz || typeof pgz.getZoteroUvLensStore !== "function") return false;
    const query = qdaCore.codeTagToLiteratureQuery(codePath, codeDesc);
    const phrase =
      typeof qdaCore.codeTagToUvSkimPhrase === "function"
        ? qdaCore.codeTagToUvSkimPhrase(codePath, codeDesc)
        : query;
    if (!phrase && !query) return false;
    const store = pgz.getZoteroUvLensStore(window);
    const list = (store && store.state && Array.isArray(store.state.customTerms)) ? store.state.customTerms : [];
    const pLow = phrase.toLowerCase();
    const qLow = query.toLowerCase();
    return list.some((ct) => {
      const lbl = String(typeof ct === "string" ? ct : (ct && ct.label) || "").trim().toLowerCase();
      return Boolean(lbl && (lbl === pLow || (qLow && lbl === qLow)));
    });
  }

  async function toggleZoteroCodeInUvLens(codePath, codeDesc) {
    if (!codePath || !qdaCore || typeof qdaCore.codeTagToLiteratureQuery !== "function") {
      return { ok: false, pinned: false, phrase: "" };
    }
    const pgz = resolveZoteroUvGuide();
    if (!pgz || typeof pgz.updateZoteroUvLens !== "function") {
      return { ok: false, pinned: false, phrase: "" };
    }
    const query = qdaCore.codeTagToLiteratureQuery(codePath, codeDesc);
    const phrase =
      typeof qdaCore.codeTagToUvSkimPhrase === "function"
        ? qdaCore.codeTagToUvSkimPhrase(codePath, codeDesc)
        : query;
    if (!phrase) return { ok: false, pinned: false, phrase: "" };
    if (typeof pgz.ensureZoteroUvLensHydrated === "function") {
      try {
        await pgz.ensureZoteroUvLensHydrated(window);
      } catch (_) {}
    }
    const wasPinned = isZoteroCodePinnedInUvLens(codePath, codeDesc);
    const pLow = phrase.toLowerCase();
    const qLow = query.toLowerCase();
    pgz.updateZoteroUvLens(window, (d) => {
      const cur = Array.isArray(d.customTerms) ? d.customTerms : [];
      const filtered = cur.filter((ct) => {
        const lbl = String(typeof ct === "string" ? ct : (ct && ct.label) || "").trim().toLowerCase();
        return lbl !== pLow && (!qLow || lbl !== qLow);
      });
      if (wasPinned) {
        d.customTerms = filtered;
      } else {
        d.customTerms = filtered.concat([{ label: phrase, channel: "study" }]);
        d.uvEnabled = true;
        if (!d.channels || typeof d.channels !== "object") {
          d.channels = { query: true, study: true, methods: true, imrad: true };
        } else {
          d.channels.study = true;
        }
      }
    });
    if (typeof pgz.flushPersistZoteroUvLens === "function") {
      try {
        await pgz.flushPersistZoteroUvLens(window);
      } catch (_) {}
    }
    return { ok: true, pinned: !wasPinned, phrase };
  }

  function launchZoteroLiteratureSearchForCode(codePath, codeDesc) {
    if (!codePath || !qdaCore || typeof qdaCore.codeTagToLiteratureQuery !== "function") {
      return { ok: false, query: "" };
    }
    const query = qdaCore.codeTagToLiteratureQuery(codePath, codeDesc);
    if (!query) return { ok: false, query: "" };
    const z = getZotero();
    const sent = z && z.LibrarySentinel;
    if (sent && typeof sent.openWindow === "function") {
      sent.openWindow("My Library", null, {
        tab: "frontier",
        frontierQuery: query,
        autoFetchFrontier: true,
      });
      setStatus(`Opened Library Sentinel OpenAlex search for #${codePath} ("${query}").`, false);
      return { ok: true, query };
    }
    setStatus(`Install Zotero Library Sentinel (L0) to search OpenAlex literature for "${query}".`, true);
    render();
    return { ok: false, query };
  }

  function mountZoteroCodeLiteratureBridgeButtons(doc, hostEl, codePath, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    if (!doc || !hostEl || !codePath || !qdaCore || typeof qdaCore.codeTagToLiteratureQuery !== "function") {
      return null;
    }
    const desc = o.description !== undefined ? o.description : resolveCodeDescriptionFromState(codePath);
    const query = qdaCore.codeTagToLiteratureQuery(codePath, desc);
    const uvPhrase =
      typeof qdaCore.codeTagToUvSkimPhrase === "function"
        ? qdaCore.codeTagToUvSkimPhrase(codePath, desc)
        : query;
    if (!query) return null;
    const sizeCls = o.small ? " is-sm" : "";

    const searchBtn = el(doc, "button", "zqs-btn" + sizeCls + " zqs-lit-bridge-btn is-sentinel-search", "🧭 Search Literature");
    searchBtn.setAttribute("type", "button");
    searchBtn.setAttribute("title", `Search OpenAlex in Library Sentinel for #${codePath} ("${query}")`);
    searchBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      launchZoteroLiteratureSearchForCode(codePath, desc);
    });
    hostEl.appendChild(searchBtn);

    const uvBtn = el(doc, "button", "zqs-btn" + sizeCls + " zqs-lit-bridge-btn is-uv-pin", "🟣 + UV Skim");
    uvBtn.setAttribute("type", "button");
    const syncUvBtn = () => {
      const pinned = isZoteroCodePinnedInUvLens(codePath, desc);
      uvBtn.classList.toggle("is-uv-pinned", pinned);
      uvBtn.setAttribute("aria-pressed", pinned ? "true" : "false");
      uvBtn.textContent = pinned ? "🟣 ✓ UV Skim" : "🟣 + UV Skim";
      uvBtn.setAttribute(
        "title",
        pinned
          ? `Pinned "${uvPhrase}" in portable Zotero UV Skim Lens (aporia-uv-lens.json) — click to unpin`
          : `Pin "${uvPhrase}" (#${codePath}) into portable Zotero UV Skim Lens (aporia-uv-lens.json) for abstract & PDF skimming`
      );
    };
    syncUvBtn();
    uvBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const res = await toggleZoteroCodeInUvLens(codePath, desc);
      syncUvBtn();
      if (res && res.ok) {
        setStatus(
          res.pinned
            ? `🟣 Pinned "${res.phrase}" (#${codePath}) to portable UV Skim Lens.`
            : `Removed "${res.phrase}" from portable UV Skim Lens.`,
          false
        );
      }
    });
    hostEl.appendChild(uvBtn);
    return { searchBtn, uvBtn };
  }

  function renderZoteroTheoreticalSamplingCard(doc, hostEl, codePath, totalLitCount, isZeroVisible) {
    if (!doc || !hostEl || !codePath || !qdaCore || typeof qdaCore.codeTagToLiteratureQuery !== "function") {
      return null;
    }
    const desc = resolveCodeDescriptionFromState(codePath);
    const query = qdaCore.codeTagToLiteratureQuery(codePath, desc);
    if (!query) return null;
    const card = el(
      doc,
      "div",
      "zqs-seg-card zqs-tri-sampling-card " + (totalLitCount === 0 ? "is-zero-lit" : "is-sparse-lit")
    );
    card.appendChild(
      el(
        doc,
        "div",
        "zqs-tri-sampling-kicker",
        totalLitCount === 0
          ? "CONSTANT-COMPARISON THEORETICAL SAMPLING · 0 LITERATURE MATCHES"
          : `CONSTANT-COMPARISON THEORETICAL SAMPLING · SPARSE LITERATURE (${totalLitCount})`
      )
    );
    card.appendChild(
      el(
        doc,
        "div",
        "zqs-tri-sampling-copy",
        totalLitCount === 0 || isZeroVisible
          ? `No triangulated Zotero literature records matched emergent code #${codePath} yet. Sweep OpenAlex for "${query}" in Library Sentinel or pin this concept to your portable UV Skim lens.`
          : `Only ${totalLitCount} Zotero literature record${totalLitCount === 1 ? "" : "s"} matched #${codePath}. Broaden theoretical sampling for "${query}" in Library Sentinel or pin to UV Skim.`
      )
    );
    const acts = el(doc, "div", "zqs-row zqs-tri-sampling-actions");
    mountZoteroCodeLiteratureBridgeButtons(doc, acts, codePath, { small: true, description: desc });
    card.appendChild(acts);
    hostEl.appendChild(card);
    return card;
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
          "# Demo Interview — Cognitive Scaffolding",
          "- [00:00:04.100 - 00:00:07.800] **Participant P01:** ==First I trace annotated subgoal blocks to see how each step connects.== #cognition/scaffolding/subgoals #cognition/schema",
          "- [00:00:08.300 - 00:00:11.700] **Participant P01:** ==Worked-example fading and self-explanation anchor my retention.== #cognition/transfer/self-explanation",
          "- [00:00:16.100 - 00:00:19.800] **Participant P01:** ==Whenever subgoal rationale is omitted, learners hit a transfer bottleneck.== #cognition/tension/bottleneck #cognition/scaffolding/subgoals",
        ].join("\n");
    const segs = qdaCore ? qdaCore.extractCodedSegmentsFromMarkdown(demoMd, "demo://Cognitive_Scaffolding_Interview.md", { docTitle: "Demo Interview — Cognitive Scaffolding" }) : [];
    const defs = {
      "cognition/scaffolding/subgoals": { color: "#38bdf8", description: "Annotated subgoal blocks & schema cues" },
      "cognition/transfer/self-explanation": { color: "#e879f9", description: "Faded examples & self-explanation prompts" },
      "cognition/tension/bottleneck": { color: "#fb923c", description: "Transfer bottleneck when rationale is omitted" },
      "cognition/bridge/peer-explanation": { color: "#34d399", description: "Peer explanation bridging transfer gaps" },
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
          title: "Reflexive Memo — Worked Examples vs. Unguided Exploration",
          codes: ["cognition/tension/bottleneck", "cognition/scaffolding/subgoals"],
          body: "Informants treat worked steps as an initial scaffold rather than a sufficient condition for far transfer.",
          docPath: "demo://Memo_Cognitive_Transfer.md",
        },
      ],
      transcripts: [
        {
          id: "demo-transcript",
          itemID: null,
          title: "Demo Interview — Cognitive Scaffolding & Transfer",
          docPath: "demo://Cognitive_Scaffolding_Interview.md",
          markdown: demoMd,
          cues,
        },
      ],
      mediaFiles: [
        {
          id: "demo-wav",
          title: "Demo_Interview_Cognitive_Scaffolding.wav (Synthetic 16-bit PCM)",
          filePath: "",
          fileUrl: state.demoAudioUrl,
          contentType: "audio/wav",
        },
      ],
      literatureRecords: [
        {
          citekey: "sweller1988cognitive",
          title: "Cognitive Load During Problem Solving",
          year: "1988",
          docPath: "demo://sweller1988",
          tags: ["cognition/scaffolding/subgoals", "cognition"],
          fullTextLower: "cognitive load during problem solving schema acquisition relies on structured worked examples and reduced extraneous working-memory load cognition/scaffolding/subgoals",
          excerpts: [
            {
              text: "Schema acquisition relies on structured worked examples that reduce extraneous working-memory load during problem solving.",
              slot: 4,
              page: "14",
            },
          ],
        },
        {
          citekey: "kalyuga2003expertise",
          title: "The Expertise Reversal Effect in Instructional Design",
          year: "1988",
          docPath: "demo://kalyuga2003",
          tags: ["cognition/transfer/self-explanation", "cognition/tension/bottleneck"],
          fullTextLower: "the expertise reversal effect however longitudinal lab observations indicate advanced learners benefit when redundant worked-example steps are faded cognition/tension/bottleneck",
          excerpts: [
            {
              text: "However, longitudinal lab observations indicate advanced learners benefit when redundant worked-example steps are faded.",
              slot: 6,
              page: "29",
            },
          ],
        },
      ],
      docContents: new Map([["demo://Cognitive_Scaffolding_Interview.md", demoMd]]),
      codeDefs: defs,
    };
  }

  async function refreshIndex() {
    const api = getApi();
    if (state.isDemoActive) {
      state.index = buildDemoMicroStudyIndex();
      state.transcriptId = "demo-transcript";
      state.mediaId = "demo-wav";
      syncActiveCodebookBridgeToZoteroApi();
      render();
      return;
    }
    if (!api) {
      syncActiveCodebookBridgeToZoteroApi();
      render();
      return;
    }
    try {
      state.irbStore = await api.loadIrbStore();
      state.index = await api.harvestLibraryIndex({
        scopeMode: state.scopeMode,
        collectionID: state.collectionID || undefined,
      });
      if (!state.transcriptId && state.index.transcripts.length) {
        state.transcriptId = state.index.transcripts[0].id;
      }
      if (!state.mediaId && state.index.mediaFiles.length) {
        state.mediaId = state.index.mediaFiles[0].id;
      }
    } catch (e) {
      setStatus("Scan error: " + String((e && e.message) || e), true);
    }
    syncActiveCodebookBridgeToZoteroApi();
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
      inp.setAttribute("placeholder", "e.g. cognition/scaffolding/subgoal-labels");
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

      const foot = el(doc, "div", "zqs-modal-footer");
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
      const srcCode = mSpec.sourceCode || state.selectedCode || "cognition";
      const { backdrop, modal } = buildModalShell(doc, `Rename or Merge #${srcCode}`, "refactor", closeModal);
      modal.appendChild(el(doc, "div", "zqs-banner-desc", "Preview-first refactoring across Zotero notes and hierarchical item tags."));
      modal.appendChild(el(doc, "label", "", "Target code path (parent/child):"));
      const inp = el(doc, "input", "zqs-input");
      inp.setAttribute("type", "text");
      inp.setAttribute("placeholder", "e.g. themes/" + srcCode);
      modal.appendChild(inp);

      let cascadeEnabled = true;
      const pgzModal = typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null;
      if (pgzModal && typeof pgzModal.createZoteroAvionicsRocker === "function") {
        pgzModal.createZoteroAvionicsRocker(doc, {
          parent: modal,
          label: "Cascade rename/merge to child sub-codes",
          value: true,
          onLabel: "ON",
          offLabel: "OFF",
          onChange: (val) => {
            cascadeEnabled = Boolean(val);
            updateDiff();
          },
        });
      } else {
        const chkRow = el(doc, "label", "zqs-row");
        const chk = el(doc, "input", "");
        chk.setAttribute("type", "checkbox");
        chk.checked = true;
        chk.addEventListener("change", () => {
          cascadeEnabled = Boolean(chk.checked);
          updateDiff();
        });
        chkRow.append(chk, doc.createTextNode(" Cascade rename/merge to child sub-codes"));
        modal.appendChild(chkRow);
      }

      const diffBox = el(doc, "div", "zqs-diff-box", "Enter a valid target code path different from the source to inspect the dry-run diff.");
      modal.appendChild(diffBox);

      function updateDiff() {
        const dst = qdaCore ? qdaCore.normalizeCodePath(inp.value) : inp.value.trim();
        if (!dst || dst.toLowerCase() === srcCode.toLowerCase()) {
          diffBox.textContent = "Enter a valid target code path different from the source to inspect the dry-run diff.";
          return;
        }
        const affected = state.index.segments.filter((s) =>
          (s.codes || []).some((c) => {
            const cl = c.toLowerCase();
            const sl = srcCode.toLowerCase();
            return cl === sl || (cascadeEnabled && cl.startsWith(sl + "/"));
          })
        );
        diffBox.textContent = `Dry-Run Preview: #${srcCode} → #${dst}\nAffected coded segments: ${affected.length}\n` +
          affected.slice(0, 6).map((s) => `• [${s.docTitle}] "${String(s.text || "").slice(0, 72)}"`).join("\n");
      }
      inp.addEventListener("input", updateDiff);

      const foot = el(doc, "div", "zqs-modal-footer");
      const cancelBtn = el(doc, "button", "zqs-btn", "Cancel");
      cancelBtn.addEventListener("click", closeModal);
      const applyBtn = el(doc, "button", "zqs-btn is-primary", "Apply refactor");
      applyBtn.addEventListener("click", async () => {
        if (!api) return;
        const res = await api.executeCodeRenameOrMergeInZotero(srcCode, inp.value, { cascade: cascadeEnabled, scopeMode: state.scopeMode });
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

      const foot = el(doc, "div", "zqs-modal-footer");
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

      let irbArmed = Boolean(state.irbStore.enabled);
      const pgzIrb = typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null;
      if (pgzIrb && typeof pgzIrb.createZoteroAvionicsRocker === "function") {
        pgzIrb.createZoteroAvionicsRocker(doc, {
          parent: modal,
          label: "Arm IRB Pseudonym Shield on all outbound exports",
          value: irbArmed,
          onLabel: "ARMED",
          offLabel: "PAUSED",
          onChange: (val) => {
            irbArmed = Boolean(val);
          },
        });
      } else {
        const armRow = el(doc, "label", "zqs-row");
        const armChk = el(doc, "input", "");
        armChk.setAttribute("type", "checkbox");
        armChk.checked = irbArmed;
        armChk.addEventListener("change", () => {
          irbArmed = Boolean(armChk.checked);
        });
        armRow.append(armChk, doc.createTextNode(" Arm IRB Pseudonym Shield on all outbound exports"));
        modal.appendChild(armRow);
      }

      modal.appendChild(el(doc, "div", "aa-engraved-section-head", "SENSITIVE IDENTIFIER → PSEUDONYM RULES"));
      const rulesArea = el(doc, "textarea", "zqs-textarea");
      rulesArea.value = (state.irbStore.entries || [])
        .map((e) => `${e.real || e.find || ""} => ${e.pseudonym || e.replace || ""}`)
        .join("\n");
      rulesArea.setAttribute("placeholder", "Jordan Rivera => Participant P01\nMetro Learning Lab => Institution Alpha");
      modal.appendChild(rulesArea);

      const foot = el(doc, "div", "zqs-modal-footer");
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
          state.irbStore = await api.saveIrbStore({ enabled: irbArmed, entries });
        } else {
          state.irbStore = { enabled: irbArmed, entries };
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

    const scopeOptions = buildScopeAvionicsOptions();
    createAvioSelect(doc, left, {
      cls: "zqs-avio-sel",
      kicker: "SCOPE",
      heading: "Select Zotero Library or Collection Scope",
      ariaLabel: "Select Zotero Library or Collection Scope",
      value: state.scopeValue || state.scopeMode || "library",
      options: scopeOptions,
      searchable: scopeOptions.length > 5,
      onChange: (val) => {
        state.scopeValue = val || "library";
        if (String(val || "").startsWith("col:")) {
          state.scopeMode = "collection";
          state.collectionID = Number(String(val).slice(4)) || null;
        } else {
          state.scopeMode = val || "library";
          state.collectionID = null;
        }
        state.isDemoActive = false;
        refreshIndex();
      },
    });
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
      state.activeModal = { kind: "rename-code", sourceCode: state.selectedCode || (state.index.flatCodes[0] && state.index.flatCodes[0].path) || "cognition" };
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
    const segHeadActs = el(doc, "div", "zqs-row");
    const renderSegHeadActions = () => {
      segHeadActs.textContent = "";
      if (state.selectedCode) {
        mountZoteroCodeLiteratureBridgeButtons(doc, segHeadActs, state.selectedCode, { small: true });
      }
      const memoCta = el(doc, "button", "zqs-btn is-sm", "+ Analytical Memo");
      memoCta.addEventListener("click", () => {
        state.activeModal = { kind: "new-memo" };
        render();
      });
      segHeadActs.appendChild(memoCta);
    };
    segHead.append(segTitleSpan, segHeadActs);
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
            row.append(leftCluster, el(doc, "span", "zqs-lcd-chip aa-lcd-readout", String(node.totalCount ?? node.directCount ?? 0)));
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
      renderSegHeadActions();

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

    const mediaOpts = [
      { value: "", label: "Select media attachment…" },
      ...state.index.mediaFiles.map((mf) => ({
        value: String(mf.id),
        label: mf.title,
      })),
    ];
    createAvioSelect(doc, row1, {
      cls: "zqs-avio-sel",
      kicker: "MEDIA",
      heading: "Select Media Attachment",
      ariaLabel: "Select media attachment",
      value: String(state.mediaId || ""),
      options: mediaOpts,
      searchable: mediaOpts.length > 6,
      onChange: (val) => {
        state.mediaId = val;
        const found = state.index.mediaFiles.find((m) => String(m.id) === String(state.mediaId));
        if (found && found.fileUrl) ensureAudioElement(found.fileUrl);
        render();
      },
    });

    const trOpts = [
      { value: "", label: "Select transcript note…" },
      ...state.index.transcripts.map((tr) => ({
        value: String(tr.id),
        label: tr.title,
        badge: Array.isArray(tr.cues) ? `${tr.cues.length} cues` : "",
      })),
    ];
    createAvioSelect(doc, row1, {
      cls: "zqs-avio-sel",
      kicker: "TRANSCRIPT",
      heading: "Select Transcript Note",
      ariaLabel: "Select transcript note",
      value: String(state.transcriptId || ""),
      options: trOpts,
      searchable: trOpts.length > 6,
      onChange: (val) => {
        state.transcriptId = val;
        render();
      },
    });

    const activeMedia = state.index.mediaFiles.find((m) => String(m.id) === String(state.mediaId));
    const playBtn = el(doc, "button", "zqs-btn is-primary", state.isPlaying ? "⏸ Pause" : "▶ Play");
    playBtn.setAttribute("type", "button");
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

    const speedGroup = el(doc, "div", "zqs-speed-group");
    speedGroup.setAttribute("role", "group");
    speedGroup.setAttribute("aria-label", "Playback speed");
    for (const rate of [0.75, 1, 1.25, 1.5, 2]) {
      const isAct = state.playbackRate === rate;
      const rb = el(doc, "button", "zqs-btn is-sm zqs-speed-btn" + (isAct ? " is-active" : ""), `${rate}×`);
      rb.setAttribute("type", "button");
      rb.setAttribute("aria-pressed", isAct ? "true" : "false");
      rb.addEventListener("click", () => {
        state.playbackRate = rate;
        if (state.audioEl) state.audioEl.playbackRate = rate;
        render();
      });
      speedGroup.appendChild(rb);
    }
    row1.appendChild(speedGroup);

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

    if (typeof state._unsubUvReader === "function") {
      try { state._unsubUvReader(); } catch (_) {}
      state._unsubUvReader = null;
    }
    syncActiveCodebookBridgeToZoteroApi();
    const pgzUv = typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null;
    const uvCore = (pgzUv && typeof pgzUv.getCore === "function" ? pgzUv.getCore() : null) || window.AporiaPipelineGuideCore || null;
    const activeCodebookCodes = buildActiveCodebookCodesFromState();
    const trDocTitle = (activeTr && activeTr.title) || "";

    const fallbackParagraphs = [];
    if (activeTr && cues.length === 0 && typeof activeTr.markdown === "string") {
      const stripped = activeTr.markdown.replace(/^---[\s\S]*?---\s*/, "");
      const rawLines = stripped.split(/\r?\n/);
      for (let li = 0; li < rawLines.length; li++) {
        const ln = rawLines[li].trim();
        if (!ln || /^#{1,6}\s+/.test(ln)) continue;
        const lineCodes = [];
        const tagRe = /(?:^|\s)#([A-Za-z0-9_][\p{L}\p{N}_\-/:]*)/gu;
        let tm;
        while ((tm = tagRe.exec(ln)) !== null) {
          if (tm[1] && !/^[0-9]+$/.test(tm[1]) && !/^[0-9a-f]{6}$/i.test(tm[1])) {
            lineCodes.push(tm[1]);
          }
        }
        const cleanLn = ln.replace(/(?:^|\s)#[A-Za-z0-9_][\p{L}\p{N}_\-/:]*/gu, "").trim();
        if (cleanLn) {
          fallbackParagraphs.push({ lineIndex: li, text: cleanLn, codes: lineCodes });
        }
      }
    }

    const buildUncodedTranscriptSample = () => {
      if (cues.length > 0) {
        return cues
          .filter((c) => !(c.codes && c.codes.length > 0))
          .map((c) => (c.speaker ? `${c.speaker}: ${c.text}` : c.text))
          .join("\n");
      }
      return fallbackParagraphs
        .filter((p) => !(p.codes && p.codes.length > 0))
        .map((p) => p.text)
        .join("\n");
    };

    const cuePane = el(doc, "div", "zqs-pane is-fill-pane zqs-transcript-reader-pane");
    const cueHead = el(doc, "div", "zqs-pane-head zqs-cue-reader-head");
    cueHead.appendChild(
      el(
        doc,
        "span",
        "",
        cues.length > 0 || !fallbackParagraphs.length
          ? `Transcript cues (${cues.length})`
          : `Transcript paragraphs (${fallbackParagraphs.length})`
      )
    );
    const cueHeadRight = el(doc, "div", "zqs-row zqs-cue-head-actions");
    cueHead.appendChild(cueHeadRight);
    cuePane.appendChild(cueHead);

    const cueListHost = el(doc, "div", "zqs-cue-reader-host");
    cuePane.appendChild(cueListHost);
    let uvToolbarCtrl = null;

    const appendZoteroUvTurnNodes = (hostEl, rawTurnText, isCoded) => {
      if (!state.uvReaderEnabled || isCoded || !uvCore || !pgzUv || typeof pgzUv.getZoteroUvLensStore !== "function") {
        hostEl.textContent = rawTurnText;
        return;
      }
      const st = pgzUv.getZoteroUvLensStore(window).state;
      const studyCtx = typeof pgzUv.resolveZoteroActiveStudyUvContext === "function"
        ? pgzUv.resolveZoteroActiveStudyUvContext(window)
        : { studyObjectives: [], codebookCodes: [] };
      const extracted = uvCore.extractSuiteUvSkimTerms({
        documentTitle: trDocTitle,
        customTerms: st.customTerms,
        studyObjectives: studyCtx.studyObjectives,
        codebookCodes: activeCodebookCodes.length ? activeCodebookCodes : studyCtx.codebookCodes,
        dismissedAutoIds: st.dismissedAutoIds,
        mutedTermIds: st.mutedTermIds,
        termEdits: st.termEdits,
      });

      const chunks = String(rawTurnText || "").split(/(==[^=\n]+==)/g);
      for (let ci = 0; ci < chunks.length; ci++) {
        const chunk = chunks[ci];
        if (!chunk) continue;
        if (chunk.length > 4 && chunk.startsWith("==") && chunk.endsWith("==")) {
          hostEl.appendChild(el(doc, "span", "zqs-sovereign-coded-inline", chunk.slice(2, -2)));
          continue;
        }
        const segRes = uvCore.segmentTextForUvSkim(chunk, {
          uvEnabled: true,
          channels: st.channels,
          terms: extracted.terms,
          mode: "transcript",
        });
        const segs = Array.isArray(segRes.segments) ? segRes.segments : [];
        for (let si = 0; si < segs.length; si++) {
          const seg = segs[si];
          if (!seg || !seg.text) continue;
          if (seg.kind === "plain") {
            hostEl.appendChild(el(doc, "span", "aa-zuv-plain", seg.text));
          } else {
            const sp = el(doc, "span", `aa-zuv-tok is-uv-${seg.kind}`, seg.text);
            if (seg.termId) sp.setAttribute("data-uv-term-id", seg.termId);
            hostEl.appendChild(sp);
            state._uvHitNodes.push(sp);
          }
        }
      }
    };

    const syncFocusedZoteroUvHit = (scrollToHit) => {
      const hits = state._uvHitNodes || [];
      for (let i = 0; i < hits.length; i++) {
        if (hits[i] && hits[i].classList) {
          hits[i].classList.toggle("is-uv-nav-focus", i === state.uvNavHitIndex);
        }
      }
      if (scrollToHit && state.uvNavHitIndex >= 0 && state.uvNavHitIndex < hits.length) {
        const tgt = hits[state.uvNavHitIndex];
        if (tgt && typeof tgt.scrollIntoView === "function") {
          tgt.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }
    };

    const paintZoteroTranscriptReaderList = () => {
      while (cueListHost.firstChild) cueListHost.removeChild(cueListHost.firstChild);
      state._uvHitNodes = [];
      if (pgzUv && typeof pgzUv.applyZoteroUvLensCssVars === "function") {
        pgzUv.applyZoteroUvLensCssVars(cuePane, window, state.theme === "light");
      }
      cuePane.classList.toggle("is-aa-uv-skim-on", Boolean(state.uvReaderEnabled));

      if (!cues.length && !fallbackParagraphs.length) {
        cueListHost.appendChild(
          el(doc, "div", "zqs-banner-desc", "Select a timestamped Zotero transcript note above, import a .vtt/.srt/.json file, or click Load Demo Interview.")
        );
        state.uvNavHitIndex = -1;
        return;
      }

      const list = el(doc, "div", "zqs-seg-list" + (state.uvReaderEnabled ? " is-aa-uv-skim-on" : ""));
      if (!cues.length && fallbackParagraphs.length > 0) {
        for (const p of fallbackParagraphs) {
          const isCoded = Boolean(p.codes && p.codes.length > 0);
          const card = el(doc, "div", "zqs-seg-card" + (isCoded ? " is-coded-sovereign" : ""));
          if (isCoded) {
            const leadCode = p.codes[0];
            const codeHex =
              (state.index.codeDefs && state.index.codeDefs[leadCode] && state.index.codeDefs[leadCode].color) ||
              (qdaCore ? qdaCore.deterministicColor(leadCode) : "#e879f9");
            card.style.setProperty("--zqs-code-c", codeHex);
          }
          const proseEl = el(doc, "div", "zqs-cue-prose");
          appendZoteroUvTurnNodes(proseEl, p.text, isCoded);
          card.appendChild(proseEl);
          if (isCoded) {
            const cr = el(doc, "div", "zqs-row");
            for (const c of p.codes) cr.appendChild(el(doc, "span", "zqs-chip", "#" + c));
            card.appendChild(cr);
          }
          list.appendChild(card);
        }
      } else {
        const effBatch = state.uvReaderEnabled ? Math.max(cues.length, PROGRESSIVE_BATCH) : PROGRESSIVE_BATCH;
        mountProgressiveList(
          doc,
          list,
          cues,
          (cue) => {
            const isCoded = Boolean(cue.codes && cue.codes.length > 0);
            const card = el(doc, "div", "zqs-seg-card" + (isCoded ? " is-coded-sovereign" : ""));
            if (isCoded) {
              const leadCode = cue.codes[0];
              const codeHex =
                (state.index.codeDefs && state.index.codeDefs[leadCode] && state.index.codeDefs[leadCode].color) ||
                (qdaCore ? qdaCore.deterministicColor(leadCode) : "#e879f9");
              card.style.setProperty("--zqs-code-c", codeHex);
            }
            const meta = el(doc, "div", "zqs-seg-meta");
            const tsBtn = el(doc, "button", "zqs-btn is-sm is-outline", trCore ? trCore.formatSecondsToTimestamp(cue.startSec, false) : `${cue.startSec}s`);
            tsBtn.addEventListener("click", () => {
              state.currentTimeSec = cue.startSec;
              if (state.audioEl) state.audioEl.currentTime = cue.startSec;
              render();
            });
            const leftM = el(doc, "div", "zqs-row");
            const spkEl = el(doc, "strong", "zqs-cue-speaker");
            const spkLabel = cue.speaker || "Speaker";
            if (state.uvReaderEnabled && !isCoded) {
              appendZoteroUvTurnNodes(spkEl, spkLabel + ":", false);
            } else {
              spkEl.textContent = spkLabel;
            }
            leftM.append(tsBtn, spkEl);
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
            const proseEl = el(doc, "div", "zqs-cue-prose");
            appendZoteroUvTurnNodes(proseEl, cue.text || "", isCoded);
            card.appendChild(proseEl);
            if (isCoded) {
              const cr = el(doc, "div", "zqs-row");
              for (const c of cue.codes) cr.appendChild(el(doc, "span", "zqs-chip", "#" + c));
              card.appendChild(cr);
            }
            return card;
          },
          { batchSize: effBatch, scrollKey: "cueList" }
        );
      }
      cueListHost.appendChild(list);

      if (state.uvNavHitIndex >= state._uvHitNodes.length) {
        state.uvNavHitIndex = state._uvHitNodes.length > 0 ? 0 : -1;
      }
      syncFocusedZoteroUvHit(false);
    };

    paintZoteroTranscriptReaderList();

    if (pgzUv && typeof pgzUv.createZoteroUvToolbarControl === "function") {
      uvToolbarCtrl = pgzUv.createZoteroUvToolbarControl(doc, cueHeadRight, {
        win: window,
        extraClass: "zqs-uv-reader-ctrl",
        mode: "transcript",
        popoverTitle: "TRANSCRIPT READER · UV SKIM LENS",
        getEnabled: () => Boolean(state.uvReaderEnabled),
        setEnabled: (next) => {
          state.uvReaderEnabled = Boolean(next);
          if (!state.uvReaderEnabled) state.uvNavHitIndex = -1;
        },
        getSampleText: () => buildUncodedTranscriptSample(),
        getHitCount: () => (state.uvReaderEnabled ? state._uvHitNodes.length : 0),
        getContext: () => ({
          documentTitle: trDocTitle,
          codebookCodes: activeCodebookCodes,
        }),
        getNavStatus: () => ({
          current: state._uvHitNodes.length && state.uvNavHitIndex >= 0 ? state.uvNavHitIndex + 1 : 0,
          total: state._uvHitNodes.length,
        }),
        onNavigateHit: (delta) => {
          if (!state.uvReaderEnabled) {
            state.uvReaderEnabled = true;
            state.uvNavHitIndex = -1;
            paintZoteroTranscriptReaderList();
            if (uvToolbarCtrl && typeof uvToolbarCtrl.syncUvCluster === "function") {
              uvToolbarCtrl.syncUvCluster();
            }
          }
          const total = state._uvHitNodes.length;
          if (!total) return;
          const step = Number(delta) < 0 ? -1 : 1;
          if (state.uvNavHitIndex < 0) {
            state.uvNavHitIndex = step > 0 ? 0 : total - 1;
          } else {
            state.uvNavHitIndex = (state.uvNavHitIndex + step + total) % total;
          }
          syncFocusedZoteroUvHit(true);
        },
        onToggled: () => {
          paintZoteroTranscriptReaderList();
          if (uvToolbarCtrl && typeof uvToolbarCtrl.syncUvCluster === "function") {
            uvToolbarCtrl.syncUvCluster();
          }
        },
        onLensChanged: () => {
          if (state.uvReaderEnabled) {
            paintZoteroTranscriptReaderList();
            if (uvToolbarCtrl && typeof uvToolbarCtrl.syncUvCluster === "function") {
              uvToolbarCtrl.syncUvCluster();
            }
          }
        },
      });
    }

    if (pgzUv && typeof pgzUv.subscribeZoteroUvLens === "function") {
      state._unsubUvReader = pgzUv.subscribeZoteroUvLens(window, () => {
        if (!cueListHost.isConnected) {
          if (typeof state._unsubUvReader === "function") state._unsubUvReader();
          state._unsubUvReader = null;
          return;
        }
        if (state.uvReaderEnabled) {
          paintZoteroTranscriptReaderList();
          if (uvToolbarCtrl && typeof uvToolbarCtrl.syncUvCluster === "function") {
            uvToolbarCtrl.syncUvCluster();
          }
        }
      });
    }

    body.appendChild(cuePane);
  }

  // ── Tab 4: Matrix & Saturation (1:1 Parity with Obsidian Qualitative Studio) ──

  function cleanupZoteroSplitter() {
    if (typeof state._activeSplitterTeardown === "function") {
      try { state._activeSplitterTeardown(); } catch (_) {}
      state._activeSplitterTeardown = null;
    }
  }

  async function saveZoteroStudioSvgExport(doc, svgMarkup, defaultFileName) {
    const api = getApi();
    const cleanSvg = api && typeof api.scrubIrbTextSync === "function" ? api.scrubIrbTextSync(svgMarkup) : svgMarkup;
    if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.initZoteroFilePicker === "function") {
      try {
        const picked = AporiaPipelineGuideZotero.initZoteroFilePicker(
          window,
          "Export Vector Chart (.svg)",
          "modeSave",
          [["SVG Vector Image (*.svg)", "*.svg"]],
          defaultFileName
        );
        const fp = picked && picked.fp ? picked.fp : picked;
        if (fp) {
          fp.defaultString = defaultFileName;
          fp.defaultExtension = "svg";
          if (typeof fp.appendFilter === "function") fp.appendFilter("SVG Vector Image (*.svg)", "*.svg");
          const rv = await new Promise((r) => fp.open(r));
          if ((rv === 0 || rv === 2) && fp.file && fp.file.path) {
            await IOUtils.writeUTF8(fp.file.path, cleanSvg);
            setStatus(`Saved ${fp.file.leafName}.`, false);
            render();
            return true;
          }
        }
      } catch (_) {}
    }
    return false;
  }

  function renderZoteroHeatmapInspector(doc, target, hmHost, matrix) {
    const api = getApi();
    const resolveCodeColor = (codePath) => {
      const defs = (state.index && state.index.codeDefs) || {};
      const custom = defs[codePath] && defs[codePath].color;
      return qdaCore.normalizeHexColor(custom) || qdaCore.deterministicColor(codePath);
    };

    const openPairSubTab = (codeA, codeB, countHint) => {
      if (!codeA) return;
      const up = qdaCore.upsertInspectorDetailTab(
        state.inspectorTabs,
        { codeA, codeB: codeB || codeA, count: countHint },
        { resolveColor: resolveCodeColor, maxTabs: 6 }
      );
      state.inspectorTabs = up.tabs;
      state.activeInspectorKey = up.activeKey;
      draw();
    };

    const draw = () => {
      while (target.firstChild) target.removeChild(target.firstChild);
      const summary = qdaCore.summarizeMatrixInspectorModel(matrix, {
        limitPairs: 12,
        limitFreqs: 10,
        resolveColor: resolveCodeColor,
      });
      const activeTab = state.activeInspectorKey
        ? state.inspectorTabs.find((t) => t.key === state.activeInspectorKey) || null
        : null;
      if (!activeTab && state.activeInspectorKey) state.activeInspectorKey = "";

      const mast = el(doc, "div", "zqs-insp-masthead");
      const brand = el(doc, "div", "zqs-insp-brand");
      const iconBox = el(doc, "span", "zqs-insp-icon");
      appendSafeSvg(
        doc,
        iconBox,
        [
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="15" height="15" aria-hidden="true" data-aa-no-chart-hud="true">',
          '<rect x="1.5" y="1.5" width="6" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/>',
          '<rect x="10.5" y="1.5" width="6" height="6" rx="1.6" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.4"/>',
          '<rect x="1.5" y="10.5" width="6" height="6" rx="1.6" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.4"/>',
          '<rect x="10.5" y="10.5" width="6" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/>',
          "</svg>",
        ].join("")
      );
      brand.appendChild(iconBox);
      brand.appendChild(el(doc, "span", "zqs-insp-title", "Live Cell & Pair Inspector"));
      mast.appendChild(brand);
      mast.appendChild(
        el(
          doc,
          "span",
          "zqs-insp-hint-chip",
          activeTab ? "Inspecting drill-down excerpts" : "Click any cell or tile to drill in"
        )
      );
      target.appendChild(mast);

      // Master Overview Tab + Dynamic Detail Sub-Tabs
      const tabBar = el(doc, "div", "zqs-insp-tabbar");
      const masterBtn = el(
        doc,
        "button",
        "zqs-insp-tab is-summary-master" + (!activeTab ? " is-active" : "")
      );
      masterBtn.setAttribute("type", "button");
      masterBtn.setAttribute("title", "Return to Top Co-Occurring Pairs & Highest-Frequency Codes overview");
      masterBtn.appendChild(el(doc, "span", "zqs-insp-tab-glyph", "⊞"));
      masterBtn.appendChild(el(doc, "span", "", "Overview Summary"));
      masterBtn.addEventListener("click", () => {
        state.activeInspectorKey = "";
        draw();
      });
      tabBar.appendChild(masterBtn);

      if (state.inspectorTabs.length > 0) {
        tabBar.appendChild(el(doc, "span", "zqs-insp-tab-divider"));
        for (const t of state.inspectorTabs) {
          const isAct = Boolean(activeTab && activeTab.key === t.key);
          const subWrap = el(doc, "div", "zqs-insp-subtab" + (isAct ? " is-active" : ""));
          const pickBtn = el(doc, "button", "zqs-insp-subtab-main");
          pickBtn.setAttribute("type", "button");
          pickBtn.setAttribute("title", t.isSelf ? `#${t.codeA}` : `#${t.codeA} × #${t.codeB}`);
          const swWrap = el(doc, "span", "zqs-dual-swatches");
          const dA = el(doc, "span", "zqs-sw-dot");
          dA.style.setProperty("--zqs-dot-c", t.colorA);
          swWrap.appendChild(dA);
          if (!t.isSelf) {
            const dB = el(doc, "span", "zqs-sw-dot");
            dB.style.setProperty("--zqs-dot-c", t.colorB);
            swWrap.appendChild(dB);
          }
          pickBtn.appendChild(swWrap);
          pickBtn.appendChild(el(doc, "span", "zqs-insp-subtab-lbl", t.label));
          if (t.count != null) {
            pickBtn.appendChild(el(doc, "span", "zqs-insp-subtab-cnt", String(t.count)));
          }
          pickBtn.addEventListener("click", () => {
            state.activeInspectorKey = t.key;
            draw();
          });
          subWrap.appendChild(pickBtn);

          const xBtn = el(doc, "button", "zqs-insp-subtab-close", "×");
          xBtn.setAttribute("type", "button");
          xBtn.setAttribute("title", "Close sub-tab");
          xBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const res = qdaCore.removeInspectorDetailTab(state.inspectorTabs, state.activeInspectorKey, t.key);
            state.inspectorTabs = res.tabs;
            state.activeInspectorKey = res.activeKey;
            draw();
          });
          subWrap.appendChild(xBtn);
          tabBar.appendChild(subWrap);
        }
        if (state.inspectorTabs.length >= 2) {
          const clrAll = el(doc, "button", "zqs-insp-clear-tabs", "Clear");
          clrAll.setAttribute("type", "button");
          clrAll.addEventListener("click", () => {
            state.inspectorTabs = [];
            state.activeInspectorKey = "";
            draw();
          });
          tabBar.appendChild(clrAll);
        }
      }
      target.appendChild(tabBar);

      if (activeTab) {
        const a = activeTab.codeA;
        const b = activeTab.codeB;
        const isSelf = activeTab.isSelf;
        const scope = (matrix && matrix.scope) || state.coocScope || "segment";
        const matches = qdaCore.matchCooccurringSegments(state.index.segments, a, b, { scope });
        const docCount = new Set(matches.map((s) => s.docPath)).size;

        const hero = el(doc, "div", "zqs-insp-detail-hero");
        const heroTop = el(doc, "div", "zqs-insp-detail-top");
        const pairTokens = el(doc, "div", "zqs-insp-pair-tokens");

        const tokA = el(doc, "span", "zqs-insp-code-token");
        tokA.style.setProperty("--zqs-tok-c", activeTab.colorA);
        const dotA = el(doc, "span", "zqs-sw-dot");
        dotA.style.setProperty("--zqs-dot-c", activeTab.colorA);
        tokA.append(dotA, el(doc, "span", "", `#${a}`));
        pairTokens.appendChild(tokA);

        if (!isSelf) {
          pairTokens.appendChild(el(doc, "span", "zqs-insp-cross-sym", "×"));
          const tokB = el(doc, "span", "zqs-insp-code-token");
          tokB.style.setProperty("--zqs-tok-c", activeTab.colorB);
          const dotB = el(doc, "span", "zqs-sw-dot");
          dotB.style.setProperty("--zqs-dot-c", activeTab.colorB);
          tokB.append(dotB, el(doc, "span", "", `#${b}`));
          pairTokens.appendChild(tokB);
        }
        heroTop.appendChild(pairTokens);

        const backBtn = el(doc, "button", "zqs-btn is-sm", "← Overview");
        backBtn.setAttribute("type", "button");
        backBtn.addEventListener("click", () => {
          state.activeInspectorKey = "";
          draw();
        });
        heroTop.appendChild(backBtn);
        hero.appendChild(heroTop);

        const telRow = el(doc, "div", "zqs-insp-telemetry-row");
        telRow.appendChild(
          el(doc, "span", "zqs-insp-tel-chip is-primary", `${matches.length} CODED SEGMENT${matches.length === 1 ? "" : "S"}`)
        );
        telRow.appendChild(
          el(doc, "span", "zqs-insp-tel-chip", `${docCount} ${!isSelf && scope === "document" ? "CO-OCCURRING " : ""}DOC${docCount === 1 ? "" : "S"}`)
        );
        telRow.appendChild(el(doc, "span", "zqs-insp-tel-chip", `SCOPE: ${scope.toUpperCase()}`));
        hero.appendChild(telRow);
        target.appendChild(hero);

        if (!matches.length) {
          target.appendChild(
            el(doc, "div", "zqs-banner-desc", "No matching excerpts in this scope. Switch Scope to 'Same document' above to inspect document-wide co-occurrences.")
          );
          return;
        }

        const list = el(doc, "div", "zqs-seg-list zqs-inspector-list");
        for (const s of matches.slice(0, 60)) {
          const primaryCode = (Array.isArray(s.codes) && s.codes[0]) || a;
          const card = el(doc, "div", "zqs-seg-card");
          card.style.borderLeftColor = resolveCodeColor(primaryCode);
          card.appendChild(el(doc, "div", "", s.text.length > 280 ? `${s.text.slice(0, 277)}…` : s.text));
          const foot = el(doc, "div", "zqs-seg-meta");
          const chips = el(doc, "div", "zqs-row");
          for (const c of (s.codes || []).slice(0, 4)) {
            const ch = el(doc, "span", "zqs-chip");
            const cd = el(doc, "span", "zqs-sw-dot");
            cd.style.setProperty("--zqs-dot-c", resolveCodeColor(c));
            ch.append(cd, el(doc, "span", "", `#${c}`));
            chips.appendChild(ch);
          }
          foot.appendChild(chips);
          const srcActs = el(doc, "div", "zqs-row");
          appendSegmentSourceButtons(doc, srcActs, s, api);
          foot.appendChild(srcActs);
          card.appendChild(foot);
          list.appendChild(card);
        }
        target.appendChild(list);
        return;
      }

      // Overview Summary Master View
      const pairSec = el(doc, "div", "zqs-insp-section");
      const pairHead = el(doc, "div", "zqs-insp-sec-head");
      pairHead.append(
        el(doc, "span", "zqs-insp-sec-kicker", "TOP CO-OCCURRING PAIRS"),
        el(doc, "span", "zqs-insp-sec-count", `${summary.totalPairs} PAIRS`),
        el(doc, "span", "zqs-insp-sec-rule")
      );
      pairSec.appendChild(pairHead);

      if (summary.topPairs.length > 0) {
        const pairGrid = el(doc, "div", "zqs-pair-grid");
        for (const p of summary.topPairs) {
          const tile = el(doc, "button", "zqs-pair-tile");
          tile.setAttribute("type", "button");
          tile.setAttribute("title", `Inspect ${p.count} co-occurrence(s): #${p.codeA} × #${p.codeB}`);
          tile.style.setProperty("--zqs-sw-a", p.colorA);
          tile.style.setProperty("--zqs-sw-b", p.colorB);
          tile.style.setProperty("--zqs-pair-pct", `${p.intensityPct}%`);

          const topLine = el(doc, "div", "zqs-pair-tile-main");
          const swPair = el(doc, "span", "zqs-dual-swatches");
          const sA = el(doc, "span", "zqs-sw-dot");
          sA.style.setProperty("--zqs-dot-c", p.colorA);
          const sB = el(doc, "span", "zqs-sw-dot");
          sB.style.setProperty("--zqs-dot-c", p.colorB);
          swPair.append(sA, sB);
          topLine.appendChild(swPair);

          topLine.appendChild(
            el(
              doc,
              "span",
              "zqs-pair-tile-names",
              `#${qdaCore.formatHeatmapCodeLabel(p.codeA, 16)} × #${qdaCore.formatHeatmapCodeLabel(p.codeB, 16)}`
            )
          );
          const rightMeta = el(doc, "span", "zqs-pair-tile-right");
          rightMeta.append(
            el(doc, "span", "zqs-pair-tile-cnt", String(p.count)),
            el(doc, "span", "zqs-pair-tile-chev", "▸")
          );
          topLine.appendChild(rightMeta);
          tile.appendChild(topLine);

          const meter = el(doc, "div", "zqs-pair-tile-meter");
          meter.appendChild(el(doc, "div", "zqs-pair-tile-meter-fill"));
          tile.appendChild(meter);
          tile.addEventListener("click", () => openPairSubTab(p.codeA, p.codeB, p.count));
          pairGrid.appendChild(tile);
        }
        pairSec.appendChild(pairGrid);
      } else {
        pairSec.appendChild(
          el(doc, "div", "zqs-banner-desc", "No multi-code co-occurrences in this scope yet. Switch Scope to 'Same document' or click any frequency row below.")
        );
      }
      target.appendChild(pairSec);

      if (summary.topFreqs.length > 0) {
        const freqSec = el(doc, "div", "zqs-insp-section");
        const freqHead = el(doc, "div", "zqs-insp-sec-head");
        freqHead.append(
          el(doc, "span", "zqs-insp-sec-kicker", "HIGHEST-FREQUENCY CODES"),
          el(doc, "span", "zqs-insp-sec-count", `${summary.totalCodes} CODES`),
          el(doc, "span", "zqs-insp-sec-rule")
        );
        freqSec.appendChild(freqHead);

        const bars = el(doc, "div", "zqs-inspector-bars");
        for (const item of summary.topFreqs) {
          const row = el(doc, "button", "zqs-inspector-bar-row");
          row.setAttribute("type", "button");
          row.setAttribute("title", `Inspect all ${item.count} coded segment(s) tagged #${item.code}`);
          const lblWrap = el(doc, "span", "zqs-inspector-bar-lbl-wrap");
          const dot = el(doc, "span", "zqs-sw-dot");
          dot.style.setProperty("--zqs-dot-c", item.color);
          lblWrap.append(dot, el(doc, "span", "zqs-inspector-bar-lbl", `#${item.code}`));
          row.appendChild(lblWrap);

          const track = el(doc, "div", "zqs-inspector-bar-track");
          const fill = el(doc, "div", "zqs-inspector-bar-fill");
          fill.style.setProperty("--zqs-bar-w", `${item.pct}%`);
          fill.style.setProperty("--zqs-bar-c", item.color);
          track.appendChild(fill);
          row.appendChild(track);

          row.appendChild(el(doc, "span", "zqs-inspector-bar-val", String(item.count)));
          row.appendChild(el(doc, "span", "zqs-inspector-bar-chev", "▸"));
          row.addEventListener("click", () => openPairSubTab(item.code, item.code, item.count));
          bars.appendChild(row);
        }
        freqSec.appendChild(bars);
        target.appendChild(freqSec);
      }
    };

    hmHost.querySelectorAll(".qs-hm-cell").forEach((cell) => {
      cell.addEventListener("click", () => {
        const a = cell.getAttribute("data-code-a") || "";
        const b = cell.getAttribute("data-code-b") || "";
        const cnt = Number(cell.getAttribute("data-count")) || 0;
        if (a && b) openPairSubTab(a, b, cnt);
      });
    });
    draw();
  }

  function renderAnalyticsTab(doc, body) {
    if (!qdaCore) return;
    cleanupZoteroSplitter();
    const api = getApi();
    const zGuide = typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null;

    const toolbar = el(doc, "div", "zqs-toolbar-card");
    const left = el(doc, "div", "zqs-row");
    for (const [sc, lbl] of [["segment", "Same segment"], ["document", "Same document"]]) {
      const b = el(doc, "button", "zqs-btn is-sm" + (state.coocScope === sc ? " is-outline" : ""), lbl);
      b.addEventListener("click", () => {
        state.coocScope = sc;
        render();
      });
      left.appendChild(b);
    }

    for (const n of [8, 12, 16, 24]) {
      const b = el(doc, "button", "zqs-btn is-sm" + (state.coocTopN === n ? " is-outline" : ""), `Top ${n}`);
      b.addEventListener("click", () => {
        state.coocTopN = n;
        render();
      });
      left.appendChild(b);
    }

    for (const w of [2, 3, 4, 5, 6]) {
      const b = el(doc, "button", "zqs-btn is-sm" + (state.satWindow === w ? " is-outline" : ""), `${w}d`);
      b.setAttribute("title", `Flag theoretical saturation plateau after ${w} consecutive documents with 0 new codes`);
      b.addEventListener("click", () => {
        state.satWindow = w;
        render();
      });
      left.appendChild(b);
    }
    toolbar.appendChild(left);

    const right = el(doc, "div", "zqs-row");
    for (const [lid, lbl] of [["bento", "Bento Split"], ["two-col", "2-Column"], ["stacked", "Stacked"]]) {
      const b = el(doc, "button", "zqs-btn is-sm" + (state.analyticsLayout === lid ? " is-outline" : ""), lbl);
      b.addEventListener("click", () => {
        state.analyticsLayout = lid;
        render();
      });
      right.appendChild(b);
    }

    const resetBtn = el(doc, "button", "zqs-btn is-sm", "Reset layout");
    resetBtn.addEventListener("click", () => {
      state.analyticsLayout = "bento";
      state.analyticsCardOrder = ["heatmap", "saturation", "sankey"];
      state.analyticsSplits = { twoCol: 50, heatmap: 54, sat: 56 };
      state.analyticsCardHeights = {};
      state.analyticsInnerHeights = { heatmap: 0, sat: 0 };
      render();
    });
    right.appendChild(resetBtn);

    const csvBtn = el(doc, "button", "zqs-btn is-sm is-primary", "📤 Export Excerpts (.csv)");
    csvBtn.addEventListener("click", async () => {
      const rawCsv = qdaCore.exportCodedSegmentsCsv(state.index.segments);
      const safeCsv = api ? api.scrubIrbTextSync(rawCsv) : rawCsv;
      if (zGuide && zGuide.initZoteroFilePicker) {
        const picked = zGuide.initZoteroFilePicker(window, "Export Coded Segments CSV", "modeSave", [["CSV (*.csv)", "*.csv"]], "Qualitative_Coded_Segments.csv");
        const fp = picked && picked.fp ? picked.fp : picked;
        if (fp) {
          fp.defaultString = "Qualitative_Coded_Segments.csv";
          const rv = await new Promise((r) => fp.open(r));
          if ((rv === 0 || rv === 2) && fp.file) {
            await IOUtils.writeUTF8(fp.file.path, safeCsv);
            setStatus(`Saved ${fp.file.leafName}.`, false);
            render();
          }
        }
      }
    });
    right.appendChild(csvBtn);
    toolbar.appendChild(right);
    body.appendChild(toolbar);

    const attachVerticalSplitter = (resizerEl, splitEl, minPct, maxPct, defaultPct, splitKey) => {
      resizerEl.addEventListener("dblclick", () => {
        splitEl.style.setProperty("--zqs-split-left", `${defaultPct}%`);
        state.analyticsSplits[splitKey] = defaultPct;
      });
      resizerEl.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        cleanupZoteroSplitter();
        resizerEl.classList.add("is-dragging");
        const rect = splitEl.getBoundingClientRect();
        let latest = state.analyticsSplits[splitKey] || defaultPct;
        const onMove = (mEv) => {
          const raw = ((mEv.clientX - rect.left) / Math.max(1, rect.width)) * 100;
          latest = Math.max(minPct, Math.min(maxPct, Math.round(raw)));
          splitEl.style.setProperty("--zqs-split-left", `${latest}%`);
        };
        const teardown = () => {
          resizerEl.classList.remove("is-dragging");
          doc.removeEventListener("pointermove", onMove);
          doc.removeEventListener("pointerup", teardown);
          doc.removeEventListener("pointercancel", teardown);
          window.removeEventListener("blur", teardown);
          state.analyticsSplits[splitKey] = latest;
          if (state._activeSplitterTeardown === teardown) state._activeSplitterTeardown = null;
        };
        state._activeSplitterTeardown = teardown;
        doc.addEventListener("pointermove", onMove);
        doc.addEventListener("pointerup", teardown);
        doc.addEventListener("pointercancel", teardown);
        window.addEventListener("blur", teardown);
      });
    };

    const applySavedHeight = (targetEl, pxVal) => {
      const n = Number(pxVal) || 0;
      if (n >= 140) {
        targetEl.style.setProperty("--zqs-custom-h", `${Math.round(n)}px`);
        targetEl.classList.add("has-custom-h");
      } else {
        targetEl.style.removeProperty("--zqs-custom-h");
        targetEl.classList.remove("has-custom-h");
      }
    };

    const attachHorizontalSplitter = (resizerEl, targetEl, minPx, maxPx, getSaved, setSaved) => {
      applySavedHeight(targetEl, getSaved());
      resizerEl.addEventListener("dblclick", () => {
        applySavedHeight(targetEl, 0);
        setSaved(0);
      });
      resizerEl.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        cleanupZoteroSplitter();
        resizerEl.classList.add("is-dragging");
        const startY = ev.clientY;
        const startH = Math.max(minPx, Math.round(targetEl.getBoundingClientRect().height));
        let latest = startH;
        const onMove = (mEv) => {
          latest = Math.max(minPx, Math.min(maxPx, Math.round(startH + (mEv.clientY - startY))));
          applySavedHeight(targetEl, latest);
        };
        const teardown = () => {
          resizerEl.classList.remove("is-dragging");
          doc.removeEventListener("pointermove", onMove);
          doc.removeEventListener("pointerup", teardown);
          doc.removeEventListener("pointercancel", teardown);
          window.removeEventListener("blur", teardown);
          setSaved(latest);
          if (state._activeSplitterTeardown === teardown) state._activeSplitterTeardown = null;
        };
        state._activeSplitterTeardown = teardown;
        doc.addEventListener("pointermove", onMove);
        doc.addEventListener("pointerup", teardown);
        doc.addEventListener("pointercancel", teardown);
        window.addEventListener("blur", teardown);
      });
    };

    const matrix = qdaCore.computeCodeCooccurrence(state.index.segments, {
      scope: state.coocScope,
      topN: state.coocTopN,
    });
    const sat = qdaCore.computeSaturationCurve(state.index.segments, undefined, {
      plateauWindow: state.satWindow,
    });
    const auditEntries = api && typeof api.getAuditTrailEntries === "function" ? api.getAuditTrailEntries() : [];
    const sankeyModel = qdaCore.buildCodebookEvolutionSankeyModel(auditEntries, state.index.codeTree);
    const curLayout = state.analyticsLayout || "bento";

    const appendZoteroChartControls = (hostRow, spec, getStageEl) => {
      const lbBtn = el(doc, "button", "zqs-btn is-sm", "⤢ Lightbox");
      lbBtn.setAttribute("title", `Pop out ${spec.title} in interactive full-screen Lightbox`);
      lbBtn.addEventListener("click", () => {
        if (zGuide && typeof zGuide.openZoteroChartLightbox === "function") {
          zGuide.openZoteroChartLightbox(doc, {
            title: spec.title,
            fileNameBase: spec.fileNameBase,
            stageId: "l15",
            collection: "Qualitative Studio",
            getSvgForTheme: spec.getSvgForTheme,
            sourceEl: getStageEl(),
          });
        }
      });
      hostRow.appendChild(lbBtn);

      const svgBtn = el(doc, "button", "zqs-btn is-sm" + (spec.primaryExport ? " is-primary" : ""), spec.exportLabel || "💾 .svg");
      svgBtn.addEventListener("click", () => {
        const curSvg = spec.getSvgForTheme(state.theme, { fullLabels: true });
        void saveZoteroStudioSvgExport(doc, curSvg, `${spec.fileNameBase}.svg`);
      });
      hostRow.appendChild(svgBtn);

      const kitBtn = el(doc, "button", "zqs-btn is-sm zqs-share-btn", "🎁 + Share Kit");
      kitBtn.setAttribute("type", "button");
      const chartKey = `zqs-chart::${spec.fileNameBase}`;
      if (zGuide && typeof zGuide.bindZoteroShareKitToggle === "function") {
        zGuide.bindZoteroShareKitToggle(doc, kitBtn, {
          itemKey: chartKey,
          fileName: `${spec.fileNameBase}.svg`,
          labelIdle: "🎁 + Share Kit",
          labelLoaded: "✓ Share Kit",
          tipIdle: `Stage ${spec.title} (.svg) in the Colleague Share Kit`,
          tipLoaded: `${spec.title} (.svg) staged — click to remove from Share Kit`,
          sourcePluginId: "zotero-qualitative-studio@asstrole",
          sourcePluginName: "Qualitative Studio",
          stageId: "l1_5",
          buildAssets: () => {
            const rawSvg = spec.getSvgForTheme(state.theme, { fullLabels: true });
            const curSvg = api && typeof api.scrubIrbTextSync === "function" ? api.scrubIrbTextSync(rawSvg) : rawSvg;
            return [
              {
                id: chartKey,
                key: chartKey,
                title: spec.title,
                fileName: `${spec.fileNameBase}.svg`,
                ext: ".svg",
                stageId: "l1_5",
                collection: "Qualitative Studio",
                content: curSvg,
              },
            ];
          },
        });
      }
      hostRow.appendChild(kitBtn);
    };

    const buildCard = (host, cardId) => {
      const pane = el(doc, "div", "zqs-pane zqs-analytics-card");

      if (cardId === "heatmap") {
        const hmSpec = {
          title: "Code Co-Occurrence Heatmap",
          fileNameBase: "code-cooccurrence-heatmap",
          stageId: "l15",
          collection: "Qualitative Studio",
          getSvgForTheme: (th, o) =>
            qdaCore.renderCooccurrenceHeatmapSVG(matrix, {
              theme: th,
              fullLabels: Boolean(o && o.fullLabels),
            }),
        };
        let hmBox = null;
        const head = el(doc, "div", "zqs-pane-head");
        const titleGrp = el(doc, "div", "zqs-row");
        titleGrp.append(
          el(doc, "span", "", "Code Co-Occurrence Heatmap"),
          el(doc, "span", "zqs-lcd-chip aa-lcd-readout", `${matrix.codes.length} codes · max ${matrix.maxCount || 0}`)
        );
        head.appendChild(titleGrp);
        const headActs = el(doc, "div", "zqs-row");
        appendZoteroChartControls(headActs, hmSpec, () => hmBox);
        head.appendChild(headActs);
        pane.appendChild(head);

        if (curLayout === "bento") {
          const split = el(doc, "div", "zqs-analytics-split");
          split.style.setProperty("--zqs-split-left", `${state.analyticsSplits.heatmap || 54}%`);
          hmBox = el(doc, "div", "zqs-svg-box");
          appendSafeSvg(doc, hmBox, qdaCore.renderCooccurrenceHeatmapSVG(matrix, { theme: state.theme }));
          if (zGuide && zGuide.enhanceZoteroChartStage) zGuide.enhanceZoteroChartStage(doc, hmBox, hmSpec);

          const vRes = el(doc, "div", "zqs-v-resizer");
          vRes.setAttribute("title", "Drag to resize Heatmap / Pair Inspector (double-click to reset)");
          attachVerticalSplitter(vRes, split, 32, 72, 54, "heatmap");

          const inspPane = el(doc, "div", "zqs-inspector-pane");
          renderZoteroHeatmapInspector(doc, inspPane, hmBox, matrix);
          split.append(hmBox, vRes, inspPane);
          pane.appendChild(split);
        } else {
          hmBox = el(doc, "div", "zqs-svg-box zqs-inner-resizable");
          appendSafeSvg(doc, hmBox, qdaCore.renderCooccurrenceHeatmapSVG(matrix, { theme: state.theme }));
          if (zGuide && zGuide.enhanceZoteroChartStage) zGuide.enhanceZoteroChartStage(doc, hmBox, hmSpec);
          pane.appendChild(hmBox);

          const innerHRes = el(doc, "div", "zqs-h-resizer is-inner");
          innerHRes.setAttribute("title", "Drag to resize Heatmap height above Pair Inspector (double-click to reset)");
          attachHorizontalSplitter(
            innerHRes,
            hmBox,
            180,
            1100,
            () => state.analyticsInnerHeights.heatmap || 0,
            (v) => { state.analyticsInnerHeights.heatmap = v; }
          );
          pane.appendChild(innerHRes);

          const inspPane = el(doc, "div", "zqs-inspector-pane");
          renderZoteroHeatmapInspector(doc, inspPane, hmBox, matrix);
          pane.appendChild(inspPane);
        }
        host.appendChild(pane);
        return pane;
      }

      if (cardId === "saturation") {
        const satSpec = {
          title: "Theoretical Saturation Curve",
          fileNameBase: "theoretical-saturation-curve",
          stageId: "l15",
          collection: "Qualitative Studio",
          getSvgForTheme: (th) => qdaCore.renderSaturationCurveSVG(sat, { theme: th }),
        };
        let satBox = null;
        const head = el(doc, "div", "zqs-pane-head");
        const titleGrp = el(doc, "div", "zqs-row");
        titleGrp.append(
          el(doc, "span", "", "Theoretical Saturation Curve"),
          el(
            doc,
            "span",
            "zqs-lcd-chip aa-lcd-readout " + (sat.plateauReached ? "is-emerald" : "is-amber"),
            sat.plateauReached
              ? `Plateau reached @ doc #${sat.plateauAtDocIndex}`
              : `Active discovery (${sat.totalUniqueCodes} codes · ${sat.totalDocuments} docs)`
          )
        );
        head.appendChild(titleGrp);
        const headActs = el(doc, "div", "zqs-row");
        appendZoteroChartControls(headActs, satSpec, () => satBox);
        head.appendChild(headActs);
        pane.appendChild(head);

        const buildSatTable = () => {
          const wrap = el(doc, "div", "zqs-sat-table-wrap");
          if (!sat.points || !sat.points.length) {
            wrap.appendChild(el(doc, "div", "zqs-banner-desc", "Code excerpts across items to populate per-document novelty metrics."));
            return wrap;
          }
          const tbl = el(doc, "table", "zqs-sat-table");
          const thead = el(doc, "thead");
          const trh = el(doc, "tr");
          for (const hTxt of ["#", "Source Note / Item", "New", "Cum.", "Novelty"]) {
            trh.appendChild(el(doc, "th", "", hTxt));
          }
          thead.appendChild(trh);
          tbl.appendChild(thead);
          const tb = el(doc, "tbody");
          for (const p of sat.points.slice(0, 60)) {
            const tr = el(doc, "tr");
            tr.appendChild(el(doc, "td", "", String(p.docIndex)));
            tr.appendChild(el(doc, "td", "zqs-sat-doc-cell", p.docTitle));
            tr.appendChild(el(doc, "td", "", String(p.newCodesCount)));
            tr.appendChild(el(doc, "td", "", String(p.cumulativeUniqueCodes)));
            tr.appendChild(el(doc, "td", "", `${Math.round(p.noveltyRate * 100)}%`));
            tb.appendChild(tr);
          }
          tbl.appendChild(tb);
          wrap.appendChild(tbl);
          return wrap;
        };

        if (curLayout === "bento") {
          const split = el(doc, "div", "zqs-analytics-split");
          split.style.setProperty("--zqs-split-left", `${state.analyticsSplits.sat || 56}%`);
          satBox = el(doc, "div", "zqs-svg-box");
          appendSafeSvg(doc, satBox, qdaCore.renderSaturationCurveSVG(sat, { theme: state.theme }));
          if (zGuide && zGuide.enhanceZoteroChartStage) zGuide.enhanceZoteroChartStage(doc, satBox, satSpec);

          const vRes = el(doc, "div", "zqs-v-resizer");
          vRes.setAttribute("title", "Drag to resize Saturation Curve / Novelty Table (double-click to reset)");
          attachVerticalSplitter(vRes, split, 35, 72, 56, "sat");

          split.append(satBox, vRes, buildSatTable());
          pane.appendChild(split);
        } else {
          satBox = el(doc, "div", "zqs-svg-box zqs-inner-resizable");
          appendSafeSvg(doc, satBox, qdaCore.renderSaturationCurveSVG(sat, { theme: state.theme }));
          if (zGuide && zGuide.enhanceZoteroChartStage) zGuide.enhanceZoteroChartStage(doc, satBox, satSpec);
          pane.appendChild(satBox);

          const innerHRes = el(doc, "div", "zqs-h-resizer is-inner");
          attachHorizontalSplitter(
            innerHRes,
            satBox,
            160,
            900,
            () => state.analyticsInnerHeights.sat || 0,
            (v) => { state.analyticsInnerHeights.sat = v; }
          );
          pane.appendChild(innerHRes);
          pane.appendChild(buildSatTable());
        }
        host.appendChild(pane);
        return pane;
      }

      // Sankey Card
      const sankeySpec = {
        title: "Codebook Evolution Sankey — Lincoln & Guba Dependability Audit Trail",
        fileNameBase: "codebook-evolution-sankey",
        stageId: "l15",
        collection: "Qualitative Studio",
        exportLabel: "Export Sankey (.svg)",
        primaryExport: true,
        getSvgForTheme: (th) => qdaCore.renderCodebookEvolutionSankeySVG(sankeyModel, { theme: th }),
      };
      let sankeyBox = null;
      const head = el(doc, "div", "zqs-pane-head");
      head.appendChild(el(doc, "span", "", "Lincoln & Guba Reflexive Audit Trail & Codebook Evolution Sankey"));
      const headActs = el(doc, "div", "zqs-row");
      appendZoteroChartControls(headActs, sankeySpec, () => sankeyBox);
      head.appendChild(headActs);
      pane.appendChild(head);

      sankeyBox = el(doc, "div", "zqs-svg-box");
      appendSafeSvg(doc, sankeyBox, qdaCore.renderCodebookEvolutionSankeySVG(sankeyModel, { theme: state.theme }));
      if (zGuide && zGuide.enhanceZoteroChartStage) zGuide.enhanceZoteroChartStage(doc, sankeyBox, sankeySpec);
      pane.appendChild(sankeyBox);
      host.appendChild(pane);
      return pane;
    };

    const deck = el(doc, "div", "zqs-analytics-deck");
    const cardOrder = state.analyticsCardOrder || ["heatmap", "saturation", "sankey"];
    const mountWithHResizer = (host, cid) => {
      const cardEl = buildCard(host, cid);
      const hRes = el(doc, "div", "zqs-h-resizer");
      hRes.setAttribute("title", "Drag to resize card height vertically (double-click to restore auto height)");
      attachHorizontalSplitter(
        hRes,
        cardEl,
        220,
        1400,
        () => state.analyticsCardHeights[cid] || 0,
        (v) => {
          if (v > 0) state.analyticsCardHeights[cid] = v;
          else delete state.analyticsCardHeights[cid];
        }
      );
      host.appendChild(hRes);
    };

    if (curLayout === "two-col") {
      const topRow = el(doc, "div", "zqs-analytics-split zqs-two-col-row");
      topRow.style.setProperty("--zqs-split-left", `${state.analyticsSplits.twoCol || 50}%`);
      const colL = el(doc, "div", "zqs-analytics-col");
      buildCard(colL, cardOrder[0]);
      const vRes = el(doc, "div", "zqs-v-resizer");
      attachVerticalSplitter(vRes, topRow, 28, 72, 50, "twoCol");
      const colR = el(doc, "div", "zqs-analytics-col");
      buildCard(colR, cardOrder[1]);
      topRow.append(colL, vRes, colR);
      deck.appendChild(topRow);

      const rowHRes = el(doc, "div", "zqs-h-resizer");
      attachHorizontalSplitter(
        rowHRes,
        topRow,
        240,
        1400,
        () => state.analyticsCardHeights.topRow || 0,
        (v) => {
          if (v > 0) state.analyticsCardHeights.topRow = v;
          else delete state.analyticsCardHeights.topRow;
        }
      );
      deck.appendChild(rowHRes);
      if (cardOrder[2]) mountWithHResizer(deck, cardOrder[2]);
    } else {
      for (const cid of cardOrder) mountWithHResizer(deck, cid);
    }
    body.appendChild(deck);
  }

  // ── Tab 5: Triangulation (`Send to Evidence Loom`) ────────────────────────

  function renderTriangulationTab(doc, body) {
    if (!qdaCore) return;
    const api = getApi();
    const tri = qdaCore.buildTriangulationMatrix(state.selectedCode || "", state.index.segments, state.index.literatureRecords);

    const toolbar = el(doc, "div", "zqs-toolbar-card");
    const left = el(doc, "div", "zqs-row");
    const codeOpts = [
      { value: "", label: `All codes (${state.index.segments.length})` },
      ...state.index.flatCodes.map((fc) => ({
        value: fc.path,
        label: `#${fc.path} (${fc.totalCount ?? fc.directCount ?? 0})`,
        swatchHex: fc.color || (qdaCore ? qdaCore.deterministicColor(fc.path) : "#e879f9"),
      })),
    ];
    createAvioSelect(doc, left, {
      cls: "zqs-avio-sel",
      kicker: "THEME",
      heading: "Select Theme for Triangulation",
      ariaLabel: "Select theme for triangulation",
      value: state.selectedCode || "",
      options: codeOpts,
      searchable: codeOpts.length > 6,
      onChange: (val) => {
        state.selectedCode = val;
        render();
      },
    });

    for (const [bId, lbl, cnt, cls] of [
      ["all", "All", tri.allMatches.length, "is-all"],
      ["confirming", "Confirming", tri.confirming.length, "is-emerald"],
      ["extending", "Extending", tri.extending.length, "is-cyan"],
      ["discrepant", "Discrepant", tri.discrepant.length, "is-amber"],
    ]) {
      const isAct = state.triBucket === bId;
      const pill = el(
        doc,
        "button",
        `zqs-btn is-sm zqs-tri-filter-btn ${cls}${isAct ? " is-active" : ""}`,
        `${lbl} (${cnt})`
      );
      pill.setAttribute("type", "button");
      pill.setAttribute("aria-pressed", isAct ? "true" : "false");
      pill.addEventListener("click", () => {
        state.triBucket = bId;
        render();
      });
      left.appendChild(pill);
    }
    toolbar.appendChild(left);

    const right = el(doc, "div", "zqs-row");
    const activeTriCode =
      state.selectedCode ||
      (state.index.flatCodes && state.index.flatCodes[0] && state.index.flatCodes[0].path) ||
      "";
    if (state.selectedCode) {
      mountZoteroCodeLiteratureBridgeButtons(doc, right, state.selectedCode, { small: false });
    }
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

    const skBtn = el(doc, "button", "zqs-btn zqs-share-btn", "🎁 + Share Kit");
    skBtn.setAttribute("type", "button");
    const triSlug = String(tri.codePath || "all").replace(/[^A-Za-z0-9_-]+/g, "_");
    const triItemKey = `zqs_tri_${triSlug}`;
    const triFileName = `Triangulation_${triSlug}.md`;
    const zGuideTri = typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null;
    if (zGuideTri && typeof zGuideTri.bindZoteroShareKitToggle === "function") {
      zGuideTri.bindZoteroShareKitToggle(doc, skBtn, {
        itemKey: triItemKey,
        fileName: triFileName,
        labelIdle: "🎁 + Share Kit",
        labelLoaded: "✓ Share Kit",
        tipIdle: "Stage IRB-scrubbed triangulation memo into Colleague Share Kit",
        tipLoaded: "Triangulation memo staged in Share Kit — click to remove",
        sourcePluginId: "zotero-qualitative-studio@asstrole",
        sourcePluginName: "Qualitative Studio",
        stageId: "l1_5",
        buildAssets: () => {
          const cleanMd = api ? api.scrubIrbTextSync(blockMd) : blockMd;
          return [
            {
              id: triItemKey,
              key: triItemKey,
              title: `Triangulation — #${tri.codePath || "all"}`,
              fileName: triFileName,
              ext: ".md",
              stageId: "l1_5",
              collection: "L1.5 Qualitative Studio",
              content: cleanMd,
            },
          ];
        },
      });
    }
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
          meta.appendChild(el(doc, "span", "zqs-lcd-chip aa-lcd-readout", seg.speaker || seg.docTitle || "Participant"));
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
    const samplingCode =
      activeTriCode ||
      (tri.empiricalSegments && tri.empiricalSegments[0] && tri.empiricalSegments[0].codes && tri.empiricalSegments[0].codes[0]) ||
      "";
    if (samplingCode && (litRows.length === 0 || tri.allMatches.length <= 2)) {
      renderZoteroTheoreticalSamplingCard(doc, litList, samplingCode, tri.allMatches.length, litRows.length === 0);
    }
    if (!litRows.length) {
      if (!samplingCode) {
        litList.appendChild(el(doc, "div", "zqs-banner-desc", "No matching Zotero literature records yet for this code."));
      }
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
            el(doc, "span", `zqs-stance-stamp ${bCls}`, String(m.bucket || "match").toUpperCase()),
            el(doc, "span", "zqs-citekey", `@${m.citekey}${m.year ? ` (${m.year})` : ""}`),
            el(doc, "span", "zqs-lcd-chip aa-lcd-readout", `Score: ${m.score}`)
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
          c.appendChild(el(doc, "div", "", `"${sanitizeLiteratureExcerpt(m.excerpt)}"`));
          if (Array.isArray(m.matchedTerms) && m.matchedTerms.length > 0) {
            const termRow = el(doc, "div", "zqs-row");
            const seenTerms = new Set();
            for (const rawT of m.matchedTerms) {
              const cleanT = String(rawT || "").trim().replace(/^#+/, "");
              if (!cleanT) continue;
              const lowT = cleanT.toLowerCase();
              if (seenTerms.has(lowT)) continue;
              seenTerms.add(lowT);
              termRow.appendChild(el(doc, "span", "zqs-chip", `#${cleanT}`));
            }
            if (seenTerms.size > 0) c.appendChild(termRow);
          }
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
      el(doc, "span", "zqs-lcd-chip aa-lcd-readout is-emerald", state.irbStore.enabled ? "🛡️ IRB Shield Armed" : "🛡️ IRB Shield Ready")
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

    const expQdpxSk = el(doc, "button", "zqs-btn zqs-share-btn", "🎁 + Share Kit (.qdpx)");
    expQdpxSk.setAttribute("type", "button");
    const zGuideQdpx = typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null;
    if (zGuideQdpx && typeof zGuideQdpx.bindZoteroShareKitToggle === "function") {
      zGuideQdpx.bindZoteroShareKitToggle(doc, expQdpxSk, {
        itemKey: "zqs_qdpx_project",
        matchItem: (it) =>
          Boolean(
            it &&
              (it.id === "zqs_qdpx_project" ||
                it.key === "zqs_qdpx_project" ||
                /\.qdpx$/i.test(String(it.fileName || "")))
          ),
        labelIdle: "🎁 + Share Kit (.qdpx)",
        labelLoaded: "✓ Share Kit (.qdpx)",
        tipIdle: "Stage IRB-scrubbed REFI-QDA .qdpx project into Colleague Share Kit",
        tipLoaded: "REFI-QDA .qdpx project staged in Share Kit — click to remove",
        sourcePluginId: "zotero-qualitative-studio@asstrole",
        sourcePluginName: "Qualitative Studio",
        stageId: "l1_5",
        buildAssets: () => {
          try {
            const arch = buildQdpxNow();
            return [
              {
                id: "zqs_qdpx_project",
                key: "zqs_qdpx_project",
                title: arch.fileName,
                fileName: arch.fileName,
                ext: ".qdpx",
                stageId: "l1_5",
                collection: "L1.5 Qualitative Studio",
                bytes: arch.bytes,
              },
            ];
          } catch (e) {
            setStatus("Share Kit staging blocked: " + String((e && e.message) || e), true);
            render();
            return [];
          }
        },
      });
    }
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

    const expQdcSk = el(doc, "button", "zqs-btn zqs-share-btn", "🎁 + Share Kit (.qdc)");
    expQdcSk.setAttribute("type", "button");
    if (zGuideQdpx && typeof zGuideQdpx.bindZoteroShareKitToggle === "function") {
      zGuideQdpx.bindZoteroShareKitToggle(doc, expQdcSk, {
        itemKey: "zqs_qdc_codebook",
        matchItem: (it) =>
          Boolean(
            it &&
              (it.id === "zqs_qdc_codebook" ||
                it.key === "zqs_qdc_codebook" ||
                /\.qdc$/i.test(String(it.fileName || "")))
          ),
        labelIdle: "🎁 + Share Kit (.qdc)",
        labelLoaded: "✓ Share Kit (.qdc)",
        tipIdle: "Stage IRB-scrubbed REFI-QDA .qdc codebook into Colleague Share Kit",
        tipLoaded: "REFI-QDA .qdc codebook staged in Share Kit — click to remove",
        sourcePluginId: "zotero-qualitative-studio@asstrole",
        sourcePluginName: "Qualitative Studio",
        stageId: "l1_5",
        buildAssets: () => {
          try {
            const payload = api
              ? api.getQualitativeCodebookPayload(state.index)
              : {
                  fileName: "Qualitative_Codebook.qdc",
                  xml: qdpxCore.exportQdcCodebookXml(scrubNodeList(state.index.codeTree)),
                };
            return [
              {
                id: "zqs_qdc_codebook",
                key: "zqs_qdc_codebook",
                title: payload.fileName,
                fileName: payload.fileName,
                ext: ".qdc",
                stageId: "l1_5",
                collection: "L1.5 Qualitative Studio",
                content: payload.xml,
              },
            ];
          } catch (e) {
            setStatus("Share Kit staging blocked: " + String((e && e.message) || e), true);
            render();
            return [];
          }
        },
      });
    }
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
    if (doc.documentElement) {
      doc.documentElement.setAttribute("data-theme", state.theme);
      doc.documentElement.style.colorScheme = state.theme;
    }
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
            const onMqChange = () => {
              const curPref = api ? String(api.getPref("themeMode", "auto") || "auto") : "auto";
              if (!state._userToggledTheme && !curPref.startsWith("user:")) {
                const next = detectInitialTheme();
                if (next !== state.theme) {
                  state.theme = next;
                  render();
                }
              }
            };
            mq.addEventListener("change", onMqChange);
            window.addEventListener(
              "unload",
              () => {
                try { mq.removeEventListener("change", onMqChange); } catch (_) {}
              },
              { once: true }
            );
          }
        }
      } catch (_) {}
      if (!window._zqsThemeWatcherBound && pgz && typeof pgz.bindZoteroThemeWatcher === "function") {
        window._zqsThemeWatcherBound = true;
        const unbindTheme = pgz.bindZoteroThemeWatcher(
          document,
          () => {
            const curPref = api ? String(api.getPref("themeMode", "auto") || "auto") : "auto";
            if (!state._userToggledTheme && !curPref.startsWith("user:")) {
              const next = detectInitialTheme();
              if (next !== state.theme) {
                state.theme = next;
                render();
              }
            }
          },
          null,
          { persistent: true }
        );
        window.addEventListener(
          "unload",
          () => {
            try {
              if (typeof unbindTheme === "function") unbindTheme();
            } catch (_) {}
          },
          { once: true }
        );
      }
      const args = window.arguments && window.arguments[0] ? window.arguments[0] : {};
      await applyLaunchRequest(args);
    },
    applyLaunchRequest,
    getActiveCodebookCodes: buildActiveCodebookCodesFromState,
    getActiveProject: () => ({
      name: "Qualitative Studio Codebook",
      codes: buildActiveCodebookCodesFromState(),
    }),
  };
})();
