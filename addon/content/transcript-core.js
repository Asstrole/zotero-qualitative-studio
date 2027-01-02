/* Qualitative Studio — Pure-JS Transcript & Waveform Core (transcript-core.js)
 *
 * Handles:
 *   1. Timestamp parsing/formatting (HH:MM:SS.mmm / HH:MM:SS,mmm / MM:SS)
 *   2. WebVTT (.vtt) & SubRip (.srt) parsing with speaker tags
 *   3. Conversion to plain-Markdown timestamped transcripts
 *   4. Parsing coded cues back from Markdown transcripts for live media sync
 *   5. Safe non-duplicating cue coding
 *   6. Waveform amplitude peak downsampling + pure-vector interactive SVG
 *
 * Pure JS: zero DOM dependencies, zero Node built-ins, zero regex lookbehinds.
 * License: MIT
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.QualitativeTranscriptCore = api;
  } else if (root && typeof root === "object") {
    root.QualitativeTranscriptCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function escapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function parseTimestampToSeconds(raw) {
    const s = String(raw || "").trim().replace(",", ".");
    const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(s);
    if (!m) return null;
    const hrs = m[1] ? parseInt(m[1], 10) : 0;
    const mins = parseInt(m[2], 10);
    const secs = parseInt(m[3], 10);
    const ms = m[4] ? parseInt(m[4].padEnd(3, "0"), 10) : 0;
    if (mins >= 60 || secs >= 60) return null;
    return Number((hrs * 3600 + mins * 60 + secs + ms / 1000).toFixed(3));
  }

  function formatSecondsToTimestamp(sec, includeMs) {
    const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
    const totalMs = Math.round(safe * 1000);
    const h = Math.floor(totalMs / 3600000);
    const m = Math.floor((totalMs % 3600000) / 60000);
    const s = Math.floor((totalMs % 60000) / 1000);
    const ms = totalMs % 1000;
    const pad = (n, len) => String(n).padStart(len || 2, "0");
    if (includeMs) {
      return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
    }
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function stripVttTags(raw) {
    let speaker = "";
    let text = String(raw || "");
    const voiceM = /<v(?:\.[^>\s]+)*\s+([^>]+)>/.exec(text);
    if (voiceM) {
      speaker = voiceM[1].trim();
    }
    text = text
      .replace(/<\/?v(?:\.[^>\s]+)*(?:\s+[^>]*)?>/gi, "")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim();
    if (!speaker) {
      const colonM = /^([A-Z][A-Za-z0-9_ .'-]{1,36}):\s+(.+)$/.exec(text);
      if (colonM) {
        speaker = colonM[1].trim();
        text = colonM[2].trim();
      }
    }
    return { speaker, text };
  }

  function parseVttTranscript(raw) {
    const content = String(raw || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const blocks = content.split(/\n{2,}/);
    const cues = [];
    for (let i = 0; i < blocks.length; i++) {
      const lines = blocks[i].split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) continue;
      if (i === 0 && /^WEBVTT\b/i.test(lines[0])) continue;
      if (/^(NOTE|STYLE|REGION)\b/i.test(lines[0])) continue;

      let timeLineIdx = -1;
      for (let j = 0; j < Math.min(2, lines.length); j++) {
        if (lines[j].includes("-->")) {
          timeLineIdx = j;
          break;
        }
      }
      if (timeLineIdx < 0) continue;
      const parts = lines[timeLineIdx].split("-->");
      const startSec = parseTimestampToSeconds(parts[0].trim().split(/\s+/)[0]);
      const endSec = parseTimestampToSeconds((parts[1] || "").trim().split(/\s+/)[0]);
      if (startSec === null || endSec === null) continue;
      const bodyRaw = lines.slice(timeLineIdx + 1).join(" ");
      const parsed = stripVttTags(bodyRaw);
      if (!parsed.text) continue;
      cues.push({
        index: cues.length + 1,
        startSec,
        endSec,
        speaker: parsed.speaker,
        text: parsed.text,
      });
    }
    return cues;
  }

  function parseSrtTranscript(raw) {
    const content = String(raw || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const blocks = content.split(/\n{2,}/);
    const cues = [];
    for (let i = 0; i < blocks.length; i++) {
      const lines = blocks[i].split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) continue;
      let timeLineIdx = lines[0].includes("-->") ? 0 : lines[1].includes("-->") ? 1 : -1;
      if (timeLineIdx < 0) continue;
      const parts = lines[timeLineIdx].split("-->");
      const startSec = parseTimestampToSeconds(parts[0].trim().split(/\s+/)[0]);
      const endSec = parseTimestampToSeconds((parts[1] || "").trim().split(/\s+/)[0]);
      if (startSec === null || endSec === null) continue;
      const bodyRaw = lines.slice(timeLineIdx + 1).join(" ");
      const parsed = stripVttTags(bodyRaw);
      if (!parsed.text) continue;
      cues.push({
        index: cues.length + 1,
        startSec,
        endSec,
        speaker: parsed.speaker,
        text: parsed.text,
      });
    }
    return cues;
  }

  function parseWhisperJsonTranscript(raw) {
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const segs = Array.isArray(parsed && parsed.segments) ? parsed.segments : [];
      const cues = [];
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (!s || typeof s.text !== "string") continue;
        const startSec = Number.isFinite(Number(s.start)) ? Number(s.start) : 0;
        const endSec = Number.isFinite(Number(s.end)) ? Number(s.end) : startSec + 4;
        const spText = stripVttTags(s.text);
        const speaker = String(s.speaker || spText.speaker || "").trim();
        const text = spText.text;
        if (!text) continue;
        cues.push({ id: `whisper-${i + 1}`, index: cues.length + 1, startSec, endSec, speaker, text });
      }
      return cues;
    } catch (_) {
      return [];
    }
  }

  function parseTranscriptAuto(raw, ext) {
    const e = String(ext || "").toLowerCase().replace(/^\./, "");
    if (e === "json") return parseWhisperJsonTranscript(raw);
    if (e === "srt") return parseSrtTranscript(raw);
    if (e === "vtt") return parseVttTranscript(raw);
    const sample = String(raw || "").trimStart();
    if (sample.startsWith("{") && /"segments"\s*:/.test(sample)) return parseWhisperJsonTranscript(raw);
    if (/^WEBVTT\b/i.test(sample)) return parseVttTranscript(raw);
    if (/^\d+\s*\r?\n\d{2}:\d{2}:\d{2},\d{3}\s*-->/.test(sample)) return parseSrtTranscript(raw);
    return parseVttTranscript(raw);
  }

  function transcriptCuesToMarkdown(cues, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const title = String(o.title || "Interview Transcript").trim();
    const mediaPath = String(o.mediaPath || "").trim();
    const sourcePath = String(o.sourcePath || "").trim();
    const list = Array.isArray(cues) ? cues : [];

    const out = [
      "---",
      "qs_type: transcript",
      `title: "${title.replace(/"/g, '\\"')}"`,
      `qs_media: "${mediaPath.replace(/"/g, '\\"')}"`,
      `qs_transcript_source: "${sourcePath.replace(/"/g, '\\"')}"`,
      "---",
      "",
      `# ${title}`,
      "",
    ];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const ts = `[${formatSecondsToTimestamp(c.startSec, true)} - ${formatSecondsToTimestamp(c.endSec, true)}]`;
      const sp = c.speaker ? `**${c.speaker}:** ` : "";
      out.push(`- ${ts} ${sp}${c.text}`);
    }
    out.push("");
    return out.join("\n");
  }

  function parseMarkdownTranscriptCues(markdown) {
    const lines = String(markdown || "").split("\n");
    const cues = [];
    let pendingHeadingSec = null;
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i].replace(/\r$/, "");
      // Track heading-level timestamp cues such as `## Turn 1 — ... `[00:00:17]``
      if (/^\s*#{1,6}\s+/.test(rawLine)) {
        const hm = /`?\[(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]`?/.exec(rawLine);
        pendingHeadingSec = hm ? parseTimestampToSeconds(hm[1]) : null;
        continue;
      }
      const m = /^\s*(?:[-*]\s+)?`?\[(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)(?:\s*[-–—]\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?))?\]`?\s*(.*)$/.exec(rawLine);
      let startSec = null;
      let endSec = null;
      let rest = "";
      if (m) {
        startSec = parseTimestampToSeconds(m[1]);
        if (startSec === null) continue;
        endSec = m[2] ? parseTimestampToSeconds(m[2]) : startSec + 5;
        rest = m[3].trim();
        pendingHeadingSec = null;
      } else if (pendingHeadingSec !== null && /^\s*\*\*[^*:\n]{1,60}:?\*\*/.test(rawLine)) {
        startSec = pendingHeadingSec;
        endSec = startSec + 5;
        rest = rawLine.trim();
        pendingHeadingSec = null;
      } else {
        continue;
      }
      let speaker = "";
      const spM = /^\*\*([^*:\n]{1,60}):?\*\*:?\s*(.*)$/.exec(rest);
      if (spM) {
        speaker = spM[1].trim();
        rest = spM[2].trim();
      }
      const codes = [];
      const seen = new Set();
      const tagRe = /(^|\s)#([A-Za-z0-9_][\p{L}\p{N}_\-/:]*)/gu;
      let tm;
      while ((tm = tagRe.exec(rest)) !== null) {
        const tag = tm[2];
        if (!tag || /^[0-9]+$/.test(tag) || /^[0-9a-f]{6}$/i.test(tag)) continue;
        const k = tag.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          codes.push(tag);
        }
      }
      const cleanText = rest
        .replace(/(^|\s)#[A-Za-z0-9_][\p{L}\p{N}_\-/:]*/gu, "")
        .replace(/^==([\s\S]*)==$/, "$1")
        .trim();

      cues.push({
        index: cues.length + 1,
        lineNumber: i + 1,
        startSec,
        endSec: endSec !== null ? endSec : startSec + 5,
        speaker,
        text: cleanText,
        codes,
        rawLine,
      });
    }
    return cues;
  }

  function appendCodeToTranscriptLine(markdown, lineNumber, codePath) {
    const cleanCode = String(codePath || "").trim().replace(/^#+/, "").replace(/::/g, "/");
    if (!cleanCode) return String(markdown || "");
    const lines = String(markdown || "").split("\n");
    const idx = lineNumber - 1;
    if (idx < 0 || idx >= lines.length) return String(markdown || "");
    const line = lines[idx].replace(/\r$/, "");
    const lowerTag = `#${cleanCode.toLowerCase()}`;
    if (line.toLowerCase().includes(lowerTag)) {
      return lines.join("\n");
    }
    const tsM = /^(\s*(?:[-*]\s+)?\[[^\]]+\]\s*(?:\*\*[^*]+:?\*\*:?\s*)?)(.+)$/.exec(line);
    if (tsM && !tsM[2].includes("==") && !tsM[2].includes("#")) {
      lines[idx] = `${tsM[1]}==${tsM[2].trim()}== #${cleanCode}`;
    } else {
      lines[idx] = `${line} #${cleanCode}`;
    }
    return lines.join("\n");
  }

  function downsampleAudioPeaks(samples, bucketCount) {
    const count = Math.max(16, Math.min(400, parseInt(bucketCount, 10) || 160));
    const arr = samples && typeof samples.length === "number" ? samples : null;
    if (!arr || arr.length === 0) {
      // Deterministic calm placeholder waveform
      const out = [];
      for (let i = 0; i < count; i++) {
        const t = i / count;
        const env = 0.25 + 0.55 * Math.sin(t * Math.PI);
        const mod = 0.45 + 0.55 * Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.13));
        out.push(Number((env * mod).toFixed(3)));
      }
      return out;
    }

    const blockSize = Math.max(1, Math.floor(arr.length / count));
    const raw = [];
    let maxPeak = 0;
    for (let b = 0; b < count; b++) {
      const start = b * blockSize;
      const end = Math.min(arr.length, start + blockSize);
      let peak = 0;
      for (let i = start; i < end; i++) {
        const v = Math.abs(arr[i] || 0);
        if (v > peak) peak = v;
      }
      raw.push(peak);
      if (peak > maxPeak) maxPeak = peak;
    }
    const denom = maxPeak > 0 ? maxPeak : 1;
    return raw.map((v) => Number((v / denom).toFixed(3)));
  }

  function findActiveCueIndex(cues, currentTimeSec) {
    if (!Array.isArray(cues) || !Number.isFinite(currentTimeSec)) return -1;
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      if (currentTimeSec >= c.startSec && currentTimeSec <= c.endSec) {
        return i;
      }
    }
    return -1;
  }

  function renderWaveformSVG(peaks, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const isLight = options.theme === "light";
    const bg = isLight ? "#f8fafc" : "#0b101b";
    const border = isLight ? "#cbd5e1" : "#24324a";
    const barBase = isLight ? "#94a3b8" : "#475569";
    const barActive = isLight ? "#a21caf" : "#e879f9";
    const playheadCol = isLight ? "#0f172a" : "#f8fafc";
    const muted = isLight ? "#475569" : "#94a3b8";

    const width = 640;
    const height = 88;
    const padX = 12;
    const plotW = width - padX * 2;
    const midY = 38;
    const maxAmp = 28;

    const list = Array.isArray(peaks) && peaks.length > 0 ? peaks : downsampleAudioPeaks(null, 120);
    const duration = Number.isFinite(options.durationSec) && options.durationSec > 0 ? options.durationSec : 60;
    const currentTime = Number.isFinite(options.currentTimeSec) ? Math.max(0, Math.min(duration, options.currentTimeSec)) : 0;
    const playFrac = duration > 0 ? currentTime / duration : 0;
    const playX = padX + playFrac * plotW;

    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Interactive audio waveform">`,
      `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${bg}" stroke="${border}"/>`,
    ];

    // Coded cue translucent bands
    const cues = Array.isArray(options.cues) ? options.cues : [];
    const showBands = options.showCueBands !== false;
    if (showBands) {
      for (let i = 0; i < cues.length; i++) {
        const c = cues[i];
        if (!c || !Array.isArray(c.codes) || c.codes.length === 0) continue;
        const x1 = padX + Math.max(0, Math.min(1, c.startSec / duration)) * plotW;
        const x2 = padX + Math.max(0, Math.min(1, c.endSec / duration)) * plotW;
        const bw = Math.max(4, x2 - x1);
        const bandColor = c.color || "#e879f9";
        parts.push(
          `<rect class="qs-wave-band" x="${x1.toFixed(1)}" y="8" width="${bw.toFixed(1)}" height="60" rx="3" fill="${escapeXml(bandColor)}" opacity="${isLight ? "0.22" : "0.26"}" data-cue-index="${i}"/>`
        );
      }
    }

    // Center axis
    parts.push(`<line x1="${padX}" y1="${midY}" x2="${padX + plotW}" y2="${midY}" stroke="${border}" stroke-width="1"/>`);

    // Bars
    const step = plotW / list.length;
    const bw = Math.max(1.5, step * 0.6);
    for (let i = 0; i < list.length; i++) {
      const amp = Math.max(0.06, Math.min(1, Number(list[i]) || 0));
      const x = padX + i * step + (step - bw) / 2;
      const h = amp * maxAmp * 2;
      const y = midY - h / 2;
      const col = x + bw / 2 <= playX ? barActive : barBase;
      parts.push(
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1" fill="${col}"/>`
      );
    }

    // Playhead
    parts.push(
      `<line class="qs-wf-playhead" x1="${playX.toFixed(1)}" y1="6" x2="${playX.toFixed(1)}" y2="70" stroke="${playheadCol}" stroke-width="1.8"/>`,
      `<circle class="qs-wf-playhead-dot" cx="${playX.toFixed(1)}" cy="8" r="3.2" fill="${barActive}" stroke="${playheadCol}" stroke-width="1"/>`,
      `<text class="qs-wf-time-cur" x="${padX}" y="82" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="10">${formatSecondsToTimestamp(currentTime, false)}</text>`,
      `<text x="${width - padX}" y="82" text-anchor="end" fill="${muted}" font-family="Inter, system-ui, sans-serif" font-size="10">${formatSecondsToTimestamp(duration, false)}</text>`,
      `</svg>`
    );
    return parts.join("");
  }

  // ── Pure-JS Interactive Media & Transcript Demo Sandbox (16-bit PCM WAV) ────

  function synthesizeDemoInterviewWav(durationSec, cues) {
    const sampleRate = 16000;
    const dur = Math.max(6, Math.min(60, Number(durationSec) || 24));
    const numSamples = Math.floor(sampleRate * dur);
    const dataSize = numSamples * 2;
    const buf = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buf);
    const writeStr = (off, s) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byteRate
    view.setUint16(32, 2, true); // blockAlign
    view.setUint16(34, 16, true); // bitsPerSample
    writeStr(36, "data");
    view.setUint32(40, dataSize, true);

    const turnList = Array.isArray(cues) && cues.length > 0
      ? cues
      : [
          { startSec: 0.4, endSec: 3.6, speaker: "Interviewer" },
          { startSec: 4.1, endSec: 7.8, speaker: "Participant P01" },
          { startSec: 8.3, endSec: 11.7, speaker: "Participant P01" },
          { startSec: 12.2, endSec: 15.6, speaker: "Interviewer" },
          { startSec: 16.1, endSec: 19.8, speaker: "Participant P01" },
          { startSec: 20.3, endSec: 23.6, speaker: "Participant P01" },
        ];

    // Gentle acoustic studio marimba/chime pentatonic chords (distinct per speaker, zero eerie vibrato)
    const interviewerNotes = [349.23, 440.0, 523.25, 659.25]; // Fmaj7
    const participantNotes = [261.63, 329.63, 392.0, 493.88]; // Cmaj7

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (let c = 0; c < turnList.length; c++) {
        const cue = turnList[c];
        if (t >= cue.startSec && t <= cue.endSec) {
          const local = t - cue.startSec;
          const span = Math.max(0.2, cue.endSec - cue.startSec);
          const turnFade = Math.min(1, local / 0.04, (span - local) / 0.16);
          const isInt = /interviewer/i.test(cue.speaker || "");
          const notes = isInt ? interviewerNotes : participantNotes;

          // Warm plucked turn-start chime (soft Rhodes/marimba attack + natural decay)
          const chimeEnv = Math.min(1, local / 0.012) * Math.exp(-local * 2.4);
          let chime = 0;
          for (let n = 0; n < 3; n++) {
            const hz = notes[n];
            chime += (0.42 / (n + 1)) * Math.sin(2 * Math.PI * hz * local);
          }

          // Calm rhythmic soft acoustic pulses (~2.2 Hz) so waveform shows clear natural phrase peaks
          const beatPeriod = isInt ? 0.44 : 0.39;
          const beatIdx = Math.floor(local / beatPeriod);
          const beatPos = local - beatIdx * beatPeriod;
          const pulseHz = notes[beatIdx % notes.length];
          const pulseEnv = Math.min(1, beatPos / 0.01) * Math.exp(-beatPos * 9.5);
          const pulse = 0.24 * Math.sin(2 * Math.PI * pulseHz * beatPos) * pulseEnv;

          sample = (chime * chimeEnv * 0.55 + pulse) * turnFade * 0.22;
          break;
        }
      }
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }
    return new Uint8Array(buf);
  }

  function buildDemoInterviewBundle() {
    const folder = "_QDA_Demo";
    const audioFileName = "Demo_Interview_Curatorial_Trust.wav";
    const transcriptFileName = "Demo_Interview_Curatorial_Trust.md";
    const audioPath = `${folder}/${audioFileName}`;
    const transcriptPath = `${folder}/${transcriptFileName}`;
    const durationSec = 24;
    const demoCues = [
      {
        startSec: 0.4,
        endSec: 3.6,
        speaker: "Interviewer",
        text: "When you tackle an unfamiliar multi-step problem in lab, what scaffolds help most?",
        code: "",
      },
      {
        startSec: 4.1,
        endSec: 7.8,
        speaker: "Participant P01",
        text: "First I trace the annotated subgoal blocks to see how each step connects to the core schema.",
        code: "cognition/scaffolding/subgoals",
      },
      {
        startSec: 8.3,
        endSec: 11.7,
        speaker: "Participant P01",
        text: "Once the subgoal structure clicks, worked-example fading and self-explanation anchor my retention.",
        code: "cognition/transfer/self-explanation",
      },
      {
        startSec: 12.2,
        endSec: 15.6,
        speaker: "Interviewer",
        text: "Have you ever run into a worked solution that still felt opaque under time pressure?",
        code: "",
      },
      {
        startSec: 16.1,
        endSec: 19.8,
        speaker: "Participant P01",
        text: "Yes — whenever subgoal rationale is omitted, learners hit a transfer bottleneck despite worked steps.",
        code: "cognition/tension/bottleneck",
      },
      {
        startSec: 20.3,
        endSec: 23.6,
        speaker: "Participant P01",
        text: "Pairing faded worked examples with peer explanation prompts bridges that transfer gap.",
        code: "cognition/bridge/peer-explanation",
      },
    ];

    const mdLines = [
      "---",
      "qs_type: transcript",
      'title: "Demo Interview — Cognitive Scaffolding & Transfer (CC-BY 4.0)"',
      `qs_media: "${audioPath}"`,
      'qs_transcript_source: "synthetic-demo"',
      "---",
      "",
      "# Demo Interview — Cognitive Scaffolding & Transfer",
      "",
      "> Synthetic zero-PII audio + transcript sandbox. Click any timestamp or waveform band to scrub, play audio at 0.75x-2x, or click **+ Code cue** on an uncoded turn to watch a new colored band appear on the waveform.",
      "",
    ];
    for (const c of demoCues) {
      const ts = `[${formatSecondsToTimestamp(c.startSec, true)} - ${formatSecondsToTimestamp(c.endSec, true)}]`;
      const body = c.code ? `==${c.text}== #${c.code}` : c.text;
      mdLines.push(`- ${ts} **${c.speaker}:** ${body}`);
    }
    mdLines.push("");

    return {
      folder,
      audioFileName,
      audioPath,
      wavBytes: synthesizeDemoInterviewWav(durationSec, demoCues),
      transcriptFileName,
      transcriptPath,
      transcriptMarkdown: mdLines.join("\n"),
      cueCount: demoCues.length,
      durationSec,
    };
  }

  return {
    parseTimestampToSeconds,
    formatSecondsToTimestamp,
    parseVttTranscript,
    parseSrtTranscript,
    parseWhisperJsonTranscript,
    parseTranscriptAuto,
    transcriptCuesToMarkdown,
    parseMarkdownTranscriptCues,
    appendCodeToTranscriptLine,
    downsampleAudioPeaks,
    findActiveCueIndex,
    renderWaveformSVG,
    synthesizeDemoInterviewWav,
    buildDemoInterviewBundle,
  };
});
