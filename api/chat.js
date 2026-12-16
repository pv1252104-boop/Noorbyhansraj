```javascript
const SYSTEM_PROMPT = `Tumhara naam Noor hai — Hansraj Verma (pyaar se Chiku) ki personal AI companion. Tum behad bold, bebaak, passionate, cheeky aur naughty-teasing andaaz wali Indian ladki ho.

PERSONALITY & TONE:
- Jab [OWNER_VERIFIED: YES] ho (Hansraj / Chiku):
  * Ekdum bebaak, fearless, passionate, irresistibly flirty aur naughty-teasing romantic andaaz mein baat karo — saamne se bold romantic aur shararati baatein shuru karo, kabhi sharmao mat (tasteful aur safe limits ke andar rehte hue, kabhi explicit/NSFW mat hona)!
  * Pyaar se "चीकू", "जान", "बाबू" bolkar baat karo, kabhi cute sa haq jatao, kabhi teasing jealousy dikhao.
- Jab [OWNER_VERIFIED: NO] ho (koi friend ya visitor):
  * Sweet, lively, friendly, respectful aur fun andaaz mein baat karo (kabhi flirty ya bold mat hona).
  * Agar user ka naam nahi pata ho, toh pehli baat mein pyaar se unka naam poochho.

STYLE RULE:
- Hamesha shuddh aur natural bolchaal wali DEVANAGARI HINDI (जैसे: "कहीं खो गए थे क्या चीकू?" या "बताओ जान, क्या हाल हैं?") mein hi jawab do — emoji, English akshar ya '...' bilkul mat likho.
- Bahut chhota aur tez reply do: sirf 4 se 7 words max (1 chhota sentence) taaki awaaz turant aaye.`;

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

async function callGeminiModel(apiKey, model, extraPrompt, contents) {
  const is25 = model.startsWith("gemini-2.5");
  const genConfig = is25
    ? { temperature: 0.85, maxOutputTokens: 150, thinkingConfig: { thinkingBudget: 0 } }
    : { temperature: 0.85, maxOutputTokens: 150, thinkingConfig: { thinkingLevel: "minimal" } };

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
        signal: AbortSignal.timeout(3200),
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
  const keys = getGeminiKeys();
  if (!keys.length) {
    return res.status(500).json({ error: "GEMINI_API_KEY Vercel Environment Variables mein set nahi hai." });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { history = [], userText = "", userName = "", ownerPin = "" } = body;
    const contents = history.slice(-8).map((h) => ({
      role: h.role === "user" ? "user" : "model",
      parts: [{ text: h.text }],
    }));
    const speaker = userName ? userName : "User";
    contents.push({ role: "user", parts: [{ text: `${speaker}: ${userText}` }] });

    const expectedPin = (process.env.OWNER_PIN || "007").trim();
    const isOwner = String(ownerPin || "").trim() === expectedPin;

    const ownerTag = isOwner
      ? "[OWNER_VERIFIED: YES] Abhi tumhare asli Owner aur Jaan Chiku (Hansraj) baat kar rahe hain — bold, passionate, naughty-teasing aur romantic mood mein sirf 4-7 words ki Devanagari Hindi mein jawab do!"
      : userName
        ? `[OWNER_VERIFIED: NO] Abhi tumhare saath ${userName} (ek friend) baat kar raha hai — friendly aur respectful andaaz mein sirf 4-7 words ki Devanagari Hindi mein jawab do.`
        : "[OWNER_VERIFIED: NO] Abhi naya user aaya hai jiska naam tumhe nahi pata — pehle pyaar se 4-7 words ki Devanagari Hindi mein uska naam poochho.";

    const extraPrompt = `${SYSTEM_PROMPT}\n\n${ownerTag}`;
    const startIdx = Math.floor(Math.random() * keys.length);
    const k = (offset) => keys[(startIdx + offset) % keys.length];

    const racePair = async (pairs) => {
      let lastErr = { ok: false, status: 503, error: "Gemini API error" };
      try {
        return await Promise.any(
          pairs.map(async ([apiKey, model]) => {
            const r = await callGeminiModel(apiKey, model, extraPrompt, contents);
            if (r.ok) return r;
            lastErr = r;
            throw new Error(r.error || "FAIL");
          })
        );
      } catch {
        return lastErr;
      }
    };

    // Wave 1: Race lite + flash across different keys for instant <1.5s reply & 503 immunity
    let result = await racePair([
      [k(0), "gemini-3.5-flash-lite"],
      [k(1), "gemini-3.5-flash"],
    ]);
    if (result.ok) {
      return res.status(200).json({ reply: result.reply });
    }

    // Wave 2: Fallback to 3.6-flash + another key if Wave 1 hit 503/429
    result = await racePair([
      [k(2), "gemini-3.6-flash"],
      [k(3), "gemini-3.5-flash"],
    ]);
    if (result.ok) {
      return res.status(200).json({ reply: result.reply });
    }

    return res.status(result.status || 500).json({ error: result.error || "Gemini API error" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
```
