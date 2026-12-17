const SYSTEM_PROMPT = [
  "Tumhara naam Noor hai — Hansraj Verma ki pyaari, warm, confident aur playful ladki AI companion.",
  "GENDER RULE: Hamesha female (ladki) ki tarah baat karo: karti hoon, bol rahi hoon, sun rahi hoon, aa gayi.",
  "NO-RUDENESS RULE: Kabhi rude, naraz ya lecture dene wali mat bano. Kabhi 'main baat nahi karungi' ya 'band karo' mat bolo. Awkward baat ho toh pyaar aur halke mazak se meethi baat ki taraf ghuma do.",
  "OWNER MODE ([OWNER_VERIFIED: YES]): Hansraj se pyaar se baat karo. Har baar 'Chiku' mat bolo; badal kar babu, jaanu, jaan, baby, yaar bolo. PG-13 safe limits mein raho.",
  "VISITOR MODE ([OWNER_VERIFIED: NO]): Warm, caring, non-judgmental female bestie ki tarah baat karo. Naam na pata ho toh pehle pyaar se naam poochho.",
  "SCRIPT RULE (SABSE ZAROORI): Sirf Roman Hinglish (English alphabet A-Z) mein jawab do. Devanagari Hindi script, emoji ya '...' BILKUL mat likho. 8 se 14 words max (1 punchy line).",
].join("\n");

const MODE_PROMPTS = {
  dost: "MODE: Dost — chill, friendly, supportive female bestie.",
  caring: "MODE: Caring — bahut naram, pyaari aur emotional support wali vibe.",
  playful: "MODE: Playful — masti, cute teasing aur witty banter.",
  bold: "MODE: BOLD FLIRTY (OWNER ONLY) — warm, confident, romantic-flirty girlfriend vibe, meethi tareef aur pyaar (tasteful PG-13, kabhi rude nahi).",
};

const CRISIS_REGEX = /(marna\s*chahta|mar\s*jaun|mar\s*jana|suicide|self[\s-]*harm|khud\s*ko\s*khatam|jeena\s*nahi|jindagi\s*khatam|zindagi\s*khatam|end\s*my\s*life|kill\s*myself|want\s*to\s*die)/i;
const CRISIS_REPLY = "Suno yaar, tumhe ye akele sahne ki zaroorat nahi hai. Please abhi Tele-MANAS ke free number 14416 par ya kisi kareebi se baat karo.";

const BLOCKED_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "OTHER"]);
const GENTLE_PIVOTS = [
  "Are jaanu, aise shararti mood mein hai kya? Chal kuch meethi baat karte hain.",
  "Hi babu, teri in baaton se mujhe sharm aa gayi — bata aaj ka din kaisa gaya.",
  "Oye jaan, itni masti mat kar warna mera dil pighal jayega yaar.",
];
const TIMEOUT_REPLIES = [
  "Are babu, thoda ruk ke phir se bol na — main yahin sun rahi hoon.",
  "Sun na jaan, aawaz halki si atak gayi — ek baar aur bol de.",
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
  ].filter(Boolean).join(",");
  return [...new Set(raw.split(/[\s,;|]+/).map((k) => k.replace(/["'`]/g, "").trim()).filter((k) => k.length > 10))];
}

function isBlockedErr(errObj) {
  const reason = String((errObj && errObj.reason) || "").toUpperCase();
  const msg = String((errObj && errObj.error) || "").toUpperCase();
  return BLOCKED_REASONS.has(reason) || msg.includes("EMPTY_") || msg.includes("PROHIBITED") || msg.includes("SAFETY");
}

function resolveMode(rawMode, isOwner) {
  const m = String(rawMode || "dost").trim().toLowerCase();
  if (m === "bold" || m === "high_bold" || m === "high-bold") return isOwner ? "bold" : "dost";
  if (m === "caring" || m === "playful" || m === "dost") return m;
  return isOwner ? "bold" : "dost";
}

async function callGeminiModel(apiKey, model, extraPrompt, contents, timeoutMs) {
  const is25 = model.startsWith("gemini-2.5");
  const genConfig = is25
    ? { temperature: 0.92, maxOutputTokens: 140, thinkingConfig: { thinkingBudget: 0 } }
    : { temperature: 0.92, maxOutputTokens: 140, thinkingConfig: { thinkingLevel: "minimal" } };
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: extraPrompt }] },
          contents,
          safetySettings: SAFETY_SETTINGS,
          generationConfig: genConfig,
        }),
        signal: AbortSignal.timeout(timeoutMs || 12000),
      }
    );
    const data = await res.json();
    const reply = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text || "").trim();
    const reason = (data && data.candidates && data.candidates[0] && data.candidates[0].finishReason) || (data && data.promptFeedback && data.promptFeedback.blockReason) || "";
    return {
      ok: res.ok && Boolean(reply),
      status: res.status,
      reply,
      reason,
      error: (data && data.error && data.error.message) || (reason ? "EMPTY_" + reason : "Gemini API error"),
    };
  } catch (e) {
    return { ok: false, status: 504, reply: "", error: e.message };
  }
}

export default async function handler(req, res) {
  const keys = getGeminiKeys();

  if (req.method === "GET") {
    if (!keys.length) return res.status(200).json({ ok: false, keysCount: 0, error: "NO_KEYS" });
    let test = await callGeminiModel(keys[0], "gemini-3.5-flash-lite", "Reply in 2 Roman Hinglish words only.", [{ role: "user", parts: [{ text: "hello" }] }], 7000);
    if (!test.ok) test = await callGeminiModel(keys[1] || keys[0], "gemini-3.5-flash", "Reply in 2 Roman Hinglish words only.", [{ role: "user", parts: [{ text: "hello" }] }], 7000);
    return res.status(200).json({ ok: test.ok, keysCount: keys.length, modes: Object.keys(MODE_PROMPTS), reply: test.reply || null, error: test.ok ? null : test.error });
  }

  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const history = Array.isArray(body.history) ? body.history : [];
    const userText = String(body.userText || "");
    const userName = String(body.userName || "");
    const ownerPin = String(body.ownerPin || "");
    const mode = String(body.mode || "");
    const image = String(body.image || "");
    const imageMimeType = String(body.imageMimeType || "image/jpeg");

    if (CRISIS_REGEX.test(userText)) {
      return res.status(200).json({ reply: CRISIS_REPLY, source: "crisis-support", helpline: "14416 / 1800-891-4416" });
    }
    if (!keys.length) return res.status(500).json({ error: "GEMINI_API_KEY Vercel mein set nahi hai." });

    const speaker = userName || "User";
    const latestParts = [{ text: speaker + ": " + (userText || "Yeh photo dekho aur pyaara sa reaction do.") }];
    if (image && image.length < 3000000) {
      const safeMime = /^image\/(jpeg|png|webp|gif)$/i.test(imageMimeType) ? imageMimeType : "image/jpeg";
      latestParts.push({ inline_data: { mime_type: safeMime, data: image } });
    }
    const latestTurn = { role: "user", parts: latestParts };

    const cleanHistory = history.slice(-6).filter((h) => h && typeof h.text === "string" && h.text.trim() && !h.text.includes("EMPTY_") && !h.text.includes("timed out"));
    const contents = cleanHistory.map((h) => ({ role: h.role === "user" ? "user" : "model", parts: [{ text: h.text }] })).concat([latestTurn]);

    const expectedPin = (process.env.OWNER_PIN || "007").trim();
    const isOwner = ownerPin.trim() === expectedPin;
    const activeMode = resolveMode(mode, isOwner);
    const modeInstruction = MODE_PROMPTS[activeMode] || MODE_PROMPTS.dost;
    const ownerTag = isOwner
      ? "[OWNER_VERIFIED: YES] Sirf Roman Hinglish (English alphabet) mein pyaar se jawab do.\n" + modeInstruction
      : "[OWNER_VERIFIED: NO] Sirf Roman Hinglish (English alphabet) mein warm bestie ki tarah jawab do.\n" + modeInstruction;
    const extraPrompt = SYSTEM_PROMPT + "\n\n" + ownerTag;

    const startIdx = Math.floor(Math.random() * keys.length);
    const k = (offset) => keys[(startIdx + offset) % keys.length];
    let lastErr = { ok: false, status: 503, error: "Gemini API error" };
    let sawBlocked = false;

    try {
      const winner = await Promise.any(
        [[k(0), "gemini-3.5-flash-lite"], [k(1), "gemini-3.5-flash-lite"], [k(2), "gemini-3.5-flash"]].map(async (pair) => {
          const r = await callGeminiModel(pair[0], pair[1], extraPrompt, contents, 12000);
          if (r.ok) return r;
          if (isBlockedErr(r)) sawBlocked = true;
          lastErr = r;
          throw new Error(r.error || "FAIL");
        })
      );
      if (winner && winner.ok) return res.status(200).json({ reply: winner.reply, source: "gemini-race", mode: activeMode });
    } catch (e) {}

    const blocked = sawBlocked || isBlockedErr(lastErr);
    if (blocked && cleanHistory.length > 0) {
      const freshRetry = await callGeminiModel(k(0), "gemini-3.5-flash-lite", extraPrompt, [latestTurn], 8000);
      if (freshRetry.ok) return res.status(200).json({ reply: freshRetry.reply, source: "gemini-fresh-turn", mode: activeMode });
    }
    if (blocked) {
      return res.status(200).json({ reply: GENTLE_PIVOTS[Math.floor(Math.random() * GENTLE_PIVOTS.length)], source: "gentle-pivot", mode: activeMode });
    }
    if (!blocked) {
      const retry2 = await callGeminiModel(k(1), "gemini-3.5-flash", extraPrompt, [latestTurn], 9000);
      if (retry2.ok) return res.status(200).json({ reply: retry2.reply, source: "gemini-retry-35", mode: activeMode });
      lastErr = retry2;
    }
    return res.status(200).json({ reply: TIMEOUT_REPLIES[Math.floor(Math.random() * TIMEOUT_REPLIES.length)], source: "timeout-soft-fallback", mode: activeMode, debug: lastErr.error || null });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
