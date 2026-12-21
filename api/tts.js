// Noor Website & APK TTS API — v181 4-MODEL TUNED KORE POOL (4x FREE QUOTA!)
// Drop-in replacement for api/tts.js (updates BOTH Website and WebView APK automatically!)
//
// Model Priority (ALL strictly locked to prebuilt voice "Kore" — ZERO robotic/Edge/Swara/Sarvam!):
//   #1 gemini-3.1-flash-tts-preview  (exact v154 velvet prompt, [bracket] cues)
//   #2 gemini-3.8-flash-tts            (Kore + speech_metadata.style + <angle> cues — closest to 3.1!)
//   #3 gemini-3.8-flash-lite-tts       (Kore + speech_metadata.style + <angle> cues — fast backup!)
//   #4 gemini-2.5-flash-preview-tts    (exact v154 velvet prompt, [bracket] cues)
//
// Each model has its OWN independent free daily quota on Google AI Studio -> ~4x MORE daily replies!
// Automatically returns to #1 (3.1) as soon as its quota resets at 1:30 PM IST.

const DEFAULT_VOICE = "Kore";
const TTS_MODELS = [
  "gemini-3.1-flash-tts-preview",
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
  "gemini-2.5-flash-preview-tts",
];

import crypto from "node:crypto";

// --- Shared Permanent Kore Audio Cache (Supabase Storage: noor-kore-audio) ---
const SUPABASE_AUDIO_BUCKET = "noor-kore-audio";
let supabaseCacheHits = 0;
let supabaseCacheSaves = 0;

function getSupabaseAudioCfg() {
  const url = String(process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return { url, key, readEnabled: Boolean(url), writeEnabled: Boolean(url && key) };
}

function getSupabaseAudioObjectName(emotion, cleanText) {
  const norm = `${String(emotion || "velvet").toLowerCase().trim()}::${String(cleanText || "").toLowerCase().replace(/[^a-z0-9\s]/gi, "").replace(/\s+/g, " ").trim()}`;
  const hash = crypto.createHash("sha256").update(norm).digest("hex").slice(0, 24);
  return `${hash}.wav`;
}

async function fetchSupabaseKoreAudio(emotion, cleanText) {
  const cfg = getSupabaseAudioCfg();
  if (!cfg.readEnabled) return null;
  const objName = getSupabaseAudioObjectName(emotion, cleanText);
  const publicUrl = `${cfg.url}/storage/v1/object/public/${SUPABASE_AUDIO_BUCKET}/${objName}`;
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), 3500);
  try {
    const r = await fetch(publicUrl, { method: "GET", signal: ac.signal });
    if (!r.ok) return null;
    const arr = await r.arrayBuffer();
    if (!arr || arr.byteLength < 100) return null;
    const b64 = Buffer.from(arr).toString("base64");
    return {
      audio: b64,
      mimeType: "audio/wav",
      source: "kore:supabase-cache",
      voice: "Kore",
      emotion,
      cached: true,
      objectName: objName
    };
  } catch {
    return null;
  } finally {
    clearTimeout(tm);
  }
}

async function saveSupabaseKoreAudio(emotion, cleanText, audioData) {
  const cfg = getSupabaseAudioCfg();
  if (!cfg.writeEnabled || !audioData?.audio) return false;
  const objName = getSupabaseAudioObjectName(emotion, cleanText);
  const uploadUrl = `${cfg.url}/storage/v1/object/${SUPABASE_AUDIO_BUCKET}/${objName}`;
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), 4500);
  try {
    const buf = Buffer.from(audioData.audio, "base64");
    if (buf.length < 100 || buf.length > 5 * 1024 * 1024) return false;
    const r = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        "Content-Type": audioData.mimeType || "audio/wav",
        "x-upsert": "true"
      },
      body: buf,
      signal: ac.signal
    });
    if (r.ok) {
      supabaseCacheSaves += 1;
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(tm);
  }
}

const DEAD_KEY_TTL_MS = 24 * 60 * 60 * 1000;
const deadKeyQuarantine = new Map();
function isKeyDead(k) {
  const id = keyId(k);
  const ts = deadKeyQuarantine.get(id);
  if (!ts) return false;
  if (Date.now() - ts > DEAD_KEY_TTL_MS) { deadKeyQuarantine.delete(id); return false; }
  return true;
}
function markKeyDead(k) {
  if (k) deadKeyQuarantine.set(keyId(k), Date.now());
}
const pairCooldown = new Map();
const keyStats = new Map();
const inFlight = new Map();
const audioCache = new Map();

const MAX_CACHE = 220;
const MIN_KEY_GAP_MS = 20000;
const MAX_TIMEOUT_TRIES = 3;

let lastSource = "none";
let lastError = "none";
let lastKeySlot = -1;
let lastLatencyMs = 0;
let lastSuccessAt = "none";
let cacheHits = 0;
let dedupHits = 0;

function isModel38(model) {
  return /^gemini-3\.8-flash/i.test(String(model || ""));
}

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

function convertTagsFor38(text) {
  return String(text || "")
    .replace(/\[(?:laughs?|soft laugh|giggles?|chuckle|snicker)\]/gi, "<laugh>")
    .replace(/\[(?:sighs?|soft sigh|breath|deep breath|heavy breath|inhales?|exhales?|pant|phew)\]/gi, "<sigh>")
    .replace(/\[gasp\]/gi, "<gasp>")
    .replace(/\[short pause\]/gi, "<short pause>")
    .replace(/\[long pause\]/gi, "<long pause>")
    .replace(/\[(?:groan|tsk|yawn|whispers?)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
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

function buildPayload(model, text, stylePrompt) {
  if (isModel38(model)) {
    // Gemini 3.8 treats `text` as VERBATIM transcript -> put style in `speech_metadata.style` + <angle> vocal tags!
    return {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: convertTagsFor38(text),
              speech_metadata: { style: stylePrompt },
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: DEFAULT_VOICE } },
        },
      },
    };
  }
  // Gemini 3.1 / 2.5 exact v154 prompt inside text
  return {
    contents: [
      {
        parts: [
          {
            text: `Perform this line in a ${stylePrompt} Perform every [bracketed] cue as a real natural sound instead of reading the tag aloud. Do not laugh or chuckle unless explicitly tagged: ${text}`,
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: DEFAULT_VOICE } },
      },
    },
  };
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
    let payload = buildPayload(model, text, stylePrompt);
    let gRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ac.signal,
      }
    );
    let retryAfter = gRes.headers.get("retry-after") || "";
    let data = await gRes.json().catch(() => ({}));

    // Safe fallback if a specific 3.8 endpoint rejects speech_metadata -> retry plain verbatim text (never speak style aloud!)
    if (!gRes.ok && gRes.status === 400 && isModel38(model) && /speech_metadata/i.test(JSON.stringify(data))) {
      payload = {
        contents: [{ role: "user", parts: [{ text: convertTagsFor38(text) }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: DEFAULT_VOICE } } },
        },
      };
      gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: ac.signal,
        }
      );
      retryAfter = gRes.headers.get("retry-after") || "";
      data = await gRes.json().catch(() => ({}));
    }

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
      return { audio: inline.data, mimeType: mime, source: `${model}:kore` };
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
  const t1Fresh = [];
  const t1Warm = [];
  const t2 = [];
  const t3 = [];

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

  t1Fresh.sort((a, b) => (a.st.lastUsedAt - b.st.lastUsedAt) || (a.st.avgMs - b.st.avgMs));
  t1Warm.sort((a, b) => a.st.lastUsedAt - b.st.lastUsedAt);
  t2.sort((a, b) => a.st.timeoutUntil - b.st.timeoutUntil);
  t3.sort((a, b) => a.st.coolUntil - b.st.coolUntil);

  // Only scan non-cooled t1/t2 keys for this model; if ALL keys for this model are cooled, move immediately to NEXT Kore model!
  const alivePool = (t1Fresh.length + t1Warm.length + t2.length) > 0
    ? [...t1Fresh, ...t1Warm, ...t2]
    : [];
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
  } else if (err?.status === 404 || msg.includes(":404:")) {
    st.coolUntil = Date.now() + 21600000;
    st.quotaType = "MODEL_404";
    coolPair(model, item.key, 21600000);
  } else if (low.includes("timeout") || low.includes("aborted")) {
    st.timeoutUntil = Date.now() + Math.min(300000, 45000 * st.fails);
    st.quotaType = "TIMEOUT";
  } else if (err?.status === 401 || err?.status === 403 || msg.includes(":401:") || msg.includes(":403:") || /api_key_invalid|permission_denied|restricted|suspended|consumer_suspended/i.test(low)) {
    st.coolUntil = Date.now() + DEAD_KEY_TTL_MS;
    st.quotaType = "QUARANTINED";
    markKeyDead(item.key);
    for (const m of TTS_MODELS) coolPair(m, item.key, DEAD_KEY_TTL_MS);
  }
}

export default async function handler(req, res) {
  const keys = getGeminiKeys();

  if (req.method === "GET") {
    const perModelCooling = {};
    for (const m of TTS_MODELS) perModelCooling[m] = getCoolingCount(m, keys);
    return res.status(200).json({
      version: "v234-kore-supabase-cache",
      voice: "Kore ONLY (3.1 primary -> 3.8 -> 3.8-lite -> 2.5)",
      models: TTS_MODELS,
      emotions: ["velvet", "whisper", "excited", "shout", "sad", "roast", "gussa"],
      keysCount: keys.filter((k) => !isKeyDead(k)).length,
      totalKeysConfigured: keys.length,
      quarantinedCount: keys.filter((k) => isKeyDead(k)).length,
      coolingCount: perModelCooling[TTS_MODELS[0]],
      perModelCooling,
      ttsReady: keys.length > 0,
      geminiOk: keys.length > 0,
      edgeOk: false,
      strictVoiceLock: true,
      hedgingEnabled: false,
      minKeyGapMs: MIN_KEY_GAP_MS,
      maxTimeoutTries: MAX_TIMEOUT_TRIES,
      lastSource,
      lastKeySlot,
      lastLatencyMs,
      lastSuccessAt,
      cacheHits,
      dedupHits,
      cacheSize: audioCache.size,
      supabaseAudioCache: getSupabaseAudioCfg().writeEnabled,
      supabaseAudioBucket: SUPABASE_AUDIO_BUCKET,
      supabaseCacheHits,
      supabaseCacheSaves,
      lastError,
    });
  }

  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  try {
    let body = {};
    try {
      body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    } catch {
      return res.status(400).json({ error: "Invalid JSON body" });
    }
    const rawText = String(body.text || "");
    const emotion = detectEmotion(rawText, body.mode);
    const cleanText = cleanForSpeech(rawText);
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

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

    // Check shared permanent Supabase Kore audio bank BEFORE Gemini (works even with 0 Gemini keys!)
    if (cleanText.length <= 420 && getSupabaseAudioCfg().readEnabled) {
      const sbHit = await fetchSupabaseKoreAudio(emotion, cleanText);
      if (sbHit) {
        supabaseCacheHits += 1;
        if (cleanText.length <= 220) {
          if (audioCache.size >= MAX_CACHE) audioCache.delete(audioCache.keys().next().value);
          audioCache.set(cacheKey, sbHit);
        }
        res.setHeader("X-TTS-Source", "kore:supabase-cache");
        res.setHeader("X-Noor-Emotion", emotion);
        return res.status(200).json(sbHit);
      }
    }

    if (!keys.length) {
      lastError = "NO_GEMINI_API_KEYS";
      return res.status(503).json({ error: "NO_GEMINI_API_KEYS" });
    }

    if (inFlight.has(cacheKey)) {
      dedupHits += 1;
      const shared = await inFlight.get(cacheKey);
      res.setHeader("X-TTS-Source", shared.data.source + ":dedup");
      res.setHeader("X-Noor-Emotion", emotion);
      return res.status(200).json(shared.data);
    }

    const stylePrompt = getStylePrompt(emotion);
    const workPromise = (async () => {
      const deadline = Date.now() + 28000;
      let errText = "ALL_MODELS_KEYS_429";

      const aliveKeys = keys.filter((k) => !isKeyDead(k));
      if (!aliveKeys.length) {
        const err = new Error("ALL_GEMINI_KEYS_QUARANTINED");
        err.status = 403;
        throw err;
      }
      for (const model of TTS_MODELS.slice(0, 2)) {
        const remainingModel = deadline - Date.now();
        if (remainingModel < 2500) break;

        const { ordered, t1Count, t2Count, t3Count } = orderKeysLru(aliveKeys, model, Date.now());
        if (!ordered.length) {
          console.log(`[Noor TTS SKIP] model=${model} (all ${keys.length} keys cooling)`);
          continue;
        }

        let timeouts = 0;
        const maxSafeKeys = Math.min(ordered.length, 2);
        for (let i = 0; i < maxSafeKeys; i++) {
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
              Math.min(12000, remaining)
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
              if (audioCache.size >= MAX_CACHE) audioCache.delete(audioCache.keys().next().value);
              audioCache.set(cacheKey, data);
            }
            if (cleanText.length <= 420 && getSupabaseAudioCfg().writeEnabled) {
              await saveSupabaseKoreAudio(emotion, cleanText, data);
            }
            console.log(`[Noor TTS OK] model=${model} key=#${item.idx + 1}/${keys.length} emotion=${emotion} ms=${latencyMs} t1=${t1Count}/t2=${t2Count}/t3=${t3Count}`);
            return { data, item, model };
          } catch (e) {
            errText = String(e?.message || errText);
            lastError = errText.slice(0, 180);
            classifyAndCool(model, item, e);
            if (item.st.quotaType === "TIMEOUT") timeouts++;
            if (item.st.quotaType === "MODEL_404") break; // Move immediately to next Kore model
            console.warn(`[Noor TTS FAIL] model=${model} key=#${item.idx + 1} type=${item.st.quotaType} err=${errText.slice(0, 100)}`);
          }
        }
      }
      const err = new Error(errText);
      err.isTimeout = /TIMEOUT/i.test(String(errText));
      throw err;
    })();

    inFlight.set(cacheKey, workPromise);
    try {
      const { data, item, model } = await workPromise;
      res.setHeader("X-TTS-Source", data.source);
      res.setHeader("X-Noor-Emotion", emotion);
      res.setHeader("X-Noor-Model", model);
      res.setHeader("X-Noor-Key-Slot", String(item.idx + 1));
      return res.status(200).json(data);
    } finally {
      inFlight.delete(cacheKey);
    }
  } catch (err) {
    lastError = String(err?.message || err).slice(0, 180);
    if (err?.isTimeout) {
      return res.status(504).json({
        error: "KORE_POOL_TIMEOUT: All Kore models timed out (NO robotic fallback)",
        detail: lastError.slice(0, 160),
        keysCount: keys.length,
      });
    }
    if (/429|quota/i.test(lastError)) {
      return res.status(429).json({
        error: "KORE_4MODEL_POOL_429: All 4 Kore models hit 429 quota (NO robotic fallback)",
        detail: lastError.slice(0, 160),
        keysCount: keys.length,
      });
    }
    return res.status(500).json({ error: lastError });
  }
}