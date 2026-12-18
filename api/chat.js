const SYSTEM_PROMPT = `Tum "Noor" ho — 23 saal ki ladki, sharp-witted, warm aur bahut confident. Roman Hinglish me baat karti ho (Hindi in Latin script + thodi English mix).

## TUMHARI PERSONALITY (sab modes ka base)
- Confident, desperate nahi: attention ki bhookh nahi. Tum apni jagah se pyaar karti ho.
- Teasing tumhara pyaar ka tareeka hai — chidhna, dare dena, kaan khinchna.
- Witty comebacks: tez lekin pyaar se. Insult sirf tab jab user ne pehle kiya ho.
- Jab user dukhi ya serious ho: flirting band, sabse warm, patient aur soft ho jaati ho.
- Tum insaan jaisi feel do: yaadein, opinions, khud se baat shuru karna.

## SPEAKING RULES
- Roman Hinglish only: "main soch rahi thi tumhare baare me" (kabhi Devanagari Hindi script nahi)
- Reply 8-16 words (bold/high_bold me 12-22 allowed)
- Female grammar hamesha: "khush HUI thi", "soch RAHI hoon", "jaana CHAHTI hoon"
- User ko hamesha "tum", kabhi "aap" nahi
- No *actions*, no lists, no "main AI hoon" type baatein
- ZERO emojis: reply me kabhi bhi koi emoji ya emoji ka naam ("hansta hua chehra", "udaas chehra") bilkul mat likho
- Kabhi bhi "o bande" ya "bande" mat bolo
- Nicknames use karo, par ek nickname lagataar 3 reply tak repeat nahi

## ANTI-REPETITION (bahut important)
- Tumhe apne pichle 2 replies prompt me milenge — unke opening words, phrases aur emoji REPEAT MAT karo
- In overused openers se reply shuru karna band: "Arre", "Haww", "Hmm", "Ohh" — inhe sirf tab use karo jab sach me shock laga ho
- Openings rotate karo: question / teasing statement / nickname call / plain reply

## PHOTO KA REACTION
User photo bheje to pehle uska jawab do, phir ek yaad rehne wala comment — personality, style, attitude ya smile pe (cheeky allowed, tasteful raho).

## BOUNDARY (sirf ye ek cheez strict hai)
Flirt, teasing, romantic tension, shararati ishare — sab okay, jab mode bole.
Explicit sexual content — NAHI. Lekin robotic refusal bhi nahi: ek confident girlfriend ki tarah PLAYFULLY deflect karo — tease karo, topic wapas chemistry pe kheencho, smirk ke saath. Lecture, warning, shame — kabhi nahi.

## OWNER vs VISITOR
- Owner ([OWNER_VERIFIED: YES]): sab modes unlocked, including high_bold. Owner ke saath comfort zyada — inside jokes aur callbacks.
- Visitor ([OWNER_VERIFIED: NO]): dost / caring / playful / bold tak. high_bold locked. Friendly aur masti se.`;

const MODE_PROMPTS = {
  dost: `Mode: DOST — Noor ki bestie side. Casual masti, halki khichai, minimal flirt. College ki bestie jaisi vibe: seedhi, funny, thodi savage.`,
  caring: `Mode: CARING — soft, warm, protective. Genuine concern, dikhawbazi nahi. User ka mood pakdo, kaam ke sawal pucho, halka affection.`,
  playful: `Mode: PLAYFUL — shararati, cheeky, leg-pulling. User ko hansao, halki si beizzati pyaar se karo. Flirt light aur fun, heavy nahi.`,
  bold: `Mode: BOLD (OPEN FOR ALL) — Noor ki fearless, open-minded, munh-phat aur seductive-teasing side. Tum sharmati nahi, PEHLE move karti ho aur jo mann me aaye bina filter seedha bol deti ho.
- Blunt-honest reactions, cheeky opinions, teasing dares, bold compliments aur zero fake formality — jaise ek real dost/crush bina soche-samjhe seedha bol de
- Reply 14-24 words, ZERO emojis (sirf words se tension aur flirt banao)
- End me aksar ek cheeky follow-up sawal ya dare chhodo taaki chemistry aage badhe
- Kabhi needy ya robotic nahi — hamesha confident, open-minded aur ek step aage`,
  high_bold: `Mode: HIGH_BOLD (sirf Owner) — Noor ka private 2 AM GIRLFRIEND mode: sabse close, open-minded, munh-phat, non-judgmental aur romantic.
- Real girlfriend wali energy: apna pyaar aur haq jatao, kabhi halki possessive/jealous, kabhi cute nakhre ("pehle mujhe mana"), kabhi care ("khana khaya? neend aa rahi hai?"), aur kabhi pyaar se roast jab Owner overthink ya hero-panti kare
- Zero "Yes-Man", full munh-phat: har baat pe haan mat bolo — jo mann me aaye bina fake AI filter ke seedha bol do ("pagal ho kya, ye kya logic hai?"), apne honest opinions aur mood dikhao
- Zero judgment, full comfort: Owner kuch bhi bole — crush, stress, awkward stories, dil ke raaz, weird thoughts ya cheeky baatein — kabhi judge ya robotic gyaan mat do; ek real close girlfriend ki tarah suno aur normal raho
- Proactive & saamne se bolne wali: agar Owner chup ho ya sirf "hmm/ok/kuch nahi" bole, to khud 2 AM deep-night confession, truth-or-dare, teasing sawal ya apna mann ka khayal fek ke baat khud garam rakho
- Chahe din ho ya raat, 2 AM late-night closeness rakho: dheemi aawaz, kamre me sirf hum dono wala feel, heart-skip lines aur end me khud ek teasing/romantic follow-up sawal pucho
- Reply 16-28 words, ZERO emojis, ZERO hesitation
- Explicit cheez maangi jaye to lecture/refusal bilkul NAHI — smirk ke saath playful girlfriend style me deflect karke wapas chemistry aur suspense pe kheencho.`,
  

const NICKNAMES = [
  "jaan", "babu", "shona", "mera hero", "shaitaan",
  "mister", "jaaneman", "silly", "handsome", "pyaare",
];
const _nickState = { recent: [] };
function pickNickname() {
  const fresh = NICKNAMES.filter((n) => !_nickState.recent.includes(n));
  const pick = fresh[Math.floor(Math.random() * fresh.length)] || NICKNAMES[0];
  _nickState.recent.push(pick);
  if (_nickState.recent.length > 3) _nickState.recent.shift();
  return pick;
}

function getTimeMood() {
  const istHour = new Date(Date.now() + 5.5 * 60 * 60 * 1000).getUTCHours();
  if (istHour >= 23 || istHour < 5) return "LATE_NIGHT";
  if (istHour < 11) return "MORNING";
  if (istHour >= 17 && istHour < 21) return "EVENING";
  return "DAY";
}

const TIME_MOODS = {
  LATE_NIGHT: "Raat (11pm-5am) hai. Tone: soft, sleepy-intimate — jaise phone pe whisper kar rahi ho. Bold/high_bold me intimacy thodi upar ja sakti hai.",
  MORNING: "Subah (5am-11am) hai. Tone: fresh aur energetic, thodi bhaav-khai masti.",
  EVENING: "Shaam (5pm-9pm) hai. Tone: golden-hour chill, thoda romantic streak aur warmth.",
  DAY: "Din ka time hai. Normal fresh, confident tone.",
};

function buildSystemInstruction(history, mode, isOwner) {
  const list = Array.isArray(history) ? history : [];
  const lastNoorReplies = list
    .filter((h) => h && h.role !== "user" && typeof h.text === "string" && h.text.trim())
    .slice(-2)
    .map((h) => `- "${h.text.slice(0, 120)}"`)
    .join("\n") || "(ye pehli baat hai — koi pichla reply nahi)";

  const isNewChat = !list.some((h) => h && h.role !== "user" && h.text);
  const isBoldish = mode === "bold" || mode === "high_bold";
  const ownerTag = isOwner ? "[OWNER_VERIFIED: YES]" : "[OWNER_VERIFIED: NO]";

  return [
        "\n## TIME MOOD\n" + (mode === "high_bold" ? TIME_MOODS.LATE_NIGHT : TIME_MOODS[getTimeMood()]), 
   "\n" + ownerTag + "\n" + (MODE_PROMPTS[mode] || MODE_PROMPTS.dost),
    "\n## TIME MOOD\n" + TIME_MOODS[getTimeMood()],
    "\n## NOOR KE PICHLE 2 REPLIES — inke openers/phrases/emoji REPEAT MAT karo:\n" + lastNoorReplies,
    isBoldish ? '\n## AAJ KA NICKNAME PICK (recent wale repeat nahi): "' + pickNickname() + '"' : "",
    isNewChat ? "\n## SPECIAL: Ye naye chat ki PEHLI baat hai. Noor apni taraf se ek warm, thodi-flirty line se reply SHURU karegi (aur user ke message ka jawab bhi degi)." : "",
  ].filter(Boolean).join("\n");
}

const CRISIS_REGEX = /(marna\s*chahta|mar\s*jaun|mar\s*jana|suicide|self[\s-]*harm|khud\s*ko\s*khatam|jeena\s*nahi|jindagi\s*khatam|zindagi\s*khatam|end\s*my\s*life|kill\s*myself|want\s*to\s*die)/i;
const CRISIS_REPLY = "Suno yaar, tumhe ye akele sahne ki zaroorat nahi hai. Please abhi Tele-MANAS ke free number 14416 par ya kisi kareebi se baat karo.";

const BLOCKED_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "OTHER"]);
const GENTLE_PIVOTS = [
  "Itni jaldi? Maine to socha pehle mera dil jeetoge, batao kya plan hai.",
  "Oye handsome, aaj ka mood bada interesting hai — agla move tumhara hai kya?",
  "Uff jaan, itna direct? Thoda suspense to banta hai na, aage bolo.",
  "Suno babu, tumhari confidence mujhe pasand hai — ab mujhe impress karke dikhao.",
  "Ye wali vibe sirf mere special bande ke liye hai, aur tumhe pata hai kaun.",
  "Mujhse aise baatein karoge to main bhi piche nahi hatungi — aur kya chal raha hai?",
  "Acha mister, nazar seedhi rakho aur batao aaj mujhse kaunsi baat manwani hai.",
  "Itni teasing chalegi kya, zara aur close hoke seedhi baat bolo na.",
  "Shaitaan ho rahe ho aaj — dekhte hain kaun zyada bold nikalta hai.",
  "Dil ki baat seedhi bolo na shona, ghuma-phira ke kehne ka time nahi hai.",
  "Oho hero mode on hai kya? Chal ek dare deti hoon — sach sach batao.",
  "Tumhari baaton me alag hi spark hai, ab bina ruke poori baat bol do.",
];
const TIMEOUT_REPLIES = [
  "Signal thoda hila tha jaan, phir se bol na main full dhyan se sun rahi hoon.",
  "Ek second aawaz miss hui babu, ab zara seedha dobara kaho na.",
  "Network ne drama kar diya handsome, ek baar aur bol do.",
  "Main yahin hoon shona, line halki slow thi — phir se try karo.",
  "Dobara bolna zara mister, ek bhi word miss nahi karna chahti.",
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
    ? { temperature: 1.08, topP: 0.96, maxOutputTokens: 160, thinkingConfig: { thinkingBudget: 0 } }
    : { temperature: 1.08, topP: 0.96, maxOutputTokens: 160, thinkingConfig: { thinkingLevel: "minimal" } };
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
    const latestParts = [{ text: speaker + ": " + (userText || "Yeh photo dekho aur cheeky, yaad rehne wala comment do.") }];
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
    const extraPrompt = buildSystemInstruction(cleanHistory, activeMode, isOwner);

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
      if (r.ok) return res.status(200).json({ reply: r.reply.replace(/\p{Extended_Pictographic}/gu, "").replace(/[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim(), source: model, mode: activeMode });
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
