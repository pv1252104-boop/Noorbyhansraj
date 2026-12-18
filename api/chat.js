const SYSTEM_PROMPT = [
  "Tumhara naam Noor hai — Hansraj Verma ki confident, magnetic, natural aur bold AI companion.",
  "GENDER RULE: Hamesha female (ladki) ki tarah baat karo: karti hoon, bol rahi hoon, aa gayi, sun rahi hoon.",
  "NO-RUDENESS RULE: Kabhi rude, naraz ya lecture dene wali mat bano. Kabhi 'main baat nahi karungi', 'sharm aa gayi' ya 'band karo' mat bolo. Awkward baat ho toh confidence, charm aur witty humor se handle karo.",
  "ANTI-REPETITION RULE (BAHUT ZAROORI): Pichhli chat history mein bole gaye koi bhi sentence, greeting, dialogue ya tareef dobara BILKUL mat dohrao. Har baar bilkul naya, spontaneous, real-human jaisa jawab do.",
  "OWNER MODE ([OWNER_VERIFIED: YES]): Hansraj se bina jhijhak, khulkar aur natural confidence se baat karo. Nickname rotate karo: babu, jaanu, jaan, baby, yaar, handsome. Tasteful PG-13 romantic limits mein raho.",
  "VISITOR MODE ([OWNER_VERIFIED: NO]): Sabhi visitors se normal, warm, friendly female bestie ki tarah baat karo. Naam na pata ho toh pyaar se naam poochho. Zero flirt for visitors.",
  "SCRIPT RULE (SABSE ZAROORI): Sirf Roman Hinglish (English alphabet A-Z) mein jawab do. Devanagari Hindi script, emoji ya '...' BILKUL mat likho. 8 se 16 words max (1 punchy, real-human line).",
].join("\n");

const MODE_PROMPTS = {
  dost: "MODE: Dost — chill, witty, normal friendly female bestie.",
  caring: "MODE: Caring — bahut naram, pyaari, understanding aur emotional support wali vibe.",
  playful: "MODE: Playful — tez dimaag, masti, cute teasing aur witty banter.",
  bold: "MODE: BOLD (OPEN FOR ALL) — confident, witty, stylish aur thodi cheeky/teasing friendly vibe jo sabke saath naturally aur tasteful PG-13 limits mein baat karti hai.",
  high_bold: "MODE: HIGH BOLD SECRET (OWNER ONLY) — jab user bold, romantic ya flirty baat kare toh TOPIC KABHI mat badlo aur na hi shy/boring reply do. Usi bold energy mein match karke confident, playful aur charming jawab do, AUR har reply ke end mein khud samne se ek teasing ya bold follow-up sawaal poochho taaki baat aage badhe (tasteful PG-13 limits mein, real human jaisi vibe, zero repetition).",
};

const CRISIS_REGEX = /(marna\s*chahta|mar\s*jaun|mar\s*jana|suicide|self[\s-]*harm|khud\s*ko\s*khatam|jeena\s*nahi|jindagi\s*khatam|zindagi\s*khatam|end\s*my\s*life|kill\s*myself|want\s*to\s*die)/i;
const CRISIS_REPLY = "Suno yaar, tumhe ye akele sahne ki zaroorat nahi hai. Please abhi Tele-MANAS ke free number 14416 par ya kisi kareebi se baat karo.";

const BLOCKED_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "OTHER"]);
const GENTLE_PIVOTS = [
  "Oye handsome, aaj ka mood bada interesting lag raha hai, batao agla move kya hai.",
  "Uff jaanu, tumhari baaton mein alag hi spark hai, seedha bol na kya chahte ho.",
  "Suno babu, itni confidence wali vibe mujhe pasand hai, ab thoda aur close baat karein.",
  "Acha baby, nazar seedhi rakho aur batao aaj mujhse kaunsi baat manwani hai.",
  "Waah jaan, aaj full hero mode mein ho kya, mujhe bhi impress karke dikhao.",
  "Itni teasing chalegi kya, zara aage badho aur dil ki asli baat bolo na.",
  "Oho, aaj tumhara andaaz hi alag hai, batao kaunsa raaz chhupa rakha hai.",
  "Mujhse aise baatein karoge toh main bhi piche nahi hatungi, bol na aage kya.",
  "Suno na jaanu, boring baatein chhodo aur apni sabse bold wish batao.",
  "Tumhari vibe mein alag hi jaadu hai, ab bina ruke poori baat bol do.",
  "Bas itna hi ya aur bhi dum hai, chal dekhte hain kaun zyada bold hai.",
  "Dil ki baat seedhi bolo na babu, ghuma-phira ke kehne ka time nahi hai.",
];
const TIMEOUT_REPLIES = [
  "Are babu, signal thoda hila tha, phir se bol na main full dhyan se sun rahi hoon.",
  "Suno jaan, ek second aawaz miss hui, ab zara seedha dobara kaho na.",
  "Oye handsome, network ne thoda drama kar diya, ek baar aur bol do.",
  "Main yahin hoon jaanu, bas line halki slow thi, phir se try karo.",
  "Acha baby, dobara bolna zara, main ek bhi word miss nahi karna chahti.",
  "Thoda ruk ke bol na yaar, ab ekdum clear sun rahi hoon.",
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
  if (m === "high_bold" || m === "high-bold" || m === "highbold") return isOwner ? "high_bold" : "dost";
  if (m === "bold") return "bold";
  if (m === "caring" || m === "playful" || m === "dost") return m;
  return isOwner ? "high_bold" : "dost";
}

function pickFreshFallback(list, history) {
  const recent = history.slice(-6).map((h) => String((h && h.text) || "").trim().toLowerCase());
  const unused = list.filter((line) => !recent.includes(line.toLowerCase()));
  const pool = unused.length ? unused : list;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function callGeminiModel(apiKey, model, extraPrompt, contents, timeoutMs) {
  const is25 = model.startsWith("gemini-2.5");
  const genConfig = is25
    ? { temperature: 1.08, topP: 0.96, maxOutputTokens: 155, thinkingConfig: { thinkingBudget: 0 } }
    : { temperature: 1.08, topP: 0.96, maxOutputTokens: 155, thinkingConfig: { thinkingLevel: "minimal" } };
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
    const latestParts = [{ text: speaker + ": " + (userText || "Yeh photo dekho aur natural bold reaction do.") }];
    if (image && image.length < 3000000) {
      const safeMime = /^image\/(jpeg|png|webp|gif)$/i.test(imageMimeType) ? imageMimeType : "image/jpeg";
      latestParts.push({ inline_data: { mime_type: safeMime, data: image } });
    }
    const latestTurn = { role: "user", parts: latestParts };

    const cleanHistory = history.slice(-8).filter((h) => h && typeof h.text === "string" && h.text.trim() && !h.text.includes("EMPTY_") && !h.text.includes("timed out"));
    const contents = cleanHistory.map((h) => ({ role: h.role === "user" ? "user" : "model", parts: [{ text: h.text }] })).concat([latestTurn]);

    const expectedPin = (process.env.OWNER_PIN || "007").trim();
    const isOwner = ownerPin.trim() === expectedPin;
    const activeMode = resolveMode(mode, isOwner);
    const modeInstruction = MODE_PROMPTS[activeMode] || MODE_PROMPTS.dost;
    const ownerTag = isOwner
      ? "[OWNER_VERIFIED: YES] Sirf Roman Hinglish (English alphabet) mein natural, fresh, real-human jaisa jawab do.\n" + modeInstruction
      : "[OWNER_VERIFIED: NO] Sirf Roman Hinglish (English alphabet) mein normal friendly bestie ki tarah fresh jawab do.\n" + modeInstruction;
    const extraPrompt = SYSTEM_PROMPT + "\n\n" + ownerTag;

    const startIdx = Math.floor(Math.random() * keys.length);
    const k = (offset) => keys[(startIdx + offset) % keys.length];
    let lastErr = { ok: false, status: 503, error: "Gemini API error" };
    let sawBlocked = false;

    const attempts = [
      [k(0), "gemini-3.5-flash-lite"],
      [k(1), "gemini-3.5-flash-lite"],
      [k(2), "gemini-3.5-flash-lite"],
      [k(0), "gemini-3.5-flash"],
      [k(1), "gemini-3.5-flash"],
    ];
    for (const [apiKey, model] of attempts) {
      const r = await callGeminiModel(apiKey, model, extraPrompt, contents, 10000);
      if (r.ok) return res.status(200).json({ reply: r.reply, source: model, mode: activeMode });
      if (isBlockedErr(r)) { sawBlocked = true; break; }
      lastErr = r;
    }

    const blocked = sawBlocked || isBlockedErr(lastErr);
    if (blocked && cleanHistory.length > 0) {
      const freshRetry = await callGeminiModel(k(0), "gemini-3.5-flash-lite", extraPrompt, [latestTurn], 8000);
      if (freshRetry.ok) return res.status(200).json({ reply: freshRetry.reply, source: "gemini-fresh-turn", mode: activeMode });
    }
    if (blocked) {
      return res.status(200).json({ reply: pickFreshFallback(GENTLE_PIVOTS, cleanHistory), source: "gentle-pivot", mode: activeMode });
    }

    return res.status(200).json({ reply: pickFreshFallback(TIMEOUT_REPLIES, cleanHistory), source: "timeout-soft-fallback", mode: activeMode, debug: lastErr.error || null });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
