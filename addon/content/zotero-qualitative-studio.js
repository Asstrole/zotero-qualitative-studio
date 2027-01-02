/* Qualitative Studio for Zotero 7–11 — Host Adapter, Zotero Corpus Harvester & Suite Integration (MIT)
 * Dual-mode: exports pure helpers via module.exports for Node tests, and initializes
 * Zotero.QualitativeStudio when loaded by addon/bootstrap.js.
 */
/* global Zotero, Services, Components, PathUtils, IOUtils, rootURI, addonID, addonVersion, QdaCore, TranscriptCore, QdpxCore, AporiaIrbShieldCore, AporiaPipelineGuideCore, AporiaPipelineGuideZotero */
(function (root) {
  "use strict";

  const PREF_PREFIX = "extensions.zotero.qualitative-studio.";
  const PLUGIN_ID = "zotero-qualitative-studio";
  const DEFAULT_VERSION = "1.0.8";
  const MENU_CLASS = "zqs-injected-menu";
  const IRB_LOCAL_FILENAME = "aporia-irb-shield-local-only.json";

  const qdaCore = (function () {
    if (typeof QdaCore !== "undefined" && QdaCore) return QdaCore;
    if (typeof root !== "undefined" && root && root.QualitativeStudioCore) return root.QualitativeStudioCore;
    if (typeof require === "function") {
      try { return require("./qda-core.js"); } catch (_) {}
    }
    return null;
  })();

  const trCore = (function () {
    if (typeof TranscriptCore !== "undefined" && TranscriptCore) return TranscriptCore;
    if (typeof root !== "undefined" && root && root.QualitativeTranscriptCore) return root.QualitativeTranscriptCore;
    if (typeof require === "function") {
      try { return require("./transcript-core.js"); } catch (_) {}
    }
    return null;
  })();

  const qdpxCore = (function () {
    if (typeof QdpxCore !== "undefined" && QdpxCore) return QdpxCore;
    if (typeof root !== "undefined" && root && root.QualitativeQdpxCore) return root.QualitativeQdpxCore;
    if (typeof require === "function") {
      try { return require("./qdpx-core.js"); } catch (_) {}
    }
    return null;
  })();

  const irbCore = (function () {
    if (typeof AporiaIrbShieldCore !== "undefined" && AporiaIrbShieldCore) return AporiaIrbShieldCore;
    if (typeof require === "function") {
      try { return require("./irb-shield-core.js"); } catch (_) {}
    }
    return null;
  })();

  // ── 1. Pure Host Helpers (unit-testable outside Zotero) ──────────────────

  function decodeHtmlEntities(str) {
    return String(str || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&amp;/gi, "&");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripHtmlTags(str) {
    return decodeHtmlEntities(
      String(str || "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr)>/gi, "\n")
        .replace(/<li\b[^>]*>/gi, "- ")
        .replace(/<[^>]+>/g, "")
    )
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  /**
   * Converts Zotero Child/Standalone Note HTML into clean Markdown lines preserving
   * Note-Taker `<mark data-taxonomy="slot-N">` / `data-tnt-subcode`, `==highlight== #code/sub`,
   * timestamped cues `- [00:00:04.100 - 00:00:07.800] **Speaker:** ...`, and inline `#parent/child` tags.
   */
  function zoteroNoteHtmlToCodedMarkdown(rawHtml, meta) {
    const m = meta && typeof meta === "object" ? meta : {};
    let s = String(rawHtml || "").replace(/\r\n?/g, "\n");
    s = s.replace(/<!--\s*TNT_META_START\s*-->[\s\S]*?<!--\s*TNT_META_END\s*-->/gi, "");
    // Preserve <mark> / <u> / <span> carrying data-taxonomy / hl-slot / data-tnt-subcode for QdaCore
    s = s.replace(/<br\s*\/?>/gi, "\n");
    s = s.replace(/<li\b[^>]*>/gi, "\n- ");
    s = s.replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr)>/gi, "\n");
    s = s.replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, "**$1**");
    s = s.replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, "*$1*");

    // Strip non-coding wrapper tags while keeping <mark ...>...</mark> and <u ...>...</u> intact
    s = s.replace(/<\/?(?!mark\b|u\b|span\b)[a-zA-Z0-9:-]+(?:\s[^>]*)?>/g, "");
    s = s.replace(/<span\b(?![^>]*(?:hl-slot-|data-taxonomy|data-tnt-subcode|tnt-subcode))[^>]*>([\s\S]*?)<\/span>/gi, "$1");
    s = decodeHtmlEntities(s)
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    const headerLines = [];
    if (m.isMemo || m.isTranscript || m.title || (Array.isArray(m.codes) && m.codes.length)) {
      headerLines.push("---");
      if (m.isMemo) headerLines.push("qs_type: analytical-memo");
      else if (m.isTranscript) headerLines.push("qs_type: transcript");
      if (m.title) {
        headerLines.push(`title: "${String(m.title).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
      }
      if (m.citekey) headerLines.push(`citekey: "${String(m.citekey).replace(/"/g, "")}"`);
      if (Array.isArray(m.codes) && m.codes.length) {
        const cleanCodes = m.codes
          .map((c) => (qdaCore ? qdaCore.normalizeCodePath(c) : String(c || "").replace(/^#+/, "")))
          .filter(Boolean);
        if (cleanCodes.length) {
          headerLines.push("qs_codes:");
          for (let i = 0; i < cleanCodes.length; i++) {
            headerLines.push(`  - "${cleanCodes[i]}"`);
          }
        }
      }
      headerLines.push("---", "");
    }
    return headerLines.join("\n") + s + "\n";
  }

  function codedMarkdownToZoteroNoteHtml(markdown, fallbackTitle) {
    const body = String(markdown || "")
      .replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "")
      .trim();
    const lines = body.split(/\r?\n/);
    const htmlParts = ["<div data-schema-version=\"9\">"];
    let addedTitle = false;
    let inList = false;
    const closeList = () => {
      if (inList) {
        htmlParts.push("</ul>");
        inList = false;
      }
    };
    const formatLine = (ln) => {
      let esc = escapeHtml(ln);
      esc = esc.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      esc = esc.replace(/==([^=\n]+)==/g, "<mark>$1</mark>");
      return esc;
    };
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i].trim();
      if (!raw) {
        closeList();
        continue;
      }
      if (/^#\s+/.test(raw)) {
        closeList();
        addedTitle = true;
        htmlParts.push(`<h1>${formatLine(raw.replace(/^#\s+/, ""))}</h1>`);
      } else if (/^##\s+/.test(raw)) {
        closeList();
        htmlParts.push(`<h2>${formatLine(raw.replace(/^##\s+/, ""))}</h2>`);
      } else if (/^###\s+/.test(raw)) {
        closeList();
        htmlParts.push(`<h3>${formatLine(raw.replace(/^###\s+/, ""))}</h3>`);
      } else if (/^[-*]\s+/.test(raw)) {
        if (!inList) {
          htmlParts.push("<ul>");
          inList = true;
        }
        htmlParts.push(`<li>${formatLine(raw.replace(/^[-*]\s+/, ""))}</li>`);
      } else if (/^>\s*/.test(raw)) {
        closeList();
        htmlParts.push(`<blockquote><p>${formatLine(raw.replace(/^>\s*/, ""))}</p></blockquote>`);
      } else {
        closeList();
        htmlParts.push(`<p>${formatLine(raw)}</p>`);
      }
    }
    closeList();
    if (!addedTitle && fallbackTitle) {
      htmlParts.splice(1, 0, `<h1>${escapeHtml(fallbackTitle)}</h1>`);
    }
    htmlParts.push("</div>");
    return htmlParts.join("\n");
  }

  /**
   * Rewrites inline `#sourceCode` (and sub-codes when `cascade` is true) + `data-tnt-subcode`
   * attributes inside Zotero Note HTML without corrupting HTML tags or hex color codes.
   */
  function applyCodeRefactorToZoteroNoteHtml(rawHtml, sourceCode, targetCode, opts) {
    if (!qdaCore) return { changed: false, html: String(rawHtml || ""), count: 0 };
    const o = opts && typeof opts === "object" ? opts : {};
    const cascade = o.cascade !== false;
    const normSrc = qdaCore.normalizeCodePath(sourceCode);
    const normDst = qdaCore.normalizeCodePath(targetCode);
    if (!normSrc || !normDst || normSrc.toLowerCase() === normDst.toLowerCase()) {
      return { changed: false, html: String(rawHtml || ""), count: 0 };
    }
    const srcLower = normSrc.toLowerCase();
    let count = 0;

    const rewriteCodeToken = (rawCode) => {
      const clean = qdaCore.normalizeCodePath(rawCode);
      if (!clean) return null;
      const low = clean.toLowerCase();
      if (low === srcLower) {
        count++;
        return normDst;
      }
      if (cascade && low.startsWith(srcLower + "/")) {
        count++;
        return normDst + clean.slice(normSrc.length);
      }
      return null;
    };

    // Split HTML into tags vs. text nodes so tag attributes (other than data-tnt-subcode) & hex colors stay untouched
    const parts = String(rawHtml || "").split(/(<[^>]+>)/g);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      if (part.startsWith("<") && part.endsWith(">")) {
        parts[i] = part.replace(/(data-tnt-subcode\s*=\s*["'])([^"']+)(["'])/gi, (full, pre, val, post) => {
          const next = rewriteCodeToken(val);
          return next ? `${pre}${escapeHtml(next)}${post}` : full;
        });
      } else {
        parts[i] = part.replace(/(^|[\s(>])#([A-Za-z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F_/-]*(?:::[A-Za-z0-9\u00C0-\u024F_/-]+)*)/g, (full, lead, tok) => {
          if (/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(tok)) return full;
          const next = rewriteCodeToken(tok);
          return next ? `${lead}#${next}` : full;
        });
      }
    }
    const nextHtml = parts.join("");
    return { changed: nextHtml !== String(rawHtml || ""), html: nextHtml, count };
  }

  function safeGetField(item, fieldName) {
    if (!item) return "";
    if (typeof item.getField === "function") {
      try {
        const v = item.getField(fieldName, false, true);
        if (v !== undefined && v !== null) return String(v);
      } catch (_) {
        try {
          const v2 = item.getField(fieldName);
          if (v2 !== undefined && v2 !== null) return String(v2);
        } catch (__) {
          return "";
        }
      }
    }
    if (item[fieldName] !== undefined && item[fieldName] !== null) return String(item[fieldName]);
    return "";
  }

  function extractCitekeyFromItem(item) {
    if (!item) return "";
    const direct = safeGetField(item, "citationKey");
    if (direct) return direct.replace(/^@+/, "");
    const extra = safeGetField(item, "extra");
    const m = /^\s*(?:Citation Key|tex\.ids)\s*:\s*([^\s,;]+)/im.exec(extra);
    if (m) return m[1].replace(/^@+/, "");
    const creators = typeof item.getCreators === "function" ? (item.getCreators() || []) : (item.creators || []);
    const first = creators[0];
    const fam = String((first && (first.lastName || first.name)) || "item").replace(/[^A-Za-z0-9]+/g, "").toLowerCase() || "item";
    const yrM = /\b(1[5-9]\d{2}|20\d{2})\b/.exec(safeGetField(item, "date"));
    return `${fam}${yrM ? yrM[1] : ""}${String(item.key || "").slice(0, 4).toLowerCase()}`;
  }

  function readItemTagStrings(item) {
    if (!item) return [];
    if (typeof item.getTags === "function") {
      try {
        return (item.getTags() || [])
          .map((t) => (typeof t === "string" ? t : t && t.tag ? String(t.tag) : ""))
          .filter(Boolean);
      } catch (_) {}
    }
    if (Array.isArray(item.tags)) {
      return item.tags.map((t) => (typeof t === "string" ? t : t && t.tag ? String(t.tag) : "")).filter(Boolean);
    }
    return [];
  }

  function mapHexToSlotNum(hex) {
    const h = String(hex || "").trim().toUpperCase();
    const table = {
      "#FFD400": 1,
      "#FF6666": 3,
      "#5FB236": 4,
      "#2EA8E5": 5,
      "#A28AE5": 6,
      "#E56EEE": 7,
      "#F19837": 2,
      "#AAAAAA": 9,
    };
    return table[h] || 0;
  }

  /**
   * Extracts an 8-character Zotero Note key from `#zotero/note/u/<KEY>`, `zotero://note/.../<KEY>`,
   * or `[?&]note=<KEY>` tokens inside comments, tags, or URIs.
   */
  function extractReferencedNoteKey(input) {
    const parts = Array.isArray(input) ? input : [input];
    const patterns = [
      /(?:^|[#/\s])zotero\/note\/(?:u|\d+)\/([A-Z0-9]{8})(?:$|[^A-Z0-9])/i,
      /zotero:\/\/note\/(?:u|library|groups\/\d+)\/(?:items\/)?([A-Z0-9]{8})(?:$|[^A-Z0-9])/i,
      /[?&]note=([A-Z0-9]{8})(?:$|[^A-Z0-9])/i,
    ];
    for (let i = 0; i < parts.length; i++) {
      const s = String(parts[i] || "");
      if (!s) continue;
      for (let p = 0; p < patterns.length; p++) {
        const m = patterns[p].exec(s);
        if (m && m[1]) return m[1].toUpperCase();
      }
    }
    return "";
  }

  /**
   * Returns true for machine/routing/suite housekeeping tags that must never enter the
   * user-facing qualitative Codebook (`#zotero/note/u/<KEY>`, `#ai-first-pass`, `#qualitative-memo`, etc.).
   */
  function isReservedSuiteSystemTag(rawCode) {
    const c = String(rawCode || "").trim().replace(/^#+/, "").toLowerCase();
    if (!c) return true;
    return /^(?:zotero\/note(?:\/|$)|ai-first-pass$|ai-visual-board|qualitative-(?:memo|transcript|imported|triangulation)$|analytical-memo$|evidence-loom(?:-|$)|atelier-organon$|taxonomy-(?:triage|playground|notetaker)$|living-frontier$|library-sentinel(?:-|$)|obsidian-literature-note$)/i.test(c);
  }

  // ── 2. Zotero Runtime State & Preferences ────────────────────────────────

  let _studioWin = null;
  let _prefPaneID = null;
  let _usingMenuManager = false;
  let _menusConsolidated = false;
  let _unsubSuiteRegistry = null;
  const _registeredMenuIds = [];
  const _registeredMenus = [];
  let _irbMemoryStore = { enabled: false, entries: [] };
  let _irbStoreCorruptError = "";

  function isDeadWin(w) {
    if (!w) return true;
    try {
      if (Components && Components.utils && typeof Components.utils.isDeadWrapper === "function" && Components.utils.isDeadWrapper(w)) {
        return true;
      }
      return Boolean(w.closed);
    } catch (_) {
      return true;
    }
  }

  const _memPrefs = new Map();

  function getPref(key, fallback) {
    try {
      if (typeof Zotero !== "undefined" && Zotero.Prefs && typeof Zotero.Prefs.get === "function") {
        const v = Zotero.Prefs.get(PREF_PREFIX + key, true);
        if (v !== undefined && v !== null) return v;
      }
    } catch (_) {}
    if (_memPrefs.has(key)) return _memPrefs.get(key);
    return fallback;
  }

  function setPref(key, val) {
    _memPrefs.set(key, val);
    try {
      if (typeof Zotero !== "undefined" && Zotero.Prefs && typeof Zotero.Prefs.set === "function") {
        Zotero.Prefs.set(PREF_PREFIX + key, val, true);
      }
    } catch (_) {}
  }

  function getCodeDefinitions() {
    try {
      const parsed = JSON.parse(String(getPref("codeDefsJson", "{}") || "{}"));
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveCodeDefinitions(defs) {
    const clean = {};
    if (defs && typeof defs === "object") {
      for (const [k, v] of Object.entries(defs)) {
        if (/^(?:__proto__|constructor|prototype)$/i.test(k)) continue;
        const norm = qdaCore ? qdaCore.normalizeCodePath(k) : String(k || "").trim();
        if (!norm) continue;
        clean[norm] = {
          color: (v && v.color) || (qdaCore ? qdaCore.deterministicColor(norm) : "#e879f9"),
          description: String((v && v.description) || "").trim(),
        };
      }
    }
    setPref("codeDefsJson", JSON.stringify(clean));
    return clean;
  }

  function registerCodeDefinition(codePath, meta) {
    const norm = qdaCore ? qdaCore.normalizeCodePath(codePath) : String(codePath || "").trim().replace(/^#+/, "");
    if (!norm) return { ok: false, error: "Enter a valid hierarchical code path (e.g. cognition/scaffolding)." };
    const defs = getCodeDefinitions();
    const m = meta && typeof meta === "object" ? meta : {};
    defs[norm] = {
      color: m.color || (defs[norm] && defs[norm].color) || (qdaCore ? qdaCore.deterministicColor(norm) : "#e879f9"),
      description: m.description !== undefined ? String(m.description).trim() : String((defs[norm] && defs[norm].description) || ""),
    };
    saveCodeDefinitions(defs);
    return { ok: true, codePath: norm, definition: defs[norm] };
  }

  function getAuditTrailEntries() {
    try {
      const arr = JSON.parse(String(getPref("auditTrailJson", "[]") || "[]"));
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function appendAuditTrailEntry(entrySpec) {
    const list = getAuditTrailEntries();
    const rec = qdaCore && typeof qdaCore.createAuditTrailEntry === "function"
      ? qdaCore.createAuditTrailEntry(entrySpec)
      : Object.assign({ timestamp: new Date().toISOString() }, entrySpec || {});
    list.push(rec);
    setPref("auditTrailJson", JSON.stringify(list.slice(-200)));
    return rec;
  }

  // ── 3. Local-Only Air-Gapped IRB Pseudonym Shield (`Zotero.Profile.dir`) ─

  function getLocalIrbFilePath() {
    try {
      if (typeof Zotero !== "undefined" && Zotero.Profile && Zotero.Profile.dir) {
        if (typeof PathUtils !== "undefined" && typeof PathUtils.join === "function") {
          return PathUtils.join(Zotero.Profile.dir, IRB_LOCAL_FILENAME);
        }
        return String(Zotero.Profile.dir).replace(/[\\/]+$/, "") + "/" + IRB_LOCAL_FILENAME;
      }
    } catch (_) {}
    return "";
  }

  function countRawIrbRuleSources(parsed) {
    if (!parsed || typeof parsed !== "object") return 0;
    if (Array.isArray(parsed)) return parsed.length;
    let count = 0;
    for (const k of ["entries", "participants", "pseudonyms"]) {
      if (Array.isArray(parsed[k])) count += parsed[k].length;
    }
    for (const k of ["rules", "mappings", "realToPseudo", "pseudoToReal"]) {
      const v = parsed[k];
      if (Array.isArray(v)) count += v.length;
      else if (v && typeof v === "object") count += Object.keys(v).length;
    }
    return count;
  }

  function validateAndNormalizeParsedIrbJson(parsed, fileLabel) {
    const label = fileLabel || IRB_LOCAL_FILENAME;
    if (!parsed || typeof parsed !== "object") {
      throw new Error(`Local IRB Shield file (${label}) must contain a JSON object or array.`);
    }
    if (!Array.isArray(parsed)) {
      if (parsed.enabled !== undefined && typeof parsed.enabled !== "boolean") {
        throw new Error(`Local IRB Shield file (${label}) has a non-boolean "enabled" field.`);
      }
      for (const arrKey of ["entries", "participants", "pseudonyms"]) {
        if (parsed[arrKey] !== undefined && !Array.isArray(parsed[arrKey])) {
          throw new Error(`Local IRB Shield file (${label}) has invalid "${arrKey}" structure.`);
        }
      }
      for (const mapKey of ["realToPseudo", "pseudoToReal"]) {
        if (parsed[mapKey] !== undefined && (!parsed[mapKey] || typeof parsed[mapKey] !== "object" || Array.isArray(parsed[mapKey]))) {
          throw new Error(`Local IRB Shield file (${label}) has invalid "${mapKey}" map structure.`);
        }
      }
      for (const flexKey of ["rules", "mappings"]) {
        if (parsed[flexKey] !== undefined && (!parsed[flexKey] || typeof parsed[flexKey] !== "object")) {
          throw new Error(`Local IRB Shield file (${label}) has invalid "${flexKey}" structure.`);
        }
      }
    }
    const norm = irbCore && typeof irbCore.normalizePseudonymStore === "function"
      ? irbCore.normalizePseudonymStore(parsed)
      : {
          enabled: Array.isArray(parsed) ? parsed.length > 0 : Boolean(parsed.enabled),
          entries: Array.isArray(parsed) ? parsed : (Array.isArray(parsed.entries) ? parsed.entries : []),
        };
    const rawCount = countRawIrbRuleSources(parsed);
    const explicitlyDisabled = !Array.isArray(parsed) && parsed.enabled === false;
    if (!explicitlyDisabled && rawCount > 0 && (!Array.isArray(norm.entries) || norm.entries.length === 0)) {
      throw new Error(`Local IRB Shield file (${label}) defines ${rawCount} mapping(s) with 0 valid pseudonym rules.`);
    }
    return {
      enabled: explicitlyDisabled ? false : Boolean(norm.enabled || (Array.isArray(norm.entries) && norm.entries.length > 0)),
      entries: Array.isArray(norm.entries) ? norm.entries : [],
    };
  }

  async function loadIrbStore() {
    const fp = getLocalIrbFilePath();
    if (fp && typeof IOUtils !== "undefined" && typeof IOUtils.readUTF8 === "function") {
      let exists = false;
      try {
        exists = typeof IOUtils.exists === "function" ? await IOUtils.exists(fp) : true;
      } catch (_) {
        exists = false;
      }
      if (exists) {
        let raw = "";
        try {
          raw = await IOUtils.readUTF8(fp);
        } catch (readErr) {
          _irbStoreCorruptError = `Could not read ${IRB_LOCAL_FILENAME}: ${String((readErr && readErr.message) || readErr)}`;
          throw new Error("IRB Shield fail-closed: " + _irbStoreCorruptError);
        }
        let parsed = null;
        try {
          parsed = JSON.parse(raw);
        } catch (parseErr) {
          _irbStoreCorruptError = `Malformed JSON in ${IRB_LOCAL_FILENAME} (${String((parseErr && parseErr.message) || parseErr)}).`;
          throw new Error("IRB Shield fail-closed: " + _irbStoreCorruptError);
        }
        try {
          _irbMemoryStore = validateAndNormalizeParsedIrbJson(parsed, IRB_LOCAL_FILENAME);
          _irbStoreCorruptError = "";
          return _irbMemoryStore;
        } catch (valErr) {
          _irbStoreCorruptError = String((valErr && valErr.message) || valErr);
          throw new Error("IRB Shield fail-closed: " + _irbStoreCorruptError);
        }
      } else {
        _irbStoreCorruptError = "";
      }
    }
    return _irbMemoryStore;
  }

  async function saveIrbStore(nextStore) {
    const s = nextStore && typeof nextStore === "object" ? nextStore : {};
    const norm = irbCore && typeof irbCore.normalizePseudonymStore === "function"
      ? irbCore.normalizePseudonymStore(s)
      : {
          enabled: Boolean(s.enabled),
          entries: Array.isArray(s.entries)
            ? s.entries
                .map((e) => ({
                  real: String((e && (e.real || e.find)) || "").trim(),
                  pseudonym: String((e && (e.pseudonym || e.replace)) || "").trim(),
                  category: String((e && e.category) || "person").trim(),
                }))
                .filter((e) => e.real && e.pseudonym)
            : [],
        };
    _irbMemoryStore = {
      enabled: s.enabled === false ? false : Boolean(s.enabled !== undefined ? s.enabled : norm.enabled),
      entries: Array.isArray(norm.entries) ? norm.entries : [],
    };
    _irbStoreCorruptError = "";
    const fp = getLocalIrbFilePath();
    if (fp && typeof IOUtils !== "undefined" && typeof IOUtils.writeUTF8 === "function") {
      try {
        await IOUtils.writeUTF8(fp, JSON.stringify(_irbMemoryStore, null, 2));
      } catch (_) {}
    }
    return _irbMemoryStore;
  }

  function scrubIrbTextSync(text) {
    if (_irbStoreCorruptError) {
      throw new Error("IRB Shield fail-closed: " + _irbStoreCorruptError);
    }
    const raw = String(text ?? "");
    if (!raw) return raw;
    if (!_irbMemoryStore.enabled && (!_irbMemoryStore.entries || !_irbMemoryStore.entries.length)) {
      return raw;
    }
    if (!irbCore || typeof irbCore.scrubTextWithShield !== "function") {
      throw new Error("IRB Pseudonym Shield is armed but irb-shield-core.js is unavailable (fail-closed).");
    }
    const res = irbCore.scrubTextWithShield(raw, _irbMemoryStore);
    return typeof res === "string" ? res : String((res && res.text) ?? raw);
  }

  // ── 4. Zotero Library Corpus Harvester (Notes, PDF Annotations, Transcripts & Literature) ──

  async function collectScopeItems(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    if (typeof Zotero === "undefined" || !Zotero.Items) return [];
    const zp = typeof Zotero.getActiveZoteroPane === "function" ? Zotero.getActiveZoteroPane() : null;
    if (o.scopeMode === "selection" && zp && typeof zp.getSelectedItems === "function") {
      const sel = zp.getSelectedItems() || [];
      if (sel.length) return sel;
    }
    if (o.collectionID && Zotero.Collections && typeof Zotero.Collections.get === "function") {
      const col = Zotero.Collections.get(o.collectionID);
      if (col && typeof col.getChildItems === "function") {
        return col.getChildItems(false) || [];
      }
    }
    if (o.scopeMode === "collection" && zp && typeof zp.getSelectedCollection === "function") {
      const col = zp.getSelectedCollection();
      if (col && typeof col.getChildItems === "function") {
        return col.getChildItems(false) || [];
      }
    }
    let libID = (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1;
    try {
      if (zp && typeof zp.getSelectedLibraryIDs === "function") {
        const ids = zp.getSelectedLibraryIDs();
        if (Array.isArray(ids) && ids[0]) libID = ids[0];
      } else if (zp && typeof zp.getSelectedLibraryID === "function") {
        const singleId = zp.getSelectedLibraryID();
        if (singleId) libID = singleId;
      }
    } catch (_) {}
    if (typeof Zotero.Items.getAll === "function") {
      try {
        return (await Zotero.Items.getAll(libID, false, false)) || [];
      } catch (_) {}
    }
    return [];
  }

  /**
   * Pure builder that indexes an array of normalized or live Zotero items into a complete
   * Qualitative Studio index (segments, codeTree, flatCodes, memos, transcripts, mediaFiles, literatureRecords).
   */
  function buildQualitativeIndexFromItems(rawItems, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const defs = o.codeDefs || getCodeDefinitions();
    const includeAnns = o.includePdfAnnotations !== false;
    const includeTags = o.includeItemTags !== false;
    const memoTagLow = String(o.memoTag || "#qualitative-memo").toLowerCase();
    const trTagLow = String(o.transcriptTag || "#qualitative-transcript").toLowerCase();

    const segments = [];
    const memos = [];
    const transcripts = [];
    const mediaFiles = [];
    const literatureRecords = [];
    const docContents = new Map();

    const itemsList = Array.isArray(rawItems) ? rawItems : [];
    const seenNoteIds = new Set();

    const processNoteObject = (noteItem, parentTitle, parentCitekey) => {
      if (!noteItem || noteItem.deleted) return;
      const nid = noteItem.id || noteItem.key || Math.random();
      if (seenNoteIds.has(nid)) return;
      seenNoteIds.add(nid);
      const html = typeof noteItem.getNote === "function" ? noteItem.getNote() : String(noteItem.note || noteItem.html || "");
      if (!html) return;
      const tags = readItemTagStrings(noteItem);
      const tagsLow = tags.map((t) => t.toLowerCase());
      const noteTitle = (typeof noteItem.getNoteTitle === "function" && noteItem.getNoteTitle()) || parentTitle || `Zotero Note ${noteItem.key || ""}`;
      const docPath = `zotero://select/library/items/${noteItem.key || nid}`;
      const isMemo = tagsLow.includes(memoTagLow) || tagsLow.includes("#analytical-memo") || /qs_type:\s*analytical-memo|\[!memo\]/i.test(html);
      const isTranscript = tagsLow.includes(trTagLow) || /\[\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?\s*-\s*\d{2}:\d{2}/.test(html);
      const tagCodes = tags
        .filter((t) => t.startsWith("#") && t.includes("/") && t.toLowerCase() !== memoTagLow)
        .map((t) => (qdaCore ? qdaCore.normalizeCodePath(t) : t.replace(/^#+/, "")))
        .filter((c) => c && !isReservedSuiteSystemTag(c));

      const md = zoteroNoteHtmlToCodedMarkdown(html, {
        isMemo,
        isTranscript,
        title: noteTitle,
        citekey: parentCitekey,
        codes: tagCodes,
      });
      docContents.set(docPath, md);

      if (qdaCore) {
        const extracted = qdaCore.extractCodedSegmentsFromMarkdown(md, docPath, { docTitle: noteTitle });
        for (let i = 0; i < extracted.length; i++) {
          const cleanSegCodes = (Array.isArray(extracted[i].codes) ? extracted[i].codes : [])
            .map((c) => qdaCore.normalizeCodePath(c))
            .filter((c) => c && !isReservedSuiteSystemTag(c));
          if (!cleanSegCodes.length && extracted[i].slotNum) {
            cleanSegCodes.push(`slot-${extracted[i].slotNum}`);
          }
          if (!cleanSegCodes.length) continue;
          segments.push(Object.assign({}, extracted[i], {
            codes: cleanSegCodes,
            sourceKind: "zotero-note",
            itemID: noteItem.id || null,
            itemKey: noteItem.key || "",
            noteItemID: noteItem.id || null,
            noteKey: noteItem.key || "",
          }));
        }
        if (isMemo && typeof qdaCore.parseAnalyticalMemo === "function") {
          const parsedList = qdaCore.parseAnalyticalMemo(md, docPath);
          const memoArr = Array.isArray(parsedList) ? parsedList : (parsedList ? [parsedList] : []);
          const fallbackBody = stripHtmlTags(html).trim();
          const effectiveMemos = memoArr.length
            ? memoArr
            : (fallbackBody ? [{ title: noteTitle, codes: tagCodes, body: fallbackBody, docPath }] : []);
          const inlineMemoCodes = [];
          for (let ei = 0; ei < extracted.length; ei++) {
            const ec = Array.isArray(extracted[ei].codes) ? extracted[ei].codes : [];
            for (let ci = 0; ci < ec.length; ci++) inlineMemoCodes.push(ec[ci]);
          }
          for (let mi = 0; mi < effectiveMemos.length; mi++) {
            const pm = effectiveMemos[mi];
            if (!pm || typeof pm !== "object") continue;
            const cleanBody = String(pm.body || pm.excerpt || fallbackBody || "").trim();
            const proseBodyCodes = [];
            const bodyTagRe = /(?:^|[\s(])#([A-Za-z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F_/-]*(?:::[A-Za-z0-9\u00C0-\u024F_/-]+)*)/g;
            let btm;
            while ((btm = bodyTagRe.exec(cleanBody)) !== null) {
              const tok = btm[1];
              if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(tok) && (tok.includes("/") || tok.includes("::"))) {
                proseBodyCodes.push(tok);
              }
            }
            const mergedMemoCodes = Array.from(
              new Set(
                [...(Array.isArray(pm.codes) ? pm.codes : []), ...tagCodes, ...inlineMemoCodes, ...proseBodyCodes]
                  .map((c) => (qdaCore ? qdaCore.normalizeCodePath(c) : String(c || "").replace(/^#+/, "")))
                  .filter((c) => c && !isReservedSuiteSystemTag(c))
              )
            );
            memos.push(Object.assign({}, pm, {
              title: pm.title || noteTitle,
              codes: mergedMemoCodes,
              body: cleanBody,
              excerpt: String(pm.excerpt || cleanBody).slice(0, 280),
              docPath,
              itemID: noteItem.id || null,
              itemKey: noteItem.key || "",
              noteItemID: noteItem.id || null,
              noteKey: noteItem.key || "",
            }));
          }
        }
      }
      if (isTranscript && trCore) {
        const cues = trCore.parseMarkdownTranscriptCues(md);
        transcripts.push({
          id: String(noteItem.key || nid),
          itemID: noteItem.id || null,
          noteItemID: noteItem.id || null,
          noteKey: noteItem.key || "",
          title: noteTitle,
          docPath,
          markdown: md,
          cues,
        });
      }
    };

    for (let idx = 0; idx < itemsList.length; idx++) {
      const it = itemsList[idx];
      if (!it || it.deleted) continue;
      const isNote = (typeof it.isNote === "function" && it.isNote()) || it.itemType === "note";
      const isAtt = (typeof it.isAttachment === "function" && it.isAttachment()) || it.itemType === "attachment";
      if (isNote) {
        processNoteObject(it, "", "");
        continue;
      }
      if (isAtt) continue;

      const title = safeGetField(it, "title") || `Item ${it.key || idx + 1}`;
      const citekey = extractCitekeyFromItem(it);
      const yearM = /\b(1[5-9]\d{2}|20\d{2})\b/.exec(safeGetField(it, "date"));
      const year = yearM ? yearM[1] : "";
      const abstractText = safeGetField(it, "abstractNote") || safeGetField(it, "abstract");
      const docPath = `zotero://select/library/items/${it.key || idx}`;
      const tags = readItemTagStrings(it);

      // Collect child notes first so sibling PDF highlights & Triangulation records know their linked Note key
      const childNoteObjs = [];
      if (typeof it.getNotes === "function" && typeof Zotero !== "undefined" && Zotero.Items) {
        try {
          const noteIds = it.getNotes() || [];
          for (let n = 0; n < noteIds.length; n++) {
            const nObj = typeof noteIds[n] === "object" ? noteIds[n] : Zotero.Items.get(noteIds[n]);
            if (nObj && !nObj.deleted) childNoteObjs.push(nObj);
          }
        } catch (_) {}
      } else if (Array.isArray(it.childNotes)) {
        for (let n = 0; n < it.childNotes.length; n++) {
          if (it.childNotes[n] && !it.childNotes[n].deleted) childNoteObjs.push(it.childNotes[n]);
        }
      }
      const primaryChildNote = childNoteObjs[0] || null;
      const primaryChildNoteKey = (primaryChildNote && primaryChildNote.key) || extractReferencedNoteKey(tags) || "";
      const primaryChildNoteID = (primaryChildNote && primaryChildNote.id) || null;

      for (let n = 0; n < childNoteObjs.length; n++) {
        processNoteObject(childNoteObjs[n], title, citekey);
      }

      const litExcerpts = [];
      if (abstractText) {
        litExcerpts.push({ text: abstractText.slice(0, 600), slot: 0, page: "" });
      }
      const litRec = {
        citekey,
        title,
        year,
        docPath: `zotero://literature/${it.key || idx}`,
        itemID: it.id || null,
        itemKey: it.key || "",
        noteItemID: primaryChildNoteID,
        noteKey: primaryChildNoteKey,
        pdfUri: "",
        tags: tags.map((t) => String(t).replace(/^#+/, "")),
        excerpts: litExcerpts,
        fullTextLower: `${title} ${abstractText} ${tags.join(" ")}`.toLowerCase(),
      };

      if (includeTags && qdaCore) {
        const rawHierTags = tags
          .filter((t) => /^#[A-Za-z].*\//.test(t))
          .map((t) => qdaCore.normalizeCodePath(t))
          .filter(Boolean);
        const refNoteKey = extractReferencedNoteKey(rawHierTags) || primaryChildNoteKey;
        const hierTags = rawHierTags.filter((c) => !isReservedSuiteSystemTag(c));
        if (hierTags.length) {
          segments.push({
            id: `tag-${it.key || idx}`,
            docPath: refNoteKey ? `zotero://select/library/items/${refNoteKey}` : docPath,
            docTitle: title,
            lineNumber: 1,
            text: abstractText ? abstractText.slice(0, 240) : title,
            codes: hierTags,
            sourceKind: "item-tag",
            itemID: it.id || null,
            itemKey: it.key || "",
            parentItemKey: it.key || "",
            noteItemID: refNoteKey === primaryChildNoteKey ? primaryChildNoteID : null,
            noteKey: refNoteKey,
          });
        }
      }

      // Attachments (PDF annotations + media/transcript files)
      const attList = [];
      if (typeof it.getAttachments === "function" && typeof Zotero !== "undefined" && Zotero.Items) {
        try {
          const attIds = it.getAttachments() || [];
          for (let a = 0; a < attIds.length; a++) {
            const att = typeof attIds[a] === "object" ? attIds[a] : Zotero.Items.get(attIds[a]);
            if (att && !att.deleted) attList.push(att);
          }
        } catch (_) {}
      } else if (Array.isArray(it.attachments)) {
        for (let a = 0; a < it.attachments.length; a++) {
          if (it.attachments[a] && !it.attachments[a].deleted) attList.push(it.attachments[a]);
        }
      }

      for (let a = 0; a < attList.length; a++) {
        const att = attList[a];
        const ct = String(att.attachmentContentType || safeGetField(att, "contentType") || "").toLowerCase();
        const filePath = typeof att.getFilePath === "function" ? (att.getFilePath() || "") : String(att.filePath || "");
        if (!litRec.pdfUri && (ct.includes("pdf") || /\.pdf$/i.test(filePath) || typeof att.getAnnotations === "function") && att.key) {
          litRec.pdfUri = `zotero://open-pdf/library/items/${att.key}`;
        }
        if (/^(?:audio|video)\//.test(ct) || /\.(?:mp3|wav|m4a|ogg|flac|mp4|webm)$/i.test(filePath)) {
          mediaFiles.push({
            id: String(att.key || att.id || a),
            title: safeGetField(att, "title") || title,
            filePath,
            fileUrl: filePath ? (filePath.startsWith("file://") ? filePath : "file://" + filePath) : "",
            contentType: ct,
          });
        }

        if (includeAnns && typeof att.getAnnotations === "function") {
          try {
            const anns = att.getAnnotations() || [];
            for (let k = 0; k < anns.length; k++) {
              const ann = anns[k];
              if (!ann || ann.deleted) continue;
              const annText = String(ann.annotationText || "").trim();
              const annComment = String(ann.annotationComment || "").trim();
              const pageLabel = String(ann.annotationPageLabel || "1");
              const slotNum = mapHexToSlotNum(ann.annotationColor);
              const pdfUri = `zotero://open-pdf/library/items/${att.key || "PDF"}?page=${encodeURIComponent(pageLabel)}&annotation=${encodeURIComponent(ann.key || "")}`;

              if (annText) {
                litRec.excerpts.push({
                  text: annText,
                  slot: slotNum || 0,
                  page: pageLabel,
                  pdfUri,
                });
                litRec.fullTextLower += " " + annText.toLowerCase();
              }

              const annTags = readItemTagStrings(ann);
              const commentCodes = [];
              const tagRe = /(?:^|[\s(])#([A-Za-z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F_/-]*(?:::[A-Za-z0-9\u00C0-\u024F_/-]+)*)/g;
              let tm;
              while ((tm = tagRe.exec(annComment)) !== null) {
                if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(tm[1])) commentCodes.push(tm[1]);
              }
              for (let at = 0; at < annTags.length; at++) {
                const rt = annTags[at];
                if (rt.startsWith("#") || rt.includes("/") || rt.includes("::")) {
                  commentCodes.push(rt.replace(/^#+/, ""));
                }
              }
              const rawNormCodes = commentCodes
                .map((c) => (qdaCore ? qdaCore.normalizeCodePath(c) : c))
                .filter(Boolean);
              const refNoteKey = extractReferencedNoteKey([annComment, ...rawNormCodes]) || primaryChildNoteKey;
              const normCodes = rawNormCodes.filter((c) => !isReservedSuiteSystemTag(c));
              if (!normCodes.length && slotNum) {
                normCodes.push(`slot-${slotNum}`);
              }
              if (normCodes.length && (annText || annComment)) {
                segments.push({
                  id: `ann-${ann.key || k}`,
                  docPath: refNoteKey ? `zotero://select/library/items/${refNoteKey}` : docPath,
                  pdfUri,
                  docTitle: `${title} (p. ${pageLabel})`,
                  lineNumber: Number(pageLabel) || 1,
                  text: annText || annComment,
                  codes: Array.from(new Set(normCodes)),
                  slotNum: slotNum || undefined,
                  sourceKind: "pdf-annotation",
                  itemID: it.id || null,
                  itemKey: it.key || "",
                  parentItemKey: it.key || "",
                  noteItemID: refNoteKey === primaryChildNoteKey ? primaryChildNoteID : null,
                  noteKey: refNoteKey,
                });
              }
            }
          } catch (_) {}
        }
      }
      if (litRec.excerpts.length > 0) {
        literatureRecords.push(litRec);
      }
    }

    const codeTree = qdaCore ? qdaCore.buildCodebookTree(segments, defs) : [];
    const flatCodes = qdaCore ? qdaCore.flattenCodebookTree(codeTree) : [];
    return {
      segments,
      codeTree,
      flatCodes,
      memos,
      transcripts,
      mediaFiles,
      literatureRecords,
      docContents,
      codeDefs: defs,
    };
  }

  let _cachedChronicleReport = null;
  let _lastHarvestedIndex = null;

  function computeAndCacheChronicleReport(idx) {
    if (!idx || typeof idx !== "object") return _cachedChronicleReport;
    const metrics = qdaCore && typeof qdaCore.computeQualitativeChronicleMetrics === "function"
      ? qdaCore.computeQualitativeChronicleMetrics(idx, { codeDefs: idx.codeDefs }, _irbMemoryStore)
      : {
          hasRun: Array.isArray(idx.segments) && idx.segments.length > 0,
          irbArmed: _irbMemoryStore.enabled,
          metrics: {
            codebookEntries: Array.isArray(idx.flatCodes) ? idx.flatCodes.length : 0,
            codedSegments: Array.isArray(idx.segments) ? idx.segments.length : 0,
            analyticalMemos: Array.isArray(idx.memos) ? idx.memos.length : 0,
            irbShieldRules: (_irbMemoryStore.entries || []).length,
          },
        };
    const report = {
      level: "L1.5",
      pluginId: PLUGIN_ID,
      pluginName: "Qualitative Studio (Zotero)",
      hasRun: Boolean(metrics.hasRun),
      hasActivity: Boolean(metrics.hasRun),
      headline: `${metrics.metrics.codebookEntries} codes · ${metrics.metrics.codedSegments} coded segments · ${metrics.metrics.analyticalMemos} memos${metrics.irbArmed ? " · IRB Shield Armed" : ""}`,
      summary: `${metrics.metrics.codebookEntries} codes · ${metrics.metrics.codedSegments} coded segments · ${metrics.metrics.analyticalMemos} memos${metrics.irbArmed ? " · IRB Shield Armed" : ""}`,
      metrics: metrics.metrics,
      slotDistribution: metrics.slotDistribution || {},
    };
    _cachedChronicleReport = report;
    try {
      setPref("chronicleReportJson", JSON.stringify(report));
    } catch (_) {}
    return report;
  }

  async function harvestLibraryIndex(opts) {
    await loadIrbStore();
    const items = await collectScopeItems(opts);
    const built = buildQualitativeIndexFromItems(items, {
      codeDefs: getCodeDefinitions(),
      includePdfAnnotations: Boolean(getPref("includePdfAnnotations", true)),
      includeItemTags: Boolean(getPref("includeItemTags", true)),
      memoTag: String(getPref("memoTag", "#qualitative-memo")),
      transcriptTag: String(getPref("transcriptTag", "#qualitative-transcript")),
    });
    _lastHarvestedIndex = built;
    computeAndCacheChronicleReport(built);
    return built;
  }

  // ── 5. Write-Back Actions (Notes, Refactoring, Memos, Transcripts, Loom Bridge) ──

  async function createZoteroNoteWithTags(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    if (typeof Zotero === "undefined" || typeof Zotero.Item !== "function") {
      return { ok: false, error: "Zotero runtime is unavailable." };
    }
    const note = new Zotero.Item("note");
    if (o.libraryID) note.libraryID = o.libraryID;
    if (o.parentItemID) note.parentID = o.parentItemID;
    const html = o.html || codedMarkdownToZoteroNoteHtml(o.markdown || "", o.title || "Qualitative Studio Note");
    note.setNote(html);
    const tags = Array.isArray(o.tags) ? o.tags : [];
    for (let i = 0; i < tags.length; i++) {
      if (tags[i]) note.addTag(String(tags[i]));
    }
    await note.saveTx();
    if (!o.parentItemID && o.collectionID && typeof note.addToCollection === "function") {
      try {
        note.addToCollection(o.collectionID);
        await note.saveTx();
      } catch (_) {}
    }
    return { ok: true, id: note.id, key: note.key, html };
  }

  async function createAnalyticalMemoNote(spec) {
    const s = spec && typeof spec === "object" ? spec : {};
    const title = String(s.title || "Analytical Memo").trim();
    const codes = Array.isArray(s.codes)
      ? s.codes.map((c) => (qdaCore ? qdaCore.normalizeCodePath(c) : c)).filter(Boolean)
      : [];
    const md = qdaCore && typeof qdaCore.buildAnalyticalMemoMarkdown === "function"
      ? qdaCore.buildAnalyticalMemoMarkdown({ title, codes, body: String(s.body || "").trim() })
      : `---\nqs_type: analytical-memo\ntitle: "${title}"\n---\n\n# ${title}\n\n${String(s.body || "").trim()}\n`;
    const memoTag = String(getPref("memoTag", "#qualitative-memo") || "#qualitative-memo");
    const tags = [memoTag, ...codes.map((c) => "#" + c)];
    return createZoteroNoteWithTags({
      title,
      markdown: md,
      tags,
      parentItemID: s.parentItemID || null,
      collectionID: s.collectionID || null,
    });
  }

  async function importTranscriptAsZoteroNote(spec) {
    const s = spec && typeof spec === "object" ? spec : {};
    if (!trCore) return { ok: false, error: "TranscriptCore is unavailable." };
    const rawText = String(s.content || "");
    const fileName = String(s.fileName || "Interview_Transcript.vtt");
    const cues = trCore.parseTranscriptAuto(rawText, fileName);
    const title = s.title || fileName.replace(/\.[A-Za-z0-9]+$/, "");
    const md = trCore.transcriptCuesToMarkdown(cues, { title, mediaPath: s.mediaPath || "" });
    const trTag = String(getPref("transcriptTag", "#qualitative-transcript") || "#qualitative-transcript");
    const res = await createZoteroNoteWithTags({
      title,
      markdown: md,
      tags: [trTag],
      parentItemID: s.parentItemID || null,
      collectionID: s.collectionID || null,
    });
    return Object.assign({}, res, { cueCount: cues.length, markdown: md, title });
  }

  async function appendCodeToZoteroTranscriptNote(noteItemID, lineIndex, codePath) {
    if (!trCore || !qdaCore || typeof Zotero === "undefined" || !Zotero.Items) {
      return { ok: false, error: "Zotero runtime unavailable." };
    }
    const norm = qdaCore.normalizeCodePath(codePath);
    if (!norm) return { ok: false, error: "Invalid code path." };
    const noteItem = typeof Zotero.Items.getAsync === "function"
      ? await Zotero.Items.getAsync(noteItemID)
      : Zotero.Items.get(noteItemID);
    if (!noteItem || typeof noteItem.getNote !== "function") {
      return { ok: false, error: "Transcript note not found in Zotero." };
    }
    const md = zoteroNoteHtmlToCodedMarkdown(noteItem.getNote(), { isTranscript: true });
    const updatedMd = trCore.appendCodeToTranscriptLine(md, lineIndex, norm);
    const nextHtml = codedMarkdownToZoteroNoteHtml(updatedMd);
    noteItem.setNote(nextHtml);
    noteItem.addTag("#" + norm);
    await noteItem.saveTx();
    registerCodeDefinition(norm, {});
    return { ok: true, markdown: updatedMd };
  }

  async function executeCodeRenameOrMergeInZotero(sourceCode, targetCode, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const cascade = o.cascade !== false;
    if (!qdaCore) return { ok: false, error: "QdaCore unavailable." };
    const normSrc = qdaCore.normalizeCodePath(sourceCode);
    const normDst = qdaCore.normalizeCodePath(targetCode);
    if (!normSrc || !normDst || normSrc.toLowerCase() === normDst.toLowerCase()) {
      return { ok: false, error: "Provide a distinct valid target code path." };
    }

    const items = await collectScopeItems(o);
    let updatedNotes = 0;
    let updatedTags = 0;
    let totalReplacements = 0;

    const processItemTags = async (it) => {
      if (!it || typeof it.getTags !== "function" || typeof it.addTag !== "function") return;
      const tags = readItemTagStrings(it);
      let changed = false;
      for (let i = 0; i < tags.length; i++) {
        const raw = tags[i];
        if (!raw.startsWith("#")) continue;
        const clean = qdaCore.normalizeCodePath(raw);
        if (!clean) continue;
        const low = clean.toLowerCase();
        let next = "";
        if (low === normSrc.toLowerCase()) next = "#" + normDst;
        else if (cascade && low.startsWith(normSrc.toLowerCase() + "/")) next = "#" + normDst + clean.slice(normSrc.length);
        if (next && next !== raw) {
          if (typeof it.removeTag === "function") it.removeTag(raw);
          it.addTag(next);
          changed = true;
          updatedTags++;
        }
      }
      if (changed && typeof it.saveTx === "function") await it.saveTx();
    };

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || it.deleted) continue;
      const isNote = (typeof it.isNote === "function" && it.isNote()) || it.itemType === "note";
      if (isNote && typeof it.getNote === "function") {
        const rw = applyCodeRefactorToZoteroNoteHtml(it.getNote(), normSrc, normDst, { cascade });
        if (rw.changed) {
          it.setNote(rw.html);
          await it.saveTx();
          updatedNotes++;
          totalReplacements += rw.count;
        }
      } else if (typeof it.getNotes === "function" && Zotero.Items) {
        const nIds = it.getNotes() || [];
        for (let n = 0; n < nIds.length; n++) {
          const nObj = Zotero.Items.get(nIds[n]);
          if (nObj && !nObj.deleted && typeof nObj.getNote === "function") {
            const rw = applyCodeRefactorToZoteroNoteHtml(nObj.getNote(), normSrc, normDst, { cascade });
            if (rw.changed) {
              nObj.setNote(rw.html);
              await nObj.saveTx();
              updatedNotes++;
              totalReplacements += rw.count;
            }
          }
        }
      }
      await processItemTags(it);
    }

    // Update code definitions map
    const defs = getCodeDefinitions();
    const nextDefs = {};
    for (const [k, v] of Object.entries(defs)) {
      const low = k.toLowerCase();
      if (low === normSrc.toLowerCase()) nextDefs[normDst] = v;
      else if (cascade && low.startsWith(normSrc.toLowerCase() + "/")) nextDefs[normDst + k.slice(normSrc.length)] = v;
      else nextDefs[k] = v;
    }
    if (!nextDefs[normDst]) {
      nextDefs[normDst] = { color: qdaCore.deterministicColor(normDst), description: "" };
    }
    saveCodeDefinitions(nextDefs);

    const auditEntry = appendAuditTrailEntry({
      action: defs[normDst] ? "merge" : "rename",
      fromCodes: [normSrc],
      toCodes: [normDst],
      affectedSegments: totalReplacements + updatedTags,
      rationale: String(o.rationale || `Refactored #${normSrc} -> #${normDst} across Zotero notes and tags.`),
    });

    return { ok: true, updatedNotes, updatedTags, totalReplacements, auditEntry };
  }

  async function sendTriangulationToEvidenceLoom(payload, parentWin) {
    const p = payload && typeof payload === "object" ? payload : {};
    const scrubbedMd = scrubIrbTextSync(p.markdown || "");
    const blockPayload = {
      id: `tri-${Date.now()}`,
      title: String(p.title || `Triangulated Synthesis — #${p.codePath || "theme"}`),
      codePath: String(p.codePath || "theme"),
      markdown: scrubbedMd,
      citekeys: Array.isArray(p.citekeys) ? p.citekeys : [],
      empiricalCount: Number(p.empiricalCount || 0),
      literatureCount: Number(p.literatureCount || 0),
    };
    if (typeof Zotero !== "undefined" && Zotero.EvidenceLoom && typeof Zotero.EvidenceLoom.ingestTriangulatedBlock === "function") {
      const res = await Zotero.EvidenceLoom.ingestTriangulatedBlock(blockPayload, { openWindow: true, parentWin });
      return Object.assign({ routedTo: "zotero-evidence-loom" }, res);
    }
    // Standalone fallback: save as tagged Zotero note (#evidence-loom-staging)
    const noteRes = await createZoteroNoteWithTags({
      title: blockPayload.title,
      markdown: scrubbedMd,
      tags: ["#qualitative-triangulation", "#evidence-loom-staging"],
    });
    return Object.assign({ routedTo: "zotero-note-fallback" }, noteRes);
  }

  async function stageInShareKit(assets, parentWin) {
    const list = Array.isArray(assets) ? assets : [];
    const scrubbed = list.map((a) => Object.assign({}, a, {
      stageId: a.stageId || "l1_5",
      sourceLabel: a.sourceLabel || "Qualitative Studio",
      content: typeof a.content === "string" ? scrubIrbTextSync(a.content) : a.content,
    }));
    const targetWin = parentWin || (typeof Zotero !== "undefined" && Zotero.getMainWindow && Zotero.getMainWindow());
    const pgz =
      (targetWin && targetWin.AporiaPipelineGuideZotero) ||
      (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
      (typeof Zotero !== "undefined" && Zotero.AporiaPipelineGuideZotero);
    if (pgz && typeof pgz.stageZoteroShareKitAssets === "function") {
      await pgz.stageZoteroShareKitAssets(targetWin, scrubbed, {
        stageId: "l1_5",
        sourceLabel: "Qualitative Studio",
        openShareTab: false,
      });
      return { ok: true, staged: scrubbed.length };
    }
    if (typeof Zotero !== "undefined" && Zotero.TaxonomyTriage && Zotero.TaxonomyTriage.api && typeof Zotero.TaxonomyTriage.api.stageAssetsInShareKit === "function") {
      await Zotero.TaxonomyTriage.api.stageAssetsInShareKit(scrubbed, {
        parentWin: targetWin,
        openShareTab: false,
      });
      return { ok: true, staged: scrubbed.length };
    }
    return { ok: false, error: "Share Kit Cart runtime unavailable." };
  }

  function scrubCodeTreeForExport(nodes) {
    if (!Array.isArray(nodes)) return [];
    return nodes.map((n) => {
      if (!n || typeof n !== "object") return n;
      const copy = Object.assign({}, n);
      if (typeof copy.description === "string") copy.description = scrubIrbTextSync(copy.description);
      if (typeof copy.example === "string") copy.example = scrubIrbTextSync(copy.example);
      if (typeof copy.memo === "string") copy.memo = scrubIrbTextSync(copy.memo);
      if (Array.isArray(copy.children)) copy.children = scrubCodeTreeForExport(copy.children);
      return copy;
    });
  }

  function exportQdpxBytes(opts) {
    if (!qdpxCore || typeof qdpxCore.exportQdpxArchive !== "function") {
      throw new Error("REFI-QDA (.qdpx) exporter unavailable.");
    }
    const o = opts && typeof opts === "object" ? opts : {};
    const idx = o.index && typeof o.index === "object" ? o.index : {};
    // Fail-closed check up front even if segments/memos are empty
    scrubIrbTextSync("probe");
    const scrubbedProjectName = scrubIrbTextSync(String(o.projectName || "Zotero_Qualitative_Study"));
    const scrubbedCodeTree = scrubCodeTreeForExport(Array.isArray(o.codeTree) ? o.codeTree : (idx.codeTree || []));
    const rawSegs = Array.isArray(o.segments) ? o.segments : (Array.isArray(idx.segments) ? idx.segments : []);
    const scrubbedSegs = rawSegs.map((s) => {
      if (!s || typeof s !== "object") return s;
      const next = Object.assign({}, s, {
        text: scrubIrbTextSync(s.text || ""),
      });
      if (typeof s.excerpt === "string") next.excerpt = scrubIrbTextSync(s.excerpt);
      if (typeof s.docTitle === "string") next.docTitle = scrubIrbTextSync(s.docTitle);
      if (typeof s.speaker === "string") next.speaker = scrubIrbTextSync(s.speaker);
      return next;
    });
    const rawMemos = Array.isArray(o.memos) ? o.memos : (Array.isArray(idx.memos) ? idx.memos : []);
    const scrubbedMemos = rawMemos.map((m) => {
      if (!m || typeof m !== "object") return m;
      const next = Object.assign({}, m, {
        body: scrubIrbTextSync(m.body || ""),
      });
      if (typeof m.title === "string") next.title = scrubIrbTextSync(m.title);
      if (typeof m.excerpt === "string") next.excerpt = scrubIrbTextSync(m.excerpt);
      return next;
    });
    return qdpxCore.exportQdpxArchive({
      projectName: scrubbedProjectName,
      origin: String(o.origin || "Aporia Atelier Qualitative Studio (Zotero 7–11)"),
      codeTree: scrubbedCodeTree,
      segments: scrubbedSegs,
      memos: scrubbedMemos,
    });
  }

  function synthesizeLiveCodebookIndex() {
    const defs = getCodeDefinitions();
    const cachedSegs =
      _lastHarvestedIndex && Array.isArray(_lastHarvestedIndex.segments)
        ? _lastHarvestedIndex.segments
        : [];
    const syntheticSegs = cachedSegs.slice();
    if (!syntheticSegs.length && Object.keys(defs).length === 0) {
      const rep = _cachedChronicleReport || getChronicleLevelReport();
      const slotDist = (rep && rep.slotDistribution && typeof rep.slotDistribution === "object")
        ? rep.slotDistribution
        : {};
      for (const [slotKey, cnt] of Object.entries(slotDist)) {
        if (Number(cnt) > 0 && slotKey && !isReservedSuiteSystemTag(slotKey)) {
          syntheticSegs.push({
            id: `synth-${slotKey}`,
            docPath: "zotero://library",
            docTitle: "Cached Corpus Code",
            lineNumber: 1,
            text: "",
            codes: [qdaCore ? qdaCore.normalizeCodePath(slotKey) : slotKey],
          });
        }
      }
    }
    const codeTree = qdaCore ? qdaCore.buildCodebookTree(syntheticSegs, defs) : [];
    const flatCodes = qdaCore ? qdaCore.flattenCodebookTree(codeTree) : [];
    return { codeTree, flatCodes, segments: syntheticSegs, codeDefs: defs };
  }

  function getQualitativeCodebookPayload(index) {
    const idx =
      index && typeof index === "object" && Array.isArray(index.codeTree)
        ? index
        : synthesizeLiveCodebookIndex();
    scrubIrbTextSync("probe");
    if (!qdpxCore) return { fileName: "", xml: "", qdcXml: "", codeCount: 0 };
    const scrubbedTree = scrubCodeTreeForExport(idx.codeTree || []);
    const flatList = Array.isArray(idx.flatCodes)
      ? idx.flatCodes
      : qdaCore && typeof qdaCore.flattenCodebookTree === "function"
      ? qdaCore.flattenCodebookTree(scrubbedTree)
      : [];
    const xml = scrubIrbTextSync(qdpxCore.exportQdcCodebookXml(scrubbedTree, { origin: "Aporia Atelier Qualitative Studio (Zotero)" }));
    return {
      fileName: `Qualitative_Codebook_${new Date().toISOString().slice(0, 10)}.qdc`,
      xml,
      qdcXml: xml,
      codeCount: flatList.length,
    };
  }

  function getChronicleLevelReport() {
    if (_cachedChronicleReport) return _cachedChronicleReport;
    try {
      const raw = String(getPref("chronicleReportJson", "") || "");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          _cachedChronicleReport = parsed;
          return parsed;
        }
      }
    } catch (_) {}
    const defs = getCodeDefinitions();
    const defCount = defs && typeof defs === "object" ? Object.keys(defs).length : 0;
    const irbRules = (_irbMemoryStore && Array.isArray(_irbMemoryStore.entries)) ? _irbMemoryStore.entries.length : 0;
    const hasActivity = defCount > 0;
    return {
      level: "L1.5",
      pluginId: PLUGIN_ID,
      pluginName: "Qualitative Studio (Zotero)",
      hasRun: hasActivity,
      hasActivity,
      headline: hasActivity
        ? `${defCount} registered codebook entry/entries${_irbMemoryStore.enabled ? " · IRB Shield Armed" : ""}`
        : "Open Qualitative Studio in Zotero to harvest codes & memos",
      summary: hasActivity
        ? `${defCount} registered codebook entry/entries${_irbMemoryStore.enabled ? " · IRB Shield Armed" : ""}`
        : "Open Qualitative Studio in Zotero to harvest codes & memos",
      metrics: {
        codebookEntries: defCount,
        codedSegments: 0,
        analyticalMemos: 0,
        irbShieldRules: irbRules,
      },
      slotDistribution: {},
    };
  }

  // ── 6. Window, Preferences, Menus & ResearcherSuiteRegistry ──────────────

  function getSuiteCompanions() {
    const z = typeof Zotero !== "undefined" ? Zotero : {};
    return [
      { layer: "L0", name: "Library Sentinel", active: Boolean(z.LibrarySentinel) },
      { layer: "L1", name: "Taxonomy Note-Taker", active: Boolean(z.TaxonomyNotetaker) },
      { layer: "L1.5", name: "Qualitative Studio", active: true },
      { layer: "L2", name: "Taxonomy Triage", active: Boolean(z.TaxonomyTriage) },
      { layer: "L3", name: "Taxonomy Constellation", active: Boolean(z.TaxonomyConstellation) },
      { layer: "L3.5", name: "Evidence Loom", active: Boolean(z.EvidenceLoom) },
      { layer: "L4", name: "Citation Provenance", active: Boolean(z.CitationProvenance) },
      { layer: "L5", name: "Atelier Organon", active: Boolean(z.AtelierOrganon) },
    ];
  }

  function openWindow(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    if (_studioWin && !isDeadWin(_studioWin)) {
      try {
        _studioWin.focus();
        if (_studioWin.QualitativeStudioUI && typeof _studioWin.QualitativeStudioUI.applyLaunchRequest === "function") {
          _studioWin.QualitativeStudioUI.applyLaunchRequest(o);
        }
        return _studioWin;
      } catch (_) {
        _studioWin = null;
      }
    }
    if (typeof Services !== "undefined" && Services.wm && typeof Services.wm.getMostRecentWindow === "function") {
      const existing = Services.wm.getMostRecentWindow("zqs-studio-window");
      if (existing && !isDeadWin(existing)) {
        _studioWin = existing;
        try {
          existing.focus();
          if (existing.QualitativeStudioUI && typeof existing.QualitativeStudioUI.applyLaunchRequest === "function") {
            existing.QualitativeStudioUI.applyLaunchRequest(o);
          }
          return existing;
        } catch (_) {
          _studioWin = null;
        }
      }
    }
    const hostWin = o.parentWin || (typeof Zotero !== "undefined" && Zotero.getMainWindow && Zotero.getMainWindow()) || null;
    if (!hostWin || typeof hostWin.openDialog !== "function") return null;
    _studioWin = hostWin.openDialog(
      "chrome://qualitative-studio/content/qualitative-window.xhtml",
      "zqs-studio-window",
      "chrome,dialog=no,resizable=yes,centerscreen,width=1180,height=780",
      o
    );
    return _studioWin;
  }

  function openCommandCenterOrStudio(win) {
    if (typeof Zotero !== "undefined" && Zotero.TaxonomyTriage && Zotero.TaxonomyTriage.api && typeof Zotero.TaxonomyTriage.api.openCommandCenterWindow === "function") {
      Zotero.TaxonomyTriage.api.openCommandCenterWindow({ parentWin: win || Zotero.getMainWindow?.(), tab: "cockpit" });
      return;
    }
    openWindow({ parentWin: win });
  }

  function openPreferencesPane() {
    try {
      if (typeof Zotero !== "undefined" && Zotero.Utilities && Zotero.Utilities.Internal && typeof Zotero.Utilities.Internal.openPreferences === "function") {
        Zotero.Utilities.Internal.openPreferences(_prefPaneID || (addonID || "zotero-qualitative-studio@asstrole"));
      }
    } catch (_) {}
  }

  function resolveZoteroItemByKeyOrId(keyOrId) {
    if (!keyOrId || typeof Zotero === "undefined" || !Zotero.Items) return null;
    if (typeof keyOrId === "number" && Number.isFinite(keyOrId)) {
      try {
        const direct = Zotero.Items.get(keyOrId);
        if (direct && !direct.deleted) return direct;
      } catch (_) {}
    }
    const raw = String(keyOrId || "").trim();
    if (/^\d+$/.test(raw)) {
      try {
        const byNum = Zotero.Items.get(Number(raw));
        if (byNum && !byNum.deleted) return byNum;
      } catch (_) {}
    }
    const km = /^([A-Z0-9]{8})$/i.exec(raw) || /items\/([A-Z0-9]{8})/i.exec(raw);
    if (!km || typeof Zotero.Items.getIDFromLibraryAndKey !== "function") return null;
    const key = km[1].toUpperCase();
    const zp = Zotero.getActiveZoteroPane && Zotero.getActiveZoteroPane();
    const candidateLibs = [];
    let activeLib = (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1;
    try {
      if (zp && typeof zp.getSelectedLibraryIDs === "function") {
        const ids = zp.getSelectedLibraryIDs();
        if (Array.isArray(ids) && ids[0]) activeLib = ids[0];
      } else if (zp && typeof zp.getSelectedLibraryID === "function") {
        const singleId = zp.getSelectedLibraryID();
        if (singleId) activeLib = singleId;
      }
    } catch (_) {}
    candidateLibs.push(activeLib);
    if (Zotero.Libraries && Zotero.Libraries.userLibraryID && !candidateLibs.includes(Zotero.Libraries.userLibraryID)) {
      candidateLibs.push(Zotero.Libraries.userLibraryID);
    }
    if (Zotero.Libraries && typeof Zotero.Libraries.getAll === "function") {
      try {
        for (const lib of Zotero.Libraries.getAll() || []) {
          const lid = lib && (lib.libraryID || lib.id);
          if (lid && !candidateLibs.includes(lid)) candidateLibs.push(lid);
        }
      } catch (_) {}
    }
    for (let i = 0; i < candidateLibs.length; i++) {
      try {
        const id = Zotero.Items.getIDFromLibraryAndKey(candidateLibs[i], key);
        if (id) {
          const item = Zotero.Items.get(id);
          if (item && !item.deleted) return item;
        }
      } catch (_) {}
    }
    return null;
  }

  function highlightExcerptInNoteEditor(editorInstance, excerptText) {
    const rawInput = String(excerptText || "");
    const lines = rawInput
      .split(/\r?\n+/)
      .map((ln) => ln.replace(/^#+\s+|^[-*>]\s+/, "").replace(/\s+/g, " ").trim())
      .filter((ln) => ln.length >= 6);
    const raw = rawInput.replace(/\s+/g, " ").trim();
    if (!editorInstance || raw.length < 6) return;
    const primaryLine = lines.find((ln, idx) => idx > 0 && ln.length >= 12) || lines.find((ln) => ln.length >= 10) || lines[0] || "";
    const candidateSet = new Set();
    const pushCand = (s) => {
      const clean = String(s || "").trim();
      if (clean.length >= 6) candidateSet.add(clean);
    };
    if (primaryLine) {
      pushCand(primaryLine.slice(0, 64));
      pushCand(primaryLine.split(/[.!?;—–]/)[0].trim().slice(0, 48));
    }
    pushCand(raw.slice(0, 64));
    pushCand(raw.slice(0, 36));
    pushCand(raw.split(/[.!?;—–]/)[0].trim().slice(0, 48));
    const candidates = Array.from(candidateSet);
    if (!candidates.length) return;
    const attempt = () => {
      try {
        const iw = editorInstance._iframeWindow;
        if (!iw || typeof iw.find !== "function" || !iw.document || !iw.document.body) return false;
        const sel = iw.getSelection && iw.getSelection();
        if (sel && sel.removeAllRanges) sel.removeAllRanges();
        for (let i = 0; i < candidates.length; i++) {
          if (iw.find(candidates[i], false, false, true, false, false, false)) {
            const s2 = iw.getSelection && iw.getSelection();
            const anchorEl = s2 && s2.anchorNode && (s2.anchorNode.nodeType === 1 ? s2.anchorNode : s2.anchorNode.parentElement);
            if (anchorEl && typeof anchorEl.scrollIntoView === "function") {
              anchorEl.scrollIntoView({ block: "center", behavior: "auto" });
            }
            return true;
          }
        }
      } catch (_) {}
      return false;
    };
    const p = editorInstance._initPromise ? Promise.resolve(editorInstance._initPromise) : Promise.resolve();
    p.then(() => {
      if (!attempt()) {
        const hostWin = editorInstance._window || (typeof Zotero !== "undefined" && Zotero.getMainWindow && Zotero.getMainWindow());
        if (hostWin && typeof hostWin.setTimeout === "function") {
          const retryDelays = [120, 320, 650];
          const runRetry = (idx) => {
            if (idx >= retryDelays.length) return;
            hostWin.setTimeout(() => {
              if (!attempt()) runRetry(idx + 1);
            }, retryDelays[idx]);
          };
          runRetry(0);
        }
      }
    }).catch(() => {});
  }

  function resolveBestNoteForTarget(target, excerptText) {
    if (!target || typeof Zotero === "undefined") return null;
    if (typeof target === "object" && typeof target.isNote === "function" && target.isNote()) {
      return target;
    }
    const candidates = [];
    if (typeof target === "object") {
      if (target.noteItemID) candidates.push(target.noteItemID);
      if (target.noteKey) candidates.push(target.noteKey);
      const codeRef = extractReferencedNoteKey([target.docPath, ...(Array.isArray(target.codes) ? target.codes : [])]);
      if (codeRef) candidates.push(codeRef);
      if (target.itemID) candidates.push(target.itemID);
      if (target.itemKey) candidates.push(target.itemKey);
      if (target.parentItemKey) candidates.push(target.parentItemKey);
      if (target.docPath) candidates.push(target.docPath);
    } else {
      const ref = extractReferencedNoteKey(target);
      if (ref) candidates.push(ref);
      candidates.push(target);
    }

    const needle = String(excerptText || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 48);
    for (let i = 0; i < candidates.length; i++) {
      const item = resolveZoteroItemByKeyOrId(candidates[i]);
      if (!item) continue;
      if (typeof item.isNote === "function" && item.isNote()) return item;
      const parentItem = (typeof item.isAttachment === "function" && item.isAttachment() && item.parentID)
        ? resolveZoteroItemByKeyOrId(item.parentID)
        : item;
      if (parentItem && typeof parentItem.getNotes === "function") {
        const noteIds = parentItem.getNotes() || [];
        let firstNote = null;
        for (let n = 0; n < noteIds.length; n++) {
          const nObj = resolveZoteroItemByKeyOrId(noteIds[n]);
          if (!nObj || (typeof nObj.isNote === "function" && !nObj.isNote())) continue;
          if (!firstNote) firstNote = nObj;
          if (needle && typeof nObj.getNote === "function") {
            const plain = stripHtmlTags(nObj.getNote()).replace(/\s+/g, " ").toLowerCase();
            if (plain.includes(needle)) return nObj;
          }
        }
        if (firstNote) return firstNote;
      }
    }
    return null;
  }

  async function openZoteroNote(target, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    if (typeof Zotero === "undefined") return false;
    const openInWindow = Boolean(o.openInWindow);
    const excerptText = String(o.excerptText || (typeof target === "object" && (target.text || target.body || target.excerpt)) || "");
    const noteItem = resolveBestNoteForTarget(target, excerptText);
    const mainWin = Zotero.getMainWindow && Zotero.getMainWindow();
    const zp = Zotero.getActiveZoteroPane && Zotero.getActiveZoteroPane();

    if (!noteItem) {
      // Fallback: if item truly has zero notes, select the bibliographic item in the library
      const fallbackItem = typeof target === "object"
        ? resolveZoteroItemByKeyOrId(target.itemID || target.itemKey || target.parentItemKey || target.docPath)
        : resolveZoteroItemByKeyOrId(target);
      if (fallbackItem && zp && typeof zp.selectItem === "function") {
        await zp.selectItem(fallbackItem.id);
        if (mainWin && typeof mainWin.focus === "function") mainWin.focus();
        return true;
      }
      return false;
    }

    try {
      if (openInWindow) {
        if (Zotero.Notes && Array.isArray(Zotero.Notes._editorInstances)) {
          const existingSecondary = Zotero.Notes._editorInstances.find(
            (r) => r && r.itemID === noteItem.id && r._window && r._window !== mainWin && !r._window.closed
          );
          if (existingSecondary) {
            if (existingSecondary._window.Zotero_Tabs && existingSecondary.tabID) {
              existingSecondary._window.Zotero_Tabs.select(existingSecondary.tabID, true);
            }
            existingSecondary._window.focus();
            highlightExcerptInNoteEditor(existingSecondary, excerptText);
            return true;
          }
        }
        if (zp && typeof zp.findNoteWindow === "function") {
          const legacyWin = zp.findNoteWindow(noteItem.id);
          if (legacyWin && !legacyWin.closed) {
            legacyWin.focus();
            return true;
          }
        }
        if (typeof Zotero.openMainWindow === "function") {
          const noteTitle = typeof noteItem.getNoteTitle === "function" ? noteItem.getNoteTitle() : "";
          const newWin = Zotero.openMainWindow({
            noteTabState: { itemID: noteItem.id, title: noteTitle },
          });
          if (newWin) {
            Promise.resolve()
              .then(async () => {
                if (newWin.document && newWin.document.readyState !== "complete") {
                  await new Promise((res) => newWin.addEventListener("load", res, { once: true }));
                }
                if (newWin.ZoteroPane && newWin.ZoteroPane.loadedPromise) {
                  await newWin.ZoteroPane.loadedPromise;
                }
                if (newWin.Zotero_Tabs && newWin.Zotero_Tabs.getLoadPromise && newWin.Zotero_Tabs.selectedID) {
                  await newWin.Zotero_Tabs.getLoadPromise(newWin.Zotero_Tabs.selectedID);
                }
                const ed = Zotero.Notes && Array.isArray(Zotero.Notes._editorInstances)
                  ? Zotero.Notes._editorInstances.find((r) => r && r.itemID === noteItem.id && r._window === newWin)
                  : null;
                if (ed) highlightExcerptInNoteEditor(ed, excerptText);
                if (typeof newWin.focus === "function") newWin.focus();
              })
              .catch(() => {});
            return true;
          }
        }
        if (Zotero.Notes && typeof Zotero.Notes.open === "function") {
          const ed = await Zotero.Notes.open(noteItem.id, undefined, { openInWindow: true });
          highlightExcerptInNoteEditor(ed, excerptText);
          return true;
        }
        if (zp && typeof zp.openNoteWindow === "function") {
          zp.openNoteWindow(noteItem.id);
          return true;
        }
      }

      if (Zotero.Notes && typeof Zotero.Notes.open === "function") {
        const ed = await Zotero.Notes.open(noteItem.id, undefined, {
          openInWindow: false,
          window: mainWin || undefined,
        });
        if (mainWin && typeof mainWin.focus === "function") mainWin.focus();
        highlightExcerptInNoteEditor(ed, excerptText);
        return true;
      }
      if (zp && typeof zp.openNote === "function") {
        await zp.openNote(noteItem.id, { openInWindow: false });
        if (mainWin && typeof mainWin.focus === "function") mainWin.focus();
        return true;
      }
    } catch (_) {}
    return false;
  }

  function openZoteroUri(uri, opts) {
    const s = String(uri || "").trim();
    const o = opts && typeof opts === "object" ? opts : {};
    const openInWindow = Boolean(o.openInWindow);
    if (!s || typeof Zotero === "undefined") return false;
    try {
      if (s.startsWith("zotero://note/")) {
        void openZoteroNote(s, o);
        return true;
      }
      if (s.startsWith("zotero://select/") || s.startsWith("zotero://literature/")) {
        const item = resolveZoteroItemByKeyOrId(s);
        if (item) {
          if ((typeof item.isNote === "function" && item.isNote()) || o.preferNote) {
            void openZoteroNote(item, o);
            return true;
          }
          const zp = Zotero.getActiveZoteroPane && Zotero.getActiveZoteroPane();
          if (zp && typeof zp.selectItem === "function") {
            zp.selectItem(item.id);
            const mainWin = Zotero.getMainWindow && Zotero.getMainWindow();
            if (mainWin && typeof mainWin.focus === "function") mainWin.focus();
            return true;
          }
        }
      }
      if (s.startsWith("zotero://open-pdf/") && Zotero.Reader && typeof Zotero.Reader.open === "function") {
        const attItem = resolveZoteroItemByKeyOrId(s);
        const pm = /[?&]page=([^&]+)/i.exec(s);
        const am = /[?&]annotation=([^&]+)/i.exec(s);
        if (attItem && attItem.id) {
          const location = {};
          if (pm) location.pageIndex = Math.max(0, (parseInt(decodeURIComponent(pm[1]), 10) || 1) - 1);
          if (am) location.annotationID = decodeURIComponent(am[1]);
          const hasLoc = Object.keys(location).length > 0;
          const mainWin = Zotero.getMainWindow && Zotero.getMainWindow();
          if (openInWindow && typeof Zotero.Reader._openInNewWindow === "function") {
            void Zotero.Reader._openInNewWindow(attItem, {
              location: hasLoc ? location : undefined,
            });
            return true;
          }
          void Zotero.Reader.open(
            attItem.id,
            hasLoc ? location : undefined,
            {
              openInWindow,
              window: !openInWindow && mainWin ? mainWin : undefined,
              annotationKey: am ? decodeURIComponent(am[1]) : undefined,
            }
          );
          if (!openInWindow && mainWin && typeof mainWin.focus === "function") mainWin.focus();
          return true;
        }
      }
      if (typeof Zotero.launchURL === "function") {
        Zotero.launchURL(s);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function isMenuConsolidated() {
    return Boolean(
      getPref("consolidateMenus", true) &&
      typeof Zotero !== "undefined" &&
      Zotero.TaxonomyTriage
    );
  }

  function unregisterMenusViaManager() {
    if (typeof Zotero !== "undefined" && Zotero.MenuManager && typeof Zotero.MenuManager.unregisterMenu === "function") {
      while (_registeredMenuIds.length) {
        const id = _registeredMenuIds.pop();
        try { Zotero.MenuManager.unregisterMenu(id); } catch (_) {}
      }
    }
    _usingMenuManager = false;
  }

  function registerMenusViaManager() {
    if (typeof Zotero === "undefined" || !Zotero.MenuManager || typeof Zotero.MenuManager.registerMenu !== "function") {
      return false;
    }
    unregisterMenusViaManager();
    const pid = typeof addonID !== "undefined" ? addonID : "zotero-qualitative-studio@asstrole";
    const iconUrl = (typeof rootURI === "string" ? rootURI : "chrome://qualitative-studio/") + "content/icons/icon.svg";
    try {
      const m1 = Zotero.MenuManager.registerMenu({
        menuID: "zqs-tools-menu",
        pluginID: pid,
        target: "main/menubar/tools",
        menus: [
          {
            menuType: "menuitem",
            l10nID: "qualitative-studio-tools-open",
            icon: iconUrl,
            onCommand: () => openWindow({ parentWin: Zotero.getMainWindow?.() }),
          },
          {
            menuType: "menuitem",
            l10nID: "qualitative-studio-tools-demo",
            icon: iconUrl,
            onCommand: () => openWindow({ parentWin: Zotero.getMainWindow?.(), initialTab: "media", loadDemo: true }),
          },
          {
            menuType: "menuitem",
            l10nID: "qualitative-studio-tools-settings",
            onCommand: () => openPreferencesPane(),
          },
        ],
      });
      if (m1) _registeredMenuIds.push(m1);

      if (!isMenuConsolidated()) {
        const m2 = Zotero.MenuManager.registerMenu({
          menuID: "zqs-item-menu",
          pluginID: pid,
          target: "main/library/item",
          menus: [
            {
              menuType: "menuitem",
              l10nID: "qualitative-studio-item-open",
              icon: iconUrl,
              onCommand: () => openWindow({ parentWin: Zotero.getMainWindow?.(), scopeMode: "selection" }),
            },
          ],
        });
        if (m2) _registeredMenuIds.push(m2);

        const m3 = Zotero.MenuManager.registerMenu({
          menuID: "zqs-collection-menu",
          pluginID: pid,
          target: "main/library/collection",
          menus: [
            {
              menuType: "menuitem",
              l10nID: "qualitative-studio-collection-open",
              icon: iconUrl,
              onCommand: () => openWindow({ parentWin: Zotero.getMainWindow?.(), scopeMode: "collection" }),
            },
          ],
        });
        if (m3) _registeredMenuIds.push(m3);
      }

      _usingMenuManager = _registeredMenuIds.length > 0;
      return _usingMenuManager;
    } catch (_) {
      unregisterMenusViaManager();
      return false;
    }
  }

  function addXulMenu(doc, popupId, menuId, label, onCommand) {
    const popup = doc && typeof doc.getElementById === "function" ? doc.getElementById(popupId) : null;
    if (!popup || typeof doc.createXULElement !== "function") return;
    const mi = doc.createXULElement("menuitem");
    mi.setAttribute("id", menuId);
    mi.setAttribute("class", MENU_CLASS);
    mi.setAttribute("label", label);
    mi.addEventListener("command", onCommand);
    popup.appendChild(mi);
    _registeredMenus.push({ doc, el: mi });
  }

  function registerMenusOnWindow(win) {
    const doc = win && win.document;
    if (!doc) return;
    addXulMenu(doc, "menu_ToolsPopup", "zqs-xul-tools-open", "Qualitative Studio: Open CAQDAS Studio…", () => openWindow({ parentWin: win }));
    if (!isMenuConsolidated()) {
      addXulMenu(doc, "zotero-itemmenu", "zqs-xul-item-open", "Qualitative Studio: Code & Triangulate Selected Item(s)…", () =>
        openWindow({ parentWin: win, scopeMode: "selection" })
      );
      addXulMenu(doc, "zotero-collectionmenu", "zqs-xul-col-open", "Qualitative Studio: Open CAQDAS Studio on Collection…", () =>
        openWindow({ parentWin: win, scopeMode: "collection" })
      );
    }
  }

  async function registerPrefPane() {
    if (typeof Zotero === "undefined" || !Zotero.PreferencePanes || typeof Zotero.PreferencePanes.register !== "function") return;
    try {
      const base = typeof rootURI === "string" ? rootURI : "chrome://qualitative-studio/";
      _prefPaneID = await Zotero.PreferencePanes.register({
        pluginID: typeof addonID !== "undefined" ? addonID : "zotero-qualitative-studio@asstrole",
        src: base + "content/preferences.xhtml",
        scripts: [
          base + "content/pipeline-guide-core.js",
          base + "content/pipeline-guide-zotero.js",
          base + "content/preferences.js",
        ],
        stylesheets: [
          base + "content/preferences.css",
          base + "content/pipeline-guide-zotero.css",
        ],
        label: "Qualitative Studio",
        image: base + "content/icons/icon.svg",
      });
    } catch (e) {
      try { Zotero.logError(e); } catch (_) {}
    }
  }

  function ensureResearcherSuiteRegistry(host) {
    if (!host) return null;
    if (!host.ResearcherSuiteRegistry) {
      const plugins = new Map();
      const subs = new Set();
      host.ResearcherSuiteRegistry = {
        registerPlugin(spec) {
          if (!spec || !spec.id) return;
          plugins.set(spec.id, spec);
          subs.forEach((fn) => { try { fn("register", spec); } catch (_) {} });
        },
        unregisterPlugin(id) {
          plugins.delete(id);
          subs.forEach((fn) => { try { fn("unregister", { id }); } catch (_) {} });
        },
        getPlugin(id) { return plugins.get(id) || null; },
        listPlugins() { return [...plugins.values()]; },
        subscribe(fn) {
          if (typeof fn !== "function") return () => {};
          subs.add(fn);
          return () => subs.delete(fn);
        },
      };
    }
    return host.ResearcherSuiteRegistry;
  }

  function syncConsolidatedMenus() {
    const next = isMenuConsolidated();
    if (next === _menusConsolidated && (_usingMenuManager || _registeredMenus.length > 0)) return;
    _menusConsolidated = next;
    unregisterMenusViaManager();
    for (let i = 0; i < _registeredMenus.length; i++) {
      try { _registeredMenus[i].el.remove(); } catch (_) {}
    }
    _registeredMenus.length = 0;
    if (!registerMenusViaManager()) {
      for (const w of (typeof Zotero !== "undefined" && Zotero.getMainWindows?.()) || []) {
        registerMenusOnWindow(w);
      }
    }
  }

  function registerWithSuiteRegistry() {
    if (typeof Zotero === "undefined") return;
    const reg = ensureResearcherSuiteRegistry(Zotero);
    if (reg && typeof reg.registerPlugin === "function") {
      reg.registerPlugin({
        id: PLUGIN_ID,
        name: "Qualitative Studio",
        layer: 1.5,
        version: typeof addonVersion !== "undefined" ? addonVersion : DEFAULT_VERSION,
        getHealth: () => ({
          id: PLUGIN_ID,
          active: true,
          version: typeof addonVersion !== "undefined" ? addonVersion : DEFAULT_VERSION,
          irbArmed: Boolean(_irbMemoryStore.enabled),
          irbRules: (_irbMemoryStore.entries || []).length,
        }),
        openWindow,
        scrubIrbText: scrubIrbTextSync,
        getQualitativeCodebookPayload,
        getChronicleLevelReport,
        getActions: () => [
          {
            id: "open-qualitative-studio",
            label: "Open Qualitative Studio (CAQDAS)…",
            run: (win) => openWindow({ parentWin: win || Zotero.getMainWindow?.() }),
          },
          {
            id: "open-qualitative-triangulation",
            label: "Open Empirical × Literature Triangulation…",
            run: (win) => openWindow({ parentWin: win || Zotero.getMainWindow?.(), initialTab: "triangulation" }),
          },
        ],
      });
    }
    if (reg && typeof reg.subscribe === "function" && !_unsubSuiteRegistry) {
      _unsubSuiteRegistry = reg.subscribe((_ev, detail) => {
        if (!detail || detail.id !== PLUGIN_ID) syncConsolidatedMenus();
      });
    }
  }

  const publicApi = {
    PLUGIN_ID,
    DEFAULT_VERSION,
    version: typeof addonVersion !== "undefined" ? addonVersion : DEFAULT_VERSION,
    qdaCore,
    trCore,
    qdpxCore,
    irbCore,
    decodeHtmlEntities,
    escapeHtml,
    stripHtmlTags,
    zoteroNoteHtmlToCodedMarkdown,
    codedMarkdownToZoteroNoteHtml,
    applyCodeRefactorToZoteroNoteHtml,
    extractCitekeyFromItem,
    buildQualitativeIndexFromItems,
    harvestLibraryIndex,
    getPref,
    setPref,
    getCodeDefinitions,
    saveCodeDefinitions,
    registerCodeDefinition,
    getAuditTrailEntries,
    appendAuditTrailEntry,
    loadIrbStore,
    saveIrbStore,
    scrubIrbTextSync,
    scrubCodeTreeForExport,
    exportQdpxBytes,
    isReservedSuiteSystemTag,
    getIrbStoreError: () => _irbStoreCorruptError,
    getIrbStoreState: () => ({ store: _irbMemoryStore, corruptError: _irbStoreCorruptError }),
    createZoteroNoteWithTags,
    createAnalyticalMemoNote,
    importTranscriptAsZoteroNote,
    appendCodeToZoteroTranscriptNote,
    executeCodeRenameOrMergeInZotero,
    sendTriangulationToEvidenceLoom,
    stageInShareKit,
    getQualitativeCodebookPayload,
    getChronicleLevelReport,
    getSuiteCompanions,
    openWindow,
    openCommandCenterOrStudio,
    openPreferencesPane,
    extractReferencedNoteKey,
    openZoteroNote,
    openZoteroUri,
    hooks: {
      async onStartup() {
        try {
          await loadIrbStore();
        } catch (e) {
          try { Zotero.logError(e); } catch (_) {}
        }
        await registerPrefPane();
        for (const win of Zotero.getMainWindows()) {
          win?.MozXULElement?.insertFTLIfNeeded?.("qualitative-studio.ftl");
        }
        _menusConsolidated = isMenuConsolidated();
        if (!registerMenusViaManager()) {
          for (const win of Zotero.getMainWindows()) {
            registerMenusOnWindow(win);
          }
        }
        registerWithSuiteRegistry();
        try {
          const pgz = (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || Zotero.AporiaPipelineGuideZotero;
          pgz?.registerAporiaLocalBridgeOwner?.(Zotero, {
            ownerId: typeof addonID !== "undefined" ? addonID : "zotero-qualitative-studio@asstrole",
            addonVersion: typeof addonVersion !== "undefined" ? addonVersion : DEFAULT_VERSION,
          });
        } catch (_) {}
      },
      async onMainWindowLoad(win) {
        win?.MozXULElement?.insertFTLIfNeeded?.("qualitative-studio.ftl");
        if (!_usingMenuManager) registerMenusOnWindow(win);
        try {
          const pgz =
            win?.AporiaPipelineGuideZotero ||
            (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null) ||
            Zotero?.AporiaPipelineGuideZotero;
          if (pgz && typeof pgz.bindF4DoctorShortcut === "function" && win?.document) {
            pgz.bindF4DoctorShortcut(win, win.document, {
              cssUri: "chrome://qualitative-studio/content/pipeline-guide-zotero.css",
              stageId: "l15",
              sourcePluginId: "zotero-qualitative-studio@asstrole",
              sourcePluginName: "Qualitative Studio (Zotero)",
            });
          }
          if (pgz && typeof pgz.ensureZoteroSuiteStatusBar === "function" && win?.document) {
            pgz.ensureZoteroSuiteStatusBar(win, win.document);
          }
        } catch (_) {}
      },
      async onMainWindowUnload(win) {
        try {
          const pg = win?.AporiaPipelineGuideZotero || (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null);
          pg?.teardownZoteroWindowOverlays?.(win);
        } catch (_) {}
        for (let i = _registeredMenus.length - 1; i >= 0; i--) {
          if (_registeredMenus[i].doc === win.document) {
            try { _registeredMenus[i].el.remove(); } catch (_) {}
            _registeredMenus.splice(i, 1);
          }
        }
      },
      async onShutdown() {
        _menusConsolidated = false;
        if (typeof _unsubSuiteRegistry === "function") {
          try { _unsubSuiteRegistry(); } catch (_) {}
          _unsubSuiteRegistry = null;
        }
        unregisterMenusViaManager();
        for (let i = 0; i < _registeredMenus.length; i++) {
          try { _registeredMenus[i].el.remove(); } catch (_) {}
        }
        _registeredMenus.length = 0;
        if (_studioWin && !isDeadWin(_studioWin)) {
          try { _studioWin.close(); } catch (_) {}
          _studioWin = null;
        }
        for (const win of Zotero.getMainWindows?.() || []) {
          try {
            const pg = win?.AporiaPipelineGuideZotero || (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null);
            pg?.teardownZoteroWindowOverlays?.(win);
          } catch (_) {}
        }
        if (_prefPaneID && Zotero.PreferencePanes && typeof Zotero.PreferencePanes.unregister === "function") {
          try { Zotero.PreferencePanes.unregister(_prefPaneID); } catch (_) {}
          _prefPaneID = null;
        }
        try {
          const pgz = (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || Zotero.AporiaPipelineGuideZotero;
          pgz?.unregisterAporiaLocalBridgeOwner?.(Zotero, typeof addonID !== "undefined" ? addonID : "zotero-qualitative-studio@asstrole");
        } catch (_) {}
        if (Zotero.ResearcherSuiteRegistry && typeof Zotero.ResearcherSuiteRegistry.unregisterPlugin === "function") {
          try { Zotero.ResearcherSuiteRegistry.unregisterPlugin(PLUGIN_ID); } catch (_) {}
        }
      },
    },
  };

  publicApi.api = publicApi;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = publicApi;
  }
  if (typeof Zotero !== "undefined" && Zotero) {
    Zotero.QualitativeStudio = publicApi;
  } else if (root) {
    root.ZoteroQualitativeStudio = publicApi;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
