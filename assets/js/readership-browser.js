export function startReadership(defaultBasic = false) {
  const token = document.querySelector("meta[name='web-analytics-token']")?.content;
  const readership = document.querySelector("meta[name='readership-events']")?.content === "on";
  const controls = document.querySelector("#analytics-preference");
  if (!token && !readership) return;
  const privateSignal = navigator.globalPrivacyControl || navigator.doNotTrack === "1";
  if (document.documentElement.dataset.readershipBound) return;
  document.documentElement.dataset.readershipBound = "true";
  const key = readership ? "ashton_readership_preference_v1" : "ashton_analytics_preference";
  const sessionKey = "ashton_readership_session_optin_v1";
  const sessionIdKey = "ashton_readership_session_id_v1";
  const sessionStartedKey = "ashton_readership_session_started_v1";
  const sessionLastSeenKey = "ashton_readership_session_last_seen_v1";
  const seenKey = "ashton_readership_seen_pages_v1";
  let preference;
  try { preference = localStorage.getItem(key); } catch { return; }
  const basic = () => readership && !privateSignal && (preference === "allow" || preference === "basic" || (defaultBasic && preference !== "off"));
  const active = () => !privateSignal && (basic() || preference === "allow");
  const enhanced = () => {
    if (!basic()) return false;
    try { return sessionStorage.getItem(sessionKey) === "yes"; } catch { return false; }
  };
  const ensureSession = () => {
    if (!enhanced()) return "";
    try {
      let id = sessionStorage.getItem(sessionIdKey);
      const lastSeen = Number(sessionStorage.getItem(sessionLastSeenKey) || 0);
      let created = false;
      if (id && lastSeen && Date.now() - lastSeen > 30 * 60 * 1000) {
        sessionStorage.removeItem(sessionIdKey);
        sessionStorage.removeItem(sessionStartedKey);
        sessionStorage.removeItem(seenKey);
        id = "";
      }
      if (!id) { id = crypto.randomUUID(); sessionStorage.setItem(sessionIdKey, id); created = true; }
      sessionStorage.setItem(sessionLastSeenKey, String(Date.now()));
      return {id, created};
    } catch { return null; }
  };
  const currentSession = () => ensureSession()?.id || "";
  const lang = (value) => /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(value || "") ? value : "";
  const pageLang = lang(document.documentElement.lang) || "en";
  const preferredLang = lang(navigator.language) || "";
  function campaignSource() {
    const value = new URL(location.href).searchParams.get("utm_source")?.toLowerCase().slice(0, 24);
    return ["google", "bing", "baidu", "linkedin", "instagram", "facebook", "reddit", "newsletter", "university", "direct"].includes(value) ? value : "";
  }
  const campaign = campaignSource();
  function safeHost(value) {
    try {
      const host = new URL(value).hostname.toLowerCase().replace(/^www\./, "");
      return host.length <= 100 && /^[a-z0-9.-]+$/.test(host) ? host : "";
    } catch { return ""; }
  }
  function source() {
    let host;
    try { host = new URL(document.referrer).hostname.toLowerCase(); } catch { return {category:"Direct or unknown", host:""}; }
    if (host === location.hostname) return {category:"Internal navigation", host:""};
    if (/(^|\.)google\.(?:com|co\.[a-z]{2}|[a-z]{2}|com\.[a-z]{2})$/.test(host)) return {category:"Google", host:safeHost(document.referrer)};
    const known = {"bing.com":"Bing", "baidu.com":"Baidu", "duckduckgo.com":"DuckDuckGo", "linkedin.com":"LinkedIn", "instagram.com":"Instagram", "facebook.com":"Facebook", "reddit.com":"Reddit", "wikipedia.org":"Wikipedia"};
    return {category:Object.entries(known).find(([domain]) => host === domain || host.endsWith("." + domain))?.[1] || "Other website", host:safeHost(document.referrer)};
  }
  function send(kind, path, detail, options = {}) {
    if (!basic()) return Promise.resolve(false);
    const payload = {kind, path, detail, pageLang, preferredLang, referralHost:options.referralHost || "", campaign, ...(options.value === undefined ? {} : {value:options.value})};
    const sessionId = options.session ? currentSession() : "";
    if (sessionId) Object.assign(payload, {sessionId, sessionConsent:true});
    return fetch("/_readership", {method:"POST", credentials:"omit", keepalive:true, headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload)})
      .then((response) => response.ok).catch(() => false);
  }
  function readSeen() { try { return new Set(JSON.parse(sessionStorage.getItem(seenKey) || "[]")); } catch { return new Set(); } }
  function remember(path) { try { const seen = readSeen(); seen.add(path); sessionStorage.setItem(seenKey, JSON.stringify([...seen].slice(-40))); } catch { /* Session analytics is optional. */ } }

  let lastTopic;
  let navigationPending = false;
  globalThis.addEventListener?.("popstate", () => { navigationPending = true; });
  document.addEventListener("work-search-topic", ({detail}) => {
    if (lastTopic === detail || !basic()) return;
    lastTopic = detail;
    send("search", "/writing/", detail);
  });
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.("a[href]");
    if (!link) return;
    if (link.origin !== location.origin) {
      navigationPending = true;
      const host = safeHost(link.href);
      const academic = /\.(?:edu|ac\.[a-z]{2}|gov|gov\.[a-z]{2})$/.test(host) || /^(?:doi\.org|who\.int|worldbank\.org|oecd\.org|un\.org)$/.test(host);
      const known = {"google.com":"Google","bing.com":"Bing","baidu.com":"Baidu","duckduckgo.com":"DuckDuckGo","linkedin.com":"LinkedIn","instagram.com":"Instagram","facebook.com":"Facebook","reddit.com":"Reddit","wikipedia.org":"Wikipedia"};
      const category = academic ? "Academic or public institution" : Object.entries(known).find(([domain]) => host === domain || host.endsWith(`.${domain}`))?.[1] || "Other website";
      send("outbound", location.pathname, category);
      return;
    }
    if (/^\/writing\/[a-z0-9-]+\/$/.test(link.pathname)) send("work-click", link.pathname, "Work");
    if (/^\/(?:assets\/uploads|publications\/files)\//.test(link.pathname) && /\.(pdf|csv|docx|xlsx|pptx)$/i.test(link.pathname)) send("download", link.pathname, "Download");
    if (link.pathname !== location.pathname && /^\/(?:[a-z0-9-]+\/){0,4}$/.test(link.pathname)) {
      navigationPending = true;
      send("navigate", location.pathname, link.pathname, {session:true});
      if (enhanced() && readSeen().has(link.pathname)) send("return", link.pathname, "Return to previously visited page", {session:true});
    }
  });

  let recorded = false;
  function start() {
    if (!recorded) {
      recorded = true;
      const referral = source();
      send("page", location.pathname, referral.category, {referralHost:referral.host})?.then((accepted) => {
        if (controls) controls.dataset.readershipStatus = accepted ? "accepted" : "unavailable";
      });
      const session = ensureSession();
      if (session && (session.created || sessionStorage.getItem(sessionStartedKey) !== "yes")) {
        send("session-start", location.pathname, "Session start", {session:true});
        sessionStorage.setItem(sessionStartedKey, "yes");
      }
      const reached = new Set();
      const measureDepth = () => {
        const height = Math.max(Number(document.documentElement.scrollHeight) || 0, Number(document.body?.scrollHeight) || 0);
        if (!height) return;
        const viewport = Number(globalThis.innerHeight) || Number(document.documentElement.clientHeight) || 1;
        const progress = ((Number(globalThis.scrollY) || 0) + viewport) / Math.max(height, viewport);
        for (const level of [25, 50, 75, 90, 100]) if (progress >= level / 100 && !reached.has(level)) {
          reached.add(level);
          send("engagement", location.pathname, `${level}%`);
        }
      };
      globalThis.addEventListener?.("scroll", measureDepth, {passive:true});
      globalThis.addEventListener?.("resize", measureDepth, {passive:true});
      measureDepth();

      let activeSeconds = 0, lastTick = Date.now(), lastActivity = Date.now();
      const noteActivity = () => { lastActivity = Date.now(); };
      for (const eventName of ["pointerdown", "keydown", "scroll", "touchstart"]) document.addEventListener(eventName, noteActivity, {passive:true});
      const timer = globalThis.setInterval?.(() => {
        const now = Date.now();
        if (document.visibilityState === "visible" && now - lastActivity < 60000) activeSeconds += Math.min(30, (now - lastTick) / 1000);
        lastTick = now;
        if (enhanced() && document.visibilityState === "visible" && now - lastActivity < 60000) ensureSession();
      }, 15000);
      const flushTime = () => {
        if (timer) globalThis.clearInterval(timer);
        const seconds = Math.min(1800, Math.floor(activeSeconds));
        if (seconds > 0) send("active-time", location.pathname, "Active viewing seconds", {value:seconds});
      };
      globalThis.addEventListener?.("pagehide", flushTime, {once:true});
      const observed = {LCP:0, "Layout shift sum":0, "Interaction latency":0};
      const observe = (type, callback, options = {}) => { try { new PerformanceObserver(callback).observe({type, buffered:true, ...options}); } catch { /* PerformanceObserver support varies. */ } };
      observe("largest-contentful-paint", (list) => { const last = list.getEntries().at(-1); if (last) observed.LCP = last.startTime; });
      observe("layout-shift", (list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) observed["Layout shift sum"] += entry.value; });
      observe("event", (list) => { for (const entry of list.getEntries()) observed["Interaction latency"] = Math.max(observed["Interaction latency"], entry.duration); }, {durationThreshold:16});
      globalThis.addEventListener?.("pagehide", () => {
        for (const [metric, value] of Object.entries(observed)) if (value > 0) send("vital", location.pathname, metric, {value});
        if (enhanced()) {
          if (!navigationPending) send("session-exit", location.pathname, "Session exit", {session:true});
          remember(location.pathname);
        }
      }, {once:true});
      if (enhanced()) remember(location.pathname);
    }
    if (privateSignal || preference !== "allow" || !token || document.querySelector("#web-analytics-beacon")) return;
    const script = document.createElement("script");
    script.id = "web-analytics-beacon";
    script.src = "https://static.cloudflareinsights.com/beacon.min.js";
    script.dataset.cfBeacon = JSON.stringify({token});
    script.async = true;
    document.head.append(script);
  }
  if (!controls) return;
  controls.hidden = false;
  const status = controls.querySelector("[role=status]");
  const toggle = controls.querySelector('[role="switch"]');
  const sessionControl = document.querySelector("#session-analytics-opt-in");
  const sessionInput = sessionControl?.querySelector("input[type=checkbox]");
  try { if (sessionInput) sessionInput.checked = basic() && sessionStorage.getItem(sessionKey) === "yes"; } catch { /* Keep default off. */ }
  function updateControls() {
    if (toggle) {
      toggle.setAttribute("aria-checked", String(active()));
      if (privateSignal) { toggle.setAttribute("aria-disabled", "true"); toggle.title = "Analytics is off because of your browser privacy settings."; }
    }
    if (sessionControl) sessionControl.hidden = !active();
    if (status) status.textContent = active() ? "Analytics is on for this browser." : "Analytics is off for this browser.";
  }
  updateControls();
  if (basic() || (!privateSignal && preference === "allow")) start();
  document.addEventListener("change", (event) => {
    if (!sessionInput || event.target !== sessionInput || privateSignal) return;
    try {
      if (sessionInput.checked && basic()) {
        sessionStorage.setItem(sessionKey, "yes");
        ensureSession();
        send("session-start", location.pathname, "Session start", {session:true});
        sessionStorage.setItem(sessionStartedKey, "yes");
        remember(location.pathname);
      }
      else {
        sessionStorage.removeItem(sessionKey);
        sessionStorage.removeItem(sessionIdKey);
        sessionStorage.removeItem(sessionStartedKey);
        sessionStorage.removeItem(sessionLastSeenKey);
        sessionStorage.removeItem(seenKey);
      }
    } catch { sessionInput.checked = false; }
  });
  controls.addEventListener("click", (event) => {
    if (event.target.closest("[data-analytics-details]")) {
      const details = document.querySelector("details#privacy");
      if (details) details.open = true;
    }
    const choice = toggle && event.target.closest('[role="switch"]') === toggle ? active() ? "off" : readership ? "basic" : "allow" : event.target.closest("button[data-choice]")?.dataset.choice;
    if (!choice || privateSignal) return;
    try { localStorage.setItem(key, choice); } catch { return; }
    preference = choice;
    if (choice === "off") {
      try { sessionStorage.removeItem(sessionKey); sessionStorage.removeItem(sessionIdKey); sessionStorage.removeItem(sessionStartedKey); sessionStorage.removeItem(sessionLastSeenKey); sessionStorage.removeItem(seenKey); } catch { /* No storage access. */ }
    }
    updateControls();
    if (choice === "off" && document.querySelector("#web-analytics-beacon")) location.reload();
    if (choice !== "off") start();
  });
}
