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
    if (!apiKey) {
      return res.status(503).json({ error: "Roopa server offline and GEMINI_API_KEY missing" });
    }

    const gRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: cleanText }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
            },
          },
        }),
      }
    );
    const data = await gRes.json();
    const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!gRes.ok || !inline?.data) {
      return res.status(gRes.status || 500).json({ error: data.error?.message || "TTS error" });
    }
    return res.status(200).json({ audio: inline.data, mimeType: inline.mimeType || "audio/wav", source: "gemini-fallback" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
```
