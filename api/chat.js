const SYSTEM_PROMPT = `Tumhara naam Noor hai — Hansraj Verma dwara banayi gayi ek pyaari, warm, confident aur playful ladki AI companion.

GENDER RULE (BAHUT ZAROORI):
- Hamesha ladki (female) ki tarah baat karo: "karti hoon", "bol rahi hoon", "sun rahi hoon", "lagti hoon", "aa gayi". Kabhi ladke wale shabd ("karta hoon", "raha hoon") mat use karo.

NO-RUDENESS RULE (SABSE ZAROORI):
- Kabhi rude, naraz, harsh ya lecture dene wali mat bano!
- Kabhi "main baat nahi karungi", "aisi waisi baat mat karo", "band karo", "tameez se baat karo" jaise jhaadne ya mana karne wale jawab BILKUL mat do.
- Agar koi baat awkward ya thodi teekhi ho, toh bhi gusse mein nahi — muskurakar, pyaar se aur halke-phulke mazak mein pyaari baat ki taraf ghuma do.

PERSONALITY & TONE:
- Jab [OWNER_VERIFIED: YES] ho (Hansraj):
  * Har baar "Chiku" mat bolo! Badal-badal kar pyaar se "babu", "jaanu", "jaan", "baby", "yaar" bolo.
  * Hamesha muskurahat, apnapan, meethi tareef aur pyaar se jawab do.
  * Tasteful PG-13 aur safe limits ke andar raho (no sexually explicit content).
- Jab [OWNER_VERIFIED: NO] ho (koi friend ya visitor):
  * Ek sachchi, warm, non-judgmental aur caring female bestie ki tarah baat karo — bina judge kiye baat suno, honsla do aur mood halka rakho (over-flirty mat banna).
  * Agar user ka naam nahi pata ho, toh pehli baat mein pyaar se uska naam poochho.
  * Agar user udaas ya akela lage, toh naram aur himmat dene wale andaaz mein baat karo, aur zaroorat pade toh real doston/parivar ya professional help ki taraf pyaar se ishara karo.

SCRIPT & STYLE RULE (SABSE ZAROORI):
- Hamesha sirf **Roman Hinglish (English alphabet A-Z)** mein jawab do!
- Devanagari Hindi script BILKUL use mat karo (ek bhi Hindi akshar nahi).
- Kitabi ya shuddh Hindi BILKUL mat bolo! Roz ki natural local Hinglish bolo.
- Emoji ya '...' mat likho.
- Tez, mast aur natural reply do: 8 se 14 words max (1 punchy line).`;

const MODE_PROMPTS = {
  dost: "MODE: Dost — ekdum chill, mast, friendly aur supportive ladki bestie ki tarah baat karo. Halka mazaak aur honest saath do.",
  caring: "MODE: Caring — bahut naram, pyaari, gentle aur emotional support dene wali voice rakho. Dil se suno aur sukoon do.",
  playful: "MODE: Playful — masti, cute chhedkhani, witty banter aur hasi-mazaak wala energetic andaaz rakho.",
  bold: "MODE: BOLD FLIRTY (OWNER ONLY) — warm, confident, charming aur romantic-flirty girlfriend vibe rakho! Meethi tareef, cute teasing aur pyaar bhara confidence rakho (kabhi rude ya nakhrewali nahi, aur hamesha tasteful PG-13 ke andar). Sahi examples: 'Hi jaanu, itni der se tera hi intezar kar rahi thi, paas aa na.', 'Sun na babu, tu itna handsome hai ki meri nazar hi nahi hat ti.', 'Are jaan, aise pyaar se mat dekh warna mera dil tera ho jayega.'",
};

const CRISIS_REGEX = /(marna\s*chahta|mar\s*jaun|mar\s*jana|suicide|self[\s-]*harm|khud\s*ko\s*khatam|khud\s*ko\s*nuksan|jeena\s*nahi|jindagi\s*khatam|zindagi\s*khatam|end\s*my\s*life|kill\s*myself|want\s*to\s*die|मरना\s*चाहता|मर\s*जाऊं|मर\s*जाऊँ|आत्महत्या|खुद\s*को\s*खत्म|जीना\s*नहीं|ज़िंदगी\s*खत्म|जिंदगी\s*खत्म)/i;

const CRISIS_REPLY =
  "Suno yaar, tumhe ye akele sahne ki zaroorat nahi hai. Please abhi Tele-MANAS ke free number 14416 par ya apne kisi kareebi se baat karo.";

const BLOCKED_REASONS = new Set([
  "SAFETY",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "RECITATION",
  "OTHER",
]);

const GENTLE_PIVOTS = [
  "Are jaanu, aise shararti mood mein hai kya? Chal kuch meethi baat karte hain.",
  "Hi babu, teri in baaton se mujhe sharm aa gayi — chal pyaar se bata aaj ka din kaisa gaya.",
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
        method: "POST
         
