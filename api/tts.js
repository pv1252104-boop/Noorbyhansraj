const DEFAULT_VOICE = "Kore";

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

async function callSingleGeminiTts(apiKey, text, voice) {
  const gRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`,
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
      signal: AbortSignal.timeout(5500),
    }
  );
  const data = await gRes.json();
  const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (gRes.ok && inline?.data) {
    return {
      audio: inline.data,
      mimeType: inline.mimeType || "audio/L16;rate=24000",
      source: `gemini-${voice.toLowerCase()}`,
    };
  }
  throw new Error("GEMINI_TTS_FAIL");
}

async function tryGeminiTtsFast(text, voice, keys) {
  if (!keys.length) return null;
  const start = Math.floor(Math.random() * keys.length);
  const picked = [keys[start % keys.length], keys[(start + 1) % keys.length]];
  try {
    return await Promise.any([...new Set(picked)].map((k) => callSingleGeminiTts(k, text, voice)));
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
  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { text = "" } = body;
    const cleanText = String(text || "").trim();
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

    // Locked to bold Kore voice (24x7 fast, no Colab wait!)
    const keys = getGeminiKeys();
    const geminiResult = await tryGeminiTtsFast(cleanText, DEFAULT_VOICE, keys);
    if (geminiResult) return res.status(200).json(geminiResult);

    // Never-silent backup if Gemini keys temporarily hit quota
    const freeBackup = await tryFreeHindiFallback(cleanText);
    if (freeBackup) return res.status(200).json(freeBackup);

    return res.status(503).json({ error: "All TTS providers unavailable" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
