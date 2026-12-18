const DEFAULT_VOICE = "Kore";
const EDGE_VOICE = "hi-IN-SwaraNeural";
let koreCooldownUntil = 0;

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

function getVoiceStyle(mode) {
  const istHour = new Date(Date.now() + 5.5 * 60 * 60 * 1000).getUTCHours();
  const isLateNight = istHour >= 23 || istHour < 5;
  const m = String(mode || "").toLowerCase();
  if (m === "high_bold" || isLateNight) {
    return {
      rate: "-4%",
      pitch: "-3Hz",
      prompt: "soft, warm, confident, slightly slow and intimate young Indian female voice",
    };
  }
  if (m === "caring") {
    return {
      rate: "-2%",
      pitch: "-1Hz",
      prompt: "gentle, calm, comforting and warm young Indian female voice",
    };
  }
  if (m === "playful" || m === "bold") {
    return {
      rate: "+4%",
      pitch: "+2Hz",
      prompt: "bright, playful, confident and expressive young Indian female voice with a smile",
    };
  }
  return {
    rate: "+2%",
    pitch: "+0Hz",
    prompt: "warm, confident, natural young Indian female voice",
  };
}

function buildTtsPrompt(text, stylePrompt) {
  return `Read aloud the following Hindi/Hinglish line verbatim in a ${stylePrompt}. Do not add any extra words or reply in text:\n${text}`;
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
  if (Date.now() < koreCooldownUntil) {
    return { ok: false, error: "KORE_429_COOLDOWN" };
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
    koreCooldownUntil = Date.now() + 10 * 60 * 1000;
  }
  return { ok: false, error: lastErr };
}

async function tryEdgeTts(text, style) {
  try {
    const mod = await import("msedge-tts");
    const MsEdgeTTS = mod.MsEdgeTTS || mod.default?.MsEdgeTTS;
    const OUTPUT_FORMAT = mod.OUTPUT_FORMAT || mod.default?.OUTPUT_FORMAT;
    if (!MsEdgeTTS || !OUTPUT_FORMAT) return null;

    const tts = new MsEdgeTTS();
    await tts.setMetadata(
      EDGE_VOICE,
      OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3 || OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );

    const safeText = cleanForSpeech(text);
    if (!safeText) return null;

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
      source: "edge-swara-hd",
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
    const style = getVoiceStyle("dost");
    const kore = await tryModelSequentially("gemini-2.5-flash-preview-tts", "नमस्ते बाबू", DEFAULT_VOICE, keys, style.prompt);
    const edge = kore.ok ? null : await tryEdgeTts("नमस्ते बाबू", style);
    return res.status(200).json({
      voice: kore.ok ? DEFAULT_VOICE : edge ? EDGE_VOICE : "fallback",
      keysCount: keys.length,
      geminiOk: kore.ok,
      edgeOk: !!edge,
      source: kore.ok ? kore.data.source : edge ? edge.source : "FAILED",
      error: kore.ok ? null : kore.error,
    });
  }

  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const cleanText = cleanForSpeech(body.text || "");
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

    const style = getVoiceStyle(body.mode);

    const primary = await tryModelSequentially("gemini-2.5-flash-preview-tts", cleanText, DEFAULT_VOICE, keys, style.prompt);
    if (primary.ok) return res.status(200).json(primary.data);

    const edge = await tryEdgeTts(cleanText, style);
    if (edge) {
      res.setHeader("X-TTS-Fallback-Reason", String(primary.error || "").slice(0, 120));
      return res.status(200).json(edge);
    }

    const freeBackup = await tryFreeHindiFallback(cleanText);
    if (freeBackup) return res.status(200).json(freeBackup);

    return res.status(503).json({ error: primary.error || "All TTS providers unavailable" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
