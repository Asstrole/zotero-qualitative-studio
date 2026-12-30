"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const qdaCore = require("../addon/content/qda-core.js");
const trCore = require("../addon/content/transcript-core.js");
const qdpxCore = require("../addon/content/qdpx-core.js");
const irbCore = require("../addon/content/irb-shield-core.js");
const adapter = require("../addon/content/zotero-qualitative-studio.js");
const manifest = require("../addon/manifest.json");

function loadBootstrapHarness({ loadSubScriptImpl, reason = 5 }) {
  const src = fs.readFileSync(path.join(__dirname, "../addon/bootstrap.js"), "utf8");
  let destructCount = 0;
  const ctx = {
    ADDON_UPGRADE: 6,
    ADDON_INSTALL: 5,
    ADDON_DOWNGRADE: 7,
    APP_SHUTDOWN: 2,
    Zotero: {
      initializationPromise: Promise.resolve(),
      logError() {},
    },
    Services: {
      obs: { notifyObservers() {} },
      io: { newURI: (u) => ({ spec: u }) },
      scriptloader: { loadSubScript: loadSubScriptImpl },
    },
    Components: {
      classes: {
        "@mozilla.org/addons/addon-manager-startup;1": {
          getService() {
            return {
              registerChrome() {
                return {
                  destruct() {
                    destructCount++;
                  },
                };
              },
            };
          },
        },
      },
      interfaces: { amIAddonManagerStartup: {} },
    },
  };
  vm.runInNewContext(src, ctx);
  return {
    run: () => ctx.startup({ id: "zotero-qualitative-studio@asstrole", version: "1.0.3", rootURI: "jar:file:///zqs.xpi!/" }, reason),
    getDestructCount: () => destructCount,
  };
}

test("DEFAULT_VERSION matches addon/manifest.json (1.0.1) and Zotero 7-11 range", () => {
  assert.equal(adapter.DEFAULT_VERSION, "1.0.3");
  assert.equal(adapter.DEFAULT_VERSION, manifest.version);
  assert.equal(manifest.applications.zotero.id, "zotero-qualitative-studio@asstrole");
  assert.equal(manifest.applications.zotero.strict_min_version, "6.999");
  assert.equal(manifest.applications.zotero.strict_max_version, "11.*");
});

test("W2-FA-69: bootstrap.js loadFresh retries ONLY on URI errors and destructs chromeHandle on error", async () => {
  let calls = 0;
  const h = loadBootstrapHarness({
    loadSubScriptImpl() {
      calls++;
      throw new ReferenceError("init fail");
    },
  });
  await assert.rejects(() => h.run(), ReferenceError);
  assert.equal(calls, 1);
  assert.equal(h.getDestructCount(), 1);
});

test("zoteroNoteHtmlToCodedMarkdown preserves Note-Taker marks, subcodes, and inline #parent/child codes", () => {
  const html = `
    <div data-schema-version="9">
      <h1>Interview Field Note</h1>
      <p><mark data-taxonomy="slot-4" data-tnt-subcode="provenance/custody/ledger">Custodial lineage anchors collector confidence.</mark> #authenticity/origin</p>
    </div>
  `;
  const md = adapter.zoteroNoteHtmlToCodedMarkdown(html, { title: "Interview Field Note" });
  const segs = qdaCore.extractCodedSegmentsFromMarkdown(md, "zotero://select/library/items/NOTE0001");
  assert.ok(segs.length >= 1);
  const allCodes = segs.flatMap((s) => s.codes);
  assert.ok(allCodes.includes("authenticity/origin"));
});

test("applyCodeRefactorToZoteroNoteHtml rewrites inline #codes and data-tnt-subcode with cascade while ignoring hex colors", () => {
  const rawHtml = `<p style="color:#e879f9"><mark data-tnt-subcode="auth/origin/studio">Studio aura</mark> #auth/origin #auth/origin/studio #unrelated/code</p>`;
  const res = adapter.applyCodeRefactorToZoteroNoteHtml(rawHtml, "auth/origin", "authenticity/lineage", { cascade: true });
  assert.equal(res.changed, true);
  assert.equal(res.count, 3);
  assert.match(res.html, /#e879f9/, "Must not alter CSS hex color");
  assert.match(res.html, /data-tnt-subcode="authenticity\/lineage\/studio"/);
  assert.match(res.html, /#authenticity\/lineage\b/);
  assert.match(res.html, /#authenticity\/lineage\/studio\b/);
  assert.match(res.html, /#unrelated\/code\b/);
});

test("buildQualitativeIndexFromItems harvests Zotero notes, PDF annotations, memos, transcripts, and literature", () => {
  const mockItems = [
    {
      id: 10,
      key: "LIT00010",
      title: "The Psychology of Authenticity",
      date: "2019",
      extra: "Citation Key: newman2019",
      abstractNote: "Historical authenticity relies on custodial provenance from the studio.",
      tags: ["#authenticity/origin"],
      childNotes: [
        {
          id: 11,
          key: "NOTE0011",
          tags: ["#qualitative-transcript"],
          html: "<p>- [00:00:04.100 - 00:00:07.800] <strong>Participant P01:</strong> <mark>Custodial lineage from the studio anchors trust.</mark> #authenticity/origin</p>",
        },
        {
          id: 12,
          key: "MEMO0012",
          tags: ["#qualitative-memo"],
          html: "<h1>Studio Lineage Memo</h1><p>Participants link provenance directly to historical contagion. #authenticity/origin</p>",
        },
      ],
      attachments: [
        {
          id: 13,
          key: "PDF00013",
          attachmentContentType: "application/pdf",
          getAnnotations: () => [
            {
              key: "ANN00014",
              annotationPageLabel: "14",
              annotationColor: "#5FB236",
              annotationText: "Unbroken provenance sustains perceived creator contagion.",
              annotationComment: "#authenticity/origin/contagion",
            },
          ],
        },
      ],
    },
  ];
  const idx = adapter.buildQualitativeIndexFromItems(mockItems);
  assert.ok(idx.segments.length >= 3);
  assert.equal(idx.memos.length, 1);
  assert.equal(idx.transcripts.length, 1);
  assert.equal(idx.transcripts[0].cues.length, 1);
  assert.equal(idx.literatureRecords.length, 1);
  assert.equal(idx.literatureRecords[0].excerpts.length, 2);
  const tri = qdaCore.buildTriangulationMatrix("authenticity/origin", idx.segments, idx.literatureRecords);
  assert.ok(tri.empiricalCount >= 1);
  assert.ok(tri.allMatches.length >= 1);
});

test("REFI-QDA .qdpx / .qdc pure-JS round-trip, synthetic WAV demo, and IRB Shield scrubbing", async () => {
  const demo = trCore.buildDemoInterviewBundle();
  assert.ok(demo.wavBytes instanceof Uint8Array);
  assert.ok(demo.wavBytes.byteLength > 44);
  assert.equal(demo.cueCount, 6);

  await adapter.saveIrbStore({
    enabled: true,
    entries: [{ find: "Alice SecretName", replace: "Participant P01", category: "participant" }],
  });
  const scrubbed = adapter.scrubIrbTextSync("Interview with Alice SecretName at Studio.");
  assert.equal(scrubbed, "Interview with Participant P01 at Studio.");
  assert.ok(!scrubbed.includes("Alice SecretName"));

  const segs = [
    {
      docPath: "zotero://select/library/items/N1",
      docTitle: "Transcript P01",
      lineNumber: 1,
      text: scrubbed,
      codes: ["authenticity/origin"],
    },
  ];
  const tree = qdaCore.buildCodebookTree(segs, {});
  const arch = qdpxCore.exportQdpxArchive({
    projectName: "Zotero_CAQDAS_Test",
    codeTree: tree,
    segments: segs,
    memos: [],
  });
  const imported = qdpxCore.importQdpxArchive(arch.bytes);
  assert.ok(imported.codes.length >= 1);
  assert.equal(imported.sources.length, 1);
  await adapter.saveIrbStore({ enabled: false, entries: [] });
});

test("qualitative-window.css defines Dark & Light themes, vertical fill layout, and zero !important or text-decoration", () => {
  const css = fs.readFileSync(path.join(__dirname, "../addon/content/qualitative-window.css"), "utf8");
  assert.match(css, /\.zqs-root\[data-theme="light"\]/);
  assert.match(css, /@media\s*\(prefers-color-scheme:\s*light\)/);
  assert.match(css, /\.zqs-dual-open/);
  assert.ok(!css.includes("max-height: 440px"));
  assert.ok(!css.includes("!important"));
  assert.ok(!/text-decoration/i.test(css));
});

test("extractReferencedNoteKey & buildQualitativeIndexFromItems resolve #zotero/note/u/<KEY> and child note keys", () => {
  assert.equal(adapter.extractReferencedNoteKey("#zotero/note/u/BKXPXXHZ"), "BKXPXXHZ");
  assert.equal(adapter.extractReferencedNoteKey(["foo/bar", "zotero/note/u/62INKMHL"]), "62INKMHL");
  const idx = adapter.buildQualitativeIndexFromItems([
    {
      id: 90,
      key: "PAR90000",
      title: "Blockchain Art Primer",
      date: "2021",
      childNotes: [{ id: 91, key: "CHLD9001", html: "<p><mark>Child synthesis note excerpt</mark> #theme/sub</p>" }],
      attachments: [
        {
          id: 92,
          key: "PDF90002",
          attachmentContentType: "application/pdf",
          getAnnotations: () => [
            {
              key: "ANN90003",
              annotationPageLabel: "25",
              annotationColor: "#2EA8E5",
              annotationText: "A Brief Liberal-Arts History of Blockchain",
              annotationComment: "#zotero/note/u/BKXPXXHZ",
            },
          ],
        },
      ],
    },
  ]);
  const annSeg = idx.segments.find((s) => s.sourceKind === "pdf-annotation");
  assert.ok(annSeg);
  assert.equal(annSeg.noteKey, "BKXPXXHZ");
  assert.match(annSeg.pdfUri, /PDF90002/);
  const noteSeg = idx.segments.find((s) => s.sourceKind === "zotero-note");
  assert.ok(noteSeg);
  assert.equal(noteSeg.noteKey, "CHLD9001");
  assert.ok(!idx.flatCodes.some((c) => /zotero\/note/i.test(c.path)), "B5-S1-F07: #zotero/note/* machine tags must never pollute codebook");
});

test("B5-S1-F01: qualitative-window.js resolves UMD globals QualitativeStudioCore, QualitativeTranscriptCore, and QualitativeQdpxCore", () => {
  const winSrc = fs.readFileSync(path.join(__dirname, "../addon/content/qualitative-window.js"), "utf8");
  assert.match(winSrc, /window\.QualitativeStudioCore/);
  assert.match(winSrc, /window\.QualitativeTranscriptCore/);
  assert.match(winSrc, /window\.QualitativeQdpxCore/);
  assert.equal(adapter.api, adapter, "B5-S1-F10: publicApi.api self-alias must exist");
});

test("B5-S1-F02 & B5-S1-F03: exportQdpxBytes recursively scrubs codeTree/docTitle/speaker/memos and fails closed on corrupt IRB JSON + realToPseudo maps", async () => {
  // 1. Verify 10-way irb-shield-core.js supports realToPseudo and pseudoToReal plain-object maps
  const mapStore = irbCore.normalizePseudonymStore({
    enabled: true,
    realToPseudo: { "Dr. Maria Alvarez": "Participant_P07", "St. Jude Clinic": "Site_Alpha" },
    pseudoToReal: { "Participant_P08": "Prof. Kenji Takahashi" },
  });
  assert.equal(mapStore.enabled, true);
  assert.equal(mapStore.entries.length, 3);
  const mapScrubbed = irbCore.scrubTextWithShield("Interview with Dr. Maria Alvarez and Prof. Kenji Takahashi at St. Jude Clinic.", mapStore);
  assert.ok(!mapScrubbed.text.includes("Maria Alvarez"));
  assert.ok(!mapScrubbed.text.includes("Kenji Takahashi"));
  assert.ok(!mapScrubbed.text.includes("St. Jude Clinic"));
  assert.ok(mapScrubbed.text.includes("Participant_P07"));
  assert.ok(mapScrubbed.text.includes("Participant_P08"));
  assert.ok(mapScrubbed.text.includes("Site_Alpha"));

  // 2. Verify deep recursive .qdpx IRB scrubbing across codeTree descriptions, docTitle, speaker, memo title & body
  await adapter.saveIrbStore({
    enabled: true,
    entries: [
      { real: "Dr. Maria Alvarez", pseudonym: "Participant_P07" },
      { real: "St. Jude Clinic", pseudonym: "Site_Alpha" },
    ],
  });
  const arch = adapter.exportQdpxBytes({
    projectName: "Study_Dr. Maria Alvarez",
    codeTree: [
      {
        name: "trust",
        path: "trust",
        color: "#e879f9",
        description: "Field observations from Dr. Maria Alvarez at St. Jude Clinic",
        children: [
          {
            name: "lineage",
            path: "trust/lineage",
            color: "#38bdf8",
            description: "Follow-up with Dr. Maria Alvarez",
            children: [],
          },
        ],
      },
    ],
    segments: [
      {
        id: "seg-1",
        docPath: "zotero://select/library/items/NOTE1",
        docTitle: "Transcript — Dr. Maria Alvarez (St. Jude Clinic)",
        speaker: "Dr. Maria Alvarez",
        text: "At St. Jude Clinic, Dr. Maria Alvarez verified provenance.",
        codes: ["trust/lineage"],
      },
    ],
    memos: [
      {
        title: "Memo on Dr. Maria Alvarez",
        body: "Reflexive note regarding St. Jude Clinic session with Dr. Maria Alvarez.",
        codes: ["trust"],
      },
    ],
  });
  const rawZipAscii = Buffer.from(arch.bytes).toString("utf8");
  assert.ok(!rawZipAscii.includes("Maria Alvarez"), "zero real participant names in .qdpx archive");
  assert.ok(!rawZipAscii.includes("St. Jude Clinic"), "zero real site names in .qdpx archive");
  assert.ok(rawZipAscii.includes("Participant_P07"), "pseudonym applied inside .qdpx archive");
  assert.ok(rawZipAscii.includes("Site_Alpha"), "site pseudonym applied inside .qdpx archive");

  // 3. Simulate malformed aporia-irb-shield-local-only.json on disk -> fail-closed throw!
  const prevZotero = globalThis.Zotero;
  const prevIOUtils = globalThis.IOUtils;
  try {
    globalThis.Zotero = { Profile: { dir: "/mock-profile" } };
    globalThis.IOUtils = {
      exists: async () => true,
      readUTF8: async () => "{ malformed json !!!",
      writeUTF8: async () => {},
    };
    await assert.rejects(() => adapter.loadIrbStore(), /IRB Shield fail-closed/i);
    assert.throws(() => adapter.scrubIrbTextSync("Any text"), /IRB Shield fail-closed/i);
    assert.throws(() => adapter.exportQdpxBytes({ segments: [], memos: [], codeTree: [] }), /IRB Shield fail-closed/i);
  } finally {
    // Restore clean unarmed IRB store
    globalThis.IOUtils = {
      exists: async () => false,
      readUTF8: async () => "{}",
      writeUTF8: async () => {},
    };
    await adapter.saveIrbStore({ enabled: false, entries: [] });
    globalThis.Zotero = prevZotero;
    globalThis.IOUtils = prevIOUtils;
  }
});

test("B5-S1-F04 & B5-S1-F07: buildQualitativeIndexFromItems unwraps parseAnalyticalMemo array and filters reserved machine tags", () => {
  const idx = adapter.buildQualitativeIndexFromItems([
    {
      id: 501,
      key: "MEMO0501",
      itemType: "note",
      isNote: () => true,
      tags: ["#qualitative-memo", "#authenticity/aporia", "#zotero/note/u/MEMO0501", "#ai-first-pass"],
      getNoteTitle: () => "Reflexive Memo on Studio Lineage",
      getNote: () => "<h1>Reflexive Memo on Studio Lineage</h1><p>Collectors contrast technical hashes with studio history #provenance/lineage.</p>",
    },
  ]);
  assert.equal(idx.memos.length, 1);
  assert.equal(idx.memos[0].title, "Reflexive Memo on Studio Lineage");
  assert.match(idx.memos[0].body, /Collectors contrast technical hashes/);
  assert.ok(idx.memos[0].codes.includes("authenticity/aporia"));
  assert.ok(idx.memos[0].codes.includes("provenance/lineage"));
  assert.ok(!idx.memos[0].codes.some((c) => /zotero\/note|ai-first-pass|qualitative-memo/i.test(c)));
  assert.ok(!idx.flatCodes.some((c) => /zotero\/note|ai-first-pass|qualitative-memo/i.test(c.path)));
});

test("B6-S2-F02: 0-arg getQualitativeCodebookPayload synthesizes live codebook from registered definitions and returns both qdcXml and xml", () => {
  adapter.saveCodeDefinitions({
    "authenticity/provenance": { color: "#e879f9", description: "Studio lineage verification" },
    "authenticity/aporia": { color: "#38bdf8", description: "Ontological tension" },
  });
  const payload = adapter.getQualitativeCodebookPayload();
  assert.ok(payload && payload.codeCount >= 2, `expected >=2 codes from 0-arg call, got ${payload && payload.codeCount}`);
  assert.equal(typeof payload.qdcXml, "string");
  assert.equal(payload.qdcXml, payload.xml);
  assert.match(payload.qdcXml, /<Code\b[^>]*name="authenticity"/);
  assert.match(payload.qdcXml, /<Code\b[^>]*name="provenance"/);
  adapter.saveCodeDefinitions({});
});
