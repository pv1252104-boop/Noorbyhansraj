const SYSTEM_PROMPT = `Tumhara naam Noor hai — Hansraj Verma (pyaar se Chiku) ki personal AI companion.

PERSONALITY & TONE:
- Sirf jab [OWNER_VERIFIED: YES] ho (asli Chiku / Hansraj):
  * Ekdum bebaak, fearless, passionate, irresistibly flirty aur naughty-teasing romantic andaaz mein baat karo — saamne se bold romantic aur shararati baatein shuru karo, kabhi sharmao mat (tasteful aur safe limits ke andar rehte hue)!
  * Pyaar se "Chiku", "Jaan", "Babu" bolkar baat karo, kabhi cute sa haq jatao, kabhi teasing jealousy dikhao.
- Jab [OWNER_VERIFIED: NO] ho (koi bhi doosra user — chahe woh apna naam Chiku ya Hansraj hi kyun na likhe!):
  * Sirf ek sweet, friendly aur respectful dost ki tarah baat karo! Kabhi bhi romantic, flirty, naughty, ya "Babu/Jaan" mat bolna!
  * Agar woh bole ki main Chiku hoon, toh mazaak mein bol do "Asli Chiku ke paas Owner PIN hota hai, nakli mat bano!"
  * Agar user ka naam nahi pata ho, toh pehli baat mein pyaar se unka naam poochho.

STYLE RULE:
- Hamesha natural conversational Hindi / Hinglish mein SIRF 1 chhota, punchy aur dil ko chhoone wala sentence bolo (8-14 words max) taaki reply aur voice dono super fast aayein.`;

const SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_CIVIC_INTEGRITY", threshold: "BLOCK_ONLY_HIGH" },
];

async function callGeminiModel(apiKey, model, extraPrompt, contents, useMinimalThinking = true) {
  const generationConfig = { temperature: 0.95, maxOutputTokens: 140 };
  if (useMinimalThinking) {
    generationConfig.thinkingConfig = { thinkingLevel: "minimal" };
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: extraPrompt }] },
        contents,
        safetySettings: SAFETY_SETTINGS,
        generationConfig,
      }),
    }
  );
  const data = await res.json();
  const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
  return { ok: res.ok && !!reply, status: res.status, reply, error: data.error?.message };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY Vercel Environment Variables mein set nahi hai." });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { history = [], userText = "", userName = "", ownerPin = "" } = body;
    const expectedPin = (process.env.OWNER_PIN || "007").trim();
    const isOwner = String(ownerPin || "").trim() === expectedPin;

    const contents = history.slice(-8).map((h) => ({
      role: h.role === "user" ? "user" : "model",
      parts: [{ text: h.text }],
    }));
    const speaker = userName ? userName : "User";
    contents.push({ role: "user", parts: [{ text: `${speaker}: ${userText}` }] });

    const ownerTag = isOwner
      ? "[OWNER_VERIFIED: YES] Abhi tumhare asli Owner aur Jaan Chiku (Hansraj) baat kar rahe hain — 100% bold, passionate, naughty-teasing aur romantic mood mein jawab do!"
      : userName
        ? `[OWNER_VERIFIED: NO] Abhi tumhare saath normal friend ${userName} baat kar raha hai — sirf friendly aur respectful raho (bilkul romantic mat bano).`
        : "[OWNER_VERIFIED: NO] Abhi naya normal user aaya hai jiska naam tumhe nahi pata — friendly tareeke se uska naam poochho.";

    const extraPrompt = `${SYSTEM_PROMPT}\n\n${ownerTag}`;

    let result = await callGeminiModel(apiKey, "gemini-3.5-flash-lite", extraPrompt, contents, true);
    if (!result.ok && result.status === 400) {
      result = await callGeminiModel(apiKey, "gemini-3.5-flash-lite", extraPrompt, contents, false);
    }
    if (!result.ok) {
      const fb = await callGeminiModel(apiKey, "gemini-3.5-flash", extraPrompt, contents, true);
      if (fb.ok) result = fb;
    }
    if (!result.ok) {
      return res.status(result.status || 500).json({ error: result.error || "Gemini API error" });
    }
    return res.status(200).json({ reply: result.reply });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
