// Noor Website & APK TTS API — v174 FAST HEDGED STRICT KORE + 7 EMOTIONS
// Drop-in replacement for api/tts.js (updates BOTH Website and WebView APK automatically!)
// Locked strictly to gemini-3.1-flash-tts-preview + Kore (ZERO Live/3.8/Edge/Swara voice switch!)

const DEFAULT_VOICE = "Kore";
const TTS_MODELS = ["gemini-3.1-flash-tts-preview"];

const pairCooldown = new Map();
let lastGoodKeyIdx = 0;
let lastSource = "none";
let lastError = "none";
let lastKeySlot = -1;
let lastLatencyMs = 0;
let lastSuccessAt = "none";
const keyStats = new Map();
function getKeyStat(id) { if (!keyStats.has(id)) keyStats.set(id, { timeoutUntil: 0, coolUntil: 0, avgMs: 5500, fails: 0 }); return keyStats.get(id); }
let cacheHits = 0;
const audioCache = new Map();
const MAX_CACHE = 40;

function keyId(key) {
  return String(key || "").slice(-6);
}
function isPairCooling(model, key) {
  const until = pairCooldown.get(`${model}:${keyId(key)}`) || 0;
  return Date.now() < until;
}
function coolPair(model, key, ms = 45000) {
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

async function callSingleGeminiTts(apiKey, model, text, stylePrompt, emotion = "velvet", timeoutMs = 14000, externalSignal = null) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error("TIMEOUT")), timeoutMs);
  const onExt = () => ac.abort(new Error("CANCELED"));
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new Error("CANCELED");
    }
    externalSignal.addEventListener("abort", onExt, { once: true });
  }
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
    throw new Error(`${model}:${gRes.status}:${errMsg}`);
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener("abort", onExt);
  }
}

async function raceWave(wave, model, cleanText, stylePrompt, emotion, timeoutMs) {
  const controllers = wave.map(() => new AbortController());
  let lastErr = null;
  return new Promise((resolve, reject) => {
    let settled = false;
    let remaining = wave.length;
    wave.forEach((item, idx) => {
      const t0 = Date.now();
      callSingleGeminiTts(item.key, model, cleanText, stylePrompt, emotion, timeoutMs, controllers[idx].signal)
        .then((data) => {
          if (settled) return;
          settled = true;
          controllers.forEach((c, j) => { if (j !== idx) c.abort(); });
          resolve({ data, item, latencyMs: Date.now() - t0 });
        })
        .catch((err) => {
          const msg = String(err?.message || err);
          if (msg !== "CANCELED") {
            lastErr = msg;
            const low = msg.toLowerCase();
            const st = item.st || getKeyStat(`${model}:${keyId(item.key)}`);
            st.fails = (st.fails || 0) + 1;
            if (msg.includes(":429:") || low.includes("quota")) {
              const isDaily = low.includes("exceeded your current quota") || low.includes("billing");
              const cd = isDaily ? 3600000 : 60000;
              st.coolUntil = Date.now() + cd;
              coolPair(model, item.key, cd);
            } else if (low.includes("timeout") || low.includes("aborted")) {
              st.timeoutUntil = Date.now() + Math.min(300000, 45000 * st.fails);
            } else if (msg.includes(":400:") || msg.includes(":403:") || low.includes("api_key_invalid")) {
              st.coolUntil = Date.now() + 600000;
              coolPair(model, item.key, 600000);
            }
          }
          remaining -= 1;
          if (!settled && remaining === 0) reject(new Error(lastErr || "WAVE_FAILED"));
        });
    });
  });
}

export default async function handler(req, res) {
  const keys = getGeminiKeys();
  const model = TTS_MODELS[0];

  if (req.method === "GET") {
    return res.status(200).json({
      version: "v177-smart-priority-kore",
      voice: "Kore (gemini-3.1-flash-tts-preview ONLY)",
      emotions: ["velvet", "whisper", "excited", "shout", "sad", "roast", "gussa"],
      keysCount: keys.length,
      coolingCount: getCoolingCount(model, keys),
      ttsReady: keys.length > 0,
      geminiOk: keys.length > 0,
      edgeOk: false,
      strictVoiceLock: true,
      lastSource,
      lastKeySlot,
      lastLatencyMs,
      lastSuccessAt,
      cacheHits,
      cacheSize: audioCache.size,
      lastError,
    });
  }

  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  const reqStart = Date.now();
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const rawText = String(body.text || "");
    const emotion = detectEmotion(rawText, body.mode);
    const cleanText = cleanForSpeech(rawText);
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

    if (!keys.length) {
      lastError = "NO_GEMINI_API_KEYS";
      return res.status(503).json({ error: "NO_GEMINI_API_KEYS" });
    }

    const cacheKey = `${emotion}:${cleanText.toLowerCase()}`;
    if (cleanText.length <= 120 && audioCache.has(cacheKey)) {
      cacheHits += 1;
      const hit = audioCache.get(cacheKey);
      res.setHeader("X-TTS-Source", hit.source + ":cache");
      res.setHeader("X-Noor-Emotion", emotion);
      return res.status(200).json(hit);
    }

    const stylePrompt = getStylePrompt(emotion);
    const nowMs = Date.now();
    const startIdx = lastGoodKeyIdx % keys.length;
    const t1 = [], t2 = [], t3 = [];
    for (let i = 0; i < keys.length; i++) {
      const idx = (startIdx + i) % keys.length;
      const key = keys[idx];
      const st = getKeyStat(`${model}:${keyId(key)}`);
      const legCool = pairCooldown.get(`${model}:${keyId(key)}`) || 0;
      if (legCool > st.coolUntil) st.coolUntil = legCool;
      const item = { idx, key, st, dist: i };
      if (st.coolUntil > nowMs) t3.push(item);
      else if (st.timeoutUntil > nowMs) t2.push(item);
      else t1.push(item);
    }
    t1.sort((a, b) => (a.idx === lastGoodKeyIdx ? -1 : b.idx === lastGoodKeyIdx ? 1 : (a.st.avgMs - b.st.avgMs) || (a.dist - b.dist)));
    t2.sort((a, b) => a.st.timeoutUntil - b.st.timeoutUntil);
    t3.sort((a, b) => a.st.coolUntil - b.st.coolUntil);
    const ordered = [...t1, ...t2, ...t3];

    const deadline = Date.now() + 28000;
    let errText = "ALL_KEYS_429";

    // Wave size 2 with 14s timeout: Gemini 3.1 TTS takes 6-10s for real Hinglish audio (5.5s killed healthy keys!)
    for (let i = 0; i < ordered.length; i += 2) {
      const remaining = deadline - Date.now();
      if (remaining < 2500) break;
      const wave = ordered.slice(i, i + 2);
      try {
        const { data, item, latencyMs } = await raceWave(
          wave,
          model,
          cleanText,
          stylePrompt,
          emotion,
          Math.min(14000, remaining)
        );
        if (item.st) { item.st.avgMs = Math.round(item.st.avgMs * 0.6 + latencyMs * 0.4); item.st.fails = 0; item.st.timeoutUntil = 0; item.st.coolUntil = 0; }
        lastGoodKeyIdx = item.idx;
        lastSource = data.source;
        lastKeySlot = item.idx + 1;
        lastLatencyMs = latencyMs;
        lastSuccessAt = new Date().toISOString();
        lastError = "none";
        if (cleanText.length <= 120) {
          if (audioCache.size >= MAX_CACHE) {
            const firstKey = audioCache.keys().next().value;
            audioCache.delete(firstKey);
          }
          audioCache.set(cacheKey, data);
        }
        console.log(`[Noor TTS OK] key=#${item.idx + 1}/${keys.length} emotion=${emotion} ms=${latencyMs} total=${Date.now() - reqStart}`);
        res.setHeader("X-TTS-Source", data.source);
        res.setHeader("X-Noor-Emotion", emotion);
        res.setHeader("X-Noor-Key-Slot", String(item.idx + 1));
        return res.status(200).json(data);
      } catch (e) {
        errText = String(e?.message || errText);
        lastError = errText.slice(0, 180);
        console.warn(`[Noor TTS WAVE FAIL] wave=${wave.map(w => "#" + (w.idx + 1)).join(",")} err=${errText.slice(0, 120)}`);
      }
    }

    // STRICT LOCK: never fall back to Live API, 3.8, Edge, or robotic Google Translate TTS
    const isTimeout = /TIMEOUT/i.test(String(errText));
    return res.status(isTimeout ? 504 : 429).json({
      error: isTimeout
        ? "STRICT_31_KORE_TIMEOUT: Gemini TTS took longer than limit (NO voice switch)"
        : "STRICT_31_KORE_LOCK: Keys hit 429 quota (NO voice switch)",
      detail: String(errText).slice(0, 160),
      keysCount: keys.length,
      coolingCount: getCoolingCount(model, keys),
    });
  } catch (err) {
    lastError = String(err?.message || err).slice(0, 180);
    return res.status(500).json({ error: err.message });
  }
}