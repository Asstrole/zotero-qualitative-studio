/* Qualitative Studio — Pure-JS Qualitative Coding Core (qda-core.js)
 *
 * Layer 1.5 plain-Markdown CAQDAS engine:
 *   1. Hierarchical code-path normalization (:: or /, max depth 6)
 *   2. Protected range scanner (YAML frontmatter, fenced & inline code)
 *   3. Extraction of Taxonomy Note-Taker <mark> spans, ==excerpt== #code/sub,
 *      and timestamped transcript cues
 *   4. Hierarchical codebook tree rollup (no double-counting per segment)
 *   5. Preview-first rename/merge (cascade + dedupe) & split refactoring
 *   6. Analytical memo parsing/builder (YAML frontmatter + [!memo] callouts)
 *   7. Co-occurrence matrix (segment/document, Jaccard) & Heatmap SVG
 *   8. Theoretical saturation plateau curve & pure-vector SVG
 *   9. RFC-4180 coded-excerpt CSV export
 *
 * Pure JS: zero DOM dependencies, zero Node built-ins, zero regex lookbehinds,
 * cross-realm safe. License: MIT
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.QualitativeStudioCore = api;
  } else if (root && typeof root === "object") {
    root.QualitativeStudioCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CORE_VERSION = "1.0.0";
  const MAX_CODE_DEPTH = 6;
  const MAX_CODE_LEN = 120;
  const UNSAFE_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);

  const FALLBACK_PALETTE = [
    "#E879F9",
    "#38BDF8",
    "#34D399",
    "#FBBF24",
    "#FB923C",
    "#818CF8",
    "#2DD4BF",
    "#F472B6",
    "#A78BFA",
    "#4ADE80",
    "#60A5FA",
    "#F87171",
  ];

  const SLOT_DEFAULT_COLORS = {
    1: "#FACC15",
    2: "#FB923C",
    3: "#F87171",
    4: "#34D399",
    5: "#38BDF8",
    6: "#A78BFA",
    7: "#E879F9",
    8: "#94A3B8",
    9: "#CBD5E1",
  };

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function deterministicColor(codePath) {
    const idx = hashString(codePath) % FALLBACK_PALETTE.length;
    return FALLBACK_PALETTE[idx];
  }

  function escapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function escapeRegex(str) {
    return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function normalizeHexColor(raw) {
    const s = String(raw == null ? "" : raw).trim();
    if (!s) return "";
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
    }
    return "";
  }

  function isHexOrNumericToken(token) {
    if (/^[0-9]+$/.test(token)) return true;
    if (/^[0-9a-f]{3}$/i.test(token)) return true;
    if (/^[0-9a-f]{6}$/i.test(token)) return true;
    if (/^[0-9a-f]{8}$/i.test(token)) return true;
    return false;
  }

  function normalizeCodePath(raw) {
    if (typeof raw !== "string") return "";
    let s = raw.trim();
    if (!s) return "";
    while (s.startsWith("#")) s = s.slice(1).trim();
    s = s.replace(/::/g, "/").replace(/\\+/g, "/");
    const rawParts = s.split("/");
    const parts = [];
    for (let i = 0; i < rawParts.length; i++) {
      const part = rawParts[i]
        .trim()
        .replace(/^[^\p{L}\p{N}_-]+|[^\p{L}\p{N}_-]+$/gu, "")
        .replace(/\s+/g, "-");
      if (!part) continue;
      if (UNSAFE_SEGMENTS.has(part.toLowerCase())) return "";
      parts.push(part);
      if (parts.length >= MAX_CODE_DEPTH) break;
    }
    if (!parts.length) return "";
    const joined = parts.join("/").slice(0, MAX_CODE_LEN).replace(/\/+$/, "");
    if (!joined) return "";
    if (parts.length === 1 && isHexOrNumericToken(parts[0])) return "";
    return joined;
  }

  function isDescendantOrSelf(codePath, ancestor) {
    const c = normalizeCodePath(codePath);
    const a = normalizeCodePath(ancestor);
    if (!c || !a) return false;
    return c.toLowerCase() === a.toLowerCase() || c.toLowerCase().startsWith(a.toLowerCase() + "/");
  }

  function rewriteCodeWithPrefix(codePath, sourcePrefix, targetPrefix, cascade) {
    const c = normalizeCodePath(codePath);
    const s = normalizeCodePath(sourcePrefix);
    const t = normalizeCodePath(targetPrefix);
    if (!c || !s || !t) return c;
    const cl = c.toLowerCase();
    const sl = s.toLowerCase();
    if (cl === sl) return t;
    if (cascade !== false && cl.startsWith(sl + "/")) {
      return normalizeCodePath(t + c.slice(s.length)) || t;
    }
    return c;
  }

  function getFrontmatterRange(markdown) {
    const text = String(markdown || "");
    const startOffset = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    if (!text.startsWith("---", startOffset)) return null;
    const firstNl = text.indexOf("\n", startOffset);
    if (firstNl < 0) return null;
    const openLine = text.slice(startOffset, firstNl).replace(/\r$/, "").replace(/[ \t]+$/, "");
    if (openLine !== "---") return null;
    let pos = firstNl + 1;
    while (pos < text.length) {
      let nl = text.indexOf("\n", pos);
      if (nl < 0) nl = text.length;
      const line = text.slice(pos, nl).replace(/\r$/, "").replace(/[ \t]+$/, "");
      if (line === "---" || line === "...") {
        return { start: 0, end: nl < text.length ? nl + 1 : nl, raw: text.slice(firstNl + 1, pos) };
      }
      pos = nl + 1;
    }
    return null;
  }

  function computeProtectedRanges(markdown) {
    const text = String(markdown || "");
    const ranges = [];
    const fm = getFrontmatterRange(text);
    if (fm) ranges.push({ start: fm.start, end: fm.end, kind: "frontmatter" });

    // Scan line-by-line for fenced code blocks (``` or ~~~)
    let pos = fm ? fm.end : 0;
    let inFence = false;
    let fenceMarker = "";
    let fenceStart = 0;

    while (pos < text.length) {
      let nl = text.indexOf("\n", pos);
      if (nl < 0) nl = text.length;
      const line = text.slice(pos, nl).replace(/\r$/, "");
      const m = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
      if (!inFence && m) {
        inFence = true;
        fenceMarker = m[1][0];
        fenceStart = pos;
      } else if (inFence && m && m[1][0] === fenceMarker && /^\s{0,3}(`{3,}|~{3,})\s*$/.test(line)) {
        ranges.push({ start: fenceStart, end: nl < text.length ? nl + 1 : nl, kind: "fence" });
        inFence = false;
        fenceMarker = "";
      }
      pos = nl + 1;
    }
    if (inFence) {
      ranges.push({ start: fenceStart, end: text.length, kind: "fence" });
    }

    // Scan inline code spans outside frontmatter and fences (O(N) monotonic block cursor)
    const blockRanges = ranges.slice();
    let blockIdx = 0;
    let i = fm ? fm.end : 0;
    while (i < text.length) {
      while (blockIdx < blockRanges.length && blockRanges[blockIdx].end <= i) {
        blockIdx++;
      }
      if (blockIdx < blockRanges.length && i >= blockRanges[blockIdx].start) {
        i = blockRanges[blockIdx].end;
        blockIdx++;
        continue;
      }
      if (text[i] === "`") {
        let tickCount = 1;
        while (i + tickCount < text.length && text[i + tickCount] === "`") tickCount++;
        const closer = "`".repeat(tickCount);
        let j = i + tickCount;
        let found = -1;
        while (j < text.length) {
          if (text[j] === "\n" && text[j + 1] === "\n") break;
          if (text.startsWith(closer, j) && text[j + tickCount] !== "`") {
            found = j + tickCount;
            break;
          }
          j++;
        }
        if (found > 0) {
          ranges.push({ start: i, end: found, kind: "inline-code" });
          i = found;
          continue;
        }
        i += tickCount;
        continue;
      }
      i++;
    }

    ranges.sort((a, b) => a.start - b.start);
    return ranges;
  }

  function isInProtectedRange(ranges, start, end) {
    const s = start;
    const e = end == null ? start + 1 : end;
    for (let i = 0; i < ranges.length; i++) {
      const r = ranges[i];
      if (r.start >= e) break;
      if (s < r.end && e > r.start) return true;
    }
    return false;
  }

  function buildDocumentLineIndex(text) {
    const s = String(text || "");
    const lineStarts = [0];
    const headingTsByLine = new Map();
    let pos = 0;
    let lineNo = 1;
    while (pos < s.length) {
      let nl = s.indexOf("\n", pos);
      if (nl < 0) nl = s.length;
      if (s.charCodeAt(pos) === 35 || /^\s*#{1,6}\s+/.test(s.slice(pos, Math.min(nl, pos + 20)))) {
        const ln = s.slice(pos, nl);
        if (/^\s*#{1,6}\s+/.test(ln)) {
          const hm = /`?\[(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]`?/.exec(ln);
          if (hm) {
            const parsed = parseTimestampToken(hm[1]);
            if (parsed !== null) headingTsByLine.set(lineNo, parsed);
          } else {
            headingTsByLine.set(lineNo, null);
          }
        }
      }
      if (nl < s.length) lineStarts.push(nl + 1);
      pos = nl + 1;
      lineNo++;
    }
    return { lineStarts, headingTsByLine };
  }

  function lineNumberFromIndex(lineIndex, offset) {
    const starts = lineIndex && lineIndex.lineStarts;
    if (!starts || !starts.length) return 1;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (starts[mid] <= offset) lo = mid + 1;
      else hi = mid - 1;
    }
    return Math.max(1, hi + 1);
  }

  function lineNumberAt(text, offset, lineIndex) {
    if (lineIndex && lineIndex.lineStarts) return lineNumberFromIndex(lineIndex, offset);
    let line = 1;
    for (let i = 0; i < offset && i < text.length; i++) {
      if (text.charCodeAt(i) === 10) line++;
    }
    return line;
  }

  function parseTimestampToken(raw) {
    const s = String(raw || "").trim().replace(",", ".");
    const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(s);
    if (!m) return null;
    const hrs = m[1] ? parseInt(m[1], 10) : 0;
    const mins = parseInt(m[2], 10);
    const secs = parseInt(m[3], 10);
    const ms = m[4] ? parseInt(m[4].padEnd(3, "0"), 10) : 0;
    return hrs * 3600 + mins * 60 + secs + ms / 1000;
  }

  function findPrecedingHeadingTimestampSec(text, offset, lineIndex) {
    if (lineIndex && lineIndex.headingTsByLine) {
      const curLine = lineNumberFromIndex(lineIndex, offset);
      for (let ln = curLine; ln >= Math.max(1, curLine - 4); ln--) {
        if (lineIndex.headingTsByLine.has(ln)) {
          return lineIndex.headingTsByLine.get(ln);
        }
      }
      return null;
    }
    const before = String(text || "").slice(0, offset);
    const lines = before.split("\n");
    for (let li = lines.length - 1; li >= Math.max(0, lines.length - 5); li--) {
      const ln = lines[li];
      if (/^\s*#{1,6}\s+/.test(ln)) {
        const hm = /`?\[(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]`?/.exec(ln);
        return hm ? parseTimestampToken(hm[1]) : null;
      }
    }
    return null;
  }

  function parseLineTimestampMeta(lineText, fullText, offset, lineIndex) {
    const rangeM = /`?\[(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*[-–—]\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]`?/.exec(lineText);
    let startSec = null;
    let endSec = null;
    if (rangeM) {
      startSec = parseTimestampToken(rangeM[1]);
      endSec = parseTimestampToken(rangeM[2]);
    } else {
      const singleM = /`?\[(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]`?/.exec(lineText);
      if (singleM) startSec = parseTimestampToken(singleM[1]);
    }
    if (startSec === null && fullText && typeof offset === "number") {
      startSec = findPrecedingHeadingTimestampSec(fullText, offset, lineIndex);
      if (startSec !== null) endSec = startSec + 5;
    }
    let speaker = "";
    const spM = /(?:^\s*[-*]?\s*|`?\]`?\s*)\*\*([^*:\n]{1,60}):?\*\*:?/.exec(lineText);
    if (spM) speaker = spM[1].trim();
    return { startSec, endSec, speaker };
  }

  function stripSimpleHtml(str) {
    return String(str || "")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  function parseTrailingCodes(tailText) {
    const codes = [];
    const seen = new Set();
    const add = (raw) => {
      const norm = normalizeCodePath(raw);
      if (!norm) return;
      const key = norm.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        codes.push(norm);
      }
    };

    const chipRe = /data-(?:tnt-)?subcode\s*=\s*["']([^"']+)["']/gi;
    let cm;
    while ((cm = chipRe.exec(tailText)) !== null) {
      add(cm[1]);
    }

    // Remove HTML tags from tail before scanning #tags so hex colors in style="" never match
    const plainTail = tailText.replace(/<[^>]+>/g, " ");
    const tagRe = /(^|[\s,;(])#([\p{L}\p{N}_][\p{L}\p{N}_\-/:]*)/gu;
    let tm;
    while ((tm = tagRe.exec(plainTail)) !== null) {
      const rawTag = tm[2];
      if (!rawTag) continue;
      // Ignore pure hex color literals or pure numbers
      if (isHexOrNumericToken(rawTag)) continue;
      add(rawTag);
    }

    return codes;
  }

  function extractLineWindow(text, startIdx, endIdx) {
    const lineStart = text.lastIndexOf("\n", Math.max(0, startIdx - 1)) + 1;
    let lineEnd = text.indexOf("\n", endIdx);
    if (lineEnd < 0) lineEnd = text.length;
    return {
      lineText: text.slice(lineStart, lineEnd).replace(/\r$/, ""),
      afterOnLine: text.slice(endIdx, Math.min(lineEnd, endIdx + 160)),
    };
  }

  const LEGACY_CLASS_SLOT_MAP = {
    "hl-yellow": 1,
    "hl-orange": 2,
    "hl-red": 3,
    "hl-green": 4,
    "hl-blue": 5,
    "hl-violet": 6,
    "hl-purple": 6,
    "hl-magenta": 7,
    "hl-pink": 7,
    "hl-slate": 8,
    "hl-gray": 8,
    "hl-grey": 8,
    "hl-white": 9,
  };

  function inferSlotNumFromAttrs(attrs) {
    const s = String(attrs || "");
    const slotMatch = /data-(?:taxonomy\s*=\s*["']?slot-|tnt-slot\s*=\s*["']?|slot\s*=\s*["']?)([1-9])["']?/i.exec(s);
    if (slotMatch) return parseInt(slotMatch[1], 10);
    const clsSlotMatch = /\b(?:hl|hltr|ul)-slot-([1-9])\b|\btnt-s([1-9])\b/i.exec(s);
    if (clsSlotMatch) return parseInt(clsSlotMatch[1] || clsSlotMatch[2], 10);
    const legacyMatch = /\b(hl-(?:yellow|orange|red|green|blue|violet|purple|magenta|pink|slate|gray|grey|white))\b/i.exec(s);
    if (legacyMatch) return LEGACY_CLASS_SLOT_MAP[legacyMatch[1].toLowerCase()] || null;
    return null;
  }

  function extractCodedSegmentsFromMarkdown(markdown, docMeta) {
    const text = String(markdown || "");
    const meta = docMeta && typeof docMeta === "object" ? docMeta : {};
    const docPath = String(meta.docPath || meta.path || "untitled.md");
    const docTitle = String(meta.docTitle || meta.title || docPath.replace(/\.md$/i, "").split("/").pop() || "Untitled");
    const docOrder = typeof meta.docOrder === "number" ? meta.docOrder : 0;
    const includeMarks = meta.ingestNotetakerMarks !== false;

    const protectedRanges = computeProtectedRanges(text);
    const lineIndex = buildDocumentLineIndex(text);
    const segments = [];
    const claimedRanges = [];
    const overlapsClaimed = (s, e) => {
      for (let i = 0; i < claimedRanges.length; i++) {
        if (s < claimedRanges[i].end && e > claimedRanges[i].start) return true;
      }
      return false;
    };

    // 1. Taxonomy Note-Taker <mark ...>excerpt</mark> and <u ...>excerpt</u>
    if (includeMarks) {
      const markRe = /<(mark|u)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
      let m;
      while ((m = markRe.exec(text)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (isInProtectedRange(protectedRanges, start, end)) continue;
        const tagKind = String(m[1] || "mark").toLowerCase();
        const attrs = m[2] || "";
        const excerpt = stripSimpleHtml(m[3]).trim();
        if (!excerpt) continue;

        const slotNum = inferSlotNumFromAttrs(attrs);

        const win = extractLineWindow(text, start, end);
        const attrCodes = [];
        const attrSubRe = /data-(?:tnt-)?subcode\s*=\s*["']([^"']+)["']/gi;
        let asm;
        while ((asm = attrSubRe.exec(attrs)) !== null) {
          const normAttr = normalizeCodePath(asm[1]);
          if (normAttr) attrCodes.push(normAttr);
        }
        const trailingCodes = parseTrailingCodes(win.afterOnLine);
        const codes = [];
        const seenCode = new Set();
        for (const c of attrCodes.concat(trailingCodes)) {
          const lk = c.toLowerCase();
          if (!seenCode.has(lk)) {
            seenCode.add(lk);
            codes.push(c);
          }
        }
        if (slotNum != null) {
          const slotCode = `slot-${slotNum}`;
          if ((codes.length === 0 || meta.includeSlotCode === true) && !seenCode.has(slotCode)) {
            seenCode.add(slotCode);
            codes.push(slotCode);
          }
        }
        if (codes.length === 0) continue;

        const ts = parseLineTimestampMeta(win.lineText, text, start, lineIndex);
        const lineNumber = lineNumberAt(text, start, lineIndex);
        const id = `${docPath}:${lineNumber}:${start}:${tagKind === "u" ? "underline" : "mark"}`;
        claimedRanges.push({ start, end });
        segments.push({
          id,
          docPath,
          docTitle,
          docOrder,
          startOffset: start,
          endOffset: end,
          lineNumber,
          text: excerpt,
          codes,
          slotNum,
          origin: tagKind === "u" ? "notetaker-underline" : "notetaker-mark",
          timestampStartSec: ts.startSec,
          timestampEndSec: ts.endSec,
          speaker: ts.speaker,
        });
      }
    }

    // 2. Standalone plain-Markdown ==excerpt== #code/subcode
    const hlRe = /==([^\n=][\s\S]*?[^\n=]|[^\n=])==/g;
    let hm;
    while ((hm = hlRe.exec(text)) !== null) {
      const start = hm.index;
      const end = start + hm[0].length;
      if (isInProtectedRange(protectedRanges, start, end)) continue;
      if (overlapsClaimed(start, end)) continue;
      const excerpt = String(hm[1] || "").trim();
      if (!excerpt) continue;

      const win = extractLineWindow(text, start, end);
      // Only take tags directly trailing this highlight before the next == or line end
      const nextHlIdx = win.afterOnLine.indexOf("==");
      const tailSlice = nextHlIdx >= 0 ? win.afterOnLine.slice(0, nextHlIdx) : win.afterOnLine;
      const codes = parseTrailingCodes(tailSlice);
      if (codes.length === 0) continue;

      const ts = parseLineTimestampMeta(win.lineText, text, start, lineIndex);
      const lineNumber = lineNumberAt(text, start, lineIndex);
      const id = `${docPath}:${lineNumber}:${start}:md`;
      claimedRanges.push({ start, end });
      segments.push({
        id,
        docPath,
        docTitle,
        docOrder,
        startOffset: start,
        endOffset: end,
        lineNumber,
        text: excerpt,
        codes,
        slotNum: null,
        origin: "markdown-highlight",
        timestampStartSec: ts.startSec,
        timestampEndSec: ts.endSec,
        speaker: ts.speaker,
      });
    }

    // 3. Timestamped transcript lines carrying trailing #code tags without == or <mark>
    const blockProtectedRanges = protectedRanges.filter((r) => r.kind === "frontmatter" || r.kind === "fence");
    let pos = 0;
    let lineNo = 1;
    while (pos < text.length) {
      let nl = text.indexOf("\n", pos);
      if (nl < 0) nl = text.length;
      const rawLine = text.slice(pos, nl).replace(/\r$/, "");
      const lineEnd = nl;
      if (!isInProtectedRange(blockProtectedRanges, pos, Math.max(pos + 1, lineEnd)) && !/^\s*#{1,6}\s+/.test(rawLine)) {
        const ts = parseLineTimestampMeta(rawLine, text, pos, lineIndex);
        if (ts.startSec !== null && !overlapsClaimed(pos, lineEnd)) {
          const lineWithoutInlineCode = rawLine.replace(/`[^`]*`/g, " ");
          const codes = parseTrailingCodes(lineWithoutInlineCode);
          if (codes.length > 0) {
            const cleanText = rawLine
              .replace(/^[-*]\s*/, "")
              .replace(/\[\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?(?:\s*[-–—]\s*\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)?\]\s*/, "")
              .replace(/(^|\s)#[\p{L}\p{N}_][\p{L}\p{N}_\-/:]*/gu, "")
              .trim();
            if (cleanText) {
              segments.push({
                id: `${docPath}:${lineNo}:${pos}:cue`,
                docPath,
                docTitle,
                docOrder,
                startOffset: pos,
                endOffset: lineEnd,
                lineNumber: lineNo,
                text: cleanText,
                codes,
                slotNum: null,
                origin: "transcript-cue",
                timestampStartSec: ts.startSec,
                timestampEndSec: ts.endSec,
                speaker: ts.speaker,
              });
            }
          }
        }
      }
      pos = nl + 1;
      lineNo++;
    }

    segments.sort((a, b) => a.startOffset - b.startOffset);
    return segments;
  }

  function buildCodebookTree(segments, codeDefs) {
    const defs = codeDefs && typeof codeDefs === "object" ? codeDefs : {};
    const nodeMap = new Map();

    const ensureNode = (rawPath) => {
      const norm = normalizeCodePath(rawPath);
      if (!norm) return null;
      const parts = norm.split("/");
      let parentPath = "";
      let current = null;
      for (let i = 0; i < parts.length; i++) {
        const fullPath = parentPath ? `${parentPath}/${parts[i]}` : parts[i];
        const key = fullPath.toLowerCase();
        if (!nodeMap.has(key)) {
          const def = defs[fullPath] || defs[key] || {};
          const slotMatch = /^slot-([1-9])$/i.exec(fullPath);
          const fallbackColor = slotMatch
            ? SLOT_DEFAULT_COLORS[parseInt(slotMatch[1], 10)]
            : deterministicColor(fullPath);
          nodeMap.set(key, {
            path: fullPath,
            key,
            name: parts[i],
            parentPath,
            depth: i,
            color: normalizeHexColor(def.color) || fallbackColor,
            description: typeof def.description === "string" ? def.description : "",
            directCount: 0,
            subtreeCount: 0,
            docCount: 0,
            _directDocs: new Set(),
            _subtreeSegs: new Set(),
            _subtreeDocs: new Set(),
            children: [],
          });
        }
        current = nodeMap.get(key);
        parentPath = fullPath;
      }
      return current;
    };

    // Seed explicit code definitions even if 0 segments currently use them
    const defKeys = Object.keys(defs);
    for (let i = 0; i < defKeys.length; i++) {
      ensureNode(defKeys[i]);
    }

    const segList = Array.isArray(segments) ? segments : [];
    for (let i = 0; i < segList.length; i++) {
      const seg = segList[i];
      if (!seg || !Array.isArray(seg.codes)) continue;
      const segKey = seg.id || `${seg.docPath}:${i}`;
      const seenDirect = new Set();
      for (let j = 0; j < seg.codes.length; j++) {
        const node = ensureNode(seg.codes[j]);
        if (!node) continue;
        if (!seenDirect.has(node.key)) {
          seenDirect.add(node.key);
          node.directCount++;
          node._directDocs.add(seg.docPath);
        }
        // Roll up to node and all ancestors without double-counting the same segment
        let walkKey = node.key;
        while (walkKey) {
          const anc = nodeMap.get(walkKey);
          if (!anc) break;
          anc._subtreeSegs.add(segKey);
          anc._subtreeDocs.add(seg.docPath);
          walkKey = anc.parentPath ? anc.parentPath.toLowerCase() : "";
        }
      }
    }

    const roots = [];
    for (const node of nodeMap.values()) {
      node.subtreeCount = node._subtreeSegs.size;
      node.docCount = node._subtreeDocs.size;
      delete node._directDocs;
      delete node._subtreeSegs;
      delete node._subtreeDocs;
      if (!node.parentPath) {
        roots.push(node);
      } else {
        const parent = nodeMap.get(node.parentPath.toLowerCase());
        if (parent) parent.children.push(node);
      }
    }

    const sortNodes = (arr) => {
      arr.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      for (let i = 0; i < arr.length; i++) sortNodes(arr[i].children);
    };
    sortNodes(roots);
    return roots;
  }

  function flattenCodebookTree(roots) {
    const out = [];
    const walk = (arr) => {
      if (!Array.isArray(arr)) return;
      for (let i = 0; i < arr.length; i++) {
        out.push(arr[i]);
        walk(arr[i].children);
      }
    };
    walk(roots);
    return out;
  }

  function dedupeAdjacentTagsOnLine(line) {
    const seen = new Set();
    return line.replace(/(^|[\s,;(])#([\p{L}\p{N}_][\p{L}\p{N}_\-/:]*)/gu, (match, pre, tag) => {
      if (isHexOrNumericToken(tag)) return match;
      const norm = normalizeCodePath(tag);
      if (!norm) return match;
      const key = norm.toLowerCase();
      if (seen.has(key)) return /^\s+$/.test(pre) ? "" : pre;
      seen.add(key);
      return `${pre}#${norm}`;
    }).replace(/[ \t]{2,}/g, (spaces, idx) => (idx === 0 ? spaces : " "));
  }

  function collectExistingCodesFromDocs(documents) {
    const set = new Set();
    for (let i = 0; i < documents.length; i++) {
      const segs = extractCodedSegmentsFromMarkdown(documents[i].content, { docPath: documents[i].path });
      for (let j = 0; j < segs.length; j++) {
        for (let k = 0; k < segs[j].codes.length; k++) {
          set.add(segs[j].codes[k].toLowerCase());
        }
      }
    }
    return set;
  }

  function rewriteFrontmatterCodes(fmRaw, rewriter) {
    let changed = 0;
    const lines = fmRaw.split("\n");
    let inQsCodes = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const inlineM = /^(\s*qs_codes\s*:\s*\[)([^\]]*)(\]\s*\r?)$/.exec(line);
      if (inlineM) {
        inQsCodes = false;
        const items = inlineM[2].split(",").map((p) => p.trim()).filter(Boolean);
        const nextItems = [];
        const seen = new Set();
        let lineChanged = false;
        for (let j = 0; j < items.length; j++) {
          const clean = items[j].replace(/^["']|["']$/g, "");
          const next = rewriter(clean);
          if (next !== clean) {
            changed++;
            lineChanged = true;
          }
          const key = next.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            nextItems.push(next);
          }
        }
        if (lineChanged) {
          lines[i] = `${inlineM[1]}${nextItems.map((x) => `"${x}"`).join(", ")}${inlineM[3]}`;
        }
        continue;
      }
      if (/^\s*qs_codes\s*:\s*$/.test(line)) {
        inQsCodes = true;
        continue;
      }
      if (inQsCodes) {
        const listM = /^(\s*-\s*)(["']?)([^"'\r]+)(\2\s*\r?)$/.exec(line);
        if (listM) {
          const next = rewriter(listM[3].trim());
          if (next !== listM[3].trim()) {
            changed++;
            lines[i] = `${listM[1]}${listM[2]}${next}${listM[4]}`;
          }
        } else if (line.trim() !== "") {
          inQsCodes = false;
        }
      }
    }
    return { text: lines.join("\n"), changed };
  }

  function planCodeRenameOrMerge(documents, sourceCode, targetCode, opts) {
    const src = normalizeCodePath(sourceCode);
    const tgt = normalizeCodePath(targetCode);
    const options = opts && typeof opts === "object" ? opts : {};
    const cascade = options.cascade !== false;
    if (!src || !tgt) {
      throw new Error("Both source and target code paths must be valid.");
    }
    if (src.toLowerCase() === tgt.toLowerCase()) {
      throw new Error("Target code path must differ from source code path.");
    }

    const docs = Array.isArray(documents) ? documents : [];
    const existing =
      options.existingCodes instanceof Set
        ? options.existingCodes
        : Array.isArray(options.existingCodes)
        ? new Set(options.existingCodes.map((c) => String(c || "").toLowerCase()))
        : collectExistingCodesFromDocs(docs);
    const isMerge = existing.has(tgt.toLowerCase());
    const collisionWarning = isMerge
      ? `Target "${tgt}" already exists in the vault. Merging will combine segments and deduplicate identical tags.`
      : "";

    const rewriter = (raw) => rewriteCodeWithPrefix(raw, src, tgt, cascade);
    const tagRe = /(^|[\s,;(])#([\p{L}\p{N}_][\p{L}\p{N}_\-/:]*)/gu;
    const chipRe = /(data-(?:tnt-)?subcode\s*=\s*["'])([^"']+)(["'])/gi;
    const srcLeadToken = String(src.split(/[\/\-_:]+/)[0] || "").toLowerCase();

    const fileDiffs = [];
    let totalReplacements = 0;

    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i];
      if (!doc || typeof doc.content !== "string") continue;
      const original = doc.content;
      if (srcLeadToken && original.toLowerCase().indexOf(srcLeadToken) === -1) {
        continue;
      }
      const protectedRanges = computeProtectedRanges(original);
      const fm = getFrontmatterRange(original);
      let fileReplacements = 0;
      const beforeSnippets = [];
      const afterSnippets = [];

      let nextContent = original;
      let bodyStart = 0;
      let fmPart = "";

      if (fm) {
        const fmRes = rewriteFrontmatterCodes(original.slice(0, fm.end), rewriter);
        fmPart = fmRes.text;
        fileReplacements += fmRes.changed;
        if (fmRes.changed > 0) {
          beforeSnippets.push("(frontmatter) qs_codes");
          afterSnippets.push(`(frontmatter) ${src} → ${tgt}`);
        }
        bodyStart = fm.end;
      }

      const bodyLines = original.slice(bodyStart).split("\n");
      let cursor = bodyStart;
      for (let li = 0; li < bodyLines.length; li++) {
        const line = bodyLines[li];
        const lineStart = cursor;
        cursor += line.length + 1;
        if (isInProtectedRange(protectedRanges, lineStart, lineStart + Math.max(1, line.length))) {
          continue;
        }
        if (line.indexOf("#") === -1 && line.indexOf("subcode") === -1 && line.indexOf("SUBCODE") === -1) {
          continue;
        }
        // Rewrite only unprotected substrings inside this line (skip inline code spans)
        let lineChanged = false;
        let outLine = "";
        let chIdx = 0;
        while (chIdx < line.length) {
          const abs = lineStart + chIdx;
          if (isInProtectedRange(protectedRanges, abs, abs + 1)) {
            let end = chIdx + 1;
            while (end < line.length && isInProtectedRange(protectedRanges, lineStart + end, lineStart + end + 1)) {
              end++;
            }
            outLine += line.slice(chIdx, end);
            chIdx = end;
            continue;
          }
          let end = chIdx + 1;
          while (end < line.length && !isInProtectedRange(protectedRanges, lineStart + end, lineStart + end + 1)) {
            end++;
          }
          let seg = line.slice(chIdx, end);
          seg = seg.replace(chipRe, (match, pre, val, post) => {
            const nextVal = rewriter(val);
            if (nextVal !== val) {
              fileReplacements++;
              lineChanged = true;
              return `${pre}${nextVal}${post}`;
            }
            return match;
          });
          seg = seg.replace(tagRe, (match, pre, val) => {
            if (isHexOrNumericToken(val)) return match;
            const normVal = normalizeCodePath(val);
            if (!normVal) return match;
            const nextVal = rewriter(normVal);
            if (nextVal.toLowerCase() !== normVal.toLowerCase()) {
              fileReplacements++;
              lineChanged = true;
              return `${pre}#${nextVal}`;
            }
            return match;
          });
          outLine += seg;
          chIdx = end;
        }
        if (lineChanged) {
          const cleaned = isMerge ? dedupeAdjacentTagsOnLine(outLine) : outLine;
          bodyLines[li] = cleaned;
          if (beforeSnippets.length < 5) {
            beforeSnippets.push(line.replace(/\r$/, "").trim().slice(0, 140));
            afterSnippets.push(cleaned.replace(/\r$/, "").trim().slice(0, 140));
          }
        }
      }

      if (fileReplacements > 0) {
        nextContent = fmPart + bodyLines.join("\n");
        totalReplacements += fileReplacements;
        fileDiffs.push({
          path: doc.path,
          count: fileReplacements,
          beforeSnippets,
          afterSnippets,
          nextContent,
        });
      }
    }

    return {
      mode: isMerge ? "merge" : "rename",
      sourceCode: src,
      targetCode: tgt,
      collisionWarning,
      filesAffected: fileDiffs.length,
      totalReplacements,
      fileDiffs,
    };
  }

  function planCodeSplit(documents, sourceCode, assignments, opts) {
    const src = normalizeCodePath(sourceCode);
    if (!src) throw new Error("Source code path is invalid.");
    const options = opts && typeof opts === "object" ? opts : {};
    const keepParent = Boolean(options.keepParent);
    const assignMap = assignments && typeof assignments === "object" ? assignments : {};
    const docs = Array.isArray(documents) ? documents : [];

    const validTargets = new Set();
    const targetBySegId = new Map();
    const assignKeys = Object.keys(assignMap);
    for (let i = 0; i < assignKeys.length; i++) {
      const segId = assignKeys[i];
      const normTgt = normalizeCodePath(assignMap[segId]);
      if (!normTgt) continue;
      targetBySegId.set(segId, normTgt);
      validTargets.add(normTgt);
    }

    const includeSubcodes = Boolean(options && options.includeSubcodes);
    const fileDiffs = [];
    let totalReplacements = 0;

    if (!targetBySegId.size) {
      return {
        sourceCode: src,
        targetCodes: [],
        keepParent,
        filesAffected: 0,
        totalReplacements: 0,
        fileDiffs: [],
      };
    }

    // Pre-filter documents by assigned segment paths so live CodeSplitModal dry-runs stay O(touched docs)
    const assignedDocPaths = new Set();
    let allKeysHavePathPrefix = true;
    for (const segId of targetBySegId.keys()) {
      const mPath = /^(.*):\d+:\d+:[a-z-]+$/.exec(segId);
      if (mPath && mPath[1]) {
        assignedDocPaths.add(mPath[1]);
      } else {
        allKeysHavePathPrefix = false;
      }
    }

    const srcSepPat = src.split("/").map(escapeRegex).join("(?:\\/|::)");
    const srcTagRe = includeSubcodes
      ? new RegExp(`(^|[\\s,;(])#(${srcSepPat}(?:(?:\\/|::)[^\\s,;).!?]+)?)(?=$|[\\s,;).!?])`, "giu")
      : new RegExp(`(^|[\\s,;(])#(${srcSepPat})(?=$|[\\s,;).!?])`, "giu");
    const chipSubcodeRe = /(data-(?:tnt-)?subcode\s*=\s*["'])([^"']+)(["'])/gi;
    const matchesSourceCode = (rawCode) => {
      const n = normalizeCodePath(rawCode);
      if (!n) return false;
      const nl = n.toLowerCase();
      const sl = src.toLowerCase();
      return nl === sl || (includeSubcodes && nl.startsWith(sl + "/"));
    };

    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i];
      if (!doc || typeof doc.content !== "string") continue;
      if (allKeysHavePathPrefix && doc.path && !assignedDocPaths.has(doc.path)) continue;
      const original = doc.content;
      const segs = extractCodedSegmentsFromMarkdown(original, { docPath: doc.path });
      if (!segs.length) continue;

      // Sort all segments in document order so we know each segment's non-overlapping trailing window
      const sortedSegs = segs.slice().sort((a, b) => (a.startOffset || 0) - (b.startOffset || 0));
      const protectedRanges = computeProtectedRanges(original);
      const pendingEdits = [];
      for (let s = 0; s < sortedSegs.length; s++) {
        const seg = sortedSegs[s];
        const target = targetBySegId.get(seg.id);
        if (!target || target.toLowerCase() === src.toLowerCase()) continue;
        const segStart = Math.max(0, Number(seg.startOffset) || 0);
        const segEnd = Math.max(segStart, Number(seg.endOffset) || segStart);
        let lineEnd = original.indexOf("\n", segEnd);
        if (lineEnd < 0) lineEnd = original.length;
        // Stop before the next segment on the same line so multi-segment lines never cross-contaminate
        let windowEnd = lineEnd;
        if (s + 1 < sortedSegs.length) {
          const nextStart = Number(sortedSegs[s + 1].startOffset) || 0;
          if (nextStart >= segEnd && nextStart < windowEnd) {
            windowEnd = nextStart;
          }
        }
        pendingEdits.push({ seg, segStart, segEnd, windowEnd, target });
      }
      if (!pendingEdits.length) continue;

      let nextContent = original;
      const beforeSnippets = [];
      const afterSnippets = [];
      let fileCount = 0;

      // Apply character-range edits in descending offset order so earlier offsets remain exact
      for (let eIdx = pendingEdits.length - 1; eIdx >= 0; eIdx--) {
        const { segStart, segEnd, windowEnd, target } = pendingEdits[eIdx];
        const slice = nextContent.slice(segStart, windowEnd);
        let replaced = false;

        // 1. Replace matching trailing #tag inside [segStart, windowEnd] (outside protected ranges)
        srcTagRe.lastIndex = 0;
        let mTag;
        let bestTagMatch = null;
        while ((mTag = srcTagRe.exec(slice)) !== null) {
          const preLen = mTag[1] ? mTag[1].length : 0;
          const absTagStart = segStart + mTag.index + preLen;
          const absTagEnd = segStart + mTag.index + mTag[0].length;
          if (isInProtectedRange(protectedRanges, absTagStart, absTagEnd)) continue;
          bestTagMatch = { absTagStart, absTagEnd };
          break;
        }

        let updatedSlice = slice;
        if (bestTagMatch) {
          const relStart = bestTagMatch.absTagStart - segStart;
          const relEnd = bestTagMatch.absTagEnd - segStart;
          const repText = keepParent ? `#${src} #${target}` : `#${target}`;
          updatedSlice = slice.slice(0, relStart) + repText + slice.slice(relEnd);
          replaced = true;
        }

        // 2. Also update matching data-tnt-subcode / data-subcode attributes within the segment
        chipSubcodeRe.lastIndex = 0;
        let chipChanged = false;
        const afterChip = updatedSlice.replace(chipSubcodeRe, (full, p1, val, p3, off) => {
          const absPos = segStart + off;
          if (isInProtectedRange(protectedRanges, absPos, absPos + full.length)) return full;
          if (!matchesSourceCode(val)) return full;
          chipChanged = true;
          if (keepParent) return full;
          return `${p1}${target}${p3}`;
        });
        if (chipChanged) {
          updatedSlice = afterChip;
          if (keepParent && !bestTagMatch) {
            updatedSlice = updatedSlice.replace(/(\s*)$/, ` #${target}$1`);
          }
          replaced = true;
        }

        if (replaced && updatedSlice !== slice) {
          // Dedupe tags only on the touched tail line while preserving punctuation
          const closingLineStart = nextContent.lastIndexOf("\n", Math.max(0, segEnd - 1)) + 1;
          const beforeLine = nextContent.slice(closingLineStart, windowEnd).replace(/\r$/, "").trim();
          nextContent = nextContent.slice(0, segStart) + updatedSlice + nextContent.slice(windowEnd);
          const newLineEnd = nextContent.indexOf("\n", closingLineStart);
          const curEnd = newLineEnd < 0 ? nextContent.length : newLineEnd;
          const touchedLine = nextContent.slice(closingLineStart, curEnd);
          const dedupedLine = dedupeAdjacentTagsOnLine(touchedLine);
          if (dedupedLine !== touchedLine) {
            nextContent = nextContent.slice(0, closingLineStart) + dedupedLine + nextContent.slice(curEnd);
          }
          fileCount++;
          if (beforeSnippets.length < 5) {
            beforeSnippets.push(beforeLine.slice(0, 140));
            afterSnippets.push(dedupedLine.replace(/\r$/, "").trim().slice(0, 140));
          }
        }
      }

      if (fileCount > 0) {
        totalReplacements += fileCount;
        fileDiffs.push({
          path: doc.path,
          count: fileCount,
          beforeSnippets,
          afterSnippets,
          nextContent,
        });
      }
    }

    return {
      sourceCode: src,
      targetCodes: Array.from(validTargets).sort(),
      keepParent,
      filesAffected: fileDiffs.length,
      totalReplacements,
      fileDiffs,
    };
  }

  function parseYamlScalarList(fmRaw, key) {
    const lines = fmRaw.split("\n");
    const out = [];
    let inList = false;
    const keyRe = new RegExp(`^\\s*${escapeRegex(key)}\\s*:\\s*(.*)$`);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].replace(/\r$/, "");
      const m = keyRe.exec(line);
      if (m) {
        const rest = m[1].trim();
        if (rest.startsWith("[") && rest.endsWith("]")) {
          const inner = rest.slice(1, -1);
          inner.split(",").forEach((p) => {
            const c = p.trim().replace(/^["']|["']$/g, "");
            if (c) out.push(c);
          });
          return out;
        }
        if (rest) {
          out.push(rest.replace(/^["']|["']$/g, ""));
          return out;
        }
        inList = true;
        continue;
      }
      if (inList) {
        const lm = /^\s*-\s*(["']?)([^"']+)\1\s*$/.exec(line);
        if (lm) out.push(lm[2].trim());
        else if (line.trim() !== "") break;
      }
    }
    return out;
  }

  function parseYamlScalar(fmRaw, key) {
    const re = new RegExp(`^\\s*${escapeRegex(key)}\\s*:\\s*(.+?)\\s*$`, "m");
    const m = re.exec(fmRaw);
    if (!m) return "";
    return m[1].replace(/\r$/, "").trim().replace(/^["']|["']$/g, "");
  }

  function parseAnalyticalMemo(markdown, filePath) {
    const text = String(markdown || "");
    const pathStr = String(filePath || "");
    const memos = [];
    const fm = getFrontmatterRange(text);
    const body = fm ? text.slice(fm.end) : text;

    if (fm && parseYamlScalar(fm.raw, "qs_type").toLowerCase() === "analytical-memo") {
      const titleMatch = /^#\s+(.+)$/m.exec(body);
      const title =
        parseYamlScalar(fm.raw, "title") ||
        (titleMatch ? titleMatch[1].trim() : pathStr.replace(/\.md$/i, "").split("/").pop() || "Memo");
      const rawCodeList = [
        ...parseYamlScalarList(fm.raw, "qs_codes"),
        ...parseYamlScalarList(fm.raw, "linked_codes"),
      ];
      const codes = Array.from(new Set(rawCodeList.map((c) => normalizeCodePath(c)).filter(Boolean)));
      const rawSources = [
        ...parseYamlScalarList(fm.raw, "qs_sources"),
        ...parseYamlScalarList(fm.raw, "linked_sources"),
      ];
      const sources = Array.from(new Set(rawSources));
      const bodyClean = body.replace(/^#\s+.+\r?\n?/, "").trim();
      memos.push({
        id: parseYamlScalar(fm.raw, "qs_id") || `memo:${pathStr}`,
        kind: "standalone",
        filePath: pathStr,
        lineNumber: 1,
        title,
        codes,
        sources,
        created: parseYamlScalar(fm.raw, "qs_created") || parseYamlScalar(fm.raw, "created"),
        updated: parseYamlScalar(fm.raw, "qs_updated") || parseYamlScalar(fm.raw, "updated"),
        excerpt: bodyClean.slice(0, 260),
        body: bodyClean,
      });
    }

    // Inline > [!memo] callouts anywhere outside code fences
    const protectedRanges = computeProtectedRanges(text);
    const lines = text.split("\n");
    let cursor = 0;
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const lineStart = cursor;
      cursor += rawLine.length + 1;
      if (isInProtectedRange(protectedRanges, lineStart, lineStart + Math.max(1, rawLine.length))) continue;
      const callM = /^\s*>\s*\[!memo\][+-]?\s*(.*)$/i.exec(rawLine.replace(/\r$/, ""));
      if (!callM) continue;
      const title = callM[1].trim() || "Inline analytical memo";
      const bodyLines = [];
      let j = i + 1;
      while (j < lines.length) {
        const nextLine = lines[j].replace(/\r$/, "");
        if (/^\s*>/.test(nextLine)) {
          bodyLines.push(nextLine.replace(/^\s*>\s?/, ""));
          j++;
        } else {
          break;
        }
      }
      const memoBody = bodyLines.join("\n").trim();
      const codes = parseTrailingCodes(`${title} ${memoBody}`);
      memos.push({
        id: `callout:${pathStr}:${i + 1}`,
        kind: "callout",
        filePath: pathStr,
        lineNumber: i + 1,
        title,
        codes,
        sources: [pathStr],
        created: "",
        updated: "",
        excerpt: memoBody.slice(0, 260),
        body: memoBody,
      });
    }

    return memos;
  }

  function buildAnalyticalMemoMarkdown(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const title = String(o.title || "Untitled analytical memo").trim();
    const nowIso = o.nowIso || new Date().toISOString();
    const id = String(o.id || `qs-memo-${hashString(`${title}:${nowIso}`).toString(16)}`);
    const codes = (Array.isArray(o.codes) ? o.codes : [])
      .map((c) => normalizeCodePath(c))
      .filter(Boolean);
    const sources = (Array.isArray(o.sources) ? o.sources : [])
      .map((s) => String(s || "").trim())
      .filter(Boolean);
    const body = String(o.body || "").trim();

    const lines = [
      "---",
      "qs_type: analytical-memo",
      `qs_id: "${id.replace(/"/g, '\\"')}"`,
      `title: "${title.replace(/"/g, '\\"')}"`,
      `qs_codes: [${codes.map((c) => `"${c}"`).join(", ")}]`,
      `qs_sources: [${sources.map((s) => `"${s.replace(/"/g, '\\"')}"`).join(", ")}]`,
      `qs_created: "${nowIso}"`,
      `qs_updated: "${nowIso}"`,
      "---",
      "",
      `# ${title}`,
      "",
      body || "Write analytical reflections, negative-case checks, and emerging links between codes here.",
      "",
    ];
    return lines.join("\n");
  }

  function computeCodeCooccurrence(segments, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const scope = options.scope === "document" ? "document" : "segment";
    const topN = Math.max(2, Math.min(32, parseInt(options.topN, 10) || 16));
    const minCount = Math.max(1, parseInt(options.minCount, 10) || 1);
    const segList = Array.isArray(segments) ? segments : [];

    const unitSets = [];
    const codeTotals = new Map();
    const canonicalLabel = new Map();

    if (scope === "document") {
      const byDoc = new Map();
      for (let i = 0; i < segList.length; i++) {
        const seg = segList[i];
        if (!seg || !Array.isArray(seg.codes)) continue;
        if (!byDoc.has(seg.docPath)) byDoc.set(seg.docPath, new Set());
        const set = byDoc.get(seg.docPath);
        for (let j = 0; j < seg.codes.length; j++) {
          const norm = normalizeCodePath(seg.codes[j]);
          if (!norm) continue;
          const k = norm.toLowerCase();
          if (!canonicalLabel.has(k)) canonicalLabel.set(k, norm);
          set.add(k);
        }
      }
      for (const s of byDoc.values()) unitSets.push(s);
    } else {
      const byLineBlock = new Map();
      let anonIdx = 0;
      for (let i = 0; i < segList.length; i++) {
        const seg = segList[i];
        if (!seg || !Array.isArray(seg.codes)) continue;
        const hasLineAnchor = Boolean(seg.docPath) && Number(seg.lineNumber) > 0;
        const blockKey = hasLineAnchor ? `${seg.docPath}::${Number(seg.lineNumber)}` : `__seg_${anonIdx++}`;
        if (!byLineBlock.has(blockKey)) byLineBlock.set(blockKey, new Set());
        const set = byLineBlock.get(blockKey);
        for (let j = 0; j < seg.codes.length; j++) {
          const norm = normalizeCodePath(seg.codes[j]);
          if (!norm) continue;
          const k = norm.toLowerCase();
          if (!canonicalLabel.has(k)) canonicalLabel.set(k, norm);
          set.add(k);
        }
      }
      for (const s of byLineBlock.values()) {
        if (s.size > 0) unitSets.push(s);
      }
    }

    for (let u = 0; u < unitSets.length; u++) {
      for (const k of unitSets[u]) {
        codeTotals.set(k, (codeTotals.get(k) || 0) + 1);
      }
    }

    const sortedCodes = Array.from(codeTotals.entries())
      .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
      .slice(0, topN)
      .map(([k]) => k);

    const n = sortedCodes.length;
    const idxMap = new Map();
    for (let i = 0; i < n; i++) idxMap.set(sortedCodes[i], i);

    const counts = Array.from({ length: n }, () => new Array(n).fill(0));
    const jaccard = Array.from({ length: n }, () => new Array(n).fill(0));
    let maxCount = 0;

    for (let u = 0; u < unitSets.length; u++) {
      const present = [];
      for (const k of unitSets[u]) {
        if (idxMap.has(k)) present.push(idxMap.get(k));
      }
      for (let a = 0; a < present.length; a++) {
        for (let b = 0; b < present.length; b++) {
          counts[present[a]][present[b]]++;
          if (present[a] !== present[b] && counts[present[a]][present[b]] > maxCount) {
            maxCount = counts[present[a]][present[b]];
          }
        }
      }
    }

    const pairs = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const union = counts[i][i] + counts[j][j] - counts[i][j];
        jaccard[i][j] = union > 0 ? Number((counts[i][j] / union).toFixed(3)) : 0;
        if (j > i && counts[i][j] >= minCount) {
          pairs.push({
            codeA: canonicalLabel.get(sortedCodes[i]),
            codeB: canonicalLabel.get(sortedCodes[j]),
            count: counts[i][j],
            jaccard: jaccard[i][j],
          });
        }
      }
    }
    pairs.sort((a, b) => (b.count - a.count) || (b.jaccard - a.jaccard));

    return {
      scope,
      codes: sortedCodes.map((k) => canonicalLabel.get(k)),
      counts,
      jaccard,
      maxCount: maxCount || (n > 0 ? Math.max(...counts.map((r, i) => r[i])) : 0),
      pairs,
    };
  }

  function matchCooccurringSegments(segments, codeA, codeB, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const scope = options.scope === "document" ? "document" : "segment";
    const segList = Array.isArray(segments) ? segments : [];
    const normA = (normalizeCodePath(codeA) || String(codeA || "").trim()).toLowerCase();
    const normB = (normalizeCodePath(codeB) || String(codeB || "").trim()).toLowerCase();
    if (!normA || !normB) return [];

    const segHas = (seg, targetLow) => {
      if (!seg || !Array.isArray(seg.codes)) return false;
      for (let i = 0; i < seg.codes.length; i++) {
        const c = (normalizeCodePath(seg.codes[i]) || String(seg.codes[i] || "").trim()).toLowerCase();
        if (c === targetLow) return true;
      }
      return false;
    };

    if (normA === normB) {
      return segList.filter((seg) => segHas(seg, normA));
    }

    if (scope === "document") {
      const docCodeMap = new Map();
      for (let i = 0; i < segList.length; i++) {
        const seg = segList[i];
        if (!seg || !Array.isArray(seg.codes)) continue;
        const dk = String(seg.docPath || "");
        if (!docCodeMap.has(dk)) docCodeMap.set(dk, new Set());
        const dSet = docCodeMap.get(dk);
        for (let j = 0; j < seg.codes.length; j++) {
          const c = (normalizeCodePath(seg.codes[j]) || String(seg.codes[j] || "").trim()).toLowerCase();
          if (c) dSet.add(c);
        }
      }
      const matchedDocs = new Set();
      for (const [dk, dSet] of docCodeMap.entries()) {
        if (dSet.has(normA) && dSet.has(normB)) matchedDocs.add(dk);
      }
      return segList.filter((seg) => {
        if (!seg || !matchedDocs.has(String(seg.docPath || ""))) return false;
        return segHas(seg, normA) || segHas(seg, normB);
      });
    }

    // scope === "segment": match single segments carrying both a & b AND segments sharing
    // the same (docPath, lineNumber) block where both a & b co-occur on that line/paragraph.
    const blockCodeMap = new Map();
    for (let i = 0; i < segList.length; i++) {
      const seg = segList[i];
      if (!seg || !Array.isArray(seg.codes)) continue;
      const hasLineAnchor = Boolean(seg.docPath) && Number(seg.lineNumber) > 0;
      if (!hasLineAnchor) continue;
      const bk = `${seg.docPath}::${Number(seg.lineNumber)}`;
      if (!blockCodeMap.has(bk)) blockCodeMap.set(bk, new Set());
      const bSet = blockCodeMap.get(bk);
      for (let j = 0; j < seg.codes.length; j++) {
        const c = (normalizeCodePath(seg.codes[j]) || String(seg.codes[j] || "").trim()).toLowerCase();
        if (c) bSet.add(c);
      }
    }

    const matchedBlocks = new Set();
    for (const [bk, bSet] of blockCodeMap.entries()) {
      if (bSet.has(normA) && bSet.has(normB)) matchedBlocks.add(bk);
    }

    return segList.filter((seg) => {
      const hasA = segHas(seg, normA);
      const hasB = segHas(seg, normB);
      if (hasA && hasB) return true;
      if (!hasA && !hasB) return false;
      const hasLineAnchor = Boolean(seg && seg.docPath) && Number(seg.lineNumber) > 0;
      if (!hasLineAnchor) return false;
      return matchedBlocks.has(`${seg.docPath}::${Number(seg.lineNumber)}`);
    });
  }

  function computeSlotDistribution(segments) {
    const distribution = {};
    const byNum = {};
    for (let n = 1; n <= 9; n++) {
      distribution[`slot-${n}`] = 0;
      byNum[String(n)] = 0;
    }
    const list = Array.isArray(segments) ? segments : [];
    let totalSlottedSegments = 0;
    for (let i = 0; i < list.length; i++) {
      const seg = list[i];
      if (!seg) continue;
      const matchedSlots = new Set();
      const sn = Number(seg.slotNum);
      if (Number.isInteger(sn) && sn >= 1 && sn <= 9) {
        matchedSlots.add(sn);
      }
      if (Array.isArray(seg.codes)) {
        for (let j = 0; j < seg.codes.length; j++) {
          const m = /^slot-([1-9])$/i.exec(String(seg.codes[j] || "").trim());
          if (m) matchedSlots.add(parseInt(m[1], 10));
        }
      }
      if (matchedSlots.size > 0) {
        totalSlottedSegments++;
        for (const slot of matchedSlots) {
          distribution[`slot-${slot}`]++;
          byNum[String(slot)]++;
        }
      }
    }
    let activeSlotsUsed = 0;
    for (let n = 1; n <= 9; n++) {
      if (distribution[`slot-${n}`] > 0) activeSlotsUsed++;
    }
    return {
      distribution,
      byNum,
      totalSlottedSegments,
      activeSlotsUsed,
    };
  }

  function computeQualitativeChronicleMetrics(index, settings, irbStoreCache) {
    const idx = index && typeof index === "object" ? index : {};
    const s = settings && typeof settings === "object" ? settings : {};
    const irb = irbStoreCache && typeof irbStoreCache === "object" ? irbStoreCache : {};
    const segList = Array.isArray(idx.segments) ? idx.segments : [];
    const codedSegments = segList.length;
    const analyticalMemos = Array.isArray(idx.memos) ? idx.memos.length : 0;
    const flatFromIndex = Array.isArray(idx.flatCodes) && idx.flatCodes.length > 0
      ? idx.flatCodes
      : flattenCodebookTree(Array.isArray(idx.codeTree) ? idx.codeTree : []);
    const codeKeySet = new Set();
    for (let i = 0; i < flatFromIndex.length; i++) {
      const p = normalizeCodePath(flatFromIndex[i] && (flatFromIndex[i].path || flatFromIndex[i]));
      if (p) codeKeySet.add(p.toLowerCase());
    }
    if (s.codeDefs && typeof s.codeDefs === "object") {
      const defKeys = Object.keys(s.codeDefs);
      for (let i = 0; i < defKeys.length; i++) {
        const p = normalizeCodePath(defKeys[i]);
        if (p) codeKeySet.add(p.toLowerCase());
      }
    }
    const codebookEntries = codeKeySet.size;
    const irbShieldRules = Array.isArray(irb.entries) ? irb.entries.length : 0;
    const irbArmed = Boolean(irb.enabled || irbShieldRules > 0);
    const hasRun = codedSegments > 0 || analyticalMemos > 0 || codebookEntries > 0 || irbShieldRules > 0;
    const slotSummary = computeSlotDistribution(segList);
    return {
      hasRun,
      irbArmed,
      metrics: {
        codebookEntries,
        codedSegments,
        analyticalMemos,
        irbShieldRules,
      },
      slotDistribution: slotSummary.distribution,
      slotCounts: slotSummary.byNum,
    };
  }

  function formatHeatmapCodeLabel(rawCode, maxChars) {
    const s = String(rawCode || "");
    const limit = Math.max(12, Number(maxChars) || 25);
    if (s.length <= limit) return s;
    if (s.includes("/")) {
      const segs = s.split("/").filter(Boolean);
      if (segs.length >= 2) {
        const root = segs[0];
        const leaf = segs[segs.length - 1];
        if (segs.length >= 3) {
          const midFull = `${root}/…/${leaf}`;
          if (midFull.length <= limit) return midFull;
        }
        const maxLeaf = Math.max(6, limit - 6);
        const leafKeep = leaf.length <= maxLeaf ? leaf : `${leaf.slice(0, maxLeaf - 1)}…`;
        const rem = limit - leafKeep.length - 2;
        if (rem >= 3) {
          return `${root.slice(0, Math.min(root.length, rem))}…/${leafKeep}`;
        }
        return `…/${leafKeep}`;
      }
    }
    return `${s.slice(0, limit - 1)}…`;
  }

  function makeInspectorPairKey(codeA, codeB) {
    const a = normalizeCodePath(codeA) || String(codeA || "").trim();
    const b = normalizeCodePath(codeB) || String(codeB || "").trim();
    if (!a) return "";
    if (!b || a === b) return `self::${a}`;
    return a < b ? `pair::${a}::${b}` : `pair::${b}::${a}`;
  }

  function summarizeMatrixInspectorModel(matrix, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const limitPairs = Math.max(1, Number(o.limitPairs) || 12);
    const limitFreqs = Math.max(1, Number(o.limitFreqs) || 10);
    const resolveColor = typeof o.resolveColor === "function" ? o.resolveColor : deterministicColor;
    const codes = matrix && Array.isArray(matrix.codes) ? matrix.codes : [];
    const counts = matrix && Array.isArray(matrix.counts) ? matrix.counts : [];
    const pairs = matrix && Array.isArray(matrix.pairs) ? matrix.pairs : [];
    const maxPairCount = Math.max(1, pairs.reduce((mx, p) => Math.max(mx, Number(p && p.count) || 0), 0));

    const topPairs = pairs.slice(0, limitPairs).map((p) => {
      const cnt = Math.max(0, Number(p.count) || 0);
      return {
        key: makeInspectorPairKey(p.codeA, p.codeB),
        codeA: p.codeA,
        codeB: p.codeB,
        count: cnt,
        intensityPct: Math.max(10, Math.min(100, Math.round((cnt / maxPairCount) * 100))),
        colorA: resolveColor(p.codeA),
        colorB: resolveColor(p.codeB),
        isSelf: p.codeA === p.codeB,
      };
    });

    const diag = codes
      .map((c, idx) => ({
        code: c,
        count: Math.max(0, Number(counts[idx] && counts[idx][idx]) || 0),
      }))
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
    const maxFreqCount = Math.max(1, diag[0] ? diag[0].count : 1);
    const topFreqs = diag.slice(0, limitFreqs).map((d) => ({
      key: makeInspectorPairKey(d.code, d.code),
      code: d.code,
      count: d.count,
      pct: Math.max(6, Math.min(100, Math.round((d.count / maxFreqCount) * 100))),
      color: resolveColor(d.code),
    }));

    return {
      totalPairs: pairs.length,
      totalCodes: diag.length,
      maxPairCount,
      maxFreqCount,
      topPairs,
      topFreqs,
    };
  }

  function upsertInspectorDetailTab(existingTabs, pairSpec, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const maxTabs = Math.max(2, Math.min(10, Number(o.maxTabs) || 6));
    const resolveColor = typeof o.resolveColor === "function" ? o.resolveColor : deterministicColor;
    const list = Array.isArray(existingTabs) ? existingTabs.filter((t) => t && t.key) : [];
    if (!pairSpec || !pairSpec.codeA) {
      return { tabs: list, activeKey: "", activeTab: null };
    }
    const codeA = String(pairSpec.codeA).trim();
    const codeB = String(pairSpec.codeB || pairSpec.codeA).trim();
    const isSelf = codeA === codeB;
    const key = makeInspectorPairKey(codeA, codeB);
    const entry = {
      key,
      codeA,
      codeB,
      isSelf,
      count: pairSpec.count != null ? Math.max(0, Number(pairSpec.count) || 0) : null,
      colorA: resolveColor(codeA),
      colorB: resolveColor(codeB),
      label: isSelf ? `#${formatHeatmapCodeLabel(codeA, 22)}` : `#${formatHeatmapCodeLabel(codeA, 15)} × #${formatHeatmapCodeLabel(codeB, 15)}`,
    };
    const idx = list.findIndex((t) => t.key === key);
    let next;
    if (idx >= 0) {
      next = list.slice();
      next[idx] = Object.assign({}, next[idx], entry, {
        count: entry.count != null ? entry.count : next[idx].count,
      });
      return { tabs: next, activeKey: key, activeTab: next[idx] };
    }
    next = [...list, entry];
    if (next.length > maxTabs) {
      next = next.slice(next.length - maxTabs);
    }
    return { tabs: next, activeKey: key, activeTab: entry };
  }

  function removeInspectorDetailTab(existingTabs, activeKey, keyToRemove) {
    const list = Array.isArray(existingTabs) ? existingTabs.filter((t) => t && t.key) : [];
    const idx = list.findIndex((t) => t.key === keyToRemove);
    if (idx < 0) {
      const cur = list.find((t) => t.key === activeKey) || null;
      return { tabs: list, activeKey: cur ? cur.key : "", activeTab: cur };
    }
    const next = list.filter((t) => t.key !== keyToRemove);
    if (activeKey !== keyToRemove) {
      const cur = next.find((t) => t.key === activeKey) || null;
      return { tabs: next, activeKey: cur ? cur.key : "", activeTab: cur };
    }
    return { tabs: next, activeKey: "", activeTab: null };
  }

  function renderCooccurrenceHeatmapSVG(matrix, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const isLight = options.theme === "light";
    const bg = isLight ? "#f8fafc" : "#0b101b";
    const border = isLight ? "#cbd5e1" : "#24324a";
    const fg = isLight ? "#0f172a" : "#e2e8f0";
    const muted = isLight ? "#475569" : "#94a3b8";
    const emptyCell = isLight ? "#ffffff" : "#111827";

    const codes = matrix && Array.isArray(matrix.codes) ? matrix.codes : [];
    const n = codes.length;
    if (n === 0) {
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 140" width="560" height="140" role="img" aria-label="Co-occurrence heatmap empty state">`,
        `<rect x="0.5" y="0.5" width="559" height="139" rx="10" fill="${bg}" stroke="${border}"/>`,
        `<text x="280" y="64" text-anchor="middle" fill="${fg}" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="600">No co-occurring codes yet</text>`,
        `<text x="280" y="86" text-anchor="middle" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="11.5">Tag excerpts with two or more #codes to populate the heatmap.</text>`,
        `</svg>`,
      ].join("");
    }

    const maxLabelChars = Number(options.maxLabelChars) > 10
      ? Math.round(Number(options.maxLabelChars))
      : (options.fullLabels ? 44 : 25);
    const renderedLabels = codes.map((c) => formatHeatmapCodeLabel(c, maxLabelChars));
    const maxLblLen = renderedLabels.reduce((mx, l) => Math.max(mx, l.length), 8);

    const cell = n > 12 ? 26 : 32;
    const labelLeft = Math.max(148, Math.min(options.fullLabels ? 312 : 208, Math.round(maxLblLen * 6.35) + 22));
    const labelTop = Math.max(112, Math.min(options.fullLabels ? 236 : 158, Math.round(maxLblLen * 4.65) + 24));
    let maxHeaderRight = 0;
    for (let k = 0; k < n; k++) {
      const colCx = labelLeft + k * cell + cell / 2;
      const proj = Math.round(renderedLabels[k].length * 5.2) + 26;
      if (colCx + proj > maxHeaderRight) maxHeaderRight = colCx + proj;
    }
    const width = Math.max(460, labelLeft + n * cell + 36, maxHeaderRight);
    const height = labelTop + n * cell + 38;
    const maxVal = Math.max(1, matrix.maxCount || 1);

    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Code co-occurrence heatmap">`,
      `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${bg}" stroke="${border}"/>`,
    ];

    for (let i = 0; i < n; i++) {
      const cy = labelTop + i * cell + cell / 2 + 4;
      const cx = labelLeft + i * cell + cell / 2;
      const diagTotal = (matrix.counts && matrix.counts[i] && matrix.counts[i][i]) || 0;
      const fullTip = `#${escapeXml(codes[i])} (${diagTotal} total)`;
      const shortTxt = escapeXml(renderedLabels[i]);
      parts.push(
        `<text x="${labelLeft - 8}" y="${cy}" text-anchor="end" fill="${fg}" font-family="Inter, system-ui, sans-serif" font-size="10.5"><title>${fullTip}</title>${shortTxt}</text>`,
        `<text x="${cx}" y="${labelTop - 8}" text-anchor="start" fill="${fg}" font-family="Inter, system-ui, sans-serif" font-size="10.5" transform="rotate(-40 ${cx} ${labelTop - 8})"><title>${fullTip}</title>${shortTxt}</text>`
      );

      for (let j = 0; j < n; j++) {
        const val = matrix.counts[i][j] || 0;
        const x = labelLeft + j * cell;
        const y = labelTop + i * cell;
        const isDiag = i === j;
        const intensity = val > 0 ? Math.min(1, val / maxVal) : 0;

        let fill = emptyCell;
        let textColor = muted;
        if (isDiag) {
          fill = isLight ? "#ede9fe" : "#2e1065";
          textColor = isLight ? "#5b21b6" : "#f5d0fe";
        } else if (val > 0) {
          if (isLight) {
            fill = intensity > 0.65 ? "#86198f" : intensity > 0.35 ? "#c026d3" : "#f5d0fe";
            textColor = intensity > 0.35 ? "#ffffff" : "#701a75";
          } else {
            fill = intensity > 0.65 ? "#c026d3" : intensity > 0.35 ? "#a21caf" : "#4a044e";
            textColor = "#fdf4ff";
          }
        }

        const cellTip = isDiag
          ? `#${escapeXml(codes[i])} — total frequency: ${val}`
          : `#${escapeXml(codes[i])} × #${escapeXml(codes[j])} — ${val} co-occurrence(s)`;
        parts.push(
          `<rect class="qs-hm-cell" x="${x + 1}" y="${y + 1}" width="${cell - 2}" height="${cell - 2}" rx="4" fill="${fill}" stroke="${border}" stroke-opacity="0.55" data-code-a="${escapeXml(codes[i])}" data-code-b="${escapeXml(codes[j])}" data-count="${val}"><title>${cellTip}</title></rect>`
        );
        if (val > 0) {
          parts.push(
            `<text x="${x + cell / 2}" y="${y + cell / 2 + 4}" text-anchor="middle" fill="${textColor}" font-family="Inter, system-ui, sans-serif" font-size="10" font-weight="600" pointer-events="none">${val}</text>`
          );
        }
      }
    }

    parts.push(
      `<text x="16" y="${height - 14}" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="10">Diagonal: total frequency · Off-diagonal: co-occurrences (${escapeXml(matrix.scope || "segment")})</text>`,
      `</svg>`
    );
    return parts.join("");
  }

  function computeSaturationCurve(segments, orderedDocPaths, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const plateauWindow = Math.max(2, Math.min(6, parseInt(options.plateauWindow, 10) || 3));
    const maxNewPerDoc = Math.max(0, parseInt(options.maxNewPerDoc, 10) || 0);
    const segList = Array.isArray(segments) ? segments : [];

    const byDoc = new Map();
    const docTitles = new Map();
    for (let i = 0; i < segList.length; i++) {
      const seg = segList[i];
      if (!seg) continue;
      if (!byDoc.has(seg.docPath)) byDoc.set(seg.docPath, []);
      byDoc.get(seg.docPath).push(seg);
      if (seg.docTitle && !docTitles.has(seg.docPath)) {
        docTitles.set(seg.docPath, seg.docTitle);
      }
    }

    const docs = Array.isArray(orderedDocPaths) && orderedDocPaths.length > 0
      ? orderedDocPaths.filter((p) => byDoc.has(p))
      : Array.from(byDoc.keys()).sort();

    // Append any doc with segments missing from orderedDocPaths
    for (const p of byDoc.keys()) {
      if (!docs.includes(p)) docs.push(p);
    }

    const seenCodes = new Set();
    const points = [];
    let totalSegments = 0;

    for (let i = 0; i < docs.length; i++) {
      const dp = docs[i];
      const docSegs = byDoc.get(dp) || [];
      totalSegments += docSegs.length;
      const newCodes = [];
      for (let s = 0; s < docSegs.length; s++) {
        const codes = docSegs[s].codes || [];
        for (let c = 0; c < codes.length; c++) {
          const norm = normalizeCodePath(codes[c]);
          if (!norm) continue;
          const k = norm.toLowerCase();
          if (!seenCodes.has(k)) {
            seenCodes.add(k);
            newCodes.push(norm);
          }
        }
      }
      points.push({
        docIndex: i + 1,
        docPath: dp,
        docTitle: docTitles.get(dp) || dp.replace(/\.md$/i, "").split("/").pop() || dp,
        newCodesCount: newCodes.length,
        newCodes,
        cumulativeUniqueCodes: seenCodes.size,
        totalSegments,
        noveltyRate: seenCodes.size > 0 ? Number((newCodes.length / seenCodes.size).toFixed(3)) : 0,
      });
    }

    let plateauReached = false;
    let plateauAtDocIndex = null;
    if (points.length >= plateauWindow + 1) {
      for (let i = plateauWindow; i < points.length; i++) {
        let allLow = true;
        for (let w = 0; w < plateauWindow; w++) {
          if (points[i - w].newCodesCount > maxNewPerDoc) {
            allLow = false;
            break;
          }
        }
        if (allLow) {
          plateauReached = true;
          plateauAtDocIndex = points[i].docIndex;
          break;
        }
      }
    }

    return {
      plateauWindow,
      maxNewPerDoc,
      totalDocuments: points.length,
      totalUniqueCodes: seenCodes.size,
      totalSegments,
      plateauReached,
      plateauAtDocIndex,
      points,
    };
  }

  function renderSaturationCurveSVG(curve, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const isLight = options.theme === "light";
    const bg = isLight ? "#f8fafc" : "#0b101b";
    const border = isLight ? "#cbd5e1" : "#24324a";
    const grid = isLight ? "#e2e8f0" : "#1e293b";
    const fg = isLight ? "#0f172a" : "#e2e8f0";
    const muted = isLight ? "#475569" : "#94a3b8";
    const lineCol = isLight ? "#a21caf" : "#e879f9";
    const barCol = isLight ? "#0284c7" : "#38bdf8";
    const platCol = isLight ? "#15803d" : "#34d399";

    const safeNum = (v, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : fb;
    };
    const rawPts = curve && Array.isArray(curve.points) ? curve.points : [];
    const pts = rawPts
      .filter((p) => p && typeof p === "object")
      .map((p) => ({
        newCodesCount: Math.max(0, safeNum(p.newCodesCount, 0)),
        cumulativeUniqueCodes: Math.max(0, safeNum(p.cumulativeUniqueCodes, 0)),
      }));
    const width = 620;
    const height = 220;
    if (pts.length === 0) {
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Theoretical saturation curve empty state">`,
        `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${bg}" stroke="${border}"/>`,
        `<text x="${width / 2}" y="102" text-anchor="middle" fill="${fg}" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="600">No coded documents yet</text>`,
        `<text x="${width / 2}" y="124" text-anchor="middle" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="11.5">Code excerpts across documents to chart cumulative novelty and saturation plateau.</text>`,
        `</svg>`,
      ].join("");
    }

    const padL = 46;
    const padR = 24;
    const padT = 26;
    const padB = 38;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const maxPtY = pts.reduce((mx, p) => Math.max(mx, p.cumulativeUniqueCodes, p.newCodesCount), 0);
    const totalUnique = Math.max(0, Math.round(safeNum(curve && curve.totalUniqueCodes, maxPtY)));
    const maxY = Math.max(1, totalUnique, maxPtY);

    const xOf = (idx) => (pts.length === 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW);
    const yOf = (val) => padT + plotH - (Math.max(0, safeNum(val, 0)) / maxY) * plotH;

    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Theoretical saturation plateau curve">`,
      `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${bg}" stroke="${border}"/>`,
    ];

    // Gridlines
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const val = Math.round((maxY * t) / ticks);
      const y = yOf(val);
      parts.push(
        `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="${grid}" stroke-width="1"/>`,
        `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="10">${val}</text>`
      );
    }

    // Per-doc new-code bars
    const barW = Math.max(4, Math.min(22, plotW / Math.max(2, pts.length) * 0.45));
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const bh = (p.newCodesCount / maxY) * plotH;
      const bx = xOf(i) - barW / 2;
      const by = padT + plotH - bh;
      if (Number.isFinite(bh) && bh > 0) {
        parts.push(
          `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${barCol}" opacity="0.45"/>`
        );
      }
    }

    // Cumulative curve area & polyline
    const polyPts = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.cumulativeUniqueCodes).toFixed(1)}`);
    const areaPts = [
      `${xOf(0).toFixed(1)},${(padT + plotH).toFixed(1)}`,
      ...polyPts,
      `${xOf(pts.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`,
    ].join(" ");
    parts.push(
      `<polygon points="${areaPts}" fill="${lineCol}" opacity="0.14"/>`,
      `<polyline points="${polyPts.join(" ")}" fill="none" stroke="${lineCol}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`
    );

    // Plateau marker
    const plateauRaw = curve && curve.plateauAtDocIndex != null ? Number(curve.plateauAtDocIndex) : NaN;
    if (curve && curve.plateauReached && Number.isFinite(plateauRaw)) {
      const pDocNum = Math.max(1, Math.min(pts.length, Math.round(plateauRaw)));
      const pIdx = pDocNum - 1;
      const px = xOf(pIdx);
      parts.push(
        `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${padT + plotH}" stroke="${platCol}" stroke-width="1.8" stroke-dasharray="4 3"/>`,
        `<text x="${px.toFixed(1)}" y="${padT - 8}" text-anchor="${pIdx > pts.length * 0.7 ? "end" : "start"}" fill="${platCol}" font-family="Inter, system-ui, sans-serif" font-size="10.5" font-weight="700">Plateau @ doc #${pDocNum}</text>`
      );
    }

    // Points
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      parts.push(
        `<circle cx="${xOf(i).toFixed(1)}" cy="${yOf(p.cumulativeUniqueCodes).toFixed(1)}" r="3.4" fill="${lineCol}" stroke="${bg}" stroke-width="1.4"/>`
      );
    }

    parts.push(
      `<text x="${padL}" y="${height - 12}" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="10.5">Doc 1</text>`,
      `<text x="${padL + plotW}" y="${height - 12}" text-anchor="end" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="10.5">Doc ${pts.length} · ${totalUnique} unique codes</text>`,
      `</svg>`
    );
    return parts.join("");
  }

  function csvEscape(val) {
    const s = String(val == null ? "" : val);
    if (s.includes('"') || s.includes(",") || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function formatSecBrief(sec) {
    if (typeof sec !== "number" || !Number.isFinite(sec)) return "";
    const total = Math.max(0, Math.floor(sec));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function exportCodedSegmentsCsv(segments) {
    const rows = ["Document,Line,Timestamp,Speaker,Codes,Origin,Excerpt"];
    const list = Array.isArray(segments) ? segments : [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s) continue;
      const ts = s.timestampStartSec != null ? formatSecBrief(s.timestampStartSec) : "";
      rows.push(
        [
          csvEscape(s.docPath),
          csvEscape(s.lineNumber),
          csvEscape(ts),
          csvEscape(s.speaker || ""),
          csvEscape((s.codes || []).join("; ")),
          csvEscape(s.origin || ""),
          csvEscape(s.text || ""),
        ].join(",")
      );
    }
    return rows.join("\n") + "\n";
  }

  // ── Wave D2: Lincoln & Guba Reflexive Audit Trail (qs-ledger-v1) & Codebook Evolution Sankey ──

  const AUDIT_TRAIL_FILE = "Qualitative_Audit_Trail.md";
  const AUDIT_LEDGER_SCHEMA = "qs-ledger-v1";

  function escapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function createAuditTrailEntry(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const ts = String(o.timestamp || new Date().toISOString());
    const action = String(o.action || "milestone").trim().toLowerCase();
    const before = String(o.before || "").trim();
    const after = String(o.after || "").trim();
    const id = "qsl-" + ts.replace(/[^0-9]/g, "").slice(0, 14) + "-" + Math.abs(
      (before + "|" + after + "|" + action).split("").reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)
    ).toString(36).slice(0, 5);
    return {
      id,
      schema: AUDIT_LEDGER_SCHEMA,
      timestamp: ts,
      action,
      cycle: Number(o.cycle) > 0 ? Math.min(3, Math.round(Number(o.cycle))) : (action === "merge" ? 2 : action === "split" ? 2 : action === "memo" ? 3 : 1),
      before,
      after,
      affectedFiles: Number(o.affectedFiles) || 0,
      affectedSegments: Number(o.affectedSegments) || 0,
      rationale: String(o.rationale || "").trim() || `Recorded ${action} transition for Lincoln & Guba dependability audit trail.`,
    };
  }

  function formatAuditTrailEntryMarkdown(entry) {
    const e = createAuditTrailEntry(entry);
    const json = JSON.stringify(e);
    const dateShort = e.timestamp.slice(0, 19).replace("T", " ");
    const transition = e.before && e.after ? `\`#${e.before}\` -> \`#${e.after}\`` : (e.after ? `\`#${e.after}\`` : (e.before ? `\`#${e.before}\`` : "Corpus milestone"));
    return [
      `### ${dateShort} UTC · ${e.action.toUpperCase()} (Cycle ${e.cycle})`,
      `- **Transition:** ${transition} (${e.affectedFiles} file(s), ${e.affectedSegments} segment(s))`,
      `- **Reflexive Rationale:** ${e.rationale}`,
      `<!-- QS_LEDGER_V1 ${json} -->`,
      "",
    ].join("\n");
  }

  function parseAuditTrailMarkdown(mdText) {
    const raw = String(mdText || "");
    const entries = [];
    const rx = /<!--\s*QS_LEDGER_V1\s*(\{[\s\S]*?\})\s*-->/g;
    let m;
    while ((m = rx.exec(raw)) !== null) {
      try {
        const obj = JSON.parse(m[1]);
        if (obj && typeof obj === "object") entries.push(obj);
      } catch (_) {}
    }
    return entries;
  }

  function buildCodebookEvolutionSankeyModel(entries, codeTree) {
    const col1 = new Map(); // Cycle 1: Open Codes (leaf / pre-merge)
    const col2 = new Map(); // Cycle 2: Axial Categories
    const col3 = new Map(); // Cycle 3: Final Themes
    const links12 = new Map(); // "src||dst" -> weight
    const links23 = new Map();

    const bump = (map, key, val) => {
      const k = String(key || "").trim();
      if (!k) return;
      map.set(k, (map.get(k) || 0) + Math.max(1, Number(val) || 1));
    };

    const list = Array.isArray(entries) ? entries : [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || typeof e !== "object") continue;
      const w = Math.max(1, Number(e.affectedSegments) || Number(e.affectedFiles) || 1);
      if (e.before && e.after) {
        const bParts = String(e.before).split("/").filter(Boolean);
        const aParts = String(e.after).split("/").filter(Boolean);
        const open = bParts[bParts.length - 1] || e.before;
        const axial = aParts.length >= 2 ? aParts.slice(0, 2).join("/") : aParts[0] || e.after;
        const theme = aParts[0] || axial;
        bump(col1, open, w);
        bump(col2, axial, w);
        bump(col3, theme, w);
        bump(links12, open + "||" + axial, w);
        bump(links23, axial + "||" + theme, w);
      }
    }

    // Enrich with live hierarchical codebook tree (leaf -> axial -> root theme)
    const flat = flattenCodebookTree(Array.isArray(codeTree) ? codeTree : []);
    for (let i = 0; i < flat.length; i++) {
      const node = flat[i];
      if (!node || !node.path) continue;
      const segs = String(node.path).split("/").filter(Boolean);
      const w = Math.max(1, Number(node.directCount) || Number(node.totalCount) || 1);
      if (segs.length >= 3) {
        const open = segs[segs.length - 1];
        const axial = segs[0] + "/" + segs[1];
        const theme = segs[0];
        bump(col1, open, w);
        bump(col2, axial, w);
        bump(col3, theme, w);
        bump(links12, open + "||" + axial, w);
        bump(links23, axial + "||" + theme, w);
      } else if (segs.length === 2) {
        const open = segs[1];
        const axial = segs[0] + "/" + segs[1];
        const theme = segs[0];
        bump(col1, open, w);
        bump(col2, axial, w);
        bump(col3, theme, w);
        bump(links12, open + "||" + axial, w);
        bump(links23, axial + "||" + theme, w);
      }
    }

    const toSorted = (m, cap) =>
      Array.from(m.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, cap)
        .map(([label, weight]) => ({ label, weight }));

    const c1 = toSorted(col1, 10);
    const c2 = toSorted(col2, 8);
    const c3 = toSorted(col3, 6);
    const s1 = new Set(c1.map((x) => x.label));
    const s2 = new Set(c2.map((x) => x.label));
    const s3 = new Set(c3.map((x) => x.label));

    const flows12 = [];
    for (const [k, w] of links12.entries()) {
      const [from, to] = k.split("||");
      if (s1.has(from) && s2.has(to)) flows12.push({ from, to, weight: w });
    }
    const flows23 = [];
    for (const [k, w] of links23.entries()) {
      const [from, to] = k.split("||");
      if (s2.has(from) && s3.has(to)) flows23.push({ from, to, weight: w });
    }
    return {
      cycle1: c1,
      cycle2: c2,
      cycle3: c3,
      flows12,
      flows23,
      auditEntryCount: list.length,
    };
  }

  function renderCodebookEvolutionSankeySVG(model, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const isLight = o.theme === "light";
    const W = Number(o.width) > 400 ? Math.round(Number(o.width)) : 920;
    const bg = isLight ? "#f8fafc" : "#070b14";
    const panel = isLight ? "#ffffff" : "#111827";
    const stroke = isLight ? "#cbd5e1" : "#24324a";
    const fg = isLight ? "#0f172a" : "#f8fafc";
    const muted = isLight ? "#475569" : "#94a3b8";

    const m = model && typeof model === "object" ? model : { cycle1: [], cycle2: [], cycle3: [], flows12: [], flows23: [], auditEntryCount: 0 };
    const topY = 76;
    const padBottom = 26;
    const gap = 10;
    const minNodeH = 25;
    const nodeW = 16;
    const leftPad = 26;
    const rightPad = 26;
    const c3List = Array.isArray(m.cycle3) ? m.cycle3 : [];
    const c3MaxChars = c3List.reduce((mx, n) => {
      const lblLen = Math.min(32, String((n && n.label) || "").length);
      const wtLen = String((n && n.weight) || 0).length;
      return Math.max(mx, lblLen + wtLen + 3);
    }, 15);
    const rightLabelReserve = Math.max(152, Math.min(276, Math.round(c3MaxChars * 7.8) + 14));
    const c3X = Math.max(Math.round(W * 0.6), W - rightPad - nodeW - rightLabelReserve);
    const c2X = Math.round(leftPad + (c3X - leftPad) * 0.485);
    const colX = [leftPad, c2X, c3X];

    // Compute exact column heights first so ZERO bottom nodes ever clip
    const measureColHeight = (nodes, targetUsable) => {
      if (!nodes.length) return 0;
      const totalW = nodes.reduce((s, n) => s + Math.max(1, n.weight), 0) || 1;
      const baseUsable = Math.max(130, targetUsable - gap * Math.max(0, nodes.length - 1));
      let sumH = 0;
      for (let i = 0; i < nodes.length; i++) {
        const h = Math.max(minNodeH, Math.round((Math.max(1, nodes[i].weight) / totalW) * baseUsable));
        sumH += h + (i > 0 ? gap : 0);
      }
      return sumH;
    };

    const desiredPlotH = Number(o.height) > 220 ? Math.round(Number(o.height)) - topY - padBottom : 300;
    const maxColH = Math.max(
      desiredPlotH,
      measureColHeight(m.cycle1 || [], desiredPlotH),
      measureColHeight(m.cycle2 || [], desiredPlotH),
      measureColHeight(m.cycle3 || [], desiredPlotH)
    );
    const H = Math.max(368, topY + maxColH + padBottom);
    const availH = H - topY - padBottom;

    const layoutCol = (nodes, x) => {
      const out = new Map();
      if (!nodes.length) return out;
      const totalW = nodes.reduce((s, n) => s + Math.max(1, n.weight), 0) || 1;
      const baseUsable = Math.max(130, desiredPlotH - gap * Math.max(0, nodes.length - 1));
      const rawHeights = nodes.map((n) => Math.max(minNodeH, Math.round((Math.max(1, n.weight) / totalW) * baseUsable)));
      const totalUsed = rawHeights.reduce((s, h) => s + h, 0) + gap * Math.max(0, nodes.length - 1);
      // Vertically center shorter columns inside availH for clean symmetry
      let y = topY + Math.max(0, Math.round((availH - totalUsed) / 2));
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const h = rawHeights[i];
        out.set(n.label, { label: n.label, weight: n.weight, x, y, h, color: deterministicColor(n.label), outOff: 0, inOff: 0 });
        y += h + gap;
      }
      return out;
    };

    const p1 = layoutCol(m.cycle1 || [], colX[0]);
    const p2 = layoutCol(m.cycle2 || [], colX[1]);
    const p3 = layoutCol(m.cycle3 || [], colX[2]);

    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Codebook Evolution Sankey Diagram (Lincoln and Guba Dependability Audit Trail)">`,
      `<rect width="${W}" height="${H}" rx="12" fill="${bg}" stroke="${stroke}" stroke-width="1.2"/>`,
      `<text x="26" y="29" fill="${fg}" font-family="Inter, system-ui, sans-serif" font-size="15.5" font-weight="750">Codebook Evolution Sankey — Lincoln &amp; Guba Dependability Audit Trail</text>`,
      `<text x="26" y="48" fill="${muted}" font-family="ui-monospace, monospace" font-size="11.5">Cycle 1 Open Codes (${(m.cycle1 || []).length}) -&gt; Cycle 2 Axial Categories (${(m.cycle2 || []).length}) -&gt; Cycle 3 Final Themes (${(m.cycle3 || []).length}) · ${m.auditEntryCount || 0} logged transitions</text>`,
    ];

    const colHeaders = [
      { x: colX[0], t: "CYCLE 1 · OPEN CODES" },
      { x: colX[1], t: "CYCLE 2 · AXIAL CATEGORIES" },
      { x: colX[2], t: "CYCLE 3 · FINAL THEMES" },
    ];
    for (const ch of colHeaders) {
      parts.push(`<text x="${ch.x}" y="65" fill="${muted}" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700" letter-spacing="0.03em">${escapeXml(ch.t)}</text>`);
    }

    const drawFlows = (flows, srcMap, dstMap) => {
      for (const fl of flows || []) {
        const a = srcMap.get(fl.from);
        const b = dstMap.get(fl.to);
        if (!a || !b) continue;
        const thick = Math.max(3, Math.min(a.h, b.h, Math.round((fl.weight / Math.max(1, a.weight)) * a.h)));
        const y1 = a.y + Math.min(a.h - thick / 2, a.outOff + thick / 2);
        const y2 = b.y + Math.min(b.h - thick / 2, b.inOff + thick / 2);
        a.outOff += thick * 0.7;
        b.inOff += thick * 0.7;
        const x1 = a.x + nodeW;
        const x2 = b.x;
        const mx = Math.round((x1 + x2) / 2);
        parts.push(
          `<path d="M ${x1} ${y1.toFixed(1)} C ${mx} ${y1.toFixed(1)}, ${mx} ${y2.toFixed(1)}, ${x2} ${y2.toFixed(1)}" fill="none" stroke="${a.color}" stroke-opacity="0.36" stroke-width="${thick.toFixed(1)}"/>`
        );
      }
    };
    drawFlows(m.flows12, p1, p2);
    drawFlows(m.flows23, p2, p3);

    const drawNodes = (map, labelSide) => {
      for (const n of map.values()) {
        const fullNodeTip = `${escapeXml(n.label)} (${n.weight} coded segment${n.weight === 1 ? "" : "s"})`;
        parts.push(`<rect x="${n.x}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="4" fill="${n.color}" stroke="${panel}" stroke-width="1"><title>${fullNodeTip}</title></rect>`);
        const lbl = n.label.length > 32 ? formatHeatmapCodeLabel(n.label, 32) : n.label;
        const tx = labelSide === "right" ? n.x + nodeW + 9 : n.x - 9;
        const anchor = labelSide === "right" ? "start" : "end";
        const ty = n.y + Math.round(n.h / 2) + 4.5;
        parts.push(
          `<text x="${tx}" y="${ty}" text-anchor="${anchor}" fill="${fg}" font-family="Inter, system-ui, sans-serif" font-size="12.8" font-weight="650"><title>${fullNodeTip}</title>${escapeXml(lbl)} (${n.weight})</text>`
        );
      }
    };
    drawNodes(p1, "right");
    drawNodes(p2, "right");
    drawNodes(p3, "right");

    if (!(m.cycle1 || []).length && !(m.cycle3 || []).length) {
      parts.push(`<text x="${Math.round(W / 2)}" y="${Math.round(H / 2)}" text-anchor="middle" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="12">Code passages with nested #theme/axial/open tags or run Rename/Merge/Split to populate the Sankey.</text>`);
    }

    parts.push("</svg>");
    return parts.join("\n");
  }

  // ── Wave D4: Empirical x Literature Triangulation Engine ─────────────────────

  const TRI_STOPWORDS = new Set([
    "about", "after", "again", "against", "among", "because", "before", "being",
    "between", "could", "during", "every", "first", "found", "from", "have",
    "however", "into", "more", "most", "other", "over", "participants", "people",
    "really", "said", "should", "some", "such", "than", "that", "their", "them",
    "then", "there", "these", "they", "thing", "think", "this", "those", "through",
    "under", "very", "were", "what", "when", "where", "which", "while", "with",
    "would", "your",
  ]);

  function tokenizeSalient(text) {
    const out = [];
    const raw = String(text || "").toLowerCase().replace(/[^a-z0-9\u00C0-\u024F]+/g, " ").trim();
    if (!raw) return out;
    for (const w of raw.split(/\s+/)) {
      if (w.length >= 4 && !TRI_STOPWORDS.has(w)) out.push(w);
    }
    return out;
  }

  function parseSimpleFrontmatter(md) {
    const m = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(String(md || ""));
    if (!m) return {};
    const fm = {};
    const lines = m[1].split(/\r?\n/);
    let activeArrKey = null;
    for (const ln of lines) {
      const itemM = /^\s*-\s+(.+)$/.exec(ln);
      if (itemM && activeArrKey) {
        if (!Array.isArray(fm[activeArrKey])) fm[activeArrKey] = [];
        fm[activeArrKey].push(itemM[1].trim().replace(/^["']|["']$/g, ""));
        continue;
      }
      const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(ln);
      if (!kv) {
        activeArrKey = null;
        continue;
      }
      const key = kv[1].trim();
      const val = kv[2].trim();
      if (!val) {
        activeArrKey = key;
        fm[key] = [];
      } else if (val.startsWith("[") && val.endsWith("]")) {
        activeArrKey = null;
        fm[key] = val.slice(1, -1).split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
      } else {
        activeArrKey = null;
        fm[key] = val.replace(/^["']|["']$/g, "");
      }
    }
    return fm;
  }

  function stripLiteratureHtmlMarkup(src) {
    return String(src || "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<!--[^>]*$/g, " ")
      .replace(/<!--\s*TNT_META_START\s*--[^>]*?(?=[A-Z@])/g, " ")
      .replace(/<\/?[a-z][a-z0-9-]*\b[^>]*>/gi, " ")
      .replace(/<\/?[a-z][^>]*$/i, " ")
      .replace(/\[![a-z0-9_-]+\][+-]?/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const CODE_QUERY_NOISE_RE = /^(?:slot|code|codes|theme|themes|tag|tags|rq\d*|sq\d*|p\d{1,3}|c\d{1,3})$/i;
  const CODE_DESC_STOPWORDS = new Set([
    ...TRI_STOPWORDS,
    "also", "been", "both", "case", "cases", "code", "coded", "codes", "coding",
    "data", "describe", "describes", "discussion", "document", "documents",
    "each", "excerpt", "excerpts", "example", "examples", "here",
    "informant", "informants", "interview", "interviewee", "interviews",
    "mention", "mentions", "note", "notes", "only", "participant", "quote",
    "quotes", "segment", "segments", "source", "sources", "statement",
    "statements", "study", "theme", "themes", "transcript", "transcripts",
    "used", "uses", "using", "within", "without",
  ]);

  function splitCodeQueryWords(rawSegment) {
    const seg = String(rawSegment == null ? "" : rawSegment)
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[/_:\\.,;|+()-]+/g, " ")
      .trim();
    if (!seg) return [];
    const tokens = [];
    for (const part of seg.split(/\s+/)) {
      const clean = part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").toLowerCase();
      if (!clean) continue;
      if (isHexOrNumericToken(clean)) continue;
      if (CODE_QUERY_NOISE_RE.test(clean)) continue;
      if (clean.length < 2 && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(clean)) continue;
      tokens.push(clean);
    }
    return tokens;
  }

  function codeTagToLiteratureQuery(codeTag, codeDescription) {
    let rawTag = "";
    let rawDesc = typeof codeDescription === "string" ? codeDescription : "";
    if (codeTag && typeof codeTag === "object") {
      rawTag = String(codeTag.path || codeTag.tag || codeTag.code || codeTag.name || codeTag.label || "");
      if (!rawDesc && typeof codeTag.description === "string") {
        rawDesc = codeTag.description;
      }
    } else if (typeof codeTag === "string") {
      rawTag = codeTag;
    }

    const normPath = normalizeCodePath(rawTag) || String(rawTag || "").replace(/^#+/, "").trim();
    const seen = new Set();
    const out = [];
    const pushUnique = (tok) => {
      const low = String(tok || "").trim().toLowerCase();
      if (!low || seen.has(low)) return;
      seen.add(low);
      out.push(low);
    };

    if (normPath && !/^slot-[1-9]$/i.test(normPath)) {
      const segments = normPath.replace(/::/g, "/").split("/");
      for (let i = 0; i < segments.length; i++) {
        const words = splitCodeQueryWords(segments[i]);
        for (let j = 0; j < words.length; j++) {
          pushUnique(words[j]);
        }
      }
    }

    const cleanDesc = stripLiteratureHtmlMarkup(rawDesc);
    if (cleanDesc && out.length < 3) {
      const descWords = splitCodeQueryWords(cleanDesc);
      for (let i = 0; i < descWords.length && out.length < 5; i++) {
        const w = descWords[i];
        if (w.length < 3 || CODE_DESC_STOPWORDS.has(w)) continue;
        pushUnique(w);
      }
    }

    return out.slice(0, 7).join(" ").slice(0, 160).trim();
  }

  function codeTagToUvSkimPhrase(codeTag, codeDescription) {
    let rawTag = "";
    let rawDesc = typeof codeDescription === "string" ? codeDescription : "";
    if (codeTag && typeof codeTag === "object") {
      rawTag = String(codeTag.path || codeTag.tag || codeTag.code || codeTag.name || codeTag.label || "");
      if (!rawDesc && typeof codeTag.description === "string") {
        rawDesc = codeTag.description;
      }
    } else if (typeof codeTag === "string") {
      rawTag = codeTag;
    }
    const normPath = normalizeCodePath(rawTag) || String(rawTag || "").replace(/^#+/, "").trim();
    if (normPath && !/^slot-[1-9]$/i.test(normPath)) {
      const segments = normPath.replace(/::/g, "/").split("/").filter(Boolean);
      for (let i = segments.length - 1; i >= 0; i--) {
        const leafWords = splitCodeQueryWords(segments[i]);
        if (leafWords.length >= 2 || (leafWords.length === 1 && leafWords[0].length >= 4)) {
          return leafWords.join(" ").slice(0, 80).trim();
        }
      }
    }
    return codeTagToLiteratureQuery(rawTag, rawDesc).slice(0, 80).trim();
  }

  function extractLiteratureRecordsFromMarkdown(mdText, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const raw = String(mdText || "");
    const fm = parseSimpleFrontmatter(raw);
    const citekey = String(fm.citekey || fm.citationKey || fm.bibtex_key || "").trim().replace(/^@/, "");
    const hasTntCallout = />\s*\[!tnt-[1-9]\]/i.test(raw);
    const hasLitMeta = Boolean(citekey || fm.doi || fm.zotero_key || fm.zoteroItemKey || hasTntCallout);
    if (!hasLitMeta) return null;

    const title = stripLiteratureHtmlMarkup(fm.title || o.docTitle || citekey || "Literature Note");
    const year = fm.year ? String(fm.year).trim() : "";
    const stance = String(fm.stance || "").trim().toLowerCase();
    const tags = Array.isArray(fm.tags) ? fm.tags.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean) : [];
    const lines = raw.split(/\r?\n/);
    const excerpts = [];

    let activeSlot = 0;
    let buf = [];
    const flushCallout = () => {
      if (!buf.length) return;
      const joined = stripLiteratureHtmlMarkup(buf.join(" "));
      if (joined.length >= 16) {
        const pgM = /\bp\.?\s*(\d+[a-z0-9-]*)/i.exec(joined);
        const cleanSlice = stripLiteratureHtmlMarkup(joined.slice(0, 420)).replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
        if (cleanSlice.length >= 12) {
          excerpts.push({
            text: cleanSlice,
            slot: activeSlot,
            page: pgM ? pgM[1] : "",
          });
        }
      }
      buf = [];
      activeSlot = 0;
    };

    for (const ln of lines) {
      const cm = /^>\s*\[!tnt-([1-9])\]\s*(.*)$/i.exec(ln);
      if (cm) {
        flushCallout();
        activeSlot = Number(cm[1]);
        continue;
      }
      if (activeSlot > 0 && /^>\s?/.test(ln)) {
        const body = ln.replace(/^>\s?/, "").trim();
        if (body && !/^-\s*\[Gloss\]/i.test(body)) buf.push(body);
        continue;
      }
      if (activeSlot > 0) flushCallout();
    }
    flushCallout();

    if (!excerpts.length) {
      const bodyNoFm = raw.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "");
      const cleanBody = (src) =>
        stripLiteratureHtmlMarkup(src)
          .replace(/[#>*`]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      const withoutTntMeta = cleanBody(
        bodyNoFm.replace(/<!--\s*TNT_META_START\s*-->[\s\S]*?<!--\s*TNT_META_END\s*-->/gi, " ")
      );
      const stripped = withoutTntMeta.length >= 24 ? withoutTntMeta : cleanBody(bodyNoFm);
      if (stripped.length >= 24) {
        const exTxt = stripLiteratureHtmlMarkup(stripped.slice(0, 320)).replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
        if (exTxt.length >= 16) excerpts.push({ text: exTxt, slot: 4, page: "" });
      }
    }

    return {
      docPath: String(o.docPath || ""),
      docTitle: String(o.docTitle || title),
      citekey: citekey || String(o.docTitle || "source").replace(/[^A-Za-z0-9_-]+/g, ""),
      title,
      year,
      stance,
      tags,
      excerpts,
      fullTextLower: (title + " " + tags.join(" ") + " " + excerpts.map((e) => e.text).join(" ")).toLowerCase(),
    };
  }

  function classifyTriangulationBucket(litRec, topExcerpt) {
    const st = String((litRec && litRec.stance) || "").toLowerCase();
    const slot = topExcerpt && topExcerpt.slot ? Number(topExcerpt.slot) : 0;
    const txt = String((topExcerpt && topExcerpt.text) || "").toLowerCase();
    if (
      st === "contrasting" ||
      st === "contradicting" ||
      st === "discrepant" ||
      slot === 2 ||
      slot === 6 ||
      slot === 7 ||
      /\b(contradict|challenge|however|discrepan|tension|counter-evidence|fails?\s+to|limitation)\b/i.test(txt)
    ) {
      return "discrepant";
    }
    if (
      st === "supporting" ||
      st === "confirming" ||
      slot === 1 ||
      slot === 4 ||
      /\b(confirm|support|corroborat|replicat|consisten|aligned\s+with|validat)\b/i.test(txt)
    ) {
      return "confirming";
    }
    return "extending";
  }

  function buildTriangulationMatrix(selectedCodePath, segments, litRecords) {
    const codePath = normalizeCodePath(selectedCodePath || "");
    const allSegs = Array.isArray(segments) ? segments : [];
    const lits = Array.isArray(litRecords) ? litRecords : [];
    const litPathSet = new Set(lits.map((l) => l.docPath).filter(Boolean));

    const matchingSegs = allSegs.filter((s) => {
      if (!s) return false;
      if (codePath && !(s.codes || []).some((c) => isDescendantOrSelf(c, codePath))) return false;
      return true;
    });
    const empiricalSegs = matchingSegs.filter((s) => !litPathSet.has(s.docPath));
    const activeEmpirical = empiricalSegs.length > 0 ? empiricalSegs : matchingSegs;

    // Construct salient token set from selected code path + empirical quotes (excluding structural slot-1..9 / hl-slot tokens)
    const isSlotSelector = /^slot-[1-9]$/i.test(codePath);
    const codeTokens = new Set(
      isSlotSelector
        ? []
        : tokenizeSalient(codePath.replace(/[/_-]+/g, " ")).filter((t) => t !== "slot")
    );
    const freq = new Map();
    for (const s of activeEmpirical) {
      for (const tok of tokenizeSalient(stripLiteratureHtmlMarkup(s.text))) {
        if (tok === "slot") continue;
        freq.set(tok, (freq.get(tok) || 0) + 1);
      }
    }
    const topEmpTokens = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 18)
      .map(([w]) => w);
    const queryTokens = new Set([...codeTokens, ...topEmpTokens]);

    const matches = [];
    for (const rec of lits) {
      if (!rec) continue;
      let score = 0;
      const matchedTerms = [];
      if (codePath) {
        const lowerCode = codePath.toLowerCase();
        const tagHit = (rec.tags || []).some((t) => t.toLowerCase() === lowerCode || t.toLowerCase().startsWith(lowerCode + "/") || lowerCode.startsWith(t.toLowerCase() + "/"));
        if (tagHit) {
          score += 6;
          matchedTerms.push(`#${codePath}`);
        }
      }
      for (const ct of codeTokens) {
        if (rec.fullTextLower.includes(ct)) {
          score += 3;
          matchedTerms.push(ct);
        }
      }
      for (const et of topEmpTokens) {
        if (codeTokens.has(et)) continue;
        if (rec.fullTextLower.includes(et)) {
          score += 1.5;
          if (matchedTerms.length < 8) matchedTerms.push(et);
        }
      }
      if (score <= 0) continue;

      // Pick best matching excerpt
      let bestEx = (rec.excerpts && rec.excerpts[0]) || { text: rec.title, slot: 0, page: "" };
      let bestExScore = -1;
      for (const ex of rec.excerpts || []) {
        const low = String(ex.text || "").toLowerCase();
        let es = 0;
        for (const qt of queryTokens) {
          if (low.includes(qt)) es += codeTokens.has(qt) ? 3 : 1;
        }
        if (es > bestExScore) {
          bestExScore = es;
          bestEx = ex;
        }
      }

      const bucket = classifyTriangulationBucket(rec, bestEx);
      matches.push({
        docPath: rec.docPath,
        citekey: rec.citekey,
        title: rec.title,
        year: rec.year,
        stance: rec.stance,
        bucket,
        score: Math.round(score * 10) / 10,
        matchedTerms: [...new Set(matchedTerms)].slice(0, 6),
        excerpt: bestEx.text,
        slot: bestEx.slot || 0,
        page: bestEx.page || "",
      });
    }

    matches.sort((a, b) => b.score - a.score || a.citekey.localeCompare(b.citekey));
    return {
      codePath: codePath || "all-codes",
      empiricalCount: activeEmpirical.length,
      empiricalSegments: activeEmpirical,
      confirming: matches.filter((m) => m.bucket === "confirming"),
      extending: matches.filter((m) => m.bucket === "extending"),
      discrepant: matches.filter((m) => m.bucket === "discrepant"),
      allMatches: matches,
    };
  }

  function buildTriangulatedBlockMarkdown(triResult, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const r = triResult || { codePath: "theme", empiricalSegments: [], confirming: [], extending: [], discrepant: [] };
    const lines = [
      `## Triangulated Synthesis — #${r.codePath}`,
      "",
      `> [!abstract] Empirical x Literature Triangulation (${(r.empiricalSegments || []).length} participant quote(s) · ${(r.confirming || []).length} confirming · ${(r.extending || []).length} extending · ${(r.discrepant || []).length} discrepant)`,
      "",
      "### Empirical Voices",
    ];
    for (const seg of (r.empiricalSegments || []).slice(0, o.maxQuotes || 5)) {
      const ts = seg.timestampStartSec != null ? ` [${formatSecBrief(seg.timestampStartSec)}]` : "";
      const spk = seg.speaker ? `**${seg.speaker}**${ts}: ` : ts ? `**${seg.docTitle}**${ts}: ` : `**${seg.docTitle}**: `;
      lines.push(`- ${spk}"${seg.text}" (*${seg.docPath}:${seg.lineNumber}*)`);
    }
    const pushBucket = (heading, list) => {
      if (!list || !list.length) return;
      lines.push("", `### ${heading}`);
      for (const m of list.slice(0, o.maxLit || 4)) {
        const cite = m.page ? `[@${m.citekey}, p. ${m.page}]` : `[@${m.citekey}]`;
        lines.push(`- ${cite} **${m.title}**${m.year ? ` (${m.year})` : ""}: "${m.excerpt.slice(0, 220)}"`);
      }
    };
    pushBucket("Confirming Literature", r.confirming);
    pushBucket("Extending Literature", r.extending);
    pushBucket("Discrepant / Counter-Evidence", r.discrepant);
    lines.push("");
    return lines.join("\n");
  }

  return {
    CORE_VERSION,
    MAX_CODE_DEPTH,
    AUDIT_TRAIL_FILE,
    AUDIT_LEDGER_SCHEMA,
    normalizeCodePath,
    normalizeHexColor,
    deterministicColor,
    isDescendantOrSelf,
    computeProtectedRanges,
    isInProtectedRange,
    extractCodedSegmentsFromMarkdown,
    buildCodebookTree,
    flattenCodebookTree,
    planCodeRenameOrMerge,
    planCodeSplit,
    parseAnalyticalMemo,
    buildAnalyticalMemoMarkdown,
    computeCodeCooccurrence,
    matchCooccurringSegments,
    formatHeatmapCodeLabel,
    makeInspectorPairKey,
    summarizeMatrixInspectorModel,
    upsertInspectorDetailTab,
    removeInspectorDetailTab,
    computeSlotDistribution,
    computeQualitativeChronicleMetrics,
    renderCooccurrenceHeatmapSVG,
    computeSaturationCurve,
    renderSaturationCurveSVG,
    exportCodedSegmentsCsv,
    createAuditTrailEntry,
    formatAuditTrailEntryMarkdown,
    parseAuditTrailMarkdown,
    buildCodebookEvolutionSankeyModel,
    renderCodebookEvolutionSankeySVG,
    extractLiteratureRecordsFromMarkdown,
    codeTagToLiteratureQuery,
    codeTagToUvSkimPhrase,
    buildTriangulationMatrix,
    buildTriangulatedBlockMarkdown,
  };
});
