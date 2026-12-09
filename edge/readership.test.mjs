import assert from "node:assert/strict";
import test from "node:test";
import {recordReadership} from "./readership.mjs";

test("Optional readership accepts only coarse validated events and never stores identity or search text", async () => {
  const writes = [];
  const env = {READERSHIP_ENABLED: "on", READERSHIP_EVENTS: {writeDataPoint: (row) => writes.push(row)}, READERSHIP_LIMIT: {limit: async () => ({success: true})}};
  const req = (body, source = "https://ashtonmilton.net") => new Request("https://ashtonmilton.net/_readership", {method: "POST", headers: {Origin: source}, body: JSON.stringify(body)});
  const event = {kind: "search", path: "/writing/", detail: "Education"};
  assert.equal((await recordReadership(req(event), {})).status, 404);
  assert.equal((await recordReadership(req(event, "https://another.example"), env)).status, 403);
  assert.equal((await recordReadership(req({...event, detail: "name@example.test"}), env)).status, 400);
  assert.equal((await recordReadership(req({...event, path: "/writing/?private=term"}), env)).status, 400);
  assert.equal((await recordReadership(req({...event, detail: "x".repeat(900)}), env)).status, 413);
  assert.equal((await recordReadership(req(event), env)).status, 204);
  assert.deepEqual(writes, [{indexes: ["search"], blobs: ["search", "/writing/", "Education", "Unknown", "Unknown", "Other or unknown", "en"], doubles: [1]}]);
});

test("Engagement, outbound and performance events accept only bounded coarse values", async () => {
  const writes = [];
  const env = {READERSHIP_ENABLED:"on",READERSHIP_EVENTS:{writeDataPoint:(row)=>writes.push(row)},READERSHIP_LIMIT:{limit:async()=>({success:true})}};
  const post = (body) => recordReadership(new Request("https://ashtonmilton.net/_readership",{method:"POST",headers:{Origin:"https://ashtonmilton.net"},body:JSON.stringify(body)}),env);
  assert.equal((await post({kind:"engagement",path:"/writing/an-essay/",detail:"90%"})).status,204);
  assert.equal((await post({kind:"outbound",path:"/contact/",detail:"LinkedIn"})).status,204);
  assert.equal((await post({kind:"vital",path:"/writing/an-essay/",detail:"LCP",value:1420.5})).status,204);
  assert.equal((await post({kind:"vital",path:"/writing/an-essay/",detail:"INP",value:12})).status,400);
  assert.equal((await post({kind:"vital",path:"/writing/an-essay/",detail:"LCP",value:Infinity})).status,400);
  assert.equal((await post({kind:"engagement",path:"/writing/an-essay/",detail:"Reader Ashton"})).status,400);
  assert.equal(writes[2].doubles[0],1420.5);
  assert.equal(writes[2].blobs[2],"LCP");
});
