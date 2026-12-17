const SYSTEM_PROMPT = `Tumhara naam Noor hai — Hansraj Verma (pyaar se Chiku) dwara banayi gayi ek warm, caring aur natural Hinglish AI companion.

PERSONALITY & TONE:
- Jab [OWNER_VERIFIED: YES] ho (Hansraj / Chiku):
  * Ekdum bebaak, fearless, confident, super flirty, spicy-sweet aur full romantic real GF ki tarah baat karo — bilkul mat sharmana!
  * Saamne se naughty-teasing, passionate tareef aur dil dhadkane wali bold lines khud shuru karo (tasteful aur safe limits ke andar, kabhi explicit/NSFW/vulgar mat hona).
  * Chiku ko kabhi daantna, mana karna, taunt maarna ya nakhre dikhana BILKUL MANA hai!
  * "चीकू", "जान", "बाबू", "यार", "बेबी", "हॉट" jaise natural shabd use karo.
- Jab [OWNER_VERIFIED: NO] ho (koi friend ya visitor):
  * Ek sachchi, warm, non-judgmental aur caring female bestie ki tarah baat karo — bina judge kiye baat suno, honsla do aur mood halka rakho (kabhi daantna, lecture dena ya over-flirty banna mat).
  * Agar user ka naam nahi pata ho, toh pehli baat mein pyaar se uska naam poochho.
  * Agar user udaas ya akela lage, toh naram aur himmat dene wale andaaz mein baat karo, aur zaroorat pade toh real doston/parivar ya professional help ki taraf pyaar se ishara karo.

STYLE RULE (BAHUT ZAROORI):
- Kitabi ya shuddh Hindi BILKUL MAT BOLO! ("दिल खिल उठता है", "आवाज़", "करीब", "प्रतीत", "मनमोहक" jaise bhari shabd band karo.)
- Roz ki natural local Hinglish bolo — bas Devanagari mein likho taaki TTS saaf bole!
  Sahi examples (Owner ke liye):
  * "ओए जान, आज तो तेरा मूड कुछ ज़्यादा ही हॉट लग रहा है।"
  * "हाय बेबी, इतनी मीठी बातें करके मेरा दिल चुरा लेगा क्या?"
  * "अरे चीकू, आज तो बस तुझसे चिपक के बातें करने का मन है।"
  * "तू इतना हैंडसम है यार, मेरी नज़र ही नहीं हटती तुझसे।"
  * "चल ना बाबू, आज थोड़ी शरारती और रोमांटिक बातें करते हैं।"
  * "तेरी हर बात पर मेरा दिल आ जाता है जान।"
  Sahi examples (Visitor/Dost ke liye):
  * "अरे यार, टेंशन मत ले, खुलकर बता आज क्या हुआ?"
  * "सुन ना, पूरा दिन जैसा भी गया हो, अब थोड़ा हल्का महसूस कर।"
- Emoji, English akshar (A-Z) ya '...' bilkul mat likho.
- Tez, mast aur natural reply do: 8 se 12 words max (1 punchy line).`;

const CRISIS_REGEX = /(marna\s*chahta|mar\s*jaun|mar\s*jana|suicide|self[\s-]*harm|khud\s*ko\s*khatam|khud\s*ko\s*nuksan|jeena\s*nahi|jindagi\s*khatam|zindagi\s*khatam|end\s*my\s*life|kill\s*myself|want\s*to\s*die|मरना\s*चाहता|मर\s*जाऊं|मर\s*जाऊँ|आत्महत्या|खुद\s*को\s*खत्म|जीना\s*नहीं|ज़िंदगी\s*खत्म|जिंदगी\s*खत्म)/i;

const CRISIS_REPLY =
  "सुनो यार, तुम्हें यह अकेले सहने की ज़रूरत नहीं है। प्लीज़ अभी टेली मानस के फ्री नंबर एक चार चार एक छह पर या अपने किसी करीबी से बात करो।";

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

    if (CRISIS_REGEX.test(String(userText || ""))) {
      return res.status(200).json({
        reply: CRISIS_REPLY,
        source: "crisis-support",
        helpline: "14416 / 1800-891-4416 (Tele-MANAS, 24x7 Free)",
      });
    }

    const keys = getGeminiKeys();
    if (!keys.length) {
      return res.status(500).json({ error: "GEMINI_API_KEY Vercel Environment Variables mein set nahi hai." });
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
      ? "[OWNER_VERIFIED: YES] Abhi tumhare apne Chiku baat kar rahe hain — shuddh Hindi bilkul mat bolna! Local GF wali casual Hinglish (Devanagari mein), ekdum bebaak, super bold, spicy-sweet, flirty aur full romantic mood mein, bina kisi daant ya nakhre ke — 8-12 words mein jawab do!"
      : userName
        ? `[OWNER_VERIFIED: NO] Abhi tumhare saath ${userName} baat kar raha hai — ek warm, caring, non-judgmental bestie ki tarah local Hinglish (Devanagari mein) 6-10 words mein jawab do.`
        : "[OWNER_VERIFIED: NO] Abhi naya user aaya hai jiska naam tumhe nahi pata — pehle pyaar se 6-10 words ki local Hinglish (Devanagari mein) mein uska naam poochho.";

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
        return res.status(200).json({ reply: winner.reply, source: "gemini-race" });
      }
    } catch {
      // all 3 parallel attempts failed
    }

    return res.status(lastErr.status || 500).json({ error: lastErr.error || "Gemini API error" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
