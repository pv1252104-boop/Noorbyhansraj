export default async function handler(req, res) {
  const q = String((req.query && req.query.q) || "").trim();
  if (!q) return res.status(400).json({ ok: false, error: "Missing query q" });
  try {
    const url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(q + " song");
    const r = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "hi-IN,hi;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(8000),
    });
    const html = await r.text();
    const idMatch = html.match(/"videoId":"([A-Za-z0-9_-]{11})"/);
    if (!idMatch) return res.status(404).json({ ok: false, error: "No song found" });
    const videoId = idMatch[1];
    let title = q;
    const blockStart = html.indexOf('"videoId":"' + videoId + '"');
    if (blockStart !== -1) {
      const slice = html.slice(blockStart, blockStart + 600);
      const tMatch = slice.match(/"title":\{"runs":\[\{"text":"([^"]+)"/);
      if (tMatch && tMatch[1]) title = tMatch[1];
    }
    return res.status(200).json({ ok: true, videoId, title });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
}
