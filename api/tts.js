const DEFAULT_VOICE = "Kore";
const EDGE_VOICE = "hi-IN-SwaraNeural";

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

function buildTtsPrompt(text) {
  return `Read aloud the following Hindi transcript verbatim in a warm, confident, natural young Indian female voice. Do not add any extra words or reply in text:\n${text}`;
}

async function callSingleGeminiTts(apiKey, model, text, voice) {
  const gRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildTtsPrompt(text) }] }],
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

// Sequential rotation: burns ONLY 1 key per reply (3 keys = full 30/day instead of 10/day!)
async function tryModelSequentially(model, text, voice, keys) {
  if (!keys.length) return { ok: false, error: "NO_KEYS" };
  const start = Math.floor(Math.random() * keys.length);
  let lastErr = "GEMINI_TTS_FAIL";
  for (let i = 0; i < keys.length; i++) {
    const key = keys[(start + i) % keys.length];
    try {
      const data = await callSingleGeminiTts(key, model, text, voice);
      return { ok: true, data };
    } catch (e) {
      lastErr = e?.message || lastErr;
      if (String(lastErr).toLowerCase().includes("abort") || String(lastErr).toLowerCase().includes("timeout")) {
        break;
      }
    }
  }
  return { ok: false, error: lastErr };
}

// Unlimited, Rs.0, natural Indian female Hindi voice via Microsoft Edge-TTS
async function tryEdgeTts(text) {
  try {
    const mod = await import("msedge-tts");
    const MsEdgeTTS = mod.MsEdgeTTS || mod.default?.MsEdgeTTS;
    const OUTPUT_FORMAT = mod.OUTPUT_FORMAT || mod.default?.OUTPUT_FORMAT;
    if (!MsEdgeTTS || !OUTPUT_FORMAT) return null;

    const tts = new MsEdgeTTS();
    await tts.setMetadata(EDGE_VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

    const safeText = String(text || "")
      .replace(/[*_~`#<>]/g, "")
      .trim()
      .slice(0, 320);
    if (!safeText) return null;

    const { audioStream } = tts.toStream(safeText, { rate: "+5%", pitch: "-2Hz" });
    const chunks = [];
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("EDGE_TIMEOUT")), 6000);
      audioStream.on("data", (chunk) => chunks.push(chunk));
      audioStream.on("end", () => { clearTimeout(timer); resolve(); });
      audioStream.on("error", (err) => { clearTimeout(timer); reject(err); });
    });

    const buf = Buffer.concat(chunks);
    if (!buf || buf.byteLength < 200) return null;
    return {
      audio: buf.toString("base64"),
      mimeType: "audio/mpeg",
      source: "edge-swara-unlimited",
    };
  } catch {
    return null;
  }
}

async function tryFreeHindiFallback(text) {
  try {
    const clean = text.replace(/[*_~`#]/g, "").slice(0, 190).trim();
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
    const kore = await tryModelSequentially("gemini-2.5-flash-preview-tts", "नमस्ते बाबू", DEFAULT_VOICE, keys);
    const edge = kore.ok ? null : await tryEdgeTts("नमस्ते बाबू");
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
    const { text = "" } = body;
    const cleanText = String(text || "").trim();
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

    // 1. Sequential Kore on gemini-2.5-flash-preview-tts (saves 3x quota!)
    const primary = await tryModelSequentially("gemini-2.5-flash-preview-tts", cleanText, DEFAULT_VOICE, keys);
    if (primary.ok) return res.status(200).json(primary.data);

    // 2. Unlimited free natural Indian female voice (Edge-TTS hi-IN-SwaraNeural)
    const edge = await tryEdgeTts(cleanText);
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
