/* Qualitative Studio — Pure-JS REFI-QDA 1.0 (.qdpx / .qdc) & ZIP Core (qdpx-core.js)
 *
 * Zero-dependency, desktop & mobile safe (isDesktopOnly: false):
 *   - IEEE CRC-32 + STORE ZIP writer (`buildZipBytes`)
 *   - STORE (0) + DEFLATE (8) ZIP reader (`readZipEntries`)
 *   - REFI-QDA 1.0 XML builder (`buildRefiQdaProject`, `exportQdpxArchive`, `exportQdcCodebookXml`)
 *   - REFI-QDA 1.0 XML/QDPX parser (`parseRefiQdaXml`, `importQdpxArchive`)
 *   - Verbatim coded Markdown reconstruction (`reconstructCodedMarkdown`)
 *
 * Cross-realm safe (no instanceof Uint8Array traps). License: MIT
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.QualitativeQdpxCore = api;
  } else if (root && typeof root === "object") {
    root.QualitativeQdpxCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const REFI_QDA_PROJECT_NS = "urn:QDA-XML:project:1.0";
  const REFI_QDA_CODEBOOK_NS = "urn:QDA-XML:codebook:1.0";
  const DEFAULT_ORIGIN = "Qualitative Studio (Aporia Atelier)";

  const UTF8_ENC = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
  const UTF8_DEC = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;

  function toUtf8Bytes(str) {
    const s = String(str == null ? "" : str);
    if (UTF8_ENC) return UTF8_ENC.encode(s);
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return new Uint8Array(out);
  }

  function fromUtf8Bytes(u8) {
    if (UTF8_DEC) return UTF8_DEC.decode(u8);
    let out = "";
    for (let i = 0; i < u8.length; i++) out += String.fromCharCode(u8[i]);
    return out;
  }

  function asUint8(input) {
    if (typeof input === "string") return toUtf8Bytes(input);
    if (Object.prototype.toString.call(input) === "[object ArrayBuffer]") return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) {
      return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    if (input && typeof input.length === "number") return new Uint8Array(input);
    return new Uint8Array(0);
  }

  // IEEE CRC-32 table
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function writeU16LE(arr, off, val) {
    arr[off] = val & 0xff;
    arr[off + 1] = (val >>> 8) & 0xff;
  }

  function writeU32LE(arr, off, val) {
    arr[off] = val & 0xff;
    arr[off + 1] = (val >>> 8) & 0xff;
    arr[off + 2] = (val >>> 16) & 0xff;
    arr[off + 3] = (val >>> 24) & 0xff;
  }

  function readU16LE(arr, off) {
    return arr[off] | (arr[off + 1] << 8);
  }

  function readU32LE(arr, off) {
    return (arr[off] | (arr[off + 1] << 8) | (arr[off + 2] << 16) | (arr[off + 3] << 24)) >>> 0;
  }

  function dateToDos(date) {
    const d = Object.prototype.toString.call(date) === "[object Date]" && !isNaN(date.getTime()) ? date : new Date("2026-01-01T00:00:00Z");
    const year = Math.max(1980, d.getUTCFullYear());
    const dosTime = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
    const dosDate = ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
    return { dosTime, dosDate };
  }

  function buildZipBytes(files, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const { dosTime, dosDate } = dateToDos(o.date);
    const entries = [];
    let localTotal = 0;
    let cdTotal = 0;

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const nameBytes = toUtf8Bytes(String(f.name || `file_${i}`).replace(/^\/+/, ""));
      const dataBytes = asUint8(f.data);
      const crc = crc32(dataBytes);
      const localOffset = localTotal;
      localTotal += 30 + nameBytes.length + dataBytes.length;
      cdTotal += 46 + nameBytes.length;
      entries.push({ nameBytes, dataBytes, crc, localOffset });
    }

    const totalSize = localTotal + cdTotal + 22;
    const out = new Uint8Array(totalSize);
    let ptr = 0;

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      writeU32LE(out, ptr, 0x04034b50);
      writeU16LE(out, ptr + 4, 20);
      writeU16LE(out, ptr + 6, 0x0800); // UTF-8 filename flag
      writeU16LE(out, ptr + 8, 0); // STORE
      writeU16LE(out, ptr + 10, dosTime);
      writeU16LE(out, ptr + 12, dosDate);
      writeU32LE(out, ptr + 14, e.crc);
      writeU32LE(out, ptr + 18, e.dataBytes.length);
      writeU32LE(out, ptr + 22, e.dataBytes.length);
      writeU16LE(out, ptr + 26, e.nameBytes.length);
      writeU16LE(out, ptr + 28, 0);
      ptr += 30;
      out.set(e.nameBytes, ptr);
      ptr += e.nameBytes.length;
      out.set(e.dataBytes, ptr);
      ptr += e.dataBytes.length;
    }

    const cdStart = ptr;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      writeU32LE(out, ptr, 0x02014b50);
      writeU16LE(out, ptr + 4, 20);
      writeU16LE(out, ptr + 6, 20);
      writeU16LE(out, ptr + 8, 0x0800);
      writeU16LE(out, ptr + 10, 0); // STORE
      writeU16LE(out, ptr + 12, dosTime);
      writeU16LE(out, ptr + 14, dosDate);
      writeU32LE(out, ptr + 16, e.crc);
      writeU32LE(out, ptr + 20, e.dataBytes.length);
      writeU32LE(out, ptr + 24, e.dataBytes.length);
      writeU16LE(out, ptr + 28, e.nameBytes.length);
      writeU16LE(out, ptr + 30, 0);
      writeU16LE(out, ptr + 32, 0);
      writeU16LE(out, ptr + 34, 0);
      writeU16LE(out, ptr + 36, 0);
      writeU32LE(out, ptr + 38, 0);
      writeU32LE(out, ptr + 42, e.localOffset);
      ptr += 46;
      out.set(e.nameBytes, ptr);
      ptr += e.nameBytes.length;
    }

    const cdSize = ptr - cdStart;
    writeU32LE(out, ptr, 0x06054b50);
    writeU16LE(out, ptr + 4, 0);
    writeU16LE(out, ptr + 6, 0);
    writeU16LE(out, ptr + 8, entries.length);
    writeU16LE(out, ptr + 10, entries.length);
    writeU32LE(out, ptr + 12, cdSize);
    writeU32LE(out, ptr + 16, cdStart);
    writeU16LE(out, ptr + 20, 0);

    return out;
  }

  // Minimal RFC 1951 DEFLATE inflate for reading archives from NVivo/ATLAS.ti/MAXQDA/Python zipfile
  function buildHuffmanTable(lengths) {
    let maxLen = 0;
    const count = new Int32Array(16);
    for (let i = 0; i < lengths.length; i++) {
      const l = lengths[i];
      if (l > 0) {
        count[l]++;
        if (l > maxLen) maxLen = l;
      }
    }
    if (maxLen === 0) return { maxLen: 0, tables: {} };
    const nextCode = new Int32Array(16);
    let code = 0;
    for (let bits = 1; bits <= 15; bits++) {
      code = (code + count[bits - 1]) << 1;
      nextCode[bits] = code;
    }
    const tables = {};
    for (let sym = 0; sym < lengths.length; sym++) {
      const l = lengths[sym];
      if (l > 0) {
        const c = nextCode[l]++;
        if (!tables[l]) tables[l] = {};
        tables[l][c] = sym;
      }
    }
    return { maxLen, tables };
  }

  const LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
  const LEN_EXTRA = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
  const DIST_EXTRA = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  const CL_ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

  const MAX_ENTRIES = 4096;
  const MAX_ENTRY_BYTES = 32 * 1024 * 1024;
  const MAX_TOTAL_INFLATED_BYTES = 128 * 1024 * 1024;
  const MAX_EXPANSION_RATIO = 100;
  const EXPANSION_CHECK_THRESHOLD = 1024 * 1024;

  function assertSafeZipEntryName(name) {
    const raw = String(name == null ? "" : name);
    if (!raw) throw new Error("Invalid ZIP/QDPX entry: empty filename");
    if (raw.indexOf("\u0000") !== -1) {
      throw new Error(`Unsafe ZIP/QDPX entry name (NUL byte): "${raw}"`);
    }
    if (raw.startsWith("/") || raw.startsWith("\\") || /^[A-Za-z]:/.test(raw)) {
      throw new Error(`Unsafe ZIP/QDPX entry name (absolute path): "${raw}"`);
    }
    const parts = raw.replace(/\\/g, "/").split("/");
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === "..") {
        throw new Error(`Unsafe ZIP/QDPX entry name (path traversal): "${raw}"`);
      }
    }
  }

  function assertNoOverlapSpan(spans, start, end, name) {
    let lo = 0;
    let hi = spans.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (spans[mid].start < start) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && spans[lo - 1].end > start) {
      throw new Error(`Overlapping ZIP local header detected for "${name}"`);
    }
    if (lo < spans.length && end > spans[lo].start) {
      throw new Error(`Overlapping ZIP local header detected for "${name}"`);
    }
    spans.splice(lo, 0, { start, end });
  }

  function inflateRaw(data, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const maxBytes = Number.isFinite(o.maxBytes) && o.maxBytes >= 0
      ? Math.min(MAX_ENTRY_BYTES, o.maxBytes)
      : MAX_ENTRY_BYTES;
    const compLen = Math.max(1, data.length);
    const checkOutLimit = (nextLen) => {
      if (nextLen > maxBytes) {
        throw new Error(`DEFLATE stream exceeds ${Math.round(MAX_ENTRY_BYTES / (1024 * 1024))} MiB entry or total safety limit`);
      }
      if (nextLen > EXPANSION_CHECK_THRESHOLD && nextLen / compLen > MAX_EXPANSION_RATIO) {
        throw new Error(`DEFLATE stream exceeds ${MAX_EXPANSION_RATIO}x compression ratio safety limit`);
      }
    };

    let bitPos = 0;
    const readBits = (n) => {
      let val = 0;
      for (let i = 0; i < n; i++) {
        const byteIdx = bitPos >>> 3;
        if (byteIdx >= data.length) throw new Error("Unexpected end of DEFLATE stream");
        val |= ((data[byteIdx] >>> (bitPos & 7)) & 1) << i;
        bitPos++;
      }
      return val;
    };
    const decodeSym = (tbl) => {
      let code = 0;
      for (let len = 1; len <= tbl.maxLen; len++) {
        code = (code << 1) | readBits(1);
        const bucket = tbl.tables[len];
        if (bucket && bucket[code] !== undefined) return bucket[code];
      }
      throw new Error("Invalid Huffman code in DEFLATE stream");
    };

    const out = [];
    let finalBlock = 0;
    while (!finalBlock) {
      finalBlock = readBits(1);
      const btype = readBits(2);
      if (btype === 0) {
        bitPos = (bitPos + 7) & ~7;
        const pos = bitPos >>> 3;
        if (pos + 4 > data.length) throw new Error("Truncated stored DEFLATE block header");
        const len = data[pos] | (data[pos + 1] << 8);
        const nlen = data[pos + 2] | (data[pos + 3] << 8);
        if (((len ^ nlen) & 0xffff) !== 0xffff) {
          throw new Error("Corrupt stored DEFLATE block length/nlen mismatch");
        }
        bitPos += 32;
        const start = bitPos >>> 3;
        if (start + len > data.length) throw new Error("Truncated stored DEFLATE block payload");
        checkOutLimit(out.length + len);
        for (let i = 0; i < len; i++) out.push(data[start + i]);
        bitPos += len * 8;
      } else if (btype === 1 || btype === 2) {
        let litTbl;
        let distTbl;
        if (btype === 1) {
          const litLens = new Array(288);
          for (let i = 0; i <= 143; i++) litLens[i] = 8;
          for (let i = 144; i <= 255; i++) litLens[i] = 9;
          for (let i = 256; i <= 279; i++) litLens[i] = 7;
          for (let i = 280; i <= 287; i++) litLens[i] = 8;
          litTbl = buildHuffmanTable(litLens);
          distTbl = buildHuffmanTable(new Array(32).fill(5));
        } else {
          const hlit = readBits(5) + 257;
          const hdist = readBits(5) + 1;
          const hclen = readBits(4) + 4;
          const clLens = new Array(19).fill(0);
          for (let i = 0; i < hclen; i++) clLens[CL_ORDER[i]] = readBits(3);
          const clTbl = buildHuffmanTable(clLens);
          const totalLens = hlit + hdist;
          const lens = [];
          while (lens.length < totalLens) {
            const sym = decodeSym(clTbl);
            if (sym < 16) lens.push(sym);
            else if (sym === 16) {
              if (lens.length === 0) throw new Error("Invalid repeat-previous length code in DEFLATE stream");
              const rep = readBits(2) + 3;
              const prev = lens[lens.length - 1];
              for (let r = 0; r < rep && lens.length < totalLens; r++) lens.push(prev);
            } else if (sym === 17) {
              const rep = readBits(3) + 3;
              for (let r = 0; r < rep && lens.length < totalLens; r++) lens.push(0);
            } else if (sym === 18) {
              const rep = readBits(7) + 11;
              for (let r = 0; r < rep && lens.length < totalLens; r++) lens.push(0);
            } else {
              throw new Error("Invalid code-length symbol in DEFLATE stream");
            }
          }
          litTbl = buildHuffmanTable(lens.slice(0, hlit));
          distTbl = buildHuffmanTable(lens.slice(hlit, totalLens));
        }
        while (true) {
          const sym = decodeSym(litTbl);
          if (sym < 256) {
            checkOutLimit(out.length + 1);
            out.push(sym);
          } else if (sym === 256) break;
          else if (sym <= 285) {
            const li = sym - 257;
            const len = LEN_BASE[li] + (LEN_EXTRA[li] ? readBits(LEN_EXTRA[li]) : 0);
            const di = decodeSym(distTbl);
            if (di > 29) throw new Error("Invalid distance symbol in DEFLATE stream");
            const dist = DIST_BASE[di] + (DIST_EXTRA[di] ? readBits(DIST_EXTRA[di]) : 0);
            if (dist <= 0 || dist > out.length) throw new Error("Invalid back-reference distance in DEFLATE stream");
            checkOutLimit(out.length + len);
            for (let k = 0; k < len; k++) out.push(out[out.length - dist]);
          } else {
            throw new Error("Invalid literal/length symbol in DEFLATE stream");
          }
        }
      } else {
        throw new Error("Invalid DEFLATE block type");
      }
    }
    return new Uint8Array(out);
  }

  function readZipEntries(input) {
    const u8 = asUint8(input);
    if (u8.length < 22) throw new Error("Invalid ZIP/QDPX archive: too small");

    const minOff = Math.max(0, u8.length - 65557);
    let eocdOff = -1;
    for (let i = u8.length - 22; i >= minOff; i--) {
      if (readU32LE(u8, i) === 0x06054b50) {
        const cLen = readU16LE(u8, i + 20);
        if (i + 22 + cLen <= u8.length) {
          eocdOff = i;
          break;
        }
      }
    }
    if (eocdOff < 0) throw new Error("Invalid ZIP/QDPX archive: EOCD not found");

    const totalEntries = readU16LE(u8, eocdOff + 10);
    if (totalEntries > MAX_ENTRIES) {
      throw new Error(`ZIP/QDPX archive exceeds maximum entry limit (${MAX_ENTRIES})`);
    }
    const cdSize = readU32LE(u8, eocdOff + 12);
    const cdOffset = readU32LE(u8, eocdOff + 16);
    const cdEnd = cdOffset + cdSize;
    if (cdOffset > u8.length || cdEnd > u8.length || cdEnd > eocdOff) {
      throw new Error("Invalid ZIP/QDPX archive: Central Directory out of bounds");
    }

    const entries = [];
    const byName = new Map();
    const usedSpans = [];
    let totalInflated = 0;
    let ptr = cdOffset;
    for (let idx = 0; idx < totalEntries; idx++) {
      if (ptr + 46 > cdEnd || readU32LE(u8, ptr) !== 0x02014b50) {
        throw new Error(`Invalid ZIP Central Directory header at ${idx}`);
      }
      const method = readU16LE(u8, ptr + 10);
      const expectedCrc = readU32LE(u8, ptr + 16);
      const compSize = readU32LE(u8, ptr + 20);
      const uncompSize = readU32LE(u8, ptr + 24);
      const nameLen = readU16LE(u8, ptr + 28);
      const extraLen = readU16LE(u8, ptr + 30);
      const commentLen = readU16LE(u8, ptr + 32);
      const localOff = readU32LE(u8, ptr + 42);
      const nextPtr = ptr + 46 + nameLen + extraLen + commentLen;
      if (nextPtr > cdEnd) {
        throw new Error(`Invalid ZIP Central Directory entry bounds at ${idx}`);
      }
      const name = fromUtf8Bytes(u8.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr = nextPtr;

      assertSafeZipEntryName(name);
      if (uncompSize > MAX_ENTRY_BYTES) {
        throw new Error(`ZIP entry "${name}" exceeds ${Math.round(MAX_ENTRY_BYTES / (1024 * 1024))} MiB entry limit`);
      }
      if (totalInflated + uncompSize > MAX_TOTAL_INFLATED_BYTES) {
        throw new Error(`ZIP/QDPX archive exceeds ${Math.round(MAX_TOTAL_INFLATED_BYTES / (1024 * 1024))} MiB total inflated limit`);
      }
      if (method === 8 && uncompSize > EXPANSION_CHECK_THRESHOLD && uncompSize / Math.max(1, compSize) > MAX_EXPANSION_RATIO) {
        throw new Error(`ZIP entry "${name}" exceeds ${MAX_EXPANSION_RATIO}x compression ratio limit`);
      }

      if (localOff + 30 > u8.length || readU32LE(u8, localOff) !== 0x04034b50) {
        throw new Error(`Invalid ZIP Local Header for "${name}"`);
      }
      const lNameLen = readU16LE(u8, localOff + 26);
      const lExtraLen = readU16LE(u8, localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const dataEnd = dataStart + compSize;
      if (dataStart > u8.length || dataEnd > u8.length) {
        throw new Error(`ZIP entry payload out of bounds for "${name}"`);
      }
      assertNoOverlapSpan(usedSpans, localOff, dataEnd, name);

      const compBytes = u8.subarray(dataStart, dataEnd);
      const remainingBudget = MAX_TOTAL_INFLATED_BYTES - totalInflated;

      let data;
      if (method === 0) {
        if (compSize > MAX_ENTRY_BYTES || compSize > remainingBudget) {
          throw new Error(`ZIP entry "${name}" exceeds safety byte limit`);
        }
        data = new Uint8Array(compBytes);
      } else if (method === 8) {
        data = inflateRaw(compBytes, { maxBytes: Math.min(MAX_ENTRY_BYTES, remainingBudget) });
      } else {
        throw new Error(`Unsupported ZIP compression method ${method} for "${name}"`);
      }

      totalInflated += data.length;
      if (totalInflated > MAX_TOTAL_INFLATED_BYTES) {
        throw new Error(`ZIP/QDPX archive exceeds ${Math.round(MAX_TOTAL_INFLATED_BYTES / (1024 * 1024))} MiB total inflated limit`);
      }

      const actualCrc = crc32(data);
      if (actualCrc !== expectedCrc) {
        throw new Error(`CRC-32 mismatch for "${name}"`);
      }
      const rec = { name, data, crc32: actualCrc };
      entries.push(rec);
      byName.set(name, rec);
    }

    return { entries, byName };
  }

  function hash32(str, seed) {
    let h = seed >>> 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function deterministicUuid(seedStr) {
    const h1 = hash32(seedStr, 0x811c9dc5).toString(16).padStart(8, "0");
    const h2 = hash32(seedStr, 0x1b873593).toString(16).padStart(8, "0");
    const h3 = hash32(seedStr, 0x85ebca6b).toString(16).padStart(8, "0");
    const h4 = hash32(seedStr, 0xc2b2ae35).toString(16).padStart(8, "0");
    const raw = (h1 + h2 + h3 + h4).slice(0, 32);
    const ver = "4" + raw.slice(13, 16);
    const variantHex = ((parseInt(raw[16], 16) & 0x3) | 0x8).toString(16);
    return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${ver}-${variantHex}${raw.slice(17, 20)}-${raw.slice(20, 32)}`;
  }

  function escapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function unescapeXml(str) {
    const raw = String(str == null ? "" : str);
    const cdataParts = [];
    const withTokens = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => {
      const tok = `\u0000CDATA${cdataParts.length}\u0000`;
      cdataParts.push(inner);
      return tok;
    });
    const decoded = withTokens
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
      })
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&gt;/g, ">")
      .replace(/&lt;/g, "<")
      .replace(/&amp;/g, "&");
    if (!cdataParts.length) return decoded;
    return decoded.replace(/\u0000CDATA(\d+)\u0000/g, (_, idx) => cdataParts[Number(idx)] || "");
  }

  function parseXmlAttributes(attrStr) {
    const attrs = {};
    const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = re.exec(String(attrStr || ""))) !== null) {
      attrs[m[1]] = unescapeXml(m[2] !== undefined ? m[2] : m[3]);
    }
    return attrs;
  }

  function renderCodeXmlTree(nodes, indent, guidMap, outLines) {
    const list = Array.isArray(nodes) ? nodes : [];
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (!n || !n.path) continue;
      const guid = deterministicUuid(`qs|code|${n.path.toLowerCase()}`);
      guidMap.set(n.path.toLowerCase(), guid);
      const color = n.color && /^#[0-9a-f]{6}$/i.test(n.color) ? n.color.toUpperCase() : "#E879F9";
      const hasChildren = Array.isArray(n.children) && n.children.length > 0;
      const hasDesc = Boolean(n.description && n.description.trim());
      if (!hasChildren && !hasDesc) {
        outLines.push(
          `${indent}<Code guid="${guid}" name="${escapeXml(n.name)}" isCodable="true" color="${color}"/>`
        );
      } else {
        outLines.push(
          `${indent}<Code guid="${guid}" name="${escapeXml(n.name)}" isCodable="true" color="${color}">`
        );
        if (hasDesc) {
          outLines.push(`${indent}  <Description>${escapeXml(n.description.trim())}</Description>`);
        }
        if (hasChildren) {
          renderCodeXmlTree(n.children, indent + "  ", guidMap, outLines);
        }
        outLines.push(`${indent}</Code>`);
      }
    }
  }

  function ensureTreeNodesForCodes(codeTree, segments) {
    const roots = Array.isArray(codeTree) ? JSON.parse(JSON.stringify(codeTree)) : [];
    const byKey = new Map();
    const index = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        byKey.set(String(arr[i].path || arr[i].name).toLowerCase(), arr[i]);
        if (Array.isArray(arr[i].children)) index(arr[i].children);
      }
    };
    index(roots);

    const segs = Array.isArray(segments) ? segments : [];
    for (let i = 0; i < segs.length; i++) {
      const codes = segs[i].codes || [];
      for (let j = 0; j < codes.length; j++) {
        const parts = String(codes[j] || "").split("/").filter(Boolean);
        let prefix = "";
        let parentArr = roots;
        for (let p = 0; p < parts.length; p++) {
          prefix = prefix ? `${prefix}/${parts[p]}` : parts[p];
          const k = prefix.toLowerCase();
          if (!byKey.has(k)) {
            const node = {
              path: prefix,
              name: parts[p],
              color: "#E879F9",
              description: "",
              children: [],
            };
            parentArr.push(node);
            byKey.set(k, node);
          }
          const existing = byKey.get(k);
          if (!Array.isArray(existing.children)) existing.children = [];
          parentArr = existing.children;
        }
      }
    }
    return roots;
  }

  function sanitizeFileName(name) {
    return String(name || "qualitative-project")
      .replace(/[\\/:*?"<>|#^\[\]]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "qualitative-project";
  }

  function buildRefiQdaProject(data) {
    const d = data && typeof data === "object" ? data : {};
    const projectName = String(d.projectName || "Qualitative Studio Project").trim();
    const origin = String(d.origin || DEFAULT_ORIGIN).trim();
    const userName = String(d.userName || "Researcher").trim();
    const creationDateTime = d.creationDateTime || new Date().toISOString();
    const userGuid = deterministicUuid(`qs|user|${userName}`);
    const segments = Array.isArray(d.segments) ? d.segments : [];
    const memos = Array.isArray(d.memos) ? d.memos : [];
    const codeTree = ensureTreeNodesForCodes(d.codeTree, segments);

    const codeGuidMap = new Map();
    const codeLines = [];
    renderCodeXmlTree(codeTree, "      ", codeGuidMap, codeLines);

    // Group segments by docPath
    const segsByDoc = new Map();
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg || !seg.docPath) continue;
      if (!segsByDoc.has(seg.docPath)) segsByDoc.set(seg.docPath, []);
      segsByDoc.get(seg.docPath).push(seg);
    }

    const docOrder = Array.isArray(d.documents) && d.documents.length > 0
      ? d.documents.map((doc) => doc.path).filter((p) => segsByDoc.has(p))
      : Array.from(segsByDoc.keys()).sort();
    for (const p of segsByDoc.keys()) {
      if (!docOrder.includes(p)) docOrder.push(p);
    }

    // Map full document content by path when provided so <TextSource> preserves full uncoded context
    const docContentByPath = new Map();
    if (Array.isArray(d.documents)) {
      for (const docObj of d.documents) {
        if (docObj && docObj.path && typeof docObj.content === "string" && docObj.content.trim()) {
          docContentByPath.set(docObj.path, docObj.content);
        }
      }
    }

    const resolveMemoSourceKey = (rawSrc) => {
      const cleaned = String(rawSrc || "")
        .trim()
        .replace(/^\[\[/, "")
        .replace(/\]\]$/, "")
        .split("|")[0]
        .trim();
      if (!cleaned) return "";
      if (docOrder.includes(cleaned)) return cleaned;
      const withMd = cleaned.endsWith(".md") ? cleaned : `${cleaned}.md`;
      const baseWant = withMd.split("/").pop().toLowerCase();
      for (const dp of docOrder) {
        if (dp === withMd || dp.split("/").pop().toLowerCase() === baseWant) return dp;
      }
      return cleaned;
    };

    const files = [];
    const sourceXmlBlocks = [];
    const noteXmlBlocks = [];
    const noteGuidsBySource = new Map();
    let memoCount = 0;

    for (let i = 0; i < memos.length; i++) {
      const m = memos[i];
      if (!m) continue;
      memoCount++;
      const nGuid = deterministicUuid(`qs|note|${m.id || i}`);
      const nText = String(m.body || m.excerpt || "").trim();
      noteXmlBlocks.push(
        `    <Note guid="${nGuid}" name="${escapeXml(m.title || `Memo ${i + 1}`)}" creatingUser="${userGuid}" creationDateTime="${creationDateTime}" modifiedUser="${userGuid}" modifiedDateTime="${creationDateTime}">`,
        `      <PlainTextContent>${escapeXml(nText)}</PlainTextContent>`,
        `    </Note>`
      );
      const srcs = Array.isArray(m.sources) && m.sources.length ? m.sources : m.filePath ? [m.filePath] : [];
      for (let s = 0; s < srcs.length; s++) {
        const key = resolveMemoSourceKey(srcs[s]);
        if (!key) continue;
        if (!noteGuidsBySource.has(key)) noteGuidsBySource.set(key, []);
        if (!noteGuidsBySource.get(key).includes(nGuid)) noteGuidsBySource.get(key).push(nGuid);
      }
    }

    const codePointLen = (str) => Array.from(String(str || "")).length;
    const stripMdToReadableTranscript = (rawMd) =>
      String(rawMd || "")
        .replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "")
        .replace(/<span\b[^>]*tnt-subcode-chip[^>]*>[\s\S]*?<\/span>/gi, "")
        .replace(/<\/?(?:mark|span|u)\b[^>]*>/gi, "")
        .replace(/==([^=\n]+)==/g, "$1")
        .replace(/\r\n?/g, "\n");

    let selectionCount = 0;
    for (let i = 0; i < docOrder.length; i++) {
      const docPath = docOrder[i];
      const docSegs = segsByDoc.get(docPath) || [];
      const srcGuid = deterministicUuid(`qs|src|${docPath}`);
      const internalFile = `src_${String(i + 1).padStart(3, "0")}.txt`;
      const docTitle = docSegs[0]?.docTitle || docPath.replace(/\.md$/i, "").split("/").pop() || docPath;

      let plainText = "";
      const selections = [];
      const fullRaw = docContentByPath.get(docPath);
      if (fullRaw) {
        plainText = stripMdToReadableTranscript(fullRaw).trim() + "\n";
        let searchFrom = 0;
        for (let s = 0; s < docSegs.length; s++) {
          const seg = docSegs[s];
          const excerpt = String(seg.text || "");
          if (!excerpt) continue;
          let idx = plainText.indexOf(excerpt, searchFrom);
          if (idx < 0) idx = plainText.indexOf(excerpt);
          if (idx >= 0) {
            const start = codePointLen(plainText.slice(0, idx));
            const end = start + codePointLen(excerpt);
            selections.push({ seg, start, end });
            searchFrom = idx + excerpt.length;
          } else {
            plainText += "\n" + excerpt + "\n";
            const appendedIdx = plainText.lastIndexOf(excerpt);
            const start = codePointLen(plainText.slice(0, appendedIdx));
            const end = start + codePointLen(excerpt);
            selections.push({ seg, start, end });
          }
        }
      } else {
        for (let s = 0; s < docSegs.length; s++) {
          const seg = docSegs[s];
          const excerpt = String(seg.text || "");
          if (!excerpt) continue;
          if (plainText.length > 0) plainText += "\n\n";
          const start = codePointLen(plainText);
          plainText += excerpt;
          const end = codePointLen(plainText);
          selections.push({ seg, start, end });
        }
        plainText += "\n";
      }
      files.push({ name: `sources/${internalFile}`, data: plainText });

      const srcBlock = [
        `    <TextSource guid="${srcGuid}" name="${escapeXml(docTitle)}" plainTextPath="internal://${internalFile}" creatingUser="${userGuid}" creationDateTime="${creationDateTime}" modifiedUser="${userGuid}" modifiedDateTime="${creationDateTime}">`,
        `      <Description>${escapeXml(docPath)}</Description>`,
      ];

      const linkedNotes = noteGuidsBySource.get(docPath) || [];
      for (let ln = 0; ln < linkedNotes.length; ln++) {
        srcBlock.push(`      <NoteRef targetGUID="${linkedNotes[ln]}"/>`);
      }

      for (let s = 0; s < selections.length; s++) {
        const item = selections[s];
        const selGuid = deterministicUuid(`qs|sel|${docPath}|${item.start}|${item.end}|${s}`);
        const selName = `${(item.seg.codes || []).join(", ")}`.slice(0, 80) || `Segment ${s + 1}`;
        srcBlock.push(
          `      <PlainTextSelection guid="${selGuid}" name="${escapeXml(selName)}" startPosition="${item.start}" endPosition="${item.end}" creatingUser="${userGuid}" creationDateTime="${creationDateTime}" modifiedUser="${userGuid}" modifiedDateTime="${creationDateTime}">`
        );
        const codes = item.seg.codes || [];
        for (let c = 0; c < codes.length; c++) {
          const targetGuid = codeGuidMap.get(String(codes[c]).toLowerCase());
          if (!targetGuid) continue;
          const codGuid = deterministicUuid(`qs|cod|${selGuid}|${targetGuid}`);
          srcBlock.push(
            `        <Coding guid="${codGuid}" creatingUser="${userGuid}" creationDateTime="${creationDateTime}">`,
            `          <CodeRef targetGUID="${targetGuid}"/>`,
            `        </Coding>`
          );
        }
        srcBlock.push(`      </PlainTextSelection>`);
        selectionCount++;
      }
      srcBlock.push(`    </TextSource>`);
      sourceXmlBlocks.push(srcBlock.join("\n"));
    }

    const lines = [
      '<?xml version="1.0" encoding="utf-8"?>',
      `<Project xmlns="${REFI_QDA_PROJECT_NS}" name="${escapeXml(projectName)}" origin="${escapeXml(origin)}" creatingUserGUID="${userGuid}" creationDateTime="${creationDateTime}" modifiedUserGUID="${userGuid}" modifiedDateTime="${creationDateTime}">`,
      "  <Users>",
      `    <User guid="${userGuid}" name="${escapeXml(userName)}"/>`,
      "  </Users>",
      "  <CodeBook>",
      "    <Codes>",
      ...codeLines,
      "    </Codes>",
      "  </CodeBook>",
      "  <Sources>",
      ...sourceXmlBlocks,
      "  </Sources>",
    ];
    if (noteXmlBlocks.length > 0) {
      lines.push("  <Notes>", ...noteXmlBlocks, "  </Notes>");
    }
    lines.push(
      `  <Description>${escapeXml(`Exported by ${origin}: ${docOrder.length} source(s), ${codeGuidMap.size} code(s), ${selectionCount} selection(s), ${memoCount} memo(s).`)}</Description>`,
      "</Project>"
    );

    const projectQde = lines.join("\n") + "\n";
    return {
      projectName,
      creationDateTime,
      projectQde,
      files: [{ name: "project.qde", data: projectQde }, ...files],
      stats: {
        codeCount: codeGuidMap.size,
        sourceCount: docOrder.length,
        selectionCount,
        memoCount,
      },
    };
  }

  function exportQdpxArchive(data, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const proj = buildRefiQdaProject(data);
    const bytes = buildZipBytes(proj.files, { date: o.date || new Date(proj.creationDateTime) });
    const dateISO = String(o.dateISO || proj.creationDateTime.slice(0, 10));
    const fileName = `${sanitizeFileName(proj.projectName)} (${dateISO}).qdpx`;
    return { bytes, projectQde: proj.projectQde, files: proj.files, stats: proj.stats, fileName };
  }

  function exportQdcCodebookXml(codeTree, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const origin = String(o.origin || DEFAULT_ORIGIN);
    const guidMap = new Map();
    const codeLines = [];
    renderCodeXmlTree(Array.isArray(codeTree) ? codeTree : [], "    ", guidMap, codeLines);
    return [
      '<?xml version="1.0" encoding="utf-8"?>',
      `<CodeBook xmlns="${REFI_QDA_CODEBOOK_NS}" origin="${escapeXml(origin)}">`,
      "  <Codes>",
      ...codeLines,
      "  </Codes>",
      "</CodeBook>",
      "",
    ].join("\n");
  }

  const RESERVED_PROTO_SEGMENT_RE = /^(?:__proto__|constructor|prototype)$/i;

  function parseNestedCodes(codesXml) {
    const codes = [];
    const codeByGuid = new Map();
    const tokenRe = /<(\/?)Code\b([^>]*?)(\/?)>|<Description>([\s\S]*?)<\/Description>/gi;
    const stack = [];
    let m;
    while ((m = tokenRe.exec(codesXml)) !== null) {
      if (m[4] !== undefined) {
        const top = stack.length > 0 ? stack[stack.length - 1] : null;
        if (top) {
          top.description = unescapeXml(m[4]).trim();
        }
        continue;
      }
      const isClose = m[1] === "/";
      const isSelfClose = m[3] === "/";
      if (isClose) {
        stack.pop();
        continue;
      }
      const attrs = parseXmlAttributes(m[2]);
      const name = String(attrs.name || "").trim();
      const hasReservedSeg = name
        .split(/[\\/]/)
        .some((seg) => RESERVED_PROTO_SEGMENT_RE.test(seg.trim()));
      if (!name || hasReservedSeg) {
        if (!isSelfClose) stack.push(null);
        continue;
      }
      let parentRec = null;
      let validDepth = 0;
      for (let si = 0; si < stack.length; si++) {
        if (stack[si]) {
          parentRec = stack[si];
          validDepth++;
        }
      }
      const parentPath = parentRec ? parentRec.path : "";
      const fullPath = parentPath ? `${parentPath}/${name}` : name;
      const rec = {
        guid: attrs.guid || deterministicUuid(`qs|imp|${fullPath}`),
        name,
        path: fullPath,
        parentPath,
        depth: validDepth,
        color: attrs.color && /^#[0-9a-f]{6}$/i.test(attrs.color) ? attrs.color.toUpperCase() : "#E879F9",
        description: "",
      };
      codes.push(rec);
      codeByGuid.set(rec.guid, rec);
      if (!isSelfClose) stack.push(rec);
    }
    return { codes, codeByGuid };
  }

  function parseRefiQdaXml(xmlText) {
    const raw = String(xmlText || "").trim();
    if (!raw) throw new Error("Empty REFI-QDA XML input.");
    const isProject = /<Project\b/i.test(raw);
    const isCodebook = /<CodeBook\b/i.test(raw);
    if (!isProject && !isCodebook) {
      throw new Error("Invalid REFI-QDA XML: missing <Project> or <CodeBook> element.");
    }

    const rootM = /<(Project|CodeBook)\b([^>]*)>/i.exec(raw);
    const rootAttrs = parseXmlAttributes(rootM ? rootM[2] : "");
    const projectName = String(rootAttrs.name || "Imported REFI-QDA Project").trim();

    const codesMatch = /<Codes\b[^>]*>([\s\S]*?)<\/Codes>/i.exec(raw);
    const { codes, codeByGuid } = parseNestedCodes(codesMatch ? codesMatch[1] : "");

    const sources = [];
    const srcRe = /<TextSource\b([^>]*)>([\s\S]*?)<\/TextSource>/gi;
    let sm;
    while ((sm = srcRe.exec(raw)) !== null) {
      const attrs = parseXmlAttributes(sm[1]);
      const inner = sm[2];
      const selections = [];
      const selRe = /<PlainTextSelection\b([^>]*)>([\s\S]*?)<\/PlainTextSelection>/gi;
      let xm;
      while ((xm = selRe.exec(inner)) !== null) {
        const xAttrs = parseXmlAttributes(xm[1]);
        const codeRefs = [];
        const refRe = /<CodeRef\b([^>]*?)\/?\s*>/gi;
        let rm;
        while ((rm = refRe.exec(xm[2])) !== null) {
          const rAttrs = parseXmlAttributes(rm[1]);
          if (rAttrs.targetGUID) {
            const c = codeByGuid.get(rAttrs.targetGUID);
            if (c) codeRefs.push(c.path);
          }
        }
        selections.push({
          guid: xAttrs.guid || "",
          name: xAttrs.name || "",
          startPosition: parseInt(xAttrs.startPosition, 10) || 0,
          endPosition: parseInt(xAttrs.endPosition, 10) || 0,
          codes: codeRefs,
          text: "",
        });
      }
      sources.push({
        guid: attrs.guid || "",
        name: attrs.name || "Untitled Source",
        plainTextPath: String(attrs.plainTextPath || "").replace(/^internal:\/\//, ""),
        selections,
        plainText: "",
      });
    }

    const memos = [];
    const noteRe = /<Note\b([^>]*)>([\s\S]*?)<\/Note>/gi;
    let nm;
    while ((nm = noteRe.exec(raw)) !== null) {
      const attrs = parseXmlAttributes(nm[1]);
      const ptM = /<PlainTextContent>([\s\S]*?)<\/PlainTextContent>/i.exec(nm[2]);
      memos.push({
        guid: attrs.guid || "",
        title: attrs.name || "Imported Memo",
        body: ptM ? unescapeXml(ptM[1]).trim() : "",
      });
    }

    return {
      format: isProject ? "project" : "codebook",
      projectName,
      codes,
      sources,
      memos,
      stats: {
        codeCount: codes.length,
        sourceCount: sources.length,
        selectionCount: sources.reduce((acc, s) => acc + s.selections.length, 0),
        memoCount: memos.length,
      },
    };
  }

  function importQdpxArchive(inputBytes) {
    const zip = readZipEntries(inputBytes);
    const qdeEntry =
      zip.byName.get("project.qde") ||
      zip.entries.find((e) => /\.qd[ce]$/i.test(e.name) || /^project\.qde$/i.test(e.name.split("/").pop()));
    if (!qdeEntry) {
      throw new Error("No project.qde or .qdc XML found inside archive.");
    }
    const xmlText = fromUtf8Bytes(qdeEntry.data);
    const parsed = parseRefiQdaXml(xmlText);

    for (let i = 0; i < parsed.sources.length; i++) {
      const src = parsed.sources[i];
      const target = src.plainTextPath;
      if (!target) continue;
      const entry =
        zip.byName.get(`sources/${target}`) ||
        zip.byName.get(target) ||
        zip.entries.find((e) => e.name.endsWith(`/${target}`));
      if (!entry) continue;
      const plainText = fromUtf8Bytes(entry.data);
      src.plainText = plainText;
      const codepoints = Array.from(plainText);
      for (let s = 0; s < src.selections.length; s++) {
        const sel = src.selections[s];
        if (sel.startPosition >= 0 && sel.endPosition <= codepoints.length && sel.endPosition > sel.startPosition) {
          sel.text = codepoints.slice(sel.startPosition, sel.endPosition).join("");
        }
      }
    }
    return parsed;
  }

  function reconstructCodedMarkdown(importedSource) {
    const src = importedSource && typeof importedSource === "object" ? importedSource : {};
    const title = String(src.name || "Imported Source").replace(/[\r\n]+/g, " ").trim() || "Imported Source";
    const yamlTitle = title.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const lines = ["---", "qs_type: imported-source", `title: "${yamlTitle}"`, "---", "", `# ${title}`, ""];
    const sels = Array.isArray(src.selections) ? [...src.selections] : [];
    sels.sort((a, b) => a.startPosition - b.startPosition);

    if (sels.length === 0) {
      if (src.plainText) lines.push(String(src.plainText).trim(), "");
      return lines.join("\n");
    }

    const cp = src.plainText ? Array.from(src.plainText) : [];
    for (let i = 0; i < sels.length; i++) {
      const sel = sels[i];
      const excerpt = (sel.text || (cp.length ? cp.slice(sel.startPosition, sel.endPosition).join("") : "")).trim();
      if (!excerpt) continue;
      const tags = (sel.codes || []).map((c) => `#${String(c).replace(/\s+/g, "-")}`).join(" ");
      lines.push(`- ==${excerpt}==${tags ? ` ${tags}` : ""}`);
    }
    lines.push("");
    return lines.join("\n");
  }

  return {
    REFI_QDA_PROJECT_NS,
    REFI_QDA_CODEBOOK_NS,
    crc32,
    buildZipBytes,
    readZipEntries,
    deterministicUuid,
    escapeXml,
    unescapeXml,
    buildRefiQdaProject,
    exportQdpxArchive,
    exportQdcCodebookXml,
    parseRefiQdaXml,
    importQdpxArchive,
    reconstructCodedMarkdown,
  };
});
