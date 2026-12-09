const reports = [
  ["Page Views by Day", "toDate(timestamp)", "blob1 = 'page'", "COUNT(*)"],
  ["Page Views by Week", "toStartOfWeek(timestamp)", "blob1 = 'page'", "COUNT(*)"],
  ["Page Views by Month", "toStartOfMonth(timestamp)", "blob1 = 'page'", "COUNT(*)"],
  ["Most Viewed Pages", "blob2", "blob1 = 'page'", "COUNT(*)"],
  ["Most Viewed Publications", "blob2", "blob1 = 'page' AND blob2 LIKE '/writing/%' AND blob2 != '/writing/'", "COUNT(*)"],
  ["Reader Countries", "blob4", "blob1 = 'page'", "COUNT(*)"],
  ["Devices", "blob5", "blob1 = 'page'", "COUNT(*)"],
  ["Browsers", "blob6", "blob1 = 'page'", "COUNT(*)"],
  ["Page Language", "blob7", "blob1 = 'page'", "COUNT(*)"],
  ["Browser Language", "blob8", "blob1 = 'page'", "COUNT(*)"],
  ["Referral Sources", "blob3", "blob1 = 'page'", "COUNT(*)"],
  ["Referring Domains", "blob9", "blob1 = 'page' AND blob9 != ''", "COUNT(*)"],
  ["Campaign Sources", "blob10", "blob1 = 'page' AND blob10 != ''", "COUNT(*)"],
  ["Traffic Classification", "blob12", "blob1 = 'page'", "COUNT(*)"],
  ["Publication Clicks", "blob2", "blob1 = 'work-click'", "COUNT(*)"],
  ["Download Link Clicks", "blob2", "blob1 = 'download'", "COUNT(*)"],
  ["Work Search Topics", "blob3", "blob1 = 'search'", "COUNT(*)"],
  ["Scroll Depth", "blob3", "blob1 = 'engagement'", "COUNT(*)"],
  ["Outbound Link Clicks", "blob3", "blob1 = 'outbound'", "COUNT(*)"],
  ["Average Active Viewing Seconds", "blob1", "blob1 = 'active-time'", "AVG(double1)"],
  ["Page Performance Signals", "blob3", "blob1 = 'vital'", "AVG(double1)"],
  ["Opted-in Session Starts", "blob1", "blob1 = 'session-start' AND blob11 != ''", "COUNT(DISTINCT blob11)"],
  ["Session Entry Pages", "blob2", "blob1 = 'session-start' AND blob11 != ''", "COUNT(DISTINCT blob11)"],
  ["Opted-in Return Visits", "blob2", "blob1 = 'return' AND blob11 != ''", "COUNT(*)"],
  ["Internal Navigation", "blob3", "blob1 = 'navigate' AND blob11 != ''", "COUNT(*)"],
  ["Apparent Session Exit Pages", "blob2", "blob1 = 'session-exit' AND blob11 != ''", "COUNT(*)"],
  ["Event Totals", "blob1", "blob1 IN ('page','work-click','download','search','engagement','outbound','vital','active-time','session-start','session-exit','navigate','return')", "COUNT(*)"],
];

const validDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export function readershipRange(params = {}, now = new Date()) {
  const allowed = [1, 7, 30, 90];
  const period = allowed.includes(Number(params.period)) ? Number(params.period) : 30;
  const from = params.from || "", to = params.to || "";
  if (validDate(from) && validDate(to)) {
    const start = new Date(`${from}T00:00:00Z`), end = new Date(`${to}T00:00:00Z`);
    const span = Math.floor((end - start) / 86400000) + 1;
    const latest = new Date(now); latest.setUTCHours(0, 0, 0, 0);
    const oldest = new Date(latest.getTime() - 89 * 86400000);
    if (span >= 1 && span <= 90 && end <= latest && start >= oldest) return {from, to, days: span, label: `${from} to ${to}`};
  }
  if (period === 1) {
    const today = now.toISOString().slice(0, 10);
    return {from:today,to:today,days:1,label:"Today"};
  }
  return {days: period, label: `Last ${period} days`};
}

export async function readership(env, requested = {}) {
  const binding = typeof env.ANALYTICS_SQL?.query === "function";
  const legacy = /^[a-f0-9]{32}$/i.test(env.CF_ACCOUNT_ID || "") && env.READERSHIP_READ_TOKEN;
  if (!binding && !legacy) return undefined;
  const range = typeof requested === "number" ? readershipRange({period: requested}) : readershipRange(requested);
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`;
  const timeClause = range.from ? `timestamp >= toDateTime('${range.from} 00:00:00') AND timestamp < toDateTime('${new Date(new Date(`${range.to}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10)} 00:00:00')` : `timestamp >= NOW() - INTERVAL '${range.days}' DAY`;
  const data = await Promise.all(reports.map(async ([title, dimension, where, aggregate]) => {
    try {
      const sort = title === "Page Views by Day" ? "label ASC" : "total DESC";
      const limit = title === "Page Views by Day" ? range.days + 1 : 25;
      const query = `SELECT ${dimension} AS label, ${aggregate} AS total FROM events.analyticsEngine.ashton_readership WHERE ${timeClause} AND ${where} GROUP BY label ORDER BY ${sort} LIMIT ${limit}`;
      if (binding) {
        const result = await env.ANALYTICS_SQL.query({query});
        return {title, rows: Array.isArray(result.data) ? result.data : undefined};
      }
      const response = await fetch(endpoint, {method:"POST", headers:{Authorization:`Bearer ${env.READERSHIP_READ_TOKEN}`, "Content-Type":"text/plain"}, body:`${query} FORMAT JSON`, redirect:"manual", signal:AbortSignal.timeout(5000)});
      if (!response.ok) return {title};
      const {data: rows} = await response.json();
      return {title, rows: Array.isArray(rows) ? rows : undefined};
    } catch { return {title}; }
  }));
  return {...range, reports:data};
}
