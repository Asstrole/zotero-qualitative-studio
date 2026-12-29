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
    run: () => ctx.startup({ id: "zotero-qualitative-studio@asstrole", version: "1.0.0", rootURI: "jar:file:///zqs.xpi!/" }, reason),
    getDestructCount: () => destructCount,
  };
}

test("DEFAULT_VERSION matches addon/manifest.json (1.0.0) and Zotero 7-11 range", () => {
  assert.equal(adapter.DEFAULT_VERSION, "1.0.0");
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
});
