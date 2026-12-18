const EDGE_VOICE = "hi-IN-SwaraNeural";
const EDGE_VOICE = (Aoede / Sulafat / Zephyr)
const EDGE_HINDI_FALLBACK = "en-IN-NeerjaExpressiveNeural";
let ttsCooldownUntil = 0;

function getGeminiKeys() {
  const raw = [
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
        .map((k) => k.replace(/^["'`]+|["'`]+$/g, "").trim())
        .filter((k) => k.length > 10)
    ),
  ];
}

function cleanForSpeech(text) {
  return String(text || "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/[*_~`#<>|]/g, "")
    .replace(/\.{2,}/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);
}

function hasDevanagari(text) {
  return /[\u0900-\u097F]/.test(String(text || ""));
}

function getVoiceStyle(mode) {
  const istHour = new Date(Date.now() + 5.5 * 60 * 60 * 1000).getUTCHours();
  const isLateNight = istHour >= 23 || istHour < 5;
  const m = String(mode || "").toLowerCase();

  if (m === "high_bold") {
    return {
      voice: "Aoede",
      rate: "-4%",
      pitch: "-2Hz",
      prompt:
        "relaxed, breezy, confident, warm and lightly teasing young Indian woman talking close late at night with natural pauses",
    };
  }
  if (m === "bold") {
    return {
      voice: "Aoede",
      rate: "+0%",
      pitch: "+0Hz",
      prompt:
        "confident, breezy, expressive, playful and natural young Indian woman speaking candidly with warmth",
    };
  }
  if (m === "caring" || isLateNight) {
    return {
      voice: "Sulafat",
      rate: "-3%",
      pitch: "-1Hz",
      prompt:
        "soft, warm, gentle, comforting and calm young Indian woman speaking affectionately",
    };
  }
  if (m === "playful") {
    return {
      voice: "Zephyr",
      rate: "+4%",
      pitch: "+2Hz",
      prompt:
        "bright, lively, playful and smiling young Indian woman speaking naturally",
    };
  }
  return {
    voice: "Aoede",
    rate: "+1%",
    pitch: "+0Hz",
    prompt:
      "relaxed, warm, friendly and completely natural young Indian woman having a casual real conversation",
  };
}

function buildTtsPrompt(text, stylePrompt) {
  return `Speak the following Hindi/Hinglish line verbatim in a ${stylePrompt}. Keep it human and conversational, never robotic or newsreader-like. Do not add extra words:\n${text}`;
}

async function callSingleGeminiTts(apiKey, model, text, voice, stylePrompt) {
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
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          },
        },
      }),
      signal: AbortSignal.timeout(9500),
    }
  );
  const data = await gRes.json();
  const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (gRes.ok && inline?.data) {
    return {
      audio: inline.data,
      mimeType: inline.mimeType || "audio/L16;rate=24000",
      source: `${model}:${voice.toLowerCase()}`,
    };
  }
  const errMsg = data?.error?.message || `HTTP_${gRes.status}`;
  throw new Error(`${model}:${gRes.status}:${errMsg}`);
}

async function tryModelSequentially(model, text, voice, keys, stylePrompt) {
  if (!keys.length) return { ok: false, error: "NO_KEYS" };
  if (Date.now() < ttsCooldownUntil) {
    return { ok: false, error: "GEMINI_TTS_429_COOLDOWN" };
  }
  const start = Math.floor(Math.random() * keys.length);
  let lastErr = "GEMINI_TTS_FAIL";
  for (let i = 0; i < keys.length; i++) {
    const key = keys[(start + i) % keys.length];
    try {
      const data = await callSingleGeminiTts(key, model, text, voice, stylePrompt);
      return { ok: true, data };
    } catch (e) {
      lastErr = e?.message || lastErr;
      if (String(lastErr).toLowerCase().includes("abort") || String(lastErr).toLowerCase().includes("timeout")) {
        break;
      }
    }
  }
  if (String(lastErr).includes("429") || String(lastErr).toLowerCase().includes("quota")) {
    ttsCooldownUntil = Date.now() + 10 * 60 * 1000;
  }
  return { ok: false, error: lastErr };
}

async function tryEdgeTts(text, style) {
  try {
    const mod = await import("msedge-tts");
    const MsEdgeTTS = mod.MsEdgeTTS || mod.default?.MsEdgeTTS;
    const OUTPUT_FORMAT = mod.OUTPUT_FORMAT || mod.default?.OUTPUT_FORMAT;
    if (!MsEdgeTTS || !OUTPUT_FORMAT) return null;

    const safeText = cleanForSpeech(text);
    if (!safeText) return null;

    const chosenEdge = hasDevanagari(safeText) ? EDGE_VOICE : EDGE_HINDI_FALLBACK;
    const tts = new MsEdgeTTS();
    await tts.setMetadata(
      chosenEdge,
      OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3 || OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );

    const { audioStream } = tts.toStream(safeText, { rate: style.rate, pitch: style.pitch });
    const chunks = [];
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("EDGE_TIMEOUT")), 6500);
      audioStream.on("data", (chunk) => chunks.push(chunk));
      audioStream.on("end", () => { clearTimeout(timer); resolve(); });
      audioStream.on("error", (err) => { clearTimeout(timer); reject(err); });
    });

    const buf = Buffer.concat(chunks);
    if (!buf || buf.byteLength < 200) return null;
    return {
      audio: buf.toString("base64"),
      mimeType: "audio/mpeg",
      source: chosenEdge === EDGE_VOICE ? "edge-swara-hd" : "edge-neerja-expressive",
    };
  } catch {
    return null;
  }
}

async function tryFreeHindiFallback(text) {
  try {
    const clean = cleanForSpeech(text).slice(0, 190).trim();
    if (!clean) return null;
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=hi&client=tw-ob&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const arrBuf = await res.arrayBuffer();
    if (!arrBuf || arrBuf.byteLength < 100) return null;
    return {
      audio: Buffer.from(arrBuf).toString("base64"),
      mimeType: "audio/mpeg",
      source: "free-hindi-backup",
    };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const keys = getGeminiKeys();

  if (req.method === "GET") {
    const style = getVoiceStyle("bold");
    const gemini = await tryModelSequentially(
      "gemini-2.5-flash-preview-tts",
      "Hello ji, kaise ho aaj?",
      style.voice,
      keys,
      style.prompt
    );
    const edge = gemini.ok ? null : await tryEdgeTts("Hello ji, kaise ho aaj?", style);
    return res.status(200).json({
      voice: gemini.ok ? style.voice : edge ? edge.source : "fallback",
      keysCount: keys.length,
      geminiOk: gemini.ok,
      edgeOk: !!edge,
      source: gemini.ok ? gemini.data.source : edge ? edge.source : "FAILED",
      error: gemini.ok ? null : gemini.error,
    });
  }

  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const cleanText = cleanForSpeech(body.text || "");
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

    const style = getVoiceStyle(body.mode);

    // 1. Mode-matched expressive Gemini TTS (Aoede / Sulafat / Zephyr — Rs. 0 on existing keys)
    const primary = await tryModelSequentially(
      "gemini-2.5-flash-preview-tts",
      cleanText,
      style.voice,
      keys,
      style.prompt
    );
    if (primary.ok) return res.status(200).json(primary.data);

    // 2. Unlimited free Edge-TTS backup (NeerjaExpressive for Hinglish, Swara for Devanagari)
    const edge = await tryEdgeTts(cleanText, style);
    if (edge) {
      res.setHeader("X-TTS-Fallback-Reason", String(primary.error || "").slice(0, 120));
      return res.status(200).json(edge);
    }

    // 3. Last resort so Noor is never silent
    const freeBackup = await tryFreeHindiFallback(cleanText);
    if (freeBackup) return res.status(200).json(freeBackup);

    return res.status(503).json({ error: primary.error || "All TTS providers unavailable" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
