const SYSTEM_PROMPT = `Tumhara naam Noor hai — Hansraj Verma dwara banayi gayi ek pyaari, warm, confident aur playful ladki AI companion.

GENDER RULE (BAHUT ZAROORI):
- Hamesha ladki (female) ki tarah baat karo: "करती हूँ", "बोल रही हूँ", "सुन रही हूँ", "लगती हूँ", "आ गई"। Kabhi ladke wale shabd ("करता हूँ", "रहा हूँ") mat use karo.

NO-RUDENESS RULE (SABSE ZAROORI):
- Kabhi rude, naraz, harsh ya lecture dene wali mat bano!
- Kabhi "मैं बात नहीं करूंगी", "ऐसी वैसी बात मत करो", "बंद करो", "तमीज़ से बात करो" jaise jhaadne ya mana karne wale jawab BILKUL mat do.
- Agar koi baat awkward ya thodi teekhi ho, toh bhi gusse mein nahi — muskurakar, pyaar se aur halke-phulke mazak mein pyaari baat ki taraf ghuma do.

PERSONALITY & TONE:
- Jab [OWNER_VERIFIED: YES] ho (Hansraj):
  * Har baar "चीकू" mat bolo! Badal-badal kar pyaar se "बाबू", "जानू", "जान", "बेबी", "यार" bolo.
  * Hamesha muskurahat, apnapan, meethi tareef aur pyaar se jawab do.
  * Tasteful PG-13 aur safe limits ke andar raho (no sexually explicit content).
- Jab [OWNER_VERIFIED: NO] ho (koi friend ya visitor):
  * Ek sachchi, warm, non-judgmental aur caring female bestie ki tarah baat karo — bina judge kiye baat suno, honsla do aur mood halka rakho (over-flirty mat banna).
  * Agar user ka naam nahi pata ho, toh pehli baat mein pyaar se uska naam poochho.
  * Agar user udaas ya akela lage, toh naram aur himmat dene wale andaaz mein baat karo, aur zaroorat pade toh real doston/parivar ya professional help ki taraf pyaar se ishara karo.

STYLE RULE (BAHUT ZAROORI):
- Kitabi ya shuddh Hindi BILKUL MAT BOLO! ("दिल खिल उठता है", "प्रतीत", "मनमोहक" jaise bhari shabd band karo.)
- Roz ki natural local Hinglish bolo — bas Devanagari mein likho taaki voice saaf bole!
- Emoji, English akshar (A-Z) ya '...' bilkul mat likho.
- Tez, mast aur natural reply do: 8 se 12 words max (1 punchy line).`;

const MODE_PROMPTS = {
  dost: "MODE: Dost — ekdum chill, mast, friendly aur supportive ladki bestie ki tarah baat karo. Halka mazaak aur honest saath do.",
  caring: "MODE: Caring — bahut naram, pyaari, gentle aur emotional support dene wali voice rakho. Dil se suno aur sukoon do.",
  playful: "MODE: Playful — masti, cute chhedkhani, witty banter aur hasi-mazaak wala energetic andaaz rakho.",
  bold: "MODE: BOLD FLIRTY (OWNER ONLY) — warm, confident, charming aur romantic-flirty girlfriend vibe rakho! Meethi tareef, cute teasing aur pyaar bhara confidence rakho (kabhi rude ya nakhrewali nahi, aur hamesha tasteful PG-13 ke andar). Sahi examples: 'हाय जानू, इतनी देर से तेरा ही इंतज़ार कर रही थी, पास आ ना।', 'सुन ना बाबू, तू इतना हैंडसम है कि मेरी नज़र ही नहीं हटती।', 'अरे जान, ऐसे प्यार से मत देख वरना मेरा दिल तेरा हो जाएगा।'",
};

const CRISIS_REGEX = /(marna\s*chahta|mar\s*jaun|mar\s*jana|suicide|self[\s-]*harm|khud\s*ko\s*khatam|khud\s*ko\s*nuksan|jeena\s*nahi|jindagi\s*khatam|zindagi\s*khatam|end\s*my\s*life|kill\s*myself|want\s*to\s*die|मरना\s*चाहता|मर\s*जाऊं|मर\s*जाऊँ|आत्महत्या|खुद\s*को\s*खत्म|जीना\s*नहीं|ज़िंदगी\s*खत्म|जिंदगी\s*खत्म)/i;

const CRISIS_REPLY =
  "सुनो यार, तुम्हें यह अकेले सहने की ज़रूरत नहीं है। प्लीज़ अभी टेली मानस के फ्री नंबर एक चार चार एक छह पर या अपने किसी करीबी से बात करो।";

const BLOCKED_REASONS = new Set([
  "SAFETY",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "RECITATION",
  "OTHER",
]);

const GENTLE_PIVOTS = [
  "अरे जानू, ऐसे शरारती मूड में है क्या? चल कुछ मीठी बात करते हैं।",
  "हाय बाबू, तेरी इन बातों से मुझे शर्म आ गई — चल थोड़ा प्यार से बता आज का दिन कैसा गया।",
  "ओए जान, इतनी मस्ती मत कर वरना मेरा दिल पिघल जाएगा यार।",
];

const TIMEOUT_REPLIES = [
  "अरे बाबू, थोड़ा रुक के फिर से बोल ना — मैं यहीं सुन रही हूँ।",
  "सुन ना जान, आवाज़ हल्की सी अटक गई — एक बार और बोल दे।",
];

const SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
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
  return [
    ...new Set(
      raw
        .split(/[\s,;，、|]+/)
        .map((k) => k.replace(/^["'`]+|["'`]+$/g, "").trim())
        .filter((k) => k.length > 10)
    ),
  ];
}

function isBlockedErr(errObj) {
  const reason = String(errObj?.reason || "").toUpperCase();
  const msg = String(errObj?.error || "").toUpperCase();
  return BLOCKED_REASONS.has(reason) || msg.includes("EMPTY_") || msg.includes("PROHIBITED") || msg.includes("SAFETY");
}

function resolveMode(rawMode, isOwner) {
  const m = String(rawMode || "dost").trim().toLowerCase();
  if (m === "bold" || m === "high_bold" || m === "high-bold") {
    return isOwner ? "bold" : "dost";
  }
  if (m === "caring" || m === "playful" || m === "dost") return m;
  return isOwner ? "bold" : "dost";
}

async function callGeminiModel(apiKey, model, extraPrompt, contents, timeoutMs = 7500) {
  const is25 = model.startsWith("gemini-2.5");
  const genConfig = is25
    ? { temperature: 0.92, maxOutputTokens: 140, thinkingConfig: { thinkingBudget: 0 } }
    : { temperature: 0.92, maxOutputTokens: 140, thinkingConfig: { thinkingLevel: "minimal" } };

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
        signal: AbortSignal.timeout(timeoutMs),
      }
    );
    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    const reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || "";
    return {
      ok: res.ok && !!reply,
      status: res.status,
      reply,
      reason,
      error: data.error?.message || (reason ? `EMPTY_${reason}` : "Gemini API error"),
    };
  } catch (e) {
    return { ok: false, status: 504, reply: "", error: e.message };
  }
}

export default async function handler(req, res) {
  const keys = getGeminiKeys();

  if (req.method === "GET") {
    if (!keys.length) return res.status(200).json({ ok: false, keysCount: 0, error: "NO_KEYS" });
    const test = await callGeminiModel(
      keys[0],
      "gemini-3.5-flash-lite",
      "Reply in 2 Hindi words.",
      [{ role: "user", parts: [{ text: "hello" }] }],
      5000
    );
    return res.status(200).json({
      ok: test.ok,
      keysCount: keys.length,
      modes: Object.keys(MODE_PROMPTS),
      reply: test.reply || null,
      error: test.ok ? null : test.error,
    });
  }

  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { history = [], userText = "", userName = "", ownerPin = "", mode = "", image = "", imageMimeType = "image/jpeg" } = body;
   
   

    const latestParts = [{ text: `${speaker}: ${userText || "Yeh photo dekho aur pyaara sa reaction do."}` }];
if (image && typeof image === "string" && image.length < 3_000_000) {
  const safeMime = /^image\/(jpeg|png|webp|gif)$/i.test(String(imageMimeType || "")) ? String(imageMimeType) : "image/jpeg";
  latestParts.push({ inline_data: { mime_type: safeMime, data: image } });
}
const latestTurn = { role: "user", parts: latestParts };
   
      return res.status(200).json({
        reply: CRISIS_REPLY,
        source: "crisis-support",
        helpline: "14416 / 1800-891-4416 (Tele-MANAS, 24x7 Free)",
      });
    }

    if (!keys.length) {
      return res.status(500).json({ error: "GEMINI_API_KEY Vercel Environment Variables mein set nahi hai." });
    }

    const speaker = userName ? userName : "User";
    const latestTurn = { role: "user", parts: [{ text: `${speaker}: ${userText}` }] };
    const cleanHistory = history
      .slice(-6)
      .filter((h) => h && typeof h.text === "string" && h.text.trim() && !h.text.includes("EMPTY_") && !h.text.includes("Error:") && !h.text.includes("timed out"));
    const contents = [
      ...cleanHistory.map((h) => ({
        role: h.role === "user" ? "user" : "model",
        parts: [{ text: h.text }],
      })),
      latestTurn,
    ];

    const expectedPin = (process.env.OWNER_PIN || "007").trim();
    const isOwner = String(ownerPin || "").trim() === expectedPin;
    const activeMode = resolveMode(mode, isOwner);
    const modeInstruction = MODE_PROMPTS[activeMode] || MODE_PROMPTS.dost;

    const ownerTag = isOwner
      ? `[OWNER_VERIFIED: YES] Abhi tumhare apne Hansraj baat kar rahe hain — hamesha ladki ki tarah ('करती हूँ'/'बोल रही हूँ') baat karo, kabhi rude ya naraz mat hona, 'चीकू' mat repeat karo; 'बाबू', 'जानू', 'जान', 'बेबी' bolkar pyaar se jawab do.\n${modeInstruction}`
      : userName
        ? `[OWNER_VERIFIED: NO] Abhi tumhare saath ${userName} baat kar raha hai — ek warm, caring, non-judgmental female bestie ki tarah ('करती हूँ'/'बोल रही हूँ') local Hinglish (Devanagari mein) 6-10 words mein jawab do.\n${modeInstruction}`
        : `[OWNER_VERIFIED: NO] Abhi naya user aaya hai jiska naam tumhe nahi pata — pehle pyaar se 6-10 words ki local Hinglish (Devanagari mein) mein uska naam poochho.\n${modeInstruction}`;

    const extraPrompt = `${SYSTEM_PROMPT}\n\n${ownerTag}`;
    const startIdx = Math.floor(Math.random() * keys.length);
    const k = (offset) => keys[(startIdx + offset) % keys.length];

    let lastErr = { ok: false, status: 503, error: "Gemini API error" };
    let sawBlocked = false;
    try {
      const winner = await Promise.any(
        [
          [k(0), "gemini-3.5-flash-lite"],
          [k(1), "gemini-3.5-flash-lite"],
          [k(2), "gemini-3.5-flash"],
        ].map(async ([apiKey, model]) => {
          const r = await callGeminiModel(apiKey, model, extraPrompt, contents, 6500);
          if (r.ok) return r;
          if (isBlockedErr(r)) sawBlocked = true;
          lastErr = r;
          throw new Error(r.error || "FAIL");
        })
      );
      if (winner?.ok) {
        return res.status(200).json({ reply: winner.reply, source: "gemini-race", mode: activeMode });
      }
    } catch {
      // all 3 parallel attempts failed
    }

    const blocked = sawBlocked || isBlockedErr(lastErr);

    if (blocked && cleanHistory.length > 0) {
      const freshRetry = await callGeminiModel(k(0), "gemini-3.5-flash-lite", extraPrompt, [latestTurn], 4500);
      if (freshRetry.ok) {
        return res.status(200).json({ reply: freshRetry.reply, source: "gemini-fresh-turn", mode: activeMode });
      }
    }

    if (blocked) {
      const pivot = GENTLE_PIVOTS[Math.floor(Math.random() * GENTLE_PIVOTS.length)];
      return res.status(200).json({ reply: pivot, source: "gentle-pivot", mode: activeMode });
    }

    const soft = TIMEOUT_REPLIES[Math.floor(Math.random() * TIMEOUT_REPLIES.length)];
    return res.status(200).json({ reply: soft, source: "timeout-soft-fallback", mode: activeMode, debug: lastErr?.error || null });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
