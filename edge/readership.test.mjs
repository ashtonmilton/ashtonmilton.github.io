import assert from "node:assert/strict";
import test from "node:test";
import {recordReadership} from "./readership.mjs";

const envWith = (writes) => ({READERSHIP_ENABLED:"on", READERSHIP_EVENTS:{writeDataPoint:(row) => writes.push(row)}, READERSHIP_LIMIT:{limit:async () => ({success:true})}});
const post = (env, body, cf = {}) => {
  const req = new Request("https://ashtonmilton.net/_readership", {method:"POST",headers:{Origin:"https://ashtonmilton.net"},body:JSON.stringify(body)});
  Object.defineProperty(req,"cf",{value:cf});
  return recordReadership(req,env);
};

test("Readership accepts coarse events and stores no identity or typed search text", async () => {
  const writes = [], env = envWith(writes);
  assert.equal((await post({}, {kind:"search",path:"/writing/",detail:"Education"})).status,404);
  assert.equal((await recordReadership(new Request("https://other.example/_readership",{method:"POST",headers:{Origin:"https://another.example"},body:"{}"}),env)).status,403);
  assert.equal((await post(env,{kind:"search",path:"/writing/",detail:"name@example.test"})).status,400);
  assert.equal((await post(env,{kind:"search",path:"/writing/?private=term",detail:"Education"})).status,400);
  assert.equal((await post(env,{kind:"search",path:"/writing/",detail:"x".repeat(900)})).status,413);
  assert.equal((await post(env,{kind:"page",path:"/zh/about/",detail:"Google",pageLang:"zh-CN",preferredLang:"zh-CN",referralHost:"google.com",campaign:"university"},{country:"CN"})).status,204);
  assert.deepEqual(writes[0].blobs,["page","/zh/about/","Google","CN","Unknown","Other or unknown","zh","zh-CN","google.com","university","","Browser-enabled event"]);
  assert.equal(JSON.stringify(writes).includes("private=term"),false);
});

test("Reading, navigation, session and performance events enforce event-specific bounds", async () => {
  const writes = [], env = envWith(writes), sid = "123e4567-e89b-42d3-a456-426614174000";
  assert.equal((await post(env,{kind:"engagement",path:"/writing/essay/",detail:"25%"})).status,204);
  assert.equal((await post(env,{kind:"engagement",path:"/writing/essay/",detail:"100%"})).status,204);
  assert.equal((await post(env,{kind:"active-time",path:"/writing/essay/",detail:"Active viewing seconds",value:94})).status,204);
  assert.equal((await post(env,{kind:"active-time",path:"/writing/essay/",detail:"Active viewing seconds",value:99999})).status,400);
  assert.equal((await post(env,{kind:"navigate",path:"/writing/essay/",detail:"/research/",sessionId:sid,sessionConsent:true})).status,204);
  assert.equal((await post(env,{kind:"navigate",path:"/writing/essay/",detail:"/research/"})).status,400);
  assert.equal((await post(env,{kind:"return",path:"/writing/essay/",detail:"Return to previously visited page",sessionId:sid,sessionConsent:true})).status,204);
  assert.equal((await post(env,{kind:"session-start",path:"/",detail:"Session start",sessionId:sid})).status,400);
  assert.equal((await post(env,{kind:"session-start",path:"/",detail:"Session start",sessionId:sid,sessionConsent:true},{botManagement:{verifiedBot:true}})).status,204);
  assert.equal(writes.at(-1).blobs[11],"Verified crawler");
  assert.equal((await post(env,{kind:"outbound",path:"/contact/",detail:"Academic or public institution"})).status,204);
  assert.equal((await post(env,{kind:"vital",path:"/writing/essay/",detail:"LCP",value:1420.5})).status,204);
  assert.equal((await post(env,{kind:"vital",path:"/writing/essay/",detail:"INP",value:12})).status,400);
});

test("Global privacy signals bypass collection", async () => {
  const writes = [], env = envWith(writes);
  const req = new Request("https://ashtonmilton.net/_readership",{method:"POST",headers:{Origin:"https://ashtonmilton.net","Sec-GPC":"1"},body:"{}"});
  assert.equal((await recordReadership(req,env)).status,204);
  assert.equal(writes.length,0);
});
