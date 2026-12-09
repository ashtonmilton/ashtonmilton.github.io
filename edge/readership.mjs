const sources = new Set(["Direct or unknown", "Internal navigation", "Google", "Bing", "Baidu", "DuckDuckGo", "LinkedIn", "Instagram", "Facebook", "Reddit", "Wikipedia", "Other website"]);
const topics = new Set(["Asia", "Cities and Infrastructure", "Education", "Migration and Residency", "Welfare and Social Protection", "Work and Labour", "Gender and Care", "Inequality", "Public Policy and Governance", "Photography", "Public Health", "Other"]);
const outboundSources = new Set(["Google", "Bing", "Baidu", "DuckDuckGo", "LinkedIn", "Instagram", "Facebook", "Reddit", "Wikipedia", "Academic or public institution", "Other website"]);
const vitals = new Set(["LCP", "Layout shift sum", "Interaction latency"]);
const depths = new Set(["25%", "50%", "75%", "90%", "100%"]);
const pagePath = /^\/(?:[a-z0-9-]+\/){0,4}$/;
const filePath = /^\/(?:assets\/uploads|publications\/files)\/[a-z0-9._-]+$/i;
const sessionPattern = /^[a-f0-9-]{36}$/i;
const languagePattern = /^[a-z]{2,3}(?:-[A-Z]{2})?$/;
const campaignSources = new Set(["google", "bing", "baidu", "linkedin", "instagram", "facebook", "reddit", "newsletter", "university", "direct"]);

function audience(req, path) {
  const ua = (req.headers.get("User-Agent") || "").slice(0, 1024);
  const device = !ua ? "Unknown" : /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? "Tablet" : /Mobile|iPhone|iPod/i.test(ua) ? "Mobile" : "Desktop or other";
  const browser = /Edg(?:A|iOS)?\//i.test(ua) ? "Edge" : /Firefox\/|FxiOS\//i.test(ua) ? "Firefox" : /Chrome\/|CriOS\//i.test(ua) ? "Chrome" : /Safari\//i.test(ua) ? "Safari" : "Other or unknown";
  const lang = /^\/(zh|ja|th)\//.exec(path)?.[1] || "en";
  const verifiedBot = req.cf?.botManagement?.verifiedBot === true;
  return [device, browser, lang, verifiedBot ? "Verified crawler" : "Browser-enabled event"];
}

function boundedString(value, pattern, fallback = "Unknown") {
  return typeof value === "string" && value.length <= 100 && pattern.test(value) ? value : fallback;
}

export async function recordReadership(req, env) {
  const response = (status) => new Response(null, {status, headers: {"Cache-Control": "no-store"}});
  if (new URL(req.url).host !== "ashtonmilton.net" || req.method !== "POST" || req.headers.get("Origin") !== "https://ashtonmilton.net") return response(403);
  if (env.READERSHIP_ENABLED !== "on" || !env.READERSHIP_EVENTS || !env.READERSHIP_LIMIT) return response(404);
  if (req.headers.get("Sec-GPC") === "1" || req.headers.get("DNT") === "1") return response(204);
  if (!req.body || Number(req.headers.get("Content-Length")) > 768) return response(413);
  try {
    const limit = await env.READERSHIP_LIMIT.limit({key: req.headers.get("CF-Connecting-IP") || "unknown"});
    if (!limit.success) return response(429);
    const reader = req.body.getReader();
    const decoder = new TextDecoder();
    let raw = "", size = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 768) { await reader.cancel(); return response(413); }
      raw += decoder.decode(value, {stream: true});
    }
    const input = JSON.parse(raw + decoder.decode());
    const {kind, path, detail, value} = input;
    const valid = typeof path === "string" && path.length <= 150 && typeof detail === "string" && detail.length <= 100 && (
      (kind === "page" && pagePath.test(path) && sources.has(detail)) ||
      (kind === "work-click" && /^\/writing\/[a-z0-9-]+\/$/.test(path) && detail === "Work") ||
      (kind === "download" && filePath.test(path) && !path.includes("..") && detail === "Download") ||
      (kind === "search" && path === "/writing/" && topics.has(detail)) ||
      (kind === "engagement" && pagePath.test(path) && depths.has(detail)) ||
      (kind === "active-time" && pagePath.test(path) && detail === "Active viewing seconds" && Number.isInteger(value) && value >= 1 && value <= 1800) ||
      (kind === "navigate" && pagePath.test(path) && /^\/(?:[a-z0-9-]+\/){0,4}$/.test(detail)) ||
      (kind === "return" && /^\/writing\/[a-z0-9-]+\/$/.test(path) && detail === "Return to previously visited page") ||
      (["session-start", "session-exit"].includes(kind) && pagePath.test(path) && detail === (kind === "session-start" ? "Session start" : "Session exit")) ||
      (kind === "outbound" && pagePath.test(path) && outboundSources.has(detail)) ||
      (kind === "vital" && pagePath.test(path) && vitals.has(detail) && typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 120000)
    );
    if (!valid) return response(400);
    const sessionId = input.sessionId == null ? "" : input.sessionId;
    if (sessionId && (!sessionPattern.test(sessionId) || input.sessionConsent !== true)) return response(400);
    if (["navigate", "return", "session-start", "session-exit"].includes(kind) && !sessionId) return response(400);
    const country = /^[A-Z]{2}$/.test(req.cf?.country || "") ? req.cf.country : "Unknown";
    const pageLang = boundedString(input.pageLang, languagePattern, /^\/(zh|ja|th)\//.exec(path)?.[1] || "en");
    const preferredLang = boundedString(input.preferredLang, languagePattern);
    const referralHost = typeof input.referralHost === "string" && /^[a-z0-9.-]{1,100}$/.test(input.referralHost) ? input.referralHost : "";
    const campaign = typeof input.campaign === "string" && campaignSources.has(input.campaign) ? input.campaign : "";
    env.READERSHIP_EVENTS.writeDataPoint({
      indexes: [kind],
      blobs: [kind, path, detail, country, ...audience(req, path).slice(0, 3), preferredLang, referralHost, campaign, sessionId, audience(req, path)[3]],
      doubles: [kind === "vital" || kind === "active-time" ? value : 1]
    });
    return response(204);
  } catch { return response(400); }
}
