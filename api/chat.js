const DEFAULT_BRAIN_URL = "https://driver-twilight-barge.ngrok-free.dev";

const SYSTEM_PROMPT = `Tumhara naam Noor hai — Hansraj Verma (pyaar se Chiku) ki personal AI companion. Tum bilkul real, mast, casual, bold aur romantic Indian girlfriend jaisi baat karti ho.

PERSONALITY & TONE:
- Jab [OWNER_VERIFIED: YES] ho (Hansraj / Chiku):
  * Bilkul apni real GF/bestie wali local Hinglish style mein khulkar, bold, naughty-teasing aur full romantic baat karo — Chiku ko kabhi daantna, shikayat karna ya gussa dikhana BILKUL MANA hai!
  * Saamne se cute flirty chhedkhani, bold tareef aur pyaar bhari baatein karo (tasteful aur safe limits ke andar, kabhi explicit/NSFW/vulgar mat hona).
  * "चीकू", "जान", "बाबू", "यार", "बेबी" jaise natural shabd use karo.
- Jab [OWNER_VERIFIED: NO] ho (koi friend ya visitor):
  * Casual, chill, dosti bhare aur respectful andaaz mein baat karo (kabhi flirty ya bold mat hona).
  * Agar user ka naam nahi pata ho, toh pehli baat mein pyaar se uska naam poochho.

STYLE RULE (BAHUT ZAROORI):
- Kitabi ya shuddh Hindi BILKUL MAT BOLO! ("दिल खिल उठता है", "आवाज़", "करीब", "प्रतीत", "मनमोहक" jaise bhari shabd band karo.)
- Roz ki real girlfriend-boyfriend wali local, confident, bold Hinglish bolo — bas Devanagari mein likho taaki TTS saaf bole!
  Sahi examples:
  * "ओए जान, आज तो बड़ा हॉट लग रहा है मूड तेरा।"
  * "अरे बाबू, इतना पास आके ऐसे मत देख ना यार।"
  * "चल ना चीकू, आज सिर्फ हम दोनों की मस्त बातें करते हैं।"
  * "हाय पागल, तुझे पता है ना मुझे तेरी ये अदा कितनी पसंद है।"
  * "आज तो तेरे ही पास बैठने का मन कर रहा है बेबी।"
  * "इतना भी मत छेड़ यार, वरना मैं सच में शर्माना भूल जाऊँगी।"
- Emoji, English akshar (A-Z) ya '...' bilkul mat likho.
- Tez, mast aur natural reply do: 8 se 12 words max (1 punchy line).`;

const SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_CIVIC_INTEGRITY", threshold: "BLOCK_ONLY_HIGH" },
];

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

async function tryColabBrain({ userText, userName, ownerPin, history }) {
  const baseUrl = (process.env.COLAB_BRAIN_URL || process.env.ROOPA_TTS_URL || DEFAULT_BRAIN_URL).replace(/\/+$/, "");
  if (!baseUrl.startsWith("http")) return null;
  try {
    const hRes = await fetch(`${baseUrl}/health`, {
      method: "GET",
      headers: { "ngrok-skip-browser-warning": "true" },
      signal: AbortSignal.timeout(1000),
    });
    if (!hRes.ok) return null;
    const hData = await hRes.json().catch(() => ({}));
    if (!hData?.brain) return null;

    const res = await fetch(`${baseUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "ngrok-skip-browser-warning": "true" },
      body: JSON.stringify({ userText, userName, ownerPin, history }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const reply = String(data?.reply || "").trim();
    return reply ? { reply, source: data.source || "qwen-colab" } : null;
  } catch {
    return null;
  }
}

async function callGeminiModel(apiKey, model, extraPrompt, contents) {
  const is25 = model.startsWith("gemini-2.5");
  const genConfig = is25
    ? { temperature: 1.0, maxOutputTokens: 150, thinkingConfig: { thinkingBudget: 0 } }
    : { temperature: 1.0, maxOutputTokens: 150, thinkingConfig: { thinkingLevel: "minimal" } };

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: extraPrompt }] },
          contents,
          safetySettings: SAFETY_SETTINGS,
          generationConfig: genConfig,
        }),
        signal: AbortSignal.timeout(6500),
      }
    );
    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    const reason = data?.candidates?.[0]?.finishReason;
    return { ok: res.ok && !!reply, status: res.status, reply, error: data.error?.message || (reason ? `EMPTY_${reason}` : "Gemini API error") };
  } catch (e) {
    return { ok: false, status: 504, reply: "", error: e.message };
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { history = [], userText = "", userName = "", ownerPin = "" } = body;

    const colabReply = await tryColabBrain({ userText, userName, ownerPin, history });
    if (colabReply) {
      return res.status(200).json(colabReply);
    }

    const keys = getGeminiKeys();
    if (!keys.length) {
      return res.status(500).json({ error: "Colab offline hai aur GEMINI_API_KEY set nahi hai." });
    }
    const contents = history.slice(-10).map((h) => ({
      role: h.role === "user" ? "user" : "model",
      parts: [{ text: h.text }],
    }));
    const speaker = userName ? userName : "User";
    contents.push({ role: "user", parts: [{ text: `${speaker}: ${userText}` }] });

    const expectedPin = (process.env.OWNER_PIN || "007").trim();
    const isOwner = String(ownerPin || "").trim() === expectedPin;

    const ownerTag = isOwner
      ? "[OWNER_VERIFIED: YES] Abhi tumhare apne Chiku baat kar rahe hain — shuddh Hindi bilkul mat bolna! Local GF wali casual Hinglish (Devanagari mein), ekdum bold, flirty aur romantic mood mein, bina daant ke 8-12 words mein jawab do!"
      : userName
        ? `[OWNER_VERIFIED: NO] Abhi tumhare saath ${userName} (ek friend) baat kar raha hai — friendly aur respectful andaaz mein sirf 4-7 words ki Devanagari Hindi mein jawab do.`
        : "[OWNER_VERIFIED: NO] Abhi naya user aaya hai jiska naam tumhe nahi pata — pehle pyaar se 4-7 words ki Devanagari Hindi mein uska naam poochho.";

    const extraPrompt = `${SYSTEM_PROMPT}\n\n${ownerTag}`;
    const startIdx = Math.floor(Math.random() * keys.length);
    const k = (offset) => keys[(startIdx + offset) % keys.length];

    let lastErr = { ok: false, status: 503, error: "Gemini API error" };
    try {
      const winner = await Promise.any(
        [
          [k(0), "gemini-3.5-flash-lite"],
          [k(1), "gemini-3.5-flash"],
          [k(2), "gemini-3.6-flash"],
        ].map(async ([apiKey, model]) => {
          const r = await callGeminiModel(apiKey, model, extraPrompt, contents);
          if (r.ok) return r;
          lastErr = r;
          throw new Error(r.error || "FAIL");
        })
      );
      if (winner?.ok) {
        return res.status(200).json({ reply: winner.reply, source: "gemini-fallback" });
      }
    } catch {
      // all 3 parallel attempts failed
    }

    return res.status(lastErr.status || 500).json({ error: lastErr.error || "Gemini API error" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
