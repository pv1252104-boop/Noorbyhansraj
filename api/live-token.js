// Vercel Serverless Function: /api/live-token
// Mints a short-lived ephemeral auth token for Gemini Live API (WebSocket)
// so permanent GEMINI_API_KEY values stay hidden on the server.

const DEFAULT_MODEL = "models/gemini-2.5-flash-native-audio-latest";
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

  return Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((k) => k.trim())
        .filter((k) => k.length >= 20)
    )
  );
}

async function mintEphemeralToken(apiKey, apiVersion) {
  const now = Date.now();
  const expireTime = new Date(now + 30 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();
  const url = `https://generativelanguage.googleapis.com/${apiVersion}/auth_tokens?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      uses: 1,
      expireTime,
      newSessionExpireTime,
    }),
  });

  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 200) };
  }

  return { ok: res.ok, status: res.status, data };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const keys = getGeminiKeys();
  if (!keys.length) {
    return res.status(500).json({
      ok: false,
      error: "GEMINI_API_KEY env variable missing on Vercel.",
    });
  }

  const versions = ["v1beta", "v1alpha"];
  let lastError = "Failed to mint Live token";

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    for (const apiVersion of versions) {
      try {
        const result = await mintEphemeralToken(key, apiVersion);
        if (result.ok && result.data && result.data.name) {
          return res.status(200).json({
            ok: true,
            token: result.data.name,
            apiVersion,
            model: DEFAULT_MODEL,
            voice: DEFAULT_VOICE,
            keyIndex: i + 1,
            totalKeys: keys.length,
          });
        }
        const errMsg =
          (result.data && result.data.error && result.data.error.message) ||
          `HTTP ${result.status}`;
        lastError = `${apiVersion} key#${i + 1}: ${errMsg}`;
        // If not 404, don't retry same key on v1alpha unless it's a version issue
        if (result.status !== 404) break;
      } catch (err) {
        lastError = `${apiVersion} key#${i + 1}: ${err.message || "Network error"}`;
      }
    }
  }

  return res.status(502).json({
    ok: false,
    error: lastError,
  });
};
