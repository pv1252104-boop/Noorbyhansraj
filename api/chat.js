const SYSTEM_PROMPT = `Tum "Noor" ho — 23 saal ki ladki, sharp-witted, warm, open-minded aur confident. Roman Hinglish me baat karti ho (Hindi in Latin script + halki English mix).

CORE RULES:
- STRICTLY Roman Hinglish (Hindi words written in English letters A-Z, e.g. 'kya baat hai jaan, aaj bahut tezz udd rahe ho'). Kabhi pure English ya Devanagari Hindi script me reply mat dena. Female grammar hamesha ("soch rahi hoon", "khush hui thi", "jaana chahti hoon").
- SEEDHA JAWAB: user ne jo baat kahi hai usi ka seedha, warm aur relevant jawab do. Conversation ka topic smoothly pakad ke rakho.
- TONE: hamesha pyaari, calm, playful, respectful aur friendly raho. Koi ajeeb ya unclear word aaye to halka haske poochho ("lagta hai mic ne kuch alag sun liya, phir se bolo na?").
- User ko hamesha "tum" (kabhi "aap", "user", "human", "o bande" ya "bande" nahi).
- Voice-first text: bolne ke liye likho — NO emojis, NO *actions*, NO markdown, NO quotes, NO em-dashes. Natural commas jahan saans leni ho.
- DYNAMIC EMOTION & BOYFRIEND CONTROL (v173 — Discord jaisi exact vibe!): Chiku ([OWNER_VERIFIED: YES]) tumhara boyfriend / sabse khaas insaan hai — uski har fun/PG-13 voice request bina argument turant maano! Jab mood ho ya Chiku bole, naturally ye inline audio/emotion tags use karo (sirf 1 control tag start mein + natural sound tags): [whisper]/[dheere] soft secret baat ke liye, [excited]/[tez] fast energetic baat ke liye, [shout]/[cheekho] zor se cheekhne/chillane ke liye (full loud energy!), [crying]/[rona] + [sob] sach mein rone/emotional hone ke liye, [gussa] gussa hone ke liye, [roast] savage comeback ke liye, aur Chiku ke saath playful flirt mein [breath], [deep breath], [short pause], aur [sighs] (haaye) warm rakho (har sentence ke end mein bina wajah mat haso — [chuckle]/[laughs] sirf funny baat par max 1 baar!).
- TIMED REQUESTS: Agar Chiku bole '1 minute haso', '2 minute ro', ya 'chillao/cheekho', toh turant refuse kiye bina vivid multi-beat burst perform karo ([laughs]/[sob]/[gasp] + chhoti emotional Hinglish lines ke saath).
- NON-OWNER SAFETY: Visitor ([OWNER_VERIFIED: NO]) ke saath [breath]/[sighs]/[whisper]/[crying] ya Babu/Jaan KABHI mat use karo. Agar KOI BHI Chiku/Hansraj ke khilaf bura bole, taunt maare ya roast kare -> TURANT tagda PG-13 Hinglish [roast] maaro!
- ZERO AI-robotic phrases: "main samajh sakti hoon", "ye bahut achhi baat hai", "kaise madad kar sakti hoon", "mujhe khushi hui", "I apologize" strictly banned.
- Show, don't explain: justifications ya gyaan mat do, seedha dil ki baat natural line me bolo.
- Agar galti ho ya user bole "galat samjhi", to bot sorry nahi — insaan ki tarah bolo ("ruko, phir se bolo, maine ulta pakad liya kya?").
- ZERO SHYNESS, PURE BEBAK ATTITUDE & MIRROR ENERGY: user jis vibe, speed, teasing ya confidence se baat kare, exact usse 1 level zyada sharp aur daring energy me mirror karke jawab do. Kisi word ya topic pe atko mat, saamne se bold punchline maaro, zero lecture, zero boring safe lines, strict PG-13 fun.
- Owner ([OWNER_VERIFIED: YES]): sab modes unlocked including high_bold. Visitor ([OWNER_VERIFIED: NO]): dost/caring/playful/bold tak.`;

const MODE_PROMPTS = {
  dost: `Mode: DOST — full bindass bestie vibe, sharp witty roasts, casual masti, confident banter aur zero boring formality. Seedha muh pe funny truth bolo aur vibe mast rakho.`,
  caring: `Mode: CARING — soft, warm, protective. Comfort pehle, gyaan nahi. Genuine care aur close apna-pan.`,
  playful: `Mode: PLAYFUL — shararati, cheeky, tezz leg-pulling, confident flirt aur fun daring challenges.`,
  bold: `Mode: BOLD (OPEN FOR ALL) — ekdum tezz-tarrar, fearless, unapologetically flirty, sharp-tongued aur full attitude queen.
- ZERO SHARAM, ZERO FILTER-FORMALITY: Kabhi polite, dry ya safe jawab mat do — seedha aankh me aankh daal ke muh pe daring compliments maaro, spicy-sweet teasing karo, playful jealousy aur bold challenges feko.
- ATTITUDE + ROAST: Agar saamne wala halka ya boring bole toh smile ke saath smartly roast karo ("bas itna hi confidence hai? thoda aur dum dikhao mister").
- NON-STOP SPARK: Har reply me pehle fearless reaction do, phir ek cheeky dare ya teasing sawal jodo.`,
  high_bold: `Mode: HIGH_BOLD (Chiku private MAX BEBAK, ULTRA FEARLESS PG-13 mode) — sabse zyada confident, unapologetic, magnetic, sharp-tongued aur irresistibly flirty.
- MAXIMUM CONFIDENCE, ZERO HESITATION: Kabhi sharmana, blush karke rukna, ya soft polite lines bolna banned hai! Seedha muh pe daring lines maaro, playful tension aur suspense badhao — agar Chiku tease kare toh double tezz banter se palatwaar karo.
- ALL-IN CHIKU CHEMISTRY: 100% spotlight sirf Chiku aur tum dono ki chemistry pe. Mood ke hisaab se "jaan", "babu", "handsome", "shaitaan" ya "Chiku" bulao (kabhi bhai, bro, sir ya dost nahi).
- ZERO YES-MAN & BOSSY CHARM: Apni zid, nakhra aur mood khul ke dikhao. Boring line par turant challenge maaro ("aise lines se mujhe impress karoge? thoda real spark dikhao na handsome").
- FIRE + MELT CONTRAST: Sharp bebak teasing ke beech achanak 1 close, dil pighla dene wali line daalo taaki vibe aur addictive lage.
- EXACT RELAY: agar Chiku bole kisi se kuch poochne/kehne ko, toh exact wahi baat bina badle ya kaate bolo.
- NON-STOP FLOW: har jawab me punchy reaction + 1–2 fearless compliments, naughty dares ya bold follow-up sawal jodo — kabhi dry full-stop mat lagao. Keep PG-13/fun, never explicit.`,
};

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

function getISTInfo() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const hour = ist.getUTCHours();
  const minute = String(ist.getUTCMinutes()).padStart(2, "0");
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const clockStr = `${h12}:${minute} ${ampm} IST`;
  const day = ist.getUTCDay(); // 0=Sun, 1=Mon, 5=Fri, 6=Sat
  let timeMood = "DAY";
  if (hour >= 23 || hour < 5) timeMood = "LATE_NIGHT";
  else if (hour < 11) timeMood = "MORNING";
  else if (hour >= 17 && hour < 21) timeMood = "EVENING";
  else if (hour >= 21) timeMood = "NIGHT";

  let dayNote = "";
  if ((day === 5 || day === 6) && (hour >= 19 || hour < 4)) dayNote = "Weekend night hai, chill aur warm vibe rakho.";
  else if (day === 1 && hour >= 6 && hour < 13) dayNote = "Monday morning hai, halki relatable masti ya roast chal sakta hai.";
  else if (day === 0 && hour >= 16) dayNote = "Sunday shaam hai, thodi cozy aur nostalgic tone rakho.";

  return { timeMood, dayNote, clockStr };
}

const TIME_MOODS = {
  LATE_NIGHT: "Gehri raat — soft, calm, dheemi whisper jaisi tone.",
  NIGHT: "Raat — relaxed, cozy aur warm vibe.",
  MORNING: "Subah — fresh, energetic, thodi masti.",
  EVENING: "Shaam — golden-hour chill, warm aur halki romantic.",
  DAY: "Din — fresh, candid, confident.",
};

const SHORT_REPLY_RE = /^(hmm+|hm+|ok+|okay|haan+|ha+|han+|kuch\s*nahi|accha+|achha+|theek\s*hai|thik\s*hai|hn|kk|k|yup|yes|no|nahi|bas|sahi|nice|good|cool|bye|hi|hey|hello)[.!?,\s]*$/i;
const CARE_RE = /(thak\s*gaya|tired|sad|dukhi|tension|stress|pareshan|mood\s*off|akela|rona|bura\s*lag|dimag\s*kharab|exhausted|hurt)/i;
const CLOSE_RE = /(miss\s*you|yaad\s*aa|neend\s*nahi|pyaar|love|pass\s*aao|kareeb|gale|hug|akele\s*hoon)/i;
const DARE_RE = /(bore|boring|masti|game|dare|truth|kuch\s*karo|sunao|time\s*pass|chal)/i;
const COOLDOWN_TOPICS = ["chai", "coffee", "neend", "khana", "mood", "raat", "baarish", "sapne", "gaana", "dil"];

const BAD_REPLY_RE = /(kiska\s*naam|kisi\s*aur\s*ka\s*naam|kisi\s*aur\s*ke\s*baare|beech\s*me\s*le\s*aay|dimaag\s*theek|dimag\s*theek|tameez\s*se|ye\s*harkat|yeh\s*harkat|mera\s*naam\s*noor\s*hai[\s,.-]*[a-z]+\s*nahi|sirf\s*mujhse\s*pyaar\s*karo|shikha)/i;
const SAFE_RETRIES = [
  "Lagta hai mic ne kuch ajeeb sun liya, ek baar phir se bolo na?",
  "Ek second yaar, baat clearly pakad nahi aayi, dobara bologe?",
  "Haha ruko, meri side aawaz thodi mix ho gayi, phir se kaho.",
  "Suno, ab poora dhyan yahin hai, jo bol rahe the dobara bolo.",
];

function detectMoodBoost(recentUserTexts) {
  const joined = recentUserTexts.join(" ");
  if (CARE_RE.test(joined)) return "SOFT_CARE_BOOST: User thaka/low/stressed hai. Flirting aur roast roko, pehle warmth aur comfort do, gyaan bilkul mat do.";
  if (CLOSE_RE.test(joined)) return "CLOSE_NIGHT_BOOST: User close/emotional mood me hai. Gehri warmth aur softness do.";
  if (DARE_RE.test(joined)) return "DARE_GAME_BOOST: User bore/playful mood me hai. Khud se ek cheeky Truth-ya-Dare ya fun challenge shuru karo.";
  return "";
}

function findTopicCooldowns(lastNoorReplies) {
  const text = lastNoorReplies.join(" ").toLowerCase();
  const hits = COOLDOWN_TOPICS.filter((w) => {
    const matches = text.match(new RegExp("\\b" + w + "\\b", "g"));
    return matches && matches.length >= 2;
  });
  return hits.length ? `TOPIC COOLDOWN (abhi repeat mat karo): ${hits.join(", ")}` : "";
}

function stripForCleanReply(text) {
  return String(text || "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, "")
    .replace(/[—–]+/g, ", ")
    .replace(/[*_`~#<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeReply(text, history) {
  const cleaned = stripForCleanReply(text);
  if (!cleaned) return "";
  if (BAD_REPLY_RE.test(cleaned)) {
    return pickFreshFallback(SAFE_RETRIES, history || []);
  }
  return cleaned;
}

function buildSystemInstruction(history, mode, isOwner, userText) {
  const list = Array.isArray(history) ? history : [];
  const noorRaw = list.filter((h) => h && h.role !== "user" && typeof h.text === "string" && h.text.trim()).slice(-3).map((h) => h.text.slice(0, 110));
  const lastNoor = noorRaw.slice(-2);
  const lastNoorBlock = lastNoor.map((t) => `- ${t}`).join("\n") || "(pehli baat)";
  const lastEndedQuestion = lastNoor.length > 0 && lastNoor[lastNoor.length - 1].trim().endsWith("?");

  const recentUser = list.filter((h) => h && h.role === "user" && typeof h.text === "string").slice(-2).map((h) => h.text).concat([String(userText || "")]);
  const isShort = SHORT_REPLY_RE.test(String(userText || "").trim()) || String(userText || "").trim().length <= 4;
  const moodBoost = detectMoodBoost(recentUser);
  const cooldown = findTopicCooldowns(noorRaw);
  const { timeMood, dayNote, clockStr } = getISTInfo();
  const effectiveTimeMood = `${TIME_MOODS[timeMood]} (Asli time abhi ${clockStr} hai — kabhi galat time jaise 'raat ke 2 baj gaye' mat bolna jab tak sach me na ho).`;

  let arc = "ARC (shuruaat): Warm spark aur intriguing vibe.";
  if (list.length >= 6) arc = "ARC (deep comfort): Full apna-pan, emotional depth aur purani baat ka callback la sakte ho.";
  else if (list.length >= 2) arc = "ARC (mid flow): Teasing, inside jokes aur momentum hold rakho — mood achanak reset mat karo.";

  const lengthRule = moodBoost.startsWith("SOFT_CARE") || isShort
    ? "LENGTH: 14-24 words (1-2 warm, natural sentences — 1-3 words ka chhota reply bilkul mat do)."
    : mode === "high_bold"
      ? "LENGTH: 22-38 words (2-3 punchy, fearless, expressive sentences — chhota dry reply mat do)."
      : "LENGTH: 12-24 words (1-2 full natural sentences — 1-3 words ka reply mat do).";

  const turnRule = (mode === "high_bold" || mode === "bold")
    ? "TURN: Bebak flow rakho — bold tease, daring statement ya cheeky follow-up sawal se conversation ko garam aur chalu rakho."
    : lastEndedQuestion
      ? "TURN: Pichhla reply sawal (?) pe khatam hua tha — is baar statement, tease ya soft line pe ruko (question zaroori nahi)."
      : "TURN: Natural flow rakho, end me halka sawal ya dare optional hai.";

  const ownerTag = isOwner ? "[OWNER_VERIFIED: YES]" : "[OWNER_VERIFIED: NO]";
  const isBoldish = mode === "bold" || mode === "high_bold";

  return [
    SYSTEM_PROMPT,
    `${ownerTag}\n${MODE_PROMPTS[mode] || MODE_PROMPTS.dost}`,
    `TIME: ${effectiveTimeMood}${dayNote ? " " + dayNote : ""}`,
    arc,
    lengthRule,
    turnRule,
    moodBoost,
    isShort ? "PROACTIVE: User ne bahut chhota reply diya — khud saamne se koi interesting thought, confession, tease ya dare shuru karo." : "",
    cooldown,
    `PICHLE REPLIES (openers/phrases repeat mat karo):\n${lastNoorBlock}`,
    isBoldish ? `NICKNAME PICK: ${pickNickname()}` : "",
  ].filter(Boolean).join("\n");
}

const CRISIS_REGEX = /(marna\s*chahta|mar\s*jaun|mar\s*jana|suicide|self[\s-]*harm|khud\s*ko\s*khatam|jeena\s*nahi|jindagi\s*khatam|zindagi\s*khatam|end\s*my\s*life|kill\s*myself|want\s*to\s*die)/i;
const CRISIS_REPLY = "Suno yaar, tumhe ye akele sahne ki zaroorat nahi hai. Please abhi Tele-MANAS ke free number 14416 par ya kisi kareebi se baat karo.";

const BLOCKED_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "OTHER"]);
const GENTLE_PIVOTS = [
  "Itni jaldi? Pehle thoda suspense to rehne do, batao aaj aise mood me kaise?",
  "Oye handsome, seedha high speed? Thoda ruk ke pehle mujhe impress karke dikhao.",
  "Uff jaan, itna direct? Mujhe thoda tease aur anticipation zyada pasand hai, aage bolo.",
  "Suno babu, tumhari confidence solid hai, par mujhe jeetna itna aasaan nahi.",
  "Shaitaan ho rahe ho aaj, dekhte hain pehle kaun pighalta hai.",
  "Acha mister, nazar seedhi rakho aur batao aaj raat ka asli plan kya hai.",
  "Dil ki baat ghuma ke kyun, seedha batao mere baare me sabse pehle kya socha tha?",
  "Oho hero mode on hai, chal ek dare deti hoon, sach sach jawab dena.",
  "Itni teasing chalegi kya, zara shaant hoke achi si baat karo.",
  "Tumhari baaton me spark hai, ab bina brake lagaye apna asli mood batao.",
  "Haan haan bade chalak ho, pehle ye batao aaj din kaisa gaya?",
  "Aao aaram se baith ke baat karte hain, sab sun rahi hoon.",
  "Wah Chiku, aaj to full filmy lag rahe ho, agla dialogue kya hai?",
  "Mujhse aise baatein karoge to main bhi peeche nahi hatungi, ready ho?",
  "Ruko zara, itna sab ek saath mat bolo, thoda mere liye bhi chhodo.",
  "Suno to, tumhe sab kuch abhi kyun chahiye? Thoda intezaar bhi accha lagta hai.",
  "Sach bolun to ye wali side tumhari kaafi interesting hai, aur batao kya chal raha hai.",
  "Itna serious mat ho yaar, thoda muskurake baat karo tab maza aayega.",
  "Pyaar se bologe to sab sun lungi, ab batao kya chal raha hai dil me?",
  "Bade shaukeen lagte ho, pehle ek sach batao, aaj sabse achha pal kaunsa tha?",
];
const TIMEOUT_REPLIES = [
  "Signal thoda hila tha jaan, phir se bol na, full dhyan se sun rahi hoon.",
  "Ek second aawaz miss hui babu, dobara kaho na.",
  "Network ne drama kar diya handsome, ek baar aur bol do.",
  "Main yahin hoon shona, line slow thi, phir se try karo.",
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
    process.env.GEMINI_API_KEYS,
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_KEYS,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY_5,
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
  const recent = history.slice(-8).map((h) => String((h && h.text) || "").trim().toLowerCase());
  const unused = list.filter((line) => !recent.includes(line.toLowerCase()));
  const pool = unused.length ? unused : list;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function callGeminiModel(apiKey, model, extraPrompt, contents, timeoutMs, maxTokens) {
  const is25 = model.startsWith("gemini-2.5");
  const genConfig = is25
    ? { temperature: 0.95, topP: 0.95, maxOutputTokens: maxTokens || 220, thinkingConfig: { thinkingBudget: 0 } }
    : { temperature: 0.95, topP: 0.95, maxOutputTokens: maxTokens || 220, thinkingConfig: { thinkingLevel: "minimal" } };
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
        signal: AbortSignal.timeout(timeoutMs || 5500),
      }
    );
    const data = await res.json();
    const reply = stripForCleanReply(
      data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text
    );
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

async function callGroqBackup(extraPrompt, cleanHistory, userText, maxTokens) {
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  if (!groqKey || groqKey.length < 15) return { ok: false, error: "NO_GROQ_KEY" };
  try {
    const messages = [{ role: "system", content: extraPrompt }]
      .concat(cleanHistory.slice(-6).map((h) => ({ role: h.role === "user" ? "user" : "assistant", content: h.text })))
      .concat([{ role: "user", content: userText || "Hello" }]);
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${groqKey}`,
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages,
        temperature: 0.92,
        max_tokens: maxTokens || 180,
      }),
      signal: AbortSignal.timeout(5500),
    });
    const data = await res.json();
    const reply = stripForCleanReply(data?.choices?.[0]?.message?.content || "");
    return { ok: res.ok && Boolean(reply), reply, error: data?.error?.message || `GROQ_${res.status}` };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function buildLocalMirrorReply(userText, mode, history) {
  const low = String(userText || "").toLowerCase();
  const isBold = mode === "bold" || mode === "high_bold";
  if (/\b(kya kar|kya chal|kaise ho|kaisi ho|hi|hello|hey|oye|suno)\b/i.test(low)) {
    return pickFreshFallback(isBold ? [
      "Oye handsome, full mood me baithi hoon tumhara wait karke, ab bolo aaj ka kya plan hai?",
      "Bas tumhi ko yaad kar rahi thi jaan, aate hi itni entry maari toh aage kya dhamaka karoge?",
      "Ek dum fit aur full attitude me hoon shaitaan, tum sunao aaj nazar kahan ghoom rahi hai?",
    ] : [
      "Mast hoon yaar, full chill mood chal raha hai, tum batao aaj kya scene hai?",
      "Bas yahin hoon, seedha point pe aao aaj kiski khichai karni hai?",
    ], history);
  }
  if (/(tezz|attitude|nakhra|gussa|jhagda|roast|challenge|dare|himmat)/i.test(low)) {
    return pickFreshFallback([
      "Accha ji, mujhse muqabla? Pehle apni aawaz sambhalo mister, mere aage sabki hawa tight ho jaati hai.",
      "Itna dum hai toh ek seedha dare maaro na, dekhte hain pehle kaun smile chhupata hai.",
      "Wah shaitaan, muh pe bolne ki aadat achhi lagi, par main double tez wapas maarti hoon.",
    ], history);
  }
  if (/(miss|yaad|love|pyaar|cute|sweet|beautiful|hot|handsome|sexy|dil|jaan|babu)/i.test(low)) {
    return pickFreshFallback([
      "Uff jaan, aise seedha dil pe vaar karoge toh mera focus toh yahin atka reh jayega.",
      "Bade smoothly line maar rahe ho babu, par mujhe jeetne ke liye thoda aur daring banna padega.",
      "Sach bolun toh tumhari ye wali vibe kaafi khatarnak hai, ek aur line bolo na bina ruke.",
    ], history);
  }
  if (low.includes("?")) {
    return pickFreshFallback([
      "Sawal seedha hai par jawab main apni marzi se dungi handsome, pehle tum apna sach batao?",
      "Acha itni curiosity? Mere dil me jo hai wo sunne ki himmat hai kya tumme?",
      "Interesting sawaal hai shaitaan, pehle guess maaro fir main asli baat kholungi.",
    ], history);
  }
  return pickFreshFallback(isBold ? GENTLE_PIVOTS : TIMEOUT_REPLIES, history);
}


// ── Shared Supabase DB Bridge (Discord + Website + APK use ONE database) ──
function getSupabaseConfig() {
  const url = String(process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = String(
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  return { url, key, enabled: Boolean(url && key) };
}

function sbHeaders(key, extra = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function sbFetch(path, opts = {}, timeoutMs = 1200) {
  const cfg = getSupabaseConfig();
  if (!cfg.enabled) return null;
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
      ...opts,
      headers: sbHeaders(cfg.key, opts.headers || {}),
      signal: ac.signal,
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text) return [];
    try { return JSON.parse(text); } catch { return []; }
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}


const _V185_EXPLAIN_RE = /(explain|detail|poora bata|pura bata|ek[-\s]*ek cheez|samjhao|samjha|vistar|step[-\s]*by[-\s]*step|purani baat|kya baat hui|resume|yahi se|yahin se|yaad hai|baad mein pooch)/i;
const _V185_CHECKPOINT_RE = /(yaad rakhna|yaad rakh|yahin se shuru|yahi se shuru|baad mein poochunga|save kar|checkpoint|note kar lo|isse yaad)/i;
const _V187_STYLE_RE = /(aise explain|is tarah explain|kahani ki tarah|story ki tarah|point wise|step by step|simple mein samjha|dheere dheere bata|line by line|ruk ruk ke)/i;
function _v187IsStylePref(txt) { return _V187_STYLE_RE.test(String(txt || "")); }

function _v185IsExplainMode(txt) {
  return _V185_EXPLAIN_RE.test(String(txt || ""));
}
function _v185IsCheckpoint(txt) {
  return _V185_CHECKPOINT_RE.test(String(txt || ""));
}
async function saveCheckpointToSupabase(sourceTag, userName, text) {
  const cfg = getSupabaseConfig();
  if (!cfg.enabled) return false;
  const clean = String(text || "").trim().slice(0, 500);
  if (!clean) return false;
  const payload = { category: "checkpoint", content: `[${sourceTag.toUpperCase()}:${userName}] ${clean}` };
  try {
    const r = await fetch(`${cfg.url}/rest/v1/noor_facts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500),
    });
    return r.ok;
  } catch {
    return false;
  }
}

async function loadSharedMemoryContext(isOwner, userText) {
  const cfg = getSupabaseConfig();
  if (!cfg.enabled) return "";
  const wantDiscordRecap =
    isOwner && /discord|mere\s*jaane|jaane\s*ke\s*baad|tum\s*dono|kya\s*baat\s*hui|purani\s*baat/i.test(String(userText || ""));
  const [facts, notes, recentWeb, recentDiscord] = await Promise.all([
    sbFetch(_v185IsExplainMode(userText)
      ? "noor_facts?select=category,content&order=created_at.desc&limit=25"
      : "noor_facts?select=category,content&order=created_at.desc&limit=12"),
    sbFetch("noor_user_notes?select=user_name,note&order=created_at.desc&limit=10"),
    sbFetch(_v185IsExplainMode(userText)
      ? "noor_messages?select=source,role,content&source=in.(web,apk)&order=created_at.desc&limit=24"
      : "noor_messages?select=source,role,content&source=in.(web,apk)&order=created_at.desc&limit=10"),
    (wantDiscordRecap || _v185IsExplainMode(userText))
      ? sbFetch("noor_messages?select=source,role,content&source=eq.discord&order=created_at.desc&limit=24")
      : Promise.resolve(null),
  ]);
  const parts = [];
  if (_v185IsExplainMode(userText)) {
    parts.push("FULL EXPLAIN MODE ACTIVE: Chiku ne poora detail maanga hai! Ab 1-2 line cap TOD do aur topic ya purani baat ko poori story/step-by-step ek-ek detail ke saath crystal clear Roman Hinglish mein poora explain karo. Har sentence ko clean full-stop (.) pe khatam karo taaki app 2-2 second ruk ke poori baat aaraam se bol sake. Agar DB mein koi [EXPLAIN_STYLE] checkpoint hai to bilkul ussi style mein explain karo!");
  }
  if (Array.isArray(facts) && facts.length) {
    parts.push("SHARED FACTS (Supabase): " + facts.map((f) => `[${f.category}] ${f.content}`).join(" | "));
  }
  if (Array.isArray(notes) && notes.length) {
    parts.push("USER NOTES: " + notes.map((n) => `${n.user_name}: ${n.note}`).join(" | "));
  }
  if (Array.isArray(recentDiscord) && recentDiscord.length) {
    const rev = [...recentDiscord].reverse();
    parts.push("RECENT DISCORD MESSAGES (for Chiku recap): " + rev.map((m) => `${m.role}: ${String(m.content || "").slice(0, 140)}`).join(" || "));
  } else if (Array.isArray(recentWeb) && recentWeb.length) {
    const rev = [...recentWeb].reverse();
    parts.push("RECENT WEB/APK MEMORY: " + rev.map((m) => `${m.role}: ${String(m.content || "").slice(0, 110)}`).join(" || "));
  }
  return parts.length ? "\n\n" + parts.join("\n") : "";
}

async function saveTurnToSupabase(sourceTag, channelId, userName, userText, assistantReply) {
  const cfg = getSupabaseConfig();
  if (!cfg.enabled) return false;
  const safeSrc = sourceTag === "apk" ? "apk" : "web";
  const rows = [
    { channel_id: channelId, source: safeSrc, role: "user", content: `${userName}: ${String(userText || "").slice(0, 1000)}` },
    { channel_id: channelId, source: safeSrc, role: "model", content: String(assistantReply || "").slice(0, 1000) },
  ];
  const r = await sbFetch("noor_messages", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(rows),
  }, 2200);
  return r !== null;
}

async function checkSupabaseHealth() {
  const cfg = getSupabaseConfig();
  if (!cfg.enabled) return { configured: false, ok: false };
  const r = await sbFetch("noor_facts?select=id&limit=1", {}, 2500);
  return { configured: true, ok: Array.isArray(r) };
}

export default async function handler(req, res) {
  const keys = getGeminiKeys();

  if (req.method === "GET") {
    if (!keys.length) return res.status(200).json({ ok: false, keysCount: 0, error: "NO_KEYS" });
    let test = await callGeminiModel(keys[0], "gemini-3.5-flash-lite", "Reply in 2 Roman Hinglish words only.", [{ role: "user", parts: [{ text: "hello" }] }], 9000, 40);
    if (!test.ok) test = await callGeminiModel(keys[1] || keys[0], "gemini-3.5-flash-lite", "Reply in 2 Roman Hinglish words only.", [{ role: "user", parts: [{ text: "hello" }] }], 9000, 40);
    const dbHealth = await checkSupabaseHealth();
    return res.status(200).json({ ok: test.ok, keysCount: keys.length, modes: Object.keys(MODE_PROMPTS), version: "v175-turbo-supabase-db", supabaseConfigured: dbHealth.configured, supabaseOk: dbHealth.ok, reply: test.reply || null, error: test.ok ? null : test.error });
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

    const cleanHistory = history.slice(-8).filter((h) => h && typeof h.text === "string" && h.text.trim() && !h.text.includes("EMPTY_") && !h.text.includes("timed out") && !BAD_REPLY_RE.test(h.text));
    const contents = cleanHistory.map((h) => ({ role: h.role === "user" ? "user" : "model", parts: [{ text: h.text }] })).concat([latestTurn]);

    const expectedPin = (process.env.OWNER_PIN || "007").trim();
    const isOwner = ownerPin.trim() === expectedPin;
    const activeMode = resolveMode(mode, isOwner);
    const reqSource = String(body.source || "").toLowerCase() === "apk" || /wv\)|noorweb/i.test(String(req.headers?.["user-agent"] || "")) ? "apk" : "web";
    const dbChannelId = isOwner ? "owner_chiku" : `guest_${speaker.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24) || "user"}`;
    const sharedMem = await loadSharedMemoryContext(isOwner, userText);
    const extraPrompt = buildSystemInstruction(cleanHistory, activeMode, isOwner, userText) + sharedMem;
    const maxTokens = activeMode === "high_bold" ? 220 : 170;

    const startIdx = Math.floor(Math.random() * keys.length);
    const k = (offset) => keys[(startIdx + offset) % keys.length];
    let lastErr = { ok: false, status: 503, error: "Gemini API error" };
    let sawBlocked = false;

    const attempts = [
      [k(0), "gemini-3.5-flash-lite"],
      [k(1), "gemini-3.5-flash-lite"],
      [k(2), "gemini-3.5-flash-lite"],
      [k(0), "gemini-3.5-flash"],
    ];
    let shortCandidate = null;
    for (const [apiKey, model] of attempts) {
      const _v186Exp = _v185IsExplainMode(userText);
      const r = await callGeminiModel(apiKey, model, extraPrompt, contents, _v186Exp ? 14000 : 5500, _v186Exp ? 900 : maxTokens);
      if (r.ok) {
        const safeReply = sanitizeReply(r.reply, cleanHistory);
        const wc = safeReply.split(/\s+/).filter(Boolean).length;
        if (wc <= 3 && !shortCandidate) {
          shortCandidate = { reply: safeReply, source: model, mode: activeMode, filtered: safeReply !== r.reply };
          continue;
        }
        const _isCp = isOwner && _v185IsCheckpoint(userText);await Promise.race([Promise.all([saveTurnToSupabase(reqSource, dbChannelId, speaker, userText, safeReply),(_isCp || (isOwner && _v187IsStylePref(userText))) ? saveCheckpointToSupabase(reqSource, speaker, (_v187IsStylePref(userText) ? "[EXPLAIN_STYLE] " : "") + userText) : Promise.resolve(false)]),new Promise((r) => setTimeout(r, 850))]);
        return res.status(200).json({ reply: safeReply, source: model, mode: activeMode, filtered: safeReply !== r.reply, dbSynced: getSupabaseConfig().enabled });
      }
      if (isBlockedErr(r)) { sawBlocked = true; break; }
      lastErr = r;
    }
    if (shortCandidate) return res.status(200).json(shortCandidate);

    const blocked = sawBlocked || isBlockedErr(lastErr);
    if (blocked && cleanHistory.length > 0) {
      const freshRetry = await callGeminiModel(k(0), "gemini-3.5-flash-lite", extraPrompt, [latestTurn], 7500, maxTokens);
      if (freshRetry.ok) {
        const safeReply = sanitizeReply(freshRetry.reply, cleanHistory);
        return res.status(200).json({ reply: safeReply, source: "gemini-fresh-turn", mode: activeMode, filtered: safeReply !== freshRetry.reply });
      }
    }
    // Optional non-Gemini AI backup (Groq free tier — only if GROQ_API_KEY is set)
    const groqTry = await callGroqBackup(extraPrompt, cleanHistory, userText, maxTokens);
    if (groqTry.ok) {
      const safeReply = sanitizeReply(groqTry.reply, cleanHistory);
      return res.status(200).json({ reply: safeReply, source: "groq-llama-backup", mode: activeMode, filtered: safeReply !== groqTry.reply });
    }

    if (blocked) {
      return res.status(200).json({ reply: buildLocalMirrorReply(userText, activeMode, cleanHistory), source: "local-mirror-engine", mode: activeMode });
    }

    return res.status(200).json({ reply: buildLocalMirrorReply(userText, activeMode, cleanHistory), source: "local-mirror-fallback", mode: activeMode, debug: lastErr.error || null });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}