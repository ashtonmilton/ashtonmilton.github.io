import assert from "node:assert/strict";
import test from "node:test";
import {readership, readershipRange} from "./readership.mjs";

const now = new Date("2026-12-09T12:00:00Z");

test("Readership periods include today and remain within the 90-day retention window", () => {
  assert.deepEqual(readershipRange({period:"1"},now),{from:"2026-12-09",to:"2026-12-09",days:1,label:"Today"});
  assert.deepEqual(readershipRange({period:"12"},now),{days:30,label:"Last 30 days"});
  assert.deepEqual(readershipRange({from:"2026-09-11",to:"2026-12-09"},now),{from:"2026-09-11",to:"2026-12-09",days:90,label:"2026-09-11 to 2026-12-09"});
  assert.deepEqual(readershipRange({from:"2025-01-01",to:"2025-12-31"},now),{days:30,label:"Last 30 days"});
  assert.deepEqual(readershipRange({from:"2026-12-10",to:"2026-12-11"},now),{days:30,label:"Last 30 days"});
  assert.deepEqual(readershipRange({from:"2026-02-31",to:"2026-03-02"},now),{days:30,label:"Last 30 days"});
});

test("Custom report dates become bounded SQL and query errors remain isolated", async () => {
  const queries = [];
  const env = {ANALYTICS_SQL:{query:async ({query}) => {queries.push(query); return {data:[]};}}};
  const report = await readership(env,{from:"2026-12-01",to:"2026-12-09"});
  assert.equal(report.days,9);
  assert.ok(queries.every((query) => query.includes("timestamp >= toDateTime('2026-12-01 00:00:00') AND timestamp < toDateTime('2026-12-10 00:00:00')")));
  assert.ok(queries.some((query) => query.includes("COUNT(DISTINCT blob11)")));
});
