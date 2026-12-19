const EDGE_VOICE = "hi-IN-SwaraNeural";
const EDGE_HINDI_FALLBACK = "en-IN-NeerjaExpressiveNeural";
const DEFAULT_VOICE = "Kore";

// Active Live WebSocket models (09-2025 retired Aug 2026; 3.1 is Zoya's exact model, 3.8-live is latest replacement)
const LIVE_MODELS = [
  "models/gemini-3.1-flash-live-preview",
  "models/gemini-2.5-flash-native-audio-latest",
  "models/gemini-3.8-live",
];

// Normal TTS fallback models (2.5-preview-tts retired Nov 2026; 3.8/3.1 active)
const TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.1-flash-tts-preview",
  "gemini-3.8-flash-tts",
];

// Per-(model,key) short 12s cooldown so 1 hiccup on Key 1 NEVER locks out Keys 2-4 from Kore!
const pairCooldown = new Map();
let lastSource = "none";
let lastLiveError = "none";

function keyId(key) {
  return String(key || "").slice(-6);
}
function isPairCooling(model, key) {
  const until = pairCooldown.get(`${model}:${keyId(key)}`) || 0;
  return Date.now() < until;
}
function coolPair(model, key, ms = 12000) {
  pairCooldown.set(`${model}:${keyId(key)}`, Date.now() + ms);
}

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

function cleanForSpeech(text) {
  return String(text || "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, "")
    .replace(/[*_~`#<>|]/g, "")
    .replace(/\.{2,}/g, ", ")
    .replace(/\s+(lekin|par|kyunki|waise|phir bhi|isliye|toh phir)\s+/gi, ", $1 ")
    .replace(/,\s*,+/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 360);
}

function hasDevanagari(text) {
  return /[\u0900-\u097F]/.test(String(text || ""));
}

function getVoiceStyle(mode) {
  const istHour = new Date(Date.now() + 5.5 * 60 * 60 * 1000).getUTCHours();
  const isLateNight = istHour >= 23 || istHour < 5;
  const m = String(mode || "").toLowerCase();

  if (m === "high_bold") {
    return {
      voice: DEFAULT_VOICE,
      rate: "-5%",
      pitch: "-2Hz",
      prompt:
        "relaxed, breezy, confident, warm and lightly teasing young Indian woman talking close late at night with natural pauses",
    };
  }
  if (m === "bold") {
    return {
      voice: DEFAULT_VOICE,
      rate: "+0%",
      pitch: "+0Hz",
      prompt:
        "confident, breezy, expressive, playful and natural young Indian woman speaking candidly with warmth",
    };
  }
  if (m === "caring" || isLateNight) {
    return {
      voice: DEFAULT_VOICE,
      rate: "-4%",
      pitch: "-1Hz",
      prompt:
        "soft, warm, gentle, comforting and calm young Indian woman speaking affectionately",
    };
  }
  if (m === "playful") {
    return {
      voice: DEFAULT_VOICE,
      rate: "+3%",
      pitch: "+2Hz",
      prompt:
        "bright, lively, playful and smiling young Indian woman speaking naturally",
    };
  }
  return {
    voice: DEFAULT_VOICE,
    rate: "+1%",
    pitch: "+0Hz",
    prompt:
      "relaxed, warm, friendly and completely natural young Indian woman having a casual real conversation",
  };
}

function pcm24ToWavBase64(pcmBuffers, sampleRate = 24000) {
  const pcmData = Buffer.concat(pcmBuffers);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmData.length, 40);

  return Buffer.concat([header, pcmData]).toString("base64");
}

async function getWebSocketClass() {
  if (typeof globalThis.WebSocket === "function") return globalThis.WebSocket;
  try {
    const mod = await import("ws");
    return mod.WebSocket || mod.default;
  } catch {
    return null;
  }
}

// Tier 1: One-shot Gemini Live API WebSocket TTS (Zoya's exact Kore engine, kore-live-v3)
async function callGeminiLiveTts(apiKey, model, text, voice, stylePrompt, timeoutMs = 14000) {
  const WS = await getWebSocketClass();
  if (!WS) throw new Error("NO_WS_RUNTIME");

  const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`;

  return await new Promise((resolve, reject) => {
    let settled = false;
    let setupSent = false;
    let contentSent = false;
    let stage = "connecting";
    let idleTimer = null;
    let setupTimer = null;
    let firstAudioTimer = null;
    const pcmChunks = [];

    const clearAllTimers = () => {
      clearTimeout(timer);
      if (idleTimer) clearTimeout(idleTimer);
      if (setupTimer) clearTimeout(setupTimer);
      if (firstAudioTimer) clearTimeout(firstAudioTimer);
    };

    const resolveAudio = () => {
      const wavB64 = pcm24ToWavBase64(pcmChunks, 24000);
      return finish(null, {
        audio: wavB64,
        mimeType: "audio/wav",
        source: `live-${model.replace("models/", "")}:${voice.toLowerCase()}`,
      });
    };

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearAllTimers();
      try {
        if (ws && ws.readyState === 1) ws.close();
      } catch {}
      if (err) reject(err);
      else resolve(val);
    };

    const bumpIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      // If Gemini stops sending audio chunks for 2.2s after sending real audio, finish cleanly!
      idleTimer = setTimeout(() => {
        if (!settled && pcmChunks.length >= 2) resolveAudio();
      }, 2200);
    };

    let ws;
    const timer = setTimeout(() => {
      // Never throw away real Kore audio just because turnComplete was slow!
      if (pcmChunks.length >= 2) return resolveAudio();
      finish(new Error(`${model}:LIVE_TIMEOUT@${stage}_chunks:${pcmChunks.length}`));
    }, timeoutMs);

    // Fast-fail if handshake/setup hangs for >4.5s so we can rotate to next key/model quickly
    setupTimer = setTimeout(() => {
      if (!settled && !contentSent) {
        finish(new Error(`${model}:SETUP_TIMEOUT@${stage}`));
      }
    }, Math.min(4500, timeoutMs - 1000));

    try {
      ws = new WS(wsUrl);
    } catch (e) {
      return finish(new Error(`${model}:WS_INIT:${e.message}`));
    }

    const onOpen = () => {
      if (setupSent) return;
      setupSent = true;
      stage = "setup_sent";
      const setupMsg = {
        setup: {
          model,
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voice },
              },
            },
          },
          systemInstruction: {
            parts: [
              {
                text: `Read the user's exact Hindi/Hinglish text verbatim as Noor, a ${stylePrompt}. Natural human voice, zero robotic tone. Never reply, greet, or add words.`,
              },
            ],
          },
        },
      };
      try {
        ws.send(JSON.stringify(setupMsg));
      } catch (e) {
        finish(new Error(`${model}:SEND_SETUP:${e.message}`));
      }
    };

    const handleRawMessage = async (rawData) => {
      try {
        let str = "";
        if (typeof rawData === "string") str = rawData;
        else if (Buffer.isBuffer(rawData)) str = rawData.toString("utf8");
        else if (rawData instanceof ArrayBuffer) str = Buffer.from(rawData).toString("utf8");
        else if (ArrayBuffer.isView(rawData)) str = Buffer.from(rawData.buffer, rawData.byteOffset, rawData.byteLength).toString("utf8");
        else if (rawData && typeof rawData.text === "function") str = await rawData.text();
        else if (rawData && rawData.data !== undefined) return handleRawMessage(rawData.data);
        else str = String(rawData);

        const msg = JSON.parse(str);

        if (msg.error) {
          return finish(new Error(`${model}:ERR:${msg.error.message || JSON.stringify(msg.error)}`));
        }

        if (msg.setupComplete && !contentSent) {
          contentSent = true;
          stage = "content_sent";
          if (setupTimer) clearTimeout(setupTimer);
          if (ws.readyState !== 1) {
            return finish(new Error(`${model}:WS_NOT_OPEN@${stage}`));
          }
          // Fast-fail if server sends setupComplete but emits zero audio for 6.5s
          firstAudioTimer = setTimeout(() => {
            if (!settled && pcmChunks.length === 0) {
              finish(new Error(`${model}:NO_AUDIO_TIMEOUT@${stage}`));
            }
          }, Math.min(6500, Math.max(2500, timeoutMs - 2000)));
          try {
            ws.send(
              JSON.stringify({
                clientContent: {
                  turns: [{ role: "user", parts: [{ text }] }],
                  turnComplete: true,
                },
              })
            );
          } catch (sendErr) {
            return finish(new Error(`${model}:SEND_CONTENT:${sendErr.message}`));
          }
          return;
        }

        const sc = msg.serverContent;
        if (sc?.modelTurn?.parts) {
          for (const part of sc.modelTurn.parts) {
            const b64 = part?.inlineData?.data;
            if (b64) {
              if (firstAudioTimer) { clearTimeout(firstAudioTimer); firstAudioTimer = null; }
              pcmChunks.push(Buffer.from(b64, "base64"));
              stage = `audio_chunks:${pcmChunks.length}`;
              bumpIdleTimer();
            }
          }
        }

        if (sc?.turnComplete || sc?.generationComplete) {
          if (!pcmChunks.length) {
            return finish(new Error(`${model}:EMPTY_AUDIO`));
          }
          return resolveAudio();
        }
      } catch (e) {
        finish(new Error(`${model}:PARSE:${e.message}`));
      }
    };

    const onError = (err) => {
      if (pcmChunks.length >= 2) return resolveAudio();
      const m = (err && (err.message || err.type)) || "WS_ERROR";
      finish(new Error(`${model}:WS_ERR@${stage}:${m}`));
    };

    const onClose = (ev) => {
      if (!settled) {
        if (pcmChunks.length > 0) return resolveAudio();
        const code = ev && ev.code ? ev.code : "closed";
        const reason = ev && ev.reason ? `:${ev.reason}` : "";
        finish(new Error(`${model}:CLOSE_${code}@${stage}${reason}`));
      }
    };

    if (typeof ws.addEventListener === "function") {
      ws.addEventListener("open", onOpen);
      ws.addEventListener("message", handleRawMessage);
      ws.addEventListener("error", onError);
      ws.addEventListener("close", onClose);
    } else if (typeof ws.on === "function") {
      ws.on("open", onOpen);
      ws.on("message", handleRawMessage);
      ws.on("error", onError);
      ws.on("close", onClose);
    } else {
      finish(new Error("INVALID_WS_API"));
    }
  });
}

async function tryLiveModels(text, voice, keys, stylePrompt, maxBudgetMs = 20000) {
  if (!keys.length) return { ok: false, error: "NO_KEYS" };

  const start = Math.floor(Math.random() * keys.length);
  let lastErr = "LIVE_FAIL";
  const deadline = Date.now() + maxBudgetMs;

  // Pass 1: try non-cooling (model, key) pairs across ALL keys
  // Pass 2: if everything is cooling briefly, still retry once if budget remains
  for (const ignoreCooldown of [false, true]) {
    for (const model of LIVE_MODELS) {
      for (let i = 0; i < keys.length; i++) {
        const remaining = deadline - Date.now();
        if (remaining < 3200) return { ok: false, error: lastErr };
        const key = keys[(start + i) % keys.length];
        if (!ignoreCooldown && isPairCooling(model, key)) continue;
        try {
          const data = await callGeminiLiveTts(key, model, text, voice, stylePrompt, Math.min(11500, remaining));
          lastLiveError = "none";
          lastSource = data.source;
          return { ok: true, data };
        } catch (e) {
          lastErr = e?.message || lastErr;
          lastLiveError = lastErr;
          const low = String(lastErr).toLowerCase();
          if (lastErr.includes("NO_WS_RUNTIME")) return { ok: false, error: lastErr };
          // Only cool THIS specific (model, key) pair — never lock out the other 3 keys!
          if (lastErr.includes("1011") || lastErr.includes("429") || low.includes("quota")) {
            coolPair(model, key, 15000);
          } else if (lastErr.includes("TIMEOUT")) {
            coolPair(model, key, 8000);
          }
          if (lastErr.includes("CLOSE_1007") || lastErr.includes("CLOSE_1008")) {
            coolPair(model, key, 60000);
            break;
          }
        }
      }
    }
  }
  return { ok: false, error: lastErr };
}

function buildTtsPrompt(text, stylePrompt) {
  return `Speak the following Hindi/Hinglish line verbatim in a ${stylePrompt}. Keep it human and conversational, never robotic or newsreader-like. Do not add extra words:\n${text}`;
}

async function callSingleGeminiTts(apiKey, model, text, voice, stylePrompt, timeoutMs = 4000) {
  const gRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildTtsPrompt(text, stylePrompt) }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          },
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    }
  );
  const data = await gRes.json();
  const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (gRes.ok && inline?.data) {
    // Wrap raw L16 PCM to WAV if needed for universal playback
    const mime = inline.mimeType || "audio/L16;rate=24000";
    if (mime.toLowerCase().includes("l16") || mime.toLowerCase().includes("pcm")) {
      const wavB64 = pcm24ToWavBase64([Buffer.from(inline.data, "base64")], 24000);
      return {
        audio: wavB64,
        mimeType: "audio/wav",
        source: `${model}:${voice.toLowerCase()}`,
      };
    }
    return {
      audio: inline.data,
      mimeType: mime,
      source: `${model}:${voice.toLowerCase()}`,
    };
  }
  const errMsg = data?.error?.message || `HTTP_${gRes.status}`;
  throw new Error(`${model}:${gRes.status}:${errMsg}`);
}

async function tryTtsModels(text, voice, keys, stylePrompt, maxBudgetMs = 5500) {
  if (!keys.length) return { ok: false, error: "NO_KEYS" };
  const deadline = Date.now() + maxBudgetMs;
  const start = Math.floor(Math.random() * keys.length);
  let lastErr = "GEMINI_TTS_FAIL";
  for (const model of TTS_MODELS) {
    for (let i = 0; i < keys.length; i++) {
      const remaining = deadline - Date.now();
      if (remaining < 1400) return { ok: false, error: lastErr };
      const key = keys[(start + i) % keys.length];
      if (isPairCooling(model, key)) continue;
      try {
        const data = await callSingleGeminiTts(key, model, text, voice, stylePrompt, Math.min(3500, remaining));
        return { ok: true, data };
      } catch (e) {
        lastErr = e?.message || lastErr;
        const low = String(lastErr).toLowerCase();
        if (lastErr.includes("429") || low.includes("quota")) coolPair(model, key, 20000);
        if (low.includes("abort") || low.includes("timeout") || lastErr.includes(":404:")) {
          if (lastErr.includes(":404:")) coolPair(model, key, 120000);
          break;
        }
      }
    }
  }
  return { ok: false, error: lastErr };
}

async function tryEdgeTts(text, style) {
  try {
    const mod = await import("msedge-tts");
    const MsEdgeTTS = mod.MsEdgeTTS || mod.default?.MsEdgeTTS;
    const OUTPUT_FORMAT = mod.OUTPUT_FORMAT || mod.default?.OUTPUT_FORMAT;
    if (!MsEdgeTTS || !OUTPUT_FORMAT) return null;

    const safeText = cleanForSpeech(text);
    if (!safeText) return null;

    const chosenEdge = hasDevanagari(safeText) ? EDGE_VOICE : EDGE_HINDI_FALLBACK;
    const tts = new MsEdgeTTS();
    await tts.setMetadata(
      chosenEdge,
      OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3 || OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );

    const { audioStream } = tts.toStream(safeText, { rate: style.rate, pitch: style.pitch });
    const chunks = [];
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("EDGE_TIMEOUT")), 6500);
      audioStream.on("data", (chunk) => chunks.push(chunk));
      audioStream.on("end", () => { clearTimeout(timer); resolve(); });
      audioStream.on("error", (err) => { clearTimeout(timer); reject(err); });
    });

    const buf = Buffer.concat(chunks);
    if (!buf || buf.byteLength < 200) return null;
    return {
      audio: buf.toString("base64"),
      mimeType: "audio/mpeg",
      source: chosenEdge === EDGE_VOICE ? "edge-swara-hd" : "edge-neerja-expressive",
    };
  } catch {
    return null;
  }
}

async function tryFreeHindiFallback(text) {
  try {
    const clean = cleanForSpeech(text).slice(0, 190).trim();
    if (!clean) return null;
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=hi&client=tw-ob&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const arrBuf = await res.arrayBuffer();
    if (!arrBuf || arrBuf.byteLength < 100) return null;
    return {
      audio: Buffer.from(arrBuf).toString("base64"),
      mimeType: "audio/mpeg",
      source: "free-hindi-backup",
    };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const keys = getGeminiKeys();

  if (req.method === "GET") {
    const style = getVoiceStyle("bold");
    const wsOk = !!(await getWebSocketClass());
    const edge = await tryEdgeTts("Hello ji, kaise ho aaj?", style);
    return res.status(200).json({
      version: "kore-live-v4",
      voice: "Kore (Gemini 2.5 Live Native Audio)",
      keysCount: keys.length,
      wsReady: wsOk,
      liveReady: keys.length > 0 && wsOk,
      ttsReady: keys.length > 0,
      edgeOk: !!edge,
      geminiOk: wsOk && keys.length > 0,
      lastSource,
      lastLiveError,
      source: wsOk && keys.length > 0 ? "live-kore-ready" : (edge ? edge.source : "FAILED"),
      error: lastLiveError !== "none" ? lastLiveError : null,
    });
  }

  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const cleanText = cleanForSpeech(body.text || "");
    if (!cleanText) return res.status(400).json({ error: "Empty text" });

    const style = getVoiceStyle(body.mode);

    const totalDeadline = Date.now() + 26000;

    // 1. PRIMARY: Gemini 2.5 Native Audio Live WebSocket (Kore — 1M TPM free, practically unlimited!)
    const live = await tryLiveModels(cleanText, style.voice, keys, style.prompt, 20000);
    if (live.ok) {
      res.setHeader("X-TTS-Source", live.data.source);
      return res.status(200).json(live.data);
    }

    // 2. SECONDARY: Normal Gemini TTS fallback (Kore — 3.8-lite / 3.1 / 3.8, capped to fit inside 18s client abort)
    const ttsBudget = Math.max(0, Math.min(5000, totalDeadline - Date.now() - 2500));
    const primary = ttsBudget >= 1400
      ? await tryTtsModels(cleanText, style.voice, keys, style.prompt, ttsBudget)
      : { ok: false, error: "BUDGET_SKIP" };
    if (primary.ok) {
      lastSource = primary.data.source;
      res.setHeader("X-TTS-Live-Skip", String(live.error || "").slice(0, 120));
      return res.status(200).json(primary.data);
    }

    // 3. LAST RESORT: Edge-TTS so Noor is never silent or robotic browser TTS
    const edge = await tryEdgeTts(cleanText, style);
    if (edge) {
      lastSource = edge.source;
      res.setHeader("X-TTS-Fallback-Reason", `${String(live.error || "").slice(0, 60)} | ${String(primary.error || "").slice(0, 60)}`);
      return res.status(200).json(edge);
    }

    const freeBackup = await tryFreeHindiFallback(cleanText);
    if (freeBackup) return res.status(200).json(freeBackup);

    return res.status(503).json({ error: live.error || primary.error || "All TTS providers unavailable" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}