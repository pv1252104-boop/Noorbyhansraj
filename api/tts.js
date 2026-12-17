const DEFAULT_VOICE = "Kore";
const TTS_MODELS = [
  (process.env.GEMINI_TTS_MODEL || "").trim(),
  "gemini-2.5-flash-preview-tts",
  "gemini-3.8-flash-tts",
].filter(Boolean);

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
  return [...new Set(raw.split(/[\s,;]+/).map((k) => k.trim()).filter(Boolean))];
}

async function callSingleGeminiTts(apiKey, model, text, voice) {
  const gRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          },
        },
      }),
      signal: AbortSignal.timeout(9000),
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

async function tryGeminiTtsFast(text, voice, keys) {
  if (!keys.length) return { ok: false, error: "NO_KEYS" };
  const models = [...new Set(TTS_MODELS)];
  const start = Math.floor(Math.random() * keys.length);
  const jobs = [];
  for (let i = 0; i < Math.min(3, keys.length); i++) {
    const key = keys[(start + i) % keys.length];
    for (const model of models) {
      jobs.push(callSingleGeminiTts(key, model, text, voice));
    }
  }
  try {
    const res = await Promise.any(jobs);
    return { ok: true, data: res };
  } catch (e) {
    const first = e?.errors?.[0]?.message || e?.message || "GEMINI_TTS_FAIL";
    return { ok: false, error: first };
  }
}

async function tryFreeHindiFallback(text) {
  try {
    const clean = text.replace(/[*_~`#]/g, "").slice(0, 190).trim();
    if (!clean) return null;
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=hi&client=tw-ob&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(2000),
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
    const test = await tryGeminiTtsFast("नमस्ते चीकू", DEFAULT_VOICE, keys);
    return res.status(200).json({
      voice: DEFAULT_VOICE,
      keysCount: keys.length,
      models: [...new Set(TTS_MODELS)],
      geminiOk: test.ok,
      source: test.ok ? test.data.source : "FAILED",
      error: test.ok ? null : test.error,
    });
  }

  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { text = "" } = body;
    const cleanText = String(text || "").trim();
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

    const geminiAttempt = await tryGeminiTtsFast(cleanText, DEFAULT_VOICE, keys);
    if (geminiAttempt.ok) return res.status(200).json(geminiAttempt.data);

    const freeBackup = await tryFreeHindiFallback(cleanText);
    if (freeBackup) {
      res.setHeader("X-TTS-Fallback-Reason", String(geminiAttempt.error || "").slice(0, 120));
      return res.status(200).json(freeBackup);
    }

    return res.status(503).json({ error: geminiAttempt.error || "All TTS providers unavailable" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
