const reports = [
  ["Page Views by Day", "toDate(timestamp)", "blob1 = 'page'", "COUNT(*)"],
  ["Most Viewed Pages", "blob2", "blob1 = 'page'", "COUNT(*)"],
  ["Most Read Publications", "blob2", "blob1 = 'page' AND blob2 LIKE '/writing/%' AND blob2 != '/writing/'", "COUNT(*)"],
  ["Reader Countries", "blob4", "blob1 = 'page'", "COUNT(*)"],
  ["Devices", "blob5", "blob1 = 'page'", "COUNT(*)"],
  ["Browsers", "blob6", "blob1 = 'page'", "COUNT(*)"],
  ["Language Editions", "blob7", "blob1 = 'page'", "COUNT(*)"],
  ["Referral Sources", "blob3", "blob1 = 'page'", "COUNT(*)"],
  ["Publication Clicks", "blob2", "blob1 = 'work-click'", "COUNT(*)"],
  ["Downloads", "blob2", "blob1 = 'download'", "COUNT(*)"],
  ["Work Search Topics", "blob3", "blob1 = 'search'", "COUNT(*)"],
  ["Reading Depth Events", "blob3", "blob1 = 'engagement'", "COUNT(*)"],
  ["Outbound Link Clicks", "blob3", "blob1 = 'outbound'", "COUNT(*)"],
  ["Web Vital Averages", "blob3", "blob1 = 'vital'", "AVG(double1)"],
  ["Event Totals", "blob1", "blob1 IN ('page','work-click','download','search','engagement','outbound','vital')", "COUNT(*)"],
];

export async function readership(env, requestedDays = 30) {
  const binding = typeof env.ANALYTICS_SQL?.query === "function";
  const legacy = /^[a-f0-9]{32}$/i.test(env.CF_ACCOUNT_ID || "") && env.READERSHIP_READ_TOKEN;
  if (!binding && !legacy) return undefined;
  const days = [7, 30, 90].includes(Number(requestedDays)) ? Number(requestedDays) : 30;
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`;
  return Promise.all(reports.map(async ([title, dimension, where, aggregate]) => {
    try {
      const clauses = `WHERE timestamp >= NOW() - INTERVAL '${days}' DAY AND ${where} GROUP BY label ORDER BY ${title === "Page Views by Day" ? "label ASC" : "total DESC"} LIMIT ${title === "Page Views by Day" ? days + 1 : 25}`;
      const rows = (data) => Array.isArray(data) ? data : undefined;
      if (binding) {
        const {data} = await env.ANALYTICS_SQL.query({query: `SELECT ${dimension} AS label, ${aggregate} AS total FROM events.analyticsEngine.ashton_readership ${clauses}`});
        return {title, rows: rows(data)};
      }
      const query = `SELECT ${dimension} AS label, ${aggregate} AS total FROM ashton_readership ${clauses} FORMAT JSON`;
      const response = await fetch(endpoint, {method: "POST", headers: {Authorization: `Bearer ${env.READERSHIP_READ_TOKEN}`, "Content-Type": "text/plain"},
        body: query, redirect: "manual", signal: AbortSignal.timeout(5000)});
      if (!response.ok) return {title};
      const {data} = await response.json();
      return {title, rows: rows(data)};
    } catch { return {title}; }
  })).then((data) => ({days, reports: data}));
}
