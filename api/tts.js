```javascript
const DEFAULT_ROOPA_URL = "https://catsup-uncorrupt-clump.ngrok-free.dev";

async function tryRoopaKaggleTts(text, baseUrl) {
  const url = `${String(baseUrl || "").replace(/\/+$/, "")}/tts`;
  if (!url.startsWith("http")) return null;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
        "Bypass-Tunnel-Reminder": "true",
      },
      body: JSON.stringify({
        text,
        language: "hi",
        cfg_weight: 0.46,
        exaggeration: 0.40,
      }),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const arrBuf = await res.arrayBuffer();
    if (!arrBuf || arrBuf.byteLength <= 44) return null;
    const b64 = Buffer.from(arrBuf).toString("base64");
    return { audio: b64, mimeType: "audio/wav", source: "roopa-kaggle" };
  } catch {
    return null;
  }
}

async function tryGeminiTts(text, voice, apiKey) {
  if (!apiKey) return null;
  const models = ["gemini-2.5-flash-preview-tts", "gemini-3.8-flash-tts"];
  for (const model of models) {
    try {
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
          signal: AbortSignal.timeout(6000),
        }
      );
      const data = await gRes.json();
      const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (gRes.ok && inline?.data) {
        return {
          audio: inline.data,
          mimeType: inline.mimeType || "audio/L16;rate=24000",
          source: model,
        };
      }
    } catch {
      // try next model
    }
  }
  return null;
}

async function tryFreeHindiFallback(text) {
  try {
    const clean = text.replace(/[*_~`#]/g, "").slice(0, 190).trim();
    if (!clean) return null;
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=hi&client=tw-ob&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(4500),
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
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { text = "", voice = "Aoede" } = body;
    const cleanText = String(text || "").trim();
    if (!cleanText) {
      return res.status(400).json({ error: "Empty text" });
    }

    const roopaUrl = (process.env.ROOPA_TTS_URL || DEFAULT_ROOPA_URL).trim();
    const roopaResult = await tryRoopaKaggleTts(cleanText, roopaUrl);
    if (roopaResult) {
      return res.status(200).json(roopaResult);
    }

    const apiKey = (process.env.GEMINI_API_KEY || "").trim();
    const geminiResult = await tryGeminiTts(cleanText, voice, apiKey);
    if (geminiResult) {
      return res.status(200).json(geminiResult);
    }

    const freeBackup = await tryFreeHindiFallback(cleanText);
    if (freeBackup) {
      return res.status(200).json(freeBackup);
    }

    return res.status(503).json({ error: "All TTS providers unavailable" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
```
