// js/lyrics.js
// 解析 MIDI 中的歌詞 (Lyric/Text) → 回傳 [{ time: <seconds>, text: <string> }]
// - 優先使用 midi-parser-js (全域 MIDIParser)
// - 若載不到，fallback 到內建零相依解析器 parseMidiLyricsBare()

(function (global) {
  "use strict";

  // ---------- 小工具 ----------
  function toU8(d) {
    return d instanceof Uint8Array
      ? d
      : Array.isArray(d)
      ? new Uint8Array(d)
      : new Uint8Array(d?.data || d || []);
  }

  /**
   * 歌詞文字正規化：
   * - 保留英文單字用的空白
   * - 保留 \r 當作「明確換行記號」
   * - 不再把 /、\r 直接變成空白（交給後端/前端的 canonicalize 再處理）
   */
  function normalizeText(s) {
    let out = String(s || "");

    // 1) 底線當作延音 → 空白
    out = out.replace(/[_]/g, " ");

    // 2) 正規化換行：\r\n / \n\r / 單獨 \n → 統一成 \r
    out = out
      .replace(/\r\n/g, "\r")
      .replace(/\n\r/g, "\r")
      .replace(/\n/g, "\r");

    // 3) 合併「非換行」的多個空白（暫時把 \r 換掉避免被影響）
    const BREAK_PLACEHOLDER = "\uF000";
    out = out.replace(/\r/g, BREAK_PLACEHOLDER);
    out = out.replace(/[ \t]+/g, " ");         // 多個空白壓成一個
    out = out.replace(new RegExp(BREAK_PLACEHOLDER, "g"), "\r");

    // 4) 尾端空白：最多保留一個
    if (/[ \t]+$/.test(out)) {
      out = out.replace(/[ \t]+$/g, " ");
    }

    return out;
  }

  function decodeMaybeBig5OrUtf8(bytes) {
    if (!bytes || !bytes.length) return "";
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

    const tryDecode = (label) => {
      try {
        // 有些環境不支援某些標籤，會 throw
        const s = new TextDecoder(label).decode(u8);
        // 如果幾乎全是替代字元，視為失敗
        const bad = (s.match(/\uFFFD/g) || []).length;
        if (s && bad < Math.max(3, s.length * 0.05)) return s; // 容忍少量
      } catch {}
      return "";
    };

    // 嘗試順序：UTF-8 → Big5 → Big5-HKSCS → GB18030 → GBK
    const labels = ["utf-8", "big5", "big5-hkscs", "gb18030", "gbk"];
    for (const lb of labels) {
      const out = tryDecode(lb);
      if (out) return normalizeText(out);
    }

    // 後援：encoding-japanese
    if (global.Encoding && global.Encoding.detect) {
      try {
        const from = global.Encoding.detect(u8); // 自動偵測
        const unicodeArray = global.Encoding.convert(u8, {
          to: "UNICODE",
          from,
        });
        const s = String.fromCharCode.apply(null, unicodeArray);
        if (s) return normalizeText(s);
      } catch {}
    }

    // 最後退路：逐字轉 ASCII
    try {
      return normalizeText(String.fromCharCode.apply(null, u8));
    } catch {}
    return "";
  }

  function buildTicksToSeconds(ppq, tempoEvents) {
    const evs = (tempoEvents || []).slice().sort((a, b) => a.tick - b.tick);
    if (!evs.length) evs.push({ tick: 0, usPerQn: 500000 }); // 120 BPM
    let cum = 0;
    for (let i = 0; i < evs.length; i++) {
      evs[i].cumSec = cum;
      const nxt = evs[i + 1];
      if (nxt) {
        const dtick = Math.max(0, nxt.tick - evs[i].tick);
        cum += (dtick / ppq) * (evs[i].usPerQn / 1e6);
      }
    }
    return function t2s(tick) {
      if (!Number.isFinite(tick)) return 0;
      let idx = 0;
      for (let i = 0; i < evs.length; i++) {
        if (evs[i].tick <= tick) idx = i;
        else break;
      }
      const seg = evs[idx];
      const dtick = Math.max(0, tick - seg.tick);
      return seg.cumSec + (dtick / ppq) * (seg.usPerQn / 1e6);
    };
  }

  /**
   * 依 tick / text 去掉「連續重複」的歌詞事件：
   */
  function dedupLyricsByTickAndText(lyrics) {
    const sorted = lyrics
      .slice()
      .sort((a, b) => (a.tick === b.tick ? 0 : a.tick - b.tick));
    const out = [];
    for (const cur of sorted) {
      const last = out[out.length - 1];
      if (!last || last.tick !== cur.tick || last.text !== cur.text) {
        out.push(cur);
      }
    }
    return out;
  }

  // ---------- 內建：零相依 MIDI 解析（只處理我們需要的東西） ----------
  function _u32(v, o) {
    return (v[o] << 24) | (v[o + 1] << 16) | (v[o + 2] << 8) | v[o + 3];
  }
  function _str(v, o, n) {
    return String.fromCharCode.apply(null, v.slice(o, o + n));
  }
  function _readVar(v, p) {
    let val = 0,
      b = 0,
      i = p;
    do {
      b = v[i++];
      val = (val << 7) | (b & 0x7f);
    } while (b & 0x80);
    return { value: val, next: i };
  }

  function parseMidiLyricsBare(arrayBuffer) {
    const v = toU8(arrayBuffer);
    let p = 0;
    if (_str(v, p, 4) !== "MThd") return [];
    p += 4;
    const hdrLen = _u32(v, p);
    p += 4;
    /* const format = */ (v[p] << 8) | v[p + 1];
    p += 2;
    const ntrks = (v[p] << 8) | v[p + 1];
    p += 2;
    const division = (v[p] << 8) | v[p + 1];
    p += 2;
    p = 8 + hdrLen;

    const ppq = division & 0x8000 ? 480 : division; // 只處理 PPQ
    const tempos = []; // { tick, usPerQn }
    const lyrics = []; // { tick, text }

    for (let t = 0; t < ntrks; t++) {
      if (_str(v, p, 4) !== "MTrk") break;
      p += 4;
      const trackLen = _u32(v, p);
      p += 4;
      const end = p + trackLen;
      let tick = 0;
      let running = 0;

      while (p < end) {
        const dt = _readVar(v, p);
        p = dt.next;
        tick += dt.value;
        let status = v[p++];
        if (status < 0x80) {
          // running status
          p--;
          status = running;
        } else {
          running = status;
        }

        if (status === 0xff) {
          // meta
          const metaType = v[p++];
          const lenInfo = _readVar(v, p);
          p = lenInfo.next;
          const data = v.slice(p, p + lenInfo.value);
          p += lenInfo.value;

          if (metaType === 0x51 && data.length >= 3) {
            // SetTempo
            const upq = (data[0] << 16) | (data[1] << 8) | data[2];
            tempos.push({ tick, usPerQn: upq });
          } else if (metaType === 0x05 || metaType === 0x01) {
            // Lyric/Text
            const text = decodeMaybeBig5OrUtf8(data);
            if (text) lyrics.push({ tick, text });
          }
        } else {
          // Channel messages: C0/D0 1 資料位，其他 2 資料位
          const hi = status & 0xf0;
          if (hi === 0xc0 || hi === 0xd0) p += 1;
          else p += 2;
        }
      }
      p = end;
    }

    const compact = dedupLyricsByTickAndText(lyrics);
    const t2s = buildTicksToSeconds(ppq || 480, tempos);
    return compact.map((x) => ({ time: t2s(x.tick), text: x.text }));
  }

  // ---------- 外部庫：midi-parser-js（若載到則優先使用） ----------
  function parseWithMidiParserJs(arrayBuffer) {
    const MP = global.MIDIParser;
    if (!MP || !MP.parse) return null; // 沒有就交給 fallback
    const midi = MP.parse(toU8(arrayBuffer));
    const ppq =
      (midi?.header?.division > 0 ? midi.header.division : 480) || 480;
    const tempos = [];
    const lyrics = [];

    for (const tr of midi?.tracks || []) {
      let tick = 0;
      for (const ev of tr.events || []) {
        tick += ev.deltaTime || 0;
        if (
          ev.type === "meta" &&
          ev.metaType === 0x51 &&
          ev.data?.length >= 3
        ) {
          const d = ev.data;
          const upq = (d[0] << 16) | (d[1] << 8) | d[2];
          tempos.push({ tick, usPerQn: upq });
        }
        if (
          ev.type === "meta" &&
          (ev.metaType === 0x05 || ev.metaType === 0x01)
        ) {
          let text = "";
          if (typeof ev.text === "string") text = ev.text;
          else if (ev.data) text = decodeMaybeBig5OrUtf8(ev.data);
          text = normalizeText(text);
          if (text) lyrics.push({ tick, text });
        }
      }
    }
    const compact = dedupLyricsByTickAndText(lyrics);
    const t2s = buildTicksToSeconds(ppq, tempos);
    return compact.map((x) => ({ time: t2s(x.tick), text: x.text }));
  }

  // ========= 進階歌詞處理：分辨換行＋英文單字 =========

  function lpIsBreakToken(raw) {
    return /^\s*(?:\u200B|\uFEFF)*(?:\r\n|\r|\n|\\r|\\n)\s*$/.test(
      String(raw ?? "")
    );
  }

  function lpHasInlineBreak(raw) {
    return /(?:\r\n|\r|\n|\\r|\\n)/.test(String(raw ?? ""));
  }

  // 把 [{time,text}] 展開成包含 break token 的陣列
  function lpCanonicalizeLyrics(rawTokens) {
    const out = [];
    for (const t of rawTokens || []) {
      const time = Number(t.time ?? 0);
      const raw = String(t.text ?? "");

      // 整顆就是換行
      if (lpIsBreakToken(raw)) {
        out.push({ time, text: "\r", break: true });
        continue;
      }

      // 行內有換行 → 切成多段，中間插入 break
      if (lpHasInlineBreak(raw)) {
        const parts = raw.split(/\r\n|\r|\n|\\r|\\n/);
        for (let i = 0; i < parts.length; i++) {
          const tpiece = time + i * 0.001; // 微小遞增，避免完全同秒
          const piece = parts[i].replace(/^\s+/, "").replace(/\s+$/, "");
          if (piece) out.push({ time: tpiece, text: piece });
          if (i < parts.length - 1) {
            out.push({ time: tpiece, text: "\r", break: true });
          }
        }
        continue;
      }

      // 一般文字：有字才保留
      if (raw.trim().length) out.push({ time, text: raw });
    }
    return out;
  }

  // 判斷整體是否以英文為主
  function lpLatinRatio(tokens) {
    let latin = 0,
      total = 0;
    for (const t of tokens || []) {
      const s = String(t.text || "");
      if (!s) continue;
      total++;
      if (/[A-Za-z]/.test(s)) latin++;
    }
    return total ? latin / total : 0;
  }

  // 合併英文 syllable：fun + ny → funny
  function lpMergeEnglishBySpaces(tokens) {
    const out = [];
    const isAlphaStart = s =>
      /^[A-Za-z]/.test(String(s || "").replace(/^\s+/, ""));
    const isAlphaEnd = s =>
      /[A-Za-z]$/.test(String(s || "").replace(/\s+$/, ""));
    const hasLeadSp = s => /^\s/.test(String(s || ""));
    const hasTrailSp = s => /\s$/.test(String(s || ""));

    for (let i = 0; i < (tokens?.length || 0); i++) {
      const t0 = tokens[i];
      if (t0.break) {
        out.push(t0);
        continue;
      }

      let acc = String(t0.text || "");
      if (!isAlphaStart(acc)) {
        out.push(t0);
        continue;
      }

      let j = i + 1;
      while (j < tokens.length) {
        const nxt = tokens[j];
        if (nxt.break) break;

        const aEndAlpha = isAlphaEnd(acc);
        const bStartAlpha = isAlphaStart(nxt.text);
        const aHasTrail = hasTrailSp(acc);
        const bHasLead = hasLeadSp(nxt.text);

        // 兩側都是英文字，而且邊界沒有空格 → 合併
        if (aEndAlpha && bStartAlpha && !aHasTrail && !bHasLead) {
          acc += String(nxt.text || "");
          j++;
          continue;
        }
        break;
      }

      out.push({ ...t0, text: acc });
      i = j - 1;
    }
    return out;
  }

  // 嚴格依照 break token 分行
  function lpLinesFromExplicitBreaks(tokens) {
    const lines = [];
    let cur = { tokens: [], start: 0, textLen: 0 };

    const flush = () => {
      const text = cur.tokens.map((t) => String(t.text || "")).join("").trim();
      if (cur.tokens.length || text) {
        lines.push({ ...cur, text });
      }
      cur = { tokens: [], start: 0, textLen: 0 };
    };

    for (const t of tokens || []) {
      if (t.break || lpIsBreakToken(t.text)) {
        flush();
        continue;
      }
      if (!cur.tokens.length) cur.start = t.time || 0;
      cur.tokens.push({ time: t.time || 0, text: String(t.text || "") });
      cur.textLen += String(t.text || "").length;
    }
    flush();
    return lines;
  }

  // 沒有明確換行時，用標點＋長度自動分行
  function lpLinesFallbackByPunctAndWidth(
    tokens,
    {
      isLatin = false,
      maxCharsPerLine = isLatin ? 40 : 18,
      softBreakMin = isLatin ? 20 : 10,
    } = {}
  ) {
    const strongRe = isLatin ? /[.!?]/ : /[。！？…]/;
    const softRe = isLatin ? /[,;:]/ : /[，、；：,.]/;

    const lines = [];
    let cur = { tokens: [], start: 0, textLen: 0 };

    const flush = () => {
      const text = cur.tokens.map((t) => String(t.text || "")).join("").trim();
      if (text) lines.push({ ...cur, text });
      cur = { tokens: [], start: 0, textLen: 0 };
    };

    const pushText = (t) => {
      let txt = String(t.text || "");
      if (!cur.tokens.length) {
        cur.start = t.time || 0;
        txt = txt.replace(/^\s+/, ""); 
      }
      cur.tokens.push({ time: t.time || 0, text: txt });
      cur.textLen += txt.length;
    };

    for (const t of tokens || []) {
      if (t.break) {
        flush();
        continue;
      }

      const s = String(t.text || "");
      pushText(t);

      const trimmed = s.trim();
      const lastChar = trimmed.slice(-1);
      const isStrong = strongRe.test(lastChar);
      const isSoft = softRe.test(lastChar);

      if (isStrong) {
        flush();
        continue;
      }
      if (isSoft && cur.textLen >= softBreakMin) {
        flush();
        continue;
      }
      if (cur.textLen >= maxCharsPerLine) {
        flush();
        continue;
      }
    }
    flush();
    return lines;
  }

  /**
   * 進階版：解析 MIDI 歌詞（含換行與英文合字）
   */
  async function parseMidiLyricsStructuredAsync(arrayBuffer, options = {}) {
    const rawTokens = await parseMidiLyricsAsync(arrayBuffer);
    const canonical = lpCanonicalizeLyrics(rawTokens);
    const mostlyLatin = lpLatinRatio(canonical) >= 0.6;
    const prepared = mostlyLatin
      ? lpMergeEnglishBySpaces(canonical)
      : canonical;

    const hasExplicitBreak = prepared.some((t) => t.break);

    const lines = hasExplicitBreak
      ? lpLinesFromExplicitBreaks(prepared)
      : lpLinesFallbackByPunctAndWidth(prepared, {
          isLatin: mostlyLatin,
          maxCharsPerLine: mostlyLatin ? 40 : 18,
          softBreakMin: mostlyLatin ? 20 : 10,
          ...options,
        });

    lines.forEach((ln) => {
      ln.end = ln.tokens?.length
        ? ln.tokens[ln.tokens.length - 1].time
        : ln.start;
    });

    return { tokens: prepared, lines };
  }

  // ---------- 自動載入 midi-parser-js ----------
  async function ensureMIDIParser() {
    if (global.MIDIParser && global.MIDIParser.parse) return true;
    const srcs = [
      "https://cdn.jsdelivr.net/npm/midi-parser-js@3.0.4/dist/index.umd.js",
      "https://unpkg.com/midi-parser-js@3.0.4/dist/index.umd.js",
    ];
    for (const src of srcs) {
      try {
        await new Promise((res, rej) => {
          const s = document.createElement("script");
          s.src = src;
          s.onload = res;
          s.onerror = rej;
          document.head.appendChild(s);
        });
        if (global.MIDIParser && global.MIDIParser.parse) return true;
      } catch {}
    }
    return false;
  }

  // ---------- 對外 API ----------
  function parseMidiLyrics(arrayBuffer) {
    const out = parseWithMidiParserJs(arrayBuffer);
    if (out) return out;
    console.warn("[LyricsParser] MIDIParser not found，改用內建零相依解析器");
    return parseMidiLyricsBare(arrayBuffer);
  }

  async function parseMidiLyricsAsync(arrayBuffer) {
    const ok = await ensureMIDIParser();
    if (ok) {
      const out = parseWithMidiParserJs(arrayBuffer);
      if (out) return out;
    }
    console.warn("[LyricsParser] 仍無法載入 midi-parser-js，使用內建解析器");
    return parseMidiLyricsBare(arrayBuffer);
  }

  // UMD 匯出
  const api = {
    parseMidiLyrics,
    parseMidiLyricsAsync, 
    _parseBare: parseMidiLyricsBare, 
    parseMidiLyricsStructuredAsync, 
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    global.LyricsParser = api;
  }
})(typeof window !== "undefined" ? window : globalThis);