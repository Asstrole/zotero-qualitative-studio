"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createZoteroStudioDom() {
  const idMap = new Map();
  const scrolled = [];

  function matchesSingleSelector(el, sel) {
    if (!el || el.nodeType !== 1 || !sel) return false;
    const s = sel.trim();
    if (!s) return false;
    if (s.startsWith("#")) return el.getAttribute("id") === s.slice(1);
    if (s.startsWith(".")) {
      const parts = s.slice(1).split(".");
      return parts.every((c) => el.classList.contains(c));
    }
    return el.tagName === s.toUpperCase();
  }

  function makeNode(tag, ownerDoc) {
    const classSet = new Set();
    const attrs = {};
    const listeners = {};
    const styleVars = {};
    const node = {
      nodeType: 1,
      nodeName: String(tag || "div").toUpperCase(),
      tagName: String(tag || "div").toUpperCase(),
      ownerDocument: ownerDoc,
      isConnected: true,
      children: [],
      childNodes: [],
      parentNode: null,
      parentElement: null,
      disabled: false,
      type: "",
      title: "",
      value: "",
      _ownText: "",
      get firstChild() {
        return this.childNodes[0] || null;
      },
      get id() {
        return attrs.id || "";
      },
      set id(v) {
        if (v) {
          attrs.id = String(v);
          idMap.set(String(v), this);
        } else {
          delete attrs.id;
        }
      },
      get className() {
        return [...classSet].join(" ");
      },
      set className(val) {
        classSet.clear();
        String(val || "")
          .split(/\s+/)
          .filter(Boolean)
          .forEach((c) => classSet.add(c));
      },
      get textContent() {
        if (this.childNodes.length === 0) return this._ownText;
        return (
          this._ownText +
          this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join("")
        );
      },
      set textContent(v) {
        this.children = [];
        this.childNodes = [];
        this._ownText = v == null ? "" : String(v);
      },
      style: {
        _vars: styleVars,
        setProperty(k, v) {
          styleVars[k] = String(v);
        },
        getPropertyValue(k) {
          return styleVars[k] || "";
        },
        removeProperty(k) {
          delete styleVars[k];
        },
      },
      classList: {
        add(...cs) {
          cs.forEach((c) => c && classSet.add(String(c)));
        },
        remove(...cs) {
          cs.forEach((c) => classSet.delete(String(c)));
        },
        contains(c) {
          return classSet.has(String(c));
        },
        toggle(c, force) {
          const next = force === undefined ? !classSet.has(String(c)) : Boolean(force);
          if (next) classSet.add(String(c));
          else classSet.delete(String(c));
          return next;
        },
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
        if (k === "id") idMap.set(String(v), this);
        if (k === "class") this.className = String(v);
      },
      getAttribute(k) {
        return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
      },
      removeAttribute(k) {
        if (k === "id" && attrs.id) idMap.delete(attrs.id);
        delete attrs[k];
      },
      appendChild(ch) {
        if (!ch) return ch;
        if (ch.nodeType === 11) {
          for (const kid of [...(ch.childNodes || [])]) this.appendChild(kid);
          ch.childNodes = [];
          ch.children = [];
          return ch;
        }
        ch.parentNode = this;
        ch.parentElement = this;
        this.childNodes.push(ch);
        if (ch.nodeType === 1) this.children.push(ch);
        return ch;
      },
      append(...xs) {
        for (const x of xs) {
          if (typeof x === "string") {
            this.appendChild({ nodeType: 3, nodeValue: x, textContent: x });
          } else if (x) {
            this.appendChild(x);
          }
        }
      },
      insertBefore(ch, refNode) {
        if (!ch) return ch;
        ch.parentNode = this;
        ch.parentElement = this;
        const idx = this.childNodes.indexOf(refNode);
        if (idx === -1) this.childNodes.push(ch);
        else this.childNodes.splice(idx, 0, ch);
        if (ch.nodeType === 1) {
          const eIdx = this.children.indexOf(refNode);
          if (eIdx === -1) this.children.push(ch);
          else this.children.splice(eIdx, 0, ch);
        }
        return ch;
      },
      removeChild(ch) {
        this.childNodes = this.childNodes.filter((n) => n !== ch);
        this.children = this.children.filter((n) => n !== ch);
        if (ch) {
          ch.parentNode = null;
          ch.parentElement = null;
        }
        return ch;
      },
      remove() {
        if (this.parentNode && typeof this.parentNode.removeChild === "function") {
          this.parentNode.removeChild(this);
        }
      },
      addEventListener(ev, fn) {
        (listeners[ev] ||= []).push(fn);
      },
      removeEventListener(ev, fn) {
        if (!listeners[ev]) return;
        listeners[ev] = listeners[ev].filter((f) => f !== fn);
      },
      click() {
        const ev = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} };
        for (const fn of listeners.click || []) fn(ev);
      },
      focus() {},
      scrollIntoView() {
        scrolled.push(this);
      },
      contains(other) {
        let cur = other;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      closest(sel) {
        const parts = String(sel || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        let cur = this;
        while (cur && cur.nodeType === 1) {
          if (parts.some((p) => matchesSingleSelector(cur, p))) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      getBoundingClientRect() {
        return { left: 10, top: 10, right: 510, bottom: 50, width: 500, height: 40 };
      },
      querySelectorAll(sel) {
        const groups = String(sel || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const out = [];
        const walk = (cur) => {
          for (const ch of cur.children || []) {
            if (groups.some((g) => matchesSingleSelector(ch, g))) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
    };
    return node;
  }

  const win = {
    closed: false,
    innerWidth: 1280,
    innerHeight: 860,
    arguments: [{ tab: "media" }],
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor: "rgb(18, 18, 22)", color: "rgb(240, 240, 245)" }),
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
  };

  const doc = {
    defaultView: win,
    documentElement: null,
    head: null,
    body: null,
    createElement(tag) {
      return makeNode(tag, doc);
    },
    createElementNS(_ns, tag) {
      return makeNode(tag, doc);
    },
    createDocumentFragment() {
      const frag = makeNode("#document-fragment", doc);
      frag.nodeType = 11;
      return frag;
    },
    createTextNode(txt) {
      return { nodeType: 3, nodeValue: String(txt || ""), textContent: String(txt || "") };
    },
    importNode(n) {
      return n;
    },
    getElementById(id) {
      return idMap.get(String(id)) || null;
    },
    querySelector(sel) {
      return doc.body ? doc.body.querySelector(sel) : null;
    },
    querySelectorAll(sel) {
      return doc.body ? doc.body.querySelectorAll(sel) : [];
    },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement = makeNode("html", doc);
  doc.documentElement.setAttribute("data-color-scheme", "dark");
  doc.head = makeNode("head", doc);
  doc.body = makeNode("body", doc);
  const root = makeNode("div", doc);
  root.setAttribute("id", "zqs-root");
  doc.body.appendChild(root);
  win.document = doc;

  return { doc, win, root, makeNode, getScrolled: () => scrolled };
}

describe("L1.5 Qualitative Studio Transcript Reader — Portable UV Skim Parity (Zotero 7–11)", () => {
  it("syncs active Codebook codes to resolveZoteroActiveStudyUvContext, defaults uvReaderEnabled OFF, segments uncoded turns with ‹ / › hit jumping when ON, and preserves coded cues sovereign", async () => {
    const contentDir = path.join(__dirname, "../addon/content");
    const { doc, win, root, makeNode, getScrolled } = createZoteroStudioDom();
    const prefStore = new Map();

    const sampleIndex = {
      segments: [
        {
          id: "seg-1",
          docPath: "zotero://select/library/items/NOTE1",
          docTitle: "Interview P01",
          lineNumber: 2,
          text: "Worked examples anchored our shared schema during collaborative problem solving.",
          codes: ["learning/scaffolding"],
        },
      ],
      codeTree: [
        {
          name: "learning",
          path: "learning",
          color: "#e879f9",
          count: 1,
          totalCount: 1,
          children: [
            {
              name: "scaffolding",
              path: "learning/scaffolding",
              color: "#38bdf8",
              count: 1,
              totalCount: 1,
              children: [],
            },
          ],
        },
      ],
      flatCodes: [
        { path: "learning", color: "#e879f9", count: 1, totalCount: 1 },
        { path: "learning/scaffolding", color: "#38bdf8", count: 1, totalCount: 1 },
      ],
      codeDefs: {
        "learning/scaffolding": { color: "#38bdf8", description: "Guided instructional scaffolding" },
      },
      memos: [],
      mediaFiles: [],
      transcripts: [
        {
          key: "TXNOTE01",
          title: "Participant P01 Collaborative Session",
          markdown: [
            "- [00:00:01.000 - 00:00:07.000] **Participant P01:** During the qualitative interview methodology, peer scaffolding and ==inline protected highlight== reduced cognitive load and improved empirical results.",
            "- [00:00:08.000 - 00:00:14.000] **Participant P01:** Worked examples anchored our shared schema during collaborative problem solving. #learning/scaffolding",
          ].join("\n"),
          cues: [
            {
              index: 0,
              startSec: 1,
              endSec: 7,
              speaker: "Participant P01",
              text: "During the qualitative interview methodology, peer scaffolding and ==inline protected highlight== reduced cognitive load and improved empirical results.",
              codes: [],
            },
            {
              index: 1,
              startSec: 8,
              endSec: 14,
              speaker: "Participant P01",
              text: "Worked examples anchored our shared schema during collaborative problem solving.",
              codes: ["learning/scaffolding"],
            },
          ],
        },
      ],
      literatureRecords: [],
    };

    const mockZoteroQsApi = {
      rootURI: "chrome://zotero-qualitative-studio/content/",
      getPref: (k, fb) => (prefStore.has(k) ? prefStore.get(k) : fb),
      setPref: (k, v) => prefStore.set(k, v),
      harvestLibraryIndex: async () => sampleIndex,
      scanLibraryQualitativeIndex: async () => sampleIndex,
      loadCodeDefinitions: () => sampleIndex.codeDefs,
      loadIrbStore: async () => ({ enabled: false, entries: [] }),
    };
    mockZoteroQsApi.api = mockZoteroQsApi;

    const ctx = vm.createContext({
      console,
      setTimeout,
      clearTimeout,
      URL,
      Blob: class Blob {},
      Audio: class Audio {
        addEventListener() {}
        pause() {}
      },
      DOMParser: class {
        parseFromString() {
          const svg = makeNode("svg", doc);
          return { documentElement: svg, querySelector: () => null };
        }
      },
      Uint8Array,
      Uint8ClampedArray,
      ArrayBuffer,
      TextEncoder,
      TextDecoder,
      Components: {
        utils: { isDeadWrapper: () => false },
        classes: {},
        interfaces: {},
      },
      IOUtils: { exists: async () => false },
      Zotero: {
        debug() {},
        logError() {},
        getMainWindow: () => win,
        Prefs: {
          get: (k) => (prefStore.has(k) ? prefStore.get(k) : undefined),
          set: (k, v) => prefStore.set(k, v),
        },
        QualitativeStudio: mockZoteroQsApi,
        ResearcherSuiteRegistry: {
          listPlugins: () => [],
        },
      },
    });
    ctx.window = win;
    ctx.document = doc;
    ctx.globalThis = ctx;
    win.Zotero = ctx.Zotero;
    win.DOMParser = ctx.DOMParser;

    for (const scriptName of [
      "pipeline-guide-core.js",
      "pipeline-guide-zotero.js",
      "qda-core.js",
      "transcript-core.js",
      "qdpx-core.js",
      "qualitative-window.js",
    ]) {
      const code = fs.readFileSync(path.join(contentDir, scriptName), "utf8");
      vm.runInContext(code, ctx, { filename: scriptName });
      if (ctx.AporiaPipelineGuideCore) win.AporiaPipelineGuideCore = ctx.AporiaPipelineGuideCore;
      if (ctx.AporiaPipelineGuideZotero) win.AporiaPipelineGuideZotero = ctx.AporiaPipelineGuideZotero;
      if (ctx.QualitativeStudioCore) win.QualitativeStudioCore = ctx.QualitativeStudioCore;
      if (ctx.QualitativeTranscriptCore) win.QualitativeTranscriptCore = ctx.QualitativeTranscriptCore;
      if (ctx.QualitativeQdpxCore) win.QualitativeQdpxCore = ctx.QualitativeQdpxCore;
    }

    const pgz = ctx.AporiaPipelineGuideZotero;
    await win.QualitativeStudioUI.init();

    // 1. Verify active Codebook bridge to Zotero.QualitativeStudio and resolveZoteroActiveStudyUvContext
    assert.equal(typeof ctx.Zotero.QualitativeStudio.getActiveCodebookCodes, "function");
    assert.equal(typeof ctx.Zotero.QualitativeStudio.getActiveProject, "function");
    const bridgedCodes = ctx.Zotero.QualitativeStudio.getActiveCodebookCodes();
    assert.ok(
      bridgedCodes.some((c) => c.code === "learning/scaffolding" && c.color === "#38bdf8"),
      "Zotero.QualitativeStudio.getActiveCodebookCodes must expose active codebook paths and colors"
    );
    const uvStudyCtx = pgz.resolveZoteroActiveStudyUvContext(win);
    assert.ok(
      uvStudyCtx.codebookCodes.some((c) => c.code === "learning/scaffolding"),
      "resolveZoteroActiveStudyUvContext must automatically pull active Zotero Qualitative Studio codebook codes"
    );

    // 2. Verify default OFF state in Transcript Reader
    const uvCtrl = root.querySelector(".zqs-uv-reader-ctrl");
    assert.ok(uvCtrl, "Expected [● UV] [▾] toolbar control in Zotero Transcript Reader header");
    assert.equal(
      root.querySelectorAll(".aa-zuv-tok").length,
      0,
      "Transcript Reader must default to uvReaderEnabled = false (zero .aa-zuv-tok spans initially)"
    );

    // 3. Toggle [● UV] ON -> segments uncoded turns while keeping coded turns sovereign
    const defaultStudyHex = ctx.AporiaPipelineGuideCore.resolveUvLensPaletteTokens({}).cssVarsDark["--aa-uv-study"];
    pgz.updateZoteroUvLens(win, {
      channelColors: { study: "#22d3ee" },
    });
    const toggleBtn = uvCtrl.querySelector(".aa-zuv-rocker-btn");
    assert.ok(toggleBtn, "Expected Zotero [● UV] rocker button");
    toggleBtn.click();

    const readerPane = root.querySelector(".zqs-transcript-reader-pane");
    assert.ok(readerPane.classList.contains("is-aa-uv-skim-on"), "Transcript Reader pane must mark is-aa-uv-skim-on");
    const appliedStudyHex = readerPane.style.getPropertyValue("--aa-uv-study");
    assert.ok(
      appliedStudyHex && appliedStudyHex !== defaultStudyHex,
      `applyZoteroUvLensCssVars must apply portable 4-channel UV colors to Zotero Transcript Reader (got ${appliedStudyHex})`
    );

    const cueCards = readerPane.querySelectorAll(".zqs-seg-card");
    assert.equal(cueCards.length, 2, "Expected 2 cue cards (1 uncoded, 1 coded)");
    const uncodedCard = cueCards[0];
    const codedCard = cueCards[1];

    assert.equal(uncodedCard.classList.contains("is-coded-sovereign"), false);
    assert.equal(codedCard.classList.contains("is-coded-sovereign"), true);

    const uncodedToks = uncodedCard.querySelectorAll(".aa-zuv-tok");
    assert.ok(uncodedToks.length >= 3, `Expected >=3 fluorescent tokens in uncoded cue, got ${uncodedToks.length}`);
    assert.ok(uncodedCard.querySelectorAll(".aa-zuv-plain").length >= 1, "Expected dimmed .aa-zuv-plain filler spans");
    const inlineSov = uncodedCard.querySelector(".zqs-sovereign-coded-inline");
    assert.ok(inlineSov && inlineSov.textContent === "inline protected highlight", "Inline ==...== remains sovereign");

    assert.equal(
      codedCard.querySelectorAll(".aa-zuv-tok").length,
      0,
      "Coded cue must contain ZERO .aa-zuv-tok spans so codebook colors remain sovereign"
    );
    assert.equal(codedCard.style.getPropertyValue("--zqs-code-c"), "#38bdf8", "Coded cue keeps sovereign codebook color");

    // 4. Verify ‹ / › hit navigation and [▾] Colors Studio popover
    const dropBtn = uvCtrl.querySelector(".aa-zuv-caret-btn");
    assert.ok(dropBtn, "Expected Zotero [▾] studio caret button");
    dropBtn.click();
    const pop = doc.body.querySelector(".aa-zuv-popover");
    assert.ok(pop && pop.textContent.includes("Colors"), "Opening [▾] mounts Zotero UV Lens Studio with Colors tab");

    const navCluster = pop.querySelector(".aa-zuv-nav-cluster");
    assert.ok(navCluster, "Expected .aa-zuv-nav-cluster inside Zotero UV popover");
    const navBtns = navCluster.querySelectorAll(".aa-zuv-util-btn");
    assert.equal(navBtns.length, 2, "Expected ‹ and › hit-jump buttons inside Zotero UV popover");
    navBtns[1].click();
    assert.ok(uncodedToks[0].classList.contains("is-uv-nav-focus"), "First hit receives .is-uv-nav-focus");
    assert.ok(getScrolled().includes(uncodedToks[0]), "Hit navigation scrolls focused hit into view");

    // 4b. I-6: Zotero Codebook Inspector & 0-match Triangulation Constant-Comparison Bridge (🧭 Search Literature + 🟣 + UV Skim)
    assert.equal(
      ctx.QualitativeStudioCore.codeTagToLiteratureQuery("#trust/algorithmic_skepticism"),
      "trust algorithmic skepticism"
    );
    const sentinelCalls = [];
    ctx.Zotero.LibrarySentinel = {
      openWindow: (scope, colId, opts) => sentinelCalls.push({ scope, colId, opts }),
    };

    const allTabBtns = root.querySelectorAll(".zqs-tab-btn");
    const cbTabBtn = allTabBtns.find((b) => b.textContent.includes("Codebook"));
    assert.ok(cbTabBtn, "Expected Codebook tab button");
    cbTabBtn.click();

    const codeRows = root.querySelectorAll(".zqs-code-row");
    const scaffRow = codeRows.find((r) => r.textContent.includes("#learning/scaffolding"));
    assert.ok(scaffRow, "Expected #learning/scaffolding row in Zotero Codebook");
    scaffRow.click();

    const zSearchBtn = root.querySelector(".zqs-lit-bridge-btn.is-sentinel-search");
    const zUvBtn = root.querySelector(".zqs-lit-bridge-btn.is-uv-pin");
    assert.ok(zSearchBtn && zSearchBtn.textContent === "🧭 Search Literature", "Expected 🧭 Search Literature in Zotero Codebook Inspector");
    assert.ok(zUvBtn && zUvBtn.textContent === "🟣 + UV Skim", "Expected 🟣 + UV Skim in Zotero Codebook Inspector");

    zSearchBtn.click();
    assert.equal(sentinelCalls.length, 1);
    assert.equal(sentinelCalls[0].scope, "My Library");
    assert.equal(sentinelCalls[0].colId, null);
    assert.equal(sentinelCalls[0].opts.tab, "frontier");
    assert.equal(sentinelCalls[0].opts.frontierQuery, "learning scaffolding guided instructional");

    zUvBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    const zUvState = pgz.getZoteroUvLensStore(win).state;
    assert.ok(
      zUvState.customTerms.some(
        (ct) => (typeof ct === "object" ? ct.label : ct) === "scaffolding" && ct.channel === "study"
      ),
      "Clicking 🟣 + UV Skim in Zotero must pin emergent phrase into aporia-uv-lens.json customTerms"
    );
    assert.equal(zUvBtn.textContent, "🟣 ✓ UV Skim");

    // Switch to Triangulation tab (sampleIndex.literatureRecords is [], i.e. 0 matches)
    const triTabBtn = root.querySelectorAll(".zqs-tab-btn").find((b) => b.textContent.includes("Triangulation"));
    assert.ok(triTabBtn, "Expected Triangulation tab button");
    triTabBtn.click();

    const zSamplingCard = root.querySelector(".zqs-tri-sampling-card");
    assert.ok(zSamplingCard, "Expected .zqs-tri-sampling-card on 0-match Triangulation code in Zotero");
    const zTriUvBtn = zSamplingCard.querySelector(".zqs-lit-bridge-btn.is-uv-pin");
    assert.ok(zTriUvBtn && zTriUvBtn.textContent === "🟣 ✓ UV Skim", "Zotero Triangulation UV button reflects pinned state");
    zTriUvBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(zTriUvBtn.textContent, "🟣 + UV Skim", "Second click unpins emergent code from Zotero UV Lens");

    // 5. Verify XHTML & CSS static laws
    const xhtml = fs.readFileSync(path.join(contentDir, "qualitative-window.xhtml"), "utf8");
    const winSrc = fs.readFileSync(path.join(contentDir, "qualitative-window.js"), "utf8");
    assert.ok(!/<\?xml/i.test(xhtml), "Zero <?xml declarations in qualitative-window.xhtml");
    assert.ok(!/\b(?:innerHTML|outerHTML)\b/.test(winSrc), "Zero innerHTML/outerHTML in qualitative-window.js");
  });
});
