// Noor Website & APK TTS API — v178 ANTI-429 LRU STRICT KORE + 7 EMOTIONS
// Drop-in replacement for api/tts.js (updates BOTH Website and WebView APK automatically!)
// Locked strictly to gemini-3.1-flash-tts-preview + Kore (ZERO Live/3.8/Edge/Swara voice switch!)
//
// Anti-429 Upgrades over v177:
// 1. REMOVED 2x parallel hedge (cut daily quota burn by 50% instantly!)
// 2. LRU + 20s per-project RPM-gap rotation (no more hammering 1 key until 429)
// 3. Normalized Smart Cache (150 slots, <=120 chars, ignores case/punctuation)
// 4. In-flight Request Deduplication (duplicate clicks share 1 single API call)
// 5. Accurate RPM vs RPD detection + Retry-After parsing + max 5 tries/request

const DEFAULT_VOICE = "Kore";
const TTS_MODELS = ["gemini-3.1-flash-tts-preview"];

const pairCooldown = new Map();
const keyStats = new Map();
const inFlight = new Map();
const audioCache = new Map();

const MAX_CACHE = 220;
const MIN_KEY_GAP_MS = 20000; // Gentle 20s gap (~3 RPM max per project) before reusing same key
const MAX_TIMEOUT_TRIES = 3;  // Cap slow timeouts so we never hang; scan all healthy t1 keys for instant 429s

let lastSource = "none";
let lastError = "none";
let lastKeySlot = -1;
let lastLatencyMs = 0;
let lastSuccessAt = "none";
let cacheHits = 0;
let dedupHits = 0;

function getKeyStat(id) {
  if (!keyStats.has(id)) {
    keyStats.set(id, { timeoutUntil: 0, coolUntil: 0, lastUsedAt: 0, avgMs: 5500, fails: 0, quotaType: "" });
  }
  return keyStats.get(id);
}

function keyId(key) {
  const s = String(key || "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36) + "_" + s.slice(-6);
}
function isPairCooling(model, key) {
  const until = pairCooldown.get(`${model}:${keyId(key)}`) || 0;
  return Date.now() < until;
}
function coolPair(model, key, ms = 65000) {
  pairCooldown.set(`${model}:${keyId(key)}`, Date.now() + ms);
}
function getCoolingCount(model, keys) {
  let n = 0;
  for (const k of keys) if (isPairCooling(model, k)) n++;
  return n;
}

function getGeminiKeys() {
  const raw = [
    process.env.GEMINI_API_KEYS,
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_KEYS,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY_5,
  ]
    .filter(Boolean)
    .join(",");
  return [
    ...new Set(
      raw
        .split(/[\s,;，、|]+/)
        .map((k) => k.replace(/^["'\`]+|["'\`]+$/g, "").trim())
        .filter((k) => k.length > 10)
    ),
  ];
}

const CTRL_TAG_RE =
  /\[(?:shout|shouts|scream|yell|chillao|chilla|cheekh|cheekho|chikh|cry|crying|sad|rona|emotional|whispers?|dheere|soft|hushed|excited|fast|tez|energetic|happy|hyped|roast|gussa)\]/gi;

function detectEmotion(text, mode = "") {
  const m = String(mode || "").toLowerCase();
  const s = String(text || "")
    .replace(/\[(?:ACTION|MEM|HEARD|SLEEP|SILENCE|SILENT)[^\]]*\]/gi, " ")
    .toLowerCase();
  if (/\[(?:shout|shouts|scream|yell|chillao|chilla|cheekh|cheekho|chikh)\]|chilla(?:na|o|ke|ungi)?|cheekh(?:na|o|ke|ungi)?|chikh(?:na|o|ke|ungi)?|zor se bol|aawaaz badha|चिल्ला|चीख/.test(s) || m === "shout")
    return "shout";
  if (/\[(?:cry|crying|sob|sobs|sad|rona|emotional)\]|ro\s*(?:rahi|ke|na|dungi|pade)|aansu|dukh|hurt|akela|toot\s*gayi|रो\s*रही|आंसू|दुख/.test(s) || m === "sad")
    return "sad";
  if (/\[(?:whisper|whispers|dheere|soft|hushed)\]|dheere\s*(?:se|bolo)?|aahista|kaan\s*mein|secret|chupke|धीरे|आहिस्ता/.test(s) || m === "whisper")
    return "whisper";
  if (/\[(?:excited|fast|tez|energetic|happy|hyped)\]|tez\s*(?:bolo|bol)|jaldi\s*bol|party|maza\s*aa\s*gaya|woohoo|yay|तेज़|जल्दी/.test(s) || m === "excited" || m === "playful")
    return "excited";
  if (/\[roast\]|roast|hasna band|zyada mat udd|hawa nikal|shakal|akal|dimag kahan|mirror|aaina|overacting|drama queen|joker|namoona|beizzati|zyada bol|ड्रामा|शक्ल|अक्ल/.test(s) || m === "roast")
    return "roast";
  if (/\[gussa\]|gussa|angry|badtameez|aukaat|chup|shut up|bakwas|time waste|aawaaz neeche|nikal|bhaag|dimag mat kha|औकात|बदतमीज|चुप|निकल|भगा|बकवास|गुस्सा|आवाज़ नीची|दिमाग मत खा/.test(s) || m === "gussa")
    return "gussa";
  return "velvet";
}

function getStylePrompt(emotion) {
  const base =
    "same deep, velvety, low-and-husky young Indian female voice (Kore) with warm close-mic presence";
  if (emotion === "shout")
    return `${base}, NOW screaming and shouting at FULL maximum projection — raw loud powerful passionate voice, sharp energetic force, high-volume urgent delivery like truly screaming across a room (keep Kore vocal identity, never cartoonish).`;
  if (emotion === "sad")
    return `${base}, NOW genuinely crying and sobbing emotionally — shaky tear-filled voice, audible sniffles, breaking syllables, trembling vulnerable breath, and sad uneven pauses as if weeping for real.`;
  if (emotion === "whisper")
    return `${base}, NOW speaking very softly in an intimate hushed near-whisper, slow gentle pace, close to the mic.`;
  if (emotion === "excited")
    return `${base}, NOW speaking faster with lively, energetic, happy, excited pacing and enthusiastic bounce while keeping the exact same voice identity.`;
  if (emotion === "gussa")
    return `${base}, with steady low pitch throughout without raising pitch or sounding shrill, and cold, sharp, firm annoyed attitude with crisp pauses.`;
  if (emotion === "roast")
    return `${base}, with steady low pitch throughout without raising pitch or sounding shrill, and sharp confident witty savage attitude with crisp pauses.`;
  return "deep, velvety, low-and-husky young Indian female voice with warm close-mic presence, slow unhurried confident cadence, playful charming smirk, and steady low pitch throughout without raising pitch or sounding shrill.";
}

function cleanForSpeech(text) {
  return String(text || "")
    .replace(CTRL_TAG_RE, " ")
    .replace(/\[(?:ACTION|MEM|HEARD|SLEEP|SILENCE|SILENT)[^\]]*\]/gi, " ")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, "")
    .replace(/[*_~`#<>|]/g, "")
    .replace(/\.{2,}/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 550);
}

function normalizeCacheKey(emotion, cleanText) {
  const norm = String(cleanText || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s\[\]]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${emotion}:${norm}`;
}

function applyPcmGainToBuffers(pcmBuffers, gain = 1.0) {
  const raw = Buffer.concat(pcmBuffers);
  if (!raw.length || Math.abs(gain - 1.0) < 0.02) return [raw];
  const out = Buffer.from(raw);
  for (let i = 0; i + 1 < out.length; i += 2) {
    let s = out.readInt16LE(i) / 32768;
    s *= gain;
    if (s > 1 || s < -1) s = Math.tanh(s);
    else if (gain > 1.1) s = Math.tanh(s * 1.05) / Math.tanh(1.05);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(s * 32767))), i);
  }
  return [out];
}

function pcm24ToWavBase64(pcmBuffers, sampleRate = 24000) {
  const pcmData = Buffer.concat(pcmBuffers);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmData.length, 40);
  return Buffer.concat([header, pcmData]).toString("base64");
}

function buildTtsPrompt(text, stylePrompt) {
  return `Perform this line in a ${stylePrompt} Perform every [bracketed] cue as a real natural sound instead of reading the tag aloud. Do not laugh or chuckle unless explicitly tagged: ${text}`;
}

function parseRetryMs(errMsg, retryAfterHeader = "") {
  if (retryAfterHeader) {
    const sec = Number(retryAfterHeader);
    if (Number.isFinite(sec) && sec > 0) return Math.min(3600000, Math.round(sec * 1000) + 1000);
  }
  const m = String(errMsg || "").match(/retry in ([\d.]+)\s*s/i) || String(errMsg || "").match(/retryDelay["']?\s*[:=]\s*["']?(\d+)s/i);
  if (m && Number(m[1]) > 0) return Math.min(3600000, Math.round(Number(m[1]) * 1000) + 1000);
  return 0;
}

async function callSingleGeminiTts(apiKey, model, text, stylePrompt, emotion = "velvet", timeoutMs = 14000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error("TIMEOUT")), timeoutMs);
  try {
    const gRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildTtsPrompt(text, stylePrompt) }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: DEFAULT_VOICE } },
            },
          },
        }),
        signal: ac.signal,
      }
    );
    const retryAfter = gRes.headers.get("retry-after") || "";
    const data = await gRes.json().catch(() => ({}));
    const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (gRes.ok && inline?.data) {
      const mime = inline.mimeType || "audio/L16;rate=24000";
      if (mime.toLowerCase().includes("l16") || mime.toLowerCase().includes("pcm")) {
        const gain =
          emotion === "shout" ? 1.45
          : emotion === "whisper" ? 0.65
          : emotion === "excited" ? 1.15
          : /\[(?:heavy breath|deep breath|gasp|pant|sighs?)\]/i.test(text) ? 1.25
          : 1.0;
        return {
          audio: pcm24ToWavBase64(applyPcmGainToBuffers([Buffer.from(inline.data, "base64")], gain), 24000),
          mimeType: "audio/wav",
          source: `${model}:kore`,
        };
      }
      return {
        audio: inline.data,
        mimeType: mime,
        source: `${model}:kore`,
      };
    }
    const errMsg = data?.error?.message || `HTTP_${gRes.status}`;
    const err = new Error(`${model}:${gRes.status}:${errMsg}`);
    err.retryMs = parseRetryMs(errMsg, retryAfter);
    err.status = gRes.status;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function orderKeysLru(keys, model, nowMs) {
  const t1Fresh = []; // healthy & idle >= MIN_KEY_GAP_MS
  const t1Warm = [];  // healthy, used recently (< MIN_KEY_GAP_MS)
  const t2 = [];      // timed-out / aborted (backoff)
  const t3 = [];      // 429 / quota cooldown

  for (let idx = 0; idx < keys.length; idx++) {
    const key = keys[idx];
    const st = getKeyStat(`${model}:${keyId(key)}`);
    const legCool = pairCooldown.get(`${model}:${keyId(key)}`) || 0;
    if (legCool > st.coolUntil) st.coolUntil = legCool;
    const item = { idx, key, st };
    if (st.coolUntil > nowMs) t3.push(item);
    else if (st.timeoutUntil > nowMs) t2.push(item);
    else if (nowMs - (st.lastUsedAt || 0) >= MIN_KEY_GAP_MS) t1Fresh.push(item);
    else t1Warm.push(item);
  }

  // Spread load evenly: least-recently-used healthy key goes FIRST (prevents burning 1 key to death)
  t1Fresh.sort((a, b) => (a.st.lastUsedAt - b.st.lastUsedAt) || (a.st.avgMs - b.st.avgMs));
  t1Warm.sort((a, b) => (a.st.lastUsedAt - b.st.lastUsedAt));
  t2.sort((a, b) => a.st.timeoutUntil - b.st.timeoutUntil);
  t3.sort((a, b) => a.st.coolUntil - b.st.coolUntil);

  const alivePool = (t1Fresh.length + t1Warm.length) > 0
    ? [...t1Fresh, ...t1Warm, ...t2]
    : [...t2, ...t3.slice(0, 2)];
  return {
    ordered: alivePool,
    t1Count: t1Fresh.length + t1Warm.length,
    t2Count: t2.length,
    t3Count: t3.length,
  };
}

function classifyAndCool(model, item, err) {
  const msg = String(err?.message || err);
  const low = msg.toLowerCase();
  const st = item.st;
  st.fails = (st.fails || 0) + 1;

  if (err?.status === 429 || msg.includes(":429:") || low.includes("quota")) {
    const isDaily = /per\s*day|daily|rpd|limit:\s*0|exceeded your current quota|billing/i.test(low);
    const parsed = Number(err?.retryMs || 0);
    const cd = parsed > 0 ? parsed : (isDaily ? 3600000 : 65000);
    st.coolUntil = Date.now() + cd;
    st.quotaType = isDaily ? "RPD" : "RPM";
    coolPair(model, item.key, cd);
  } else if (low.includes("timeout") || low.includes("aborted")) {
    st.timeoutUntil = Date.now() + Math.min(300000, 45000 * st.fails);
    st.quotaType = "TIMEOUT";
  } else if (err?.status === 401 || err?.status === 403 || msg.includes(":401:") || msg.includes(":403:") || low.includes("api_key_invalid")) {
    st.coolUntil = Date.now() + 600000;
    st.quotaType = "AUTH";
    coolPair(model, item.key, 600000);
  }
}

export default async function handler(req, res) {
  const keys = getGeminiKeys();
  const model = TTS_MODELS[0];

  if (req.method === "GET") {
    return res.status(200).json({
      version: "v180-final-fast-find-lru-kore",
      voice: "Kore (gemini-3.1-flash-tts-preview ONLY)",
      emotions: ["velvet", "whisper", "excited", "shout", "sad", "roast", "gussa"],
      keysCount: keys.length,
      coolingCount: getCoolingCount(model, keys),
      ttsReady: keys.length > 0,
      geminiOk: keys.length > 0,
      edgeOk: false,
      strictVoiceLock: true,
      hedgingEnabled: false, // 2x quota waste disabled!
      minKeyGapMs: MIN_KEY_GAP_MS,
      maxTimeoutTries: MAX_TIMEOUT_TRIES,
      lastSource,
      lastKeySlot,
      lastLatencyMs,
      lastSuccessAt,
      cacheHits,
      dedupHits,
      cacheSize: audioCache.size,
      lastError,
    });
  }

  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  const reqStart = Date.now();
  try {
    let body = {}; try { body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {}); } catch { return res.status(400).json({ error: "Invalid JSON body" }); }
    const rawText = String(body.text || "");
    const emotion = detectEmotion(rawText, body.mode);
    const cleanText = cleanForSpeech(rawText);
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

    if (!keys.length) {
      lastError = "NO_GEMINI_API_KEYS";
      return res.status(503).json({ error: "NO_GEMINI_API_KEYS" });
    }

    const cacheKey = normalizeCacheKey(emotion, cleanText);
    if (cleanText.length <= 220 && audioCache.has(cacheKey)) {
      cacheHits += 1;
      const hit = audioCache.get(cacheKey);
      audioCache.delete(cacheKey);
      audioCache.set(cacheKey, hit);
      res.setHeader("X-TTS-Source", hit.source + ":cache");
      res.setHeader("X-Noor-Emotion", emotion);
      return res.status(200).json(hit);
    }

    // Deduplicate simultaneous identical requests (never burn 2 keys for same line)
    if (inFlight.has(cacheKey)) {
      dedupHits += 1;
      const shared = await inFlight.get(cacheKey);
      res.setHeader("X-TTS-Source", shared.data.source + ":dedup");
      res.setHeader("X-Noor-Emotion", emotion);
      return res.status(200).json(shared.data);
    }

    const stylePrompt = getStylePrompt(emotion);
    const workPromise = (async () => {
      const { ordered, t1Count, t2Count, t3Count } = orderKeysLru(keys, model, Date.now());
      const deadline = Date.now() + 28000;
      let errText = "ALL_KEYS_429";
      let timeouts = 0;

      // Sequential SINGLE-KEY calls (ZERO 2x parallel quota waste!)
      // Scans ALL healthy t1 keys for instant 429s so we always find the live key on reply #1!
      for (let i = 0; i < ordered.length; i++) {
        if (timeouts >= MAX_TIMEOUT_TRIES) break;
        const remaining = deadline - Date.now();
        if (remaining < 2500) break;
        const item = ordered[i];
        const t0 = Date.now();
        item.st.lastUsedAt = t0;
        try {
          const data = await callSingleGeminiTts(
            item.key,
            model,
            cleanText,
            stylePrompt,
            emotion,
            Math.min(14000, remaining)
          );
          const latencyMs = Date.now() - t0;
          item.st.avgMs = Math.round(item.st.avgMs * 0.6 + latencyMs * 0.4);
          item.st.fails = 0;
          item.st.timeoutUntil = 0;
          item.st.coolUntil = 0;
          item.st.quotaType = "";
          pairCooldown.delete(`${model}:${keyId(item.key)}`);

          lastSource = data.source;
          lastKeySlot = item.idx + 1;
          lastLatencyMs = latencyMs;
          lastSuccessAt = new Date().toISOString();
          lastError = "none";

          if (cleanText.length <= 220) {
            if (audioCache.size >= MAX_CACHE) {
              const firstKey = audioCache.keys().next().value;
              audioCache.delete(firstKey);
            }
            audioCache.set(cacheKey, data);
          }
          console.log(`[Noor TTS OK] key=#${item.idx + 1}/${keys.length} emotion=${emotion} ms=${latencyMs} t1=${t1Count}/t2=${t2Count}/t3=${t3Count}`);
          return { data, item };
        } catch (e) {
          errText = String(e?.message || errText);
          lastError = errText.slice(0, 180);
          classifyAndCool(model, item, e);
          if (item.st.quotaType === "TIMEOUT") timeouts++;
          console.warn(`[Noor TTS FAIL] key=#${item.idx + 1} type=${item.st.quotaType} err=${errText.slice(0, 110)}`);
        }
      }
      const err = new Error(errText);
      err.isTimeout = /TIMEOUT/i.test(String(errText));
      throw err;
    })();

    inFlight.set(cacheKey, workPromise);
    try {
      const { data, item } = await workPromise;
      res.setHeader("X-TTS-Source", data.source);
      res.setHeader("X-Noor-Emotion", emotion);
      res.setHeader("X-Noor-Key-Slot", String(item.idx + 1));
      return res.status(200).json(data);
    } finally {
      inFlight.delete(cacheKey);
    }
  } catch (err) {
    lastError = String(err?.message || err).slice(0, 180);
    if (err?.isTimeout) {
      return res.status(504).json({
        error: "STRICT_31_KORE_TIMEOUT: Gemini TTS took longer than limit (NO voice switch)",
        detail: lastError.slice(0, 160),
        keysCount: keys.length,
        coolingCount: getCoolingCount(model, keys),
      });
    }
    if (/429|quota/i.test(lastError)) {
      return res.status(429).json({
        error: "STRICT_31_KORE_LOCK: Keys hit 429 quota (NO voice switch)",
        detail: lastError.slice(0, 160),
        keysCount: keys.length,
        coolingCount: getCoolingCount(model, keys),
      });
    }
    return res.status(500).json({ error: lastError });
  }
}