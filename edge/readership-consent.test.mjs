import assert from "node:assert/strict";
import test from "node:test";
import {runInNewContext} from "node:vm";
import {addReadershipConsent, readershipConsentClient} from "./readership-consent.mjs";

test("The opt-in script is only served on the public host and non-HTML responses are untouched", async () => {
  const url = new URL("https://ashtonmilton.net/_readership-client.js");
  const client = readershipConsentClient(new Request(url), url, true);
  assert.equal(client.status, 200);
  assert.match(await client.text(), /ashton_readership_preference_v1/);
  assert.equal(readershipConsentClient(new Request(url), url, false).status, 404);
  assert.equal(readershipConsentClient(new Request(url, {method:"POST"}), url, true).status, 404);
  const response = Response.json({});
  assert.equal(addReadershipConsent(new Request(url),url,response,true), response);
});

test("Basic readership defaults on only in the UK and honours opt-out and browser privacy", async () => {
  const url = new URL("https://ashtonmilton.net/_readership-client.js?v=4");
  async function run(country, initial, globalPrivacyControl = false) {
    const request = Object.assign(new Request(url), {cf:{country}});
    const response = readershipConsentClient(request,url,true,true);
    assert.equal(response.headers.get("Cache-Control"),"private, no-store");
    const events = [], listeners = {}, attrs = {}, button = {setAttribute:(k,v) => {attrs[k] = v;}};
    let preference = initial;
    const controls = {dataset:{},querySelector: (s) => s === '[role="switch"]' ? button : null,
      addEventListener: (k, fn) => {listeners[k] = fn;}};
    runInNewContext(await response.text(), {
      URL, navigator:{globalPrivacyControl,language:"en-GB"}, location:{href:"https://ashtonmilton.net/writing/",hostname:"ashtonmilton.net",pathname:"/writing/"},
      localStorage:{getItem:() => preference, setItem:(_, value) => {preference = value;}},
      document:{documentElement:{dataset:{}},querySelector:(s) => s === "#analytics-preference" ? controls :
        s.includes("readership-events") ? {content:"on"} : null, addEventListener:(k,fn) => {listeners[k] = fn;}},
      fetch:async (_, request) => {events.push(JSON.parse(request.body)); return {ok:true};}
    });
    listeners["work-search-topic"]({detail:"Asia"});
    return {events,attrs,toggle() {listeners.click({target:{closest:(s) => s === '[role="switch"]' ? button : null}});
      listeners["work-search-topic"]({detail:"Education"}); return preference;}};
  }
  const british = await run("GB");
  assert.deepEqual(british.events.map(({kind})=>kind),["page","search"]);
  assert.equal(british.attrs["aria-checked"],"true");
  assert.equal(british.toggle(),"off");
  assert.equal(british.attrs["aria-checked"],"false");
  assert.equal(british.events.length,2);
  assert.equal((await run("GB","off")).events.length,0);
  const protectedBrowser = await run("GB",null,true);
  assert.equal(protectedBrowser.attrs["aria-disabled"],"true");
  protectedBrowser.toggle();
  assert.equal(protectedBrowser.events.length,0);
  assert.equal((await run("FR")).events.length,0);
  assert.deepEqual((await run("FR","allow")).events.map(({kind})=>kind),["page","search"]);
  const french = await run("FR");
  assert.equal(french.toggle(),"basic");
  assert.deepEqual(french.events.map(({kind})=>kind),["page","search"]);
});

test("Tab-level navigation is silent until its separate opt-in", async () => {
  const url = new URL("https://ashtonmilton.net/_readership-client.js?v=4");
  const response = readershipConsentClient(new Request(url),url,true);
  const events = [], documentListeners = {}, session = new Map(), button = {setAttribute(){}}, checkbox = {checked:false};
  const controls = {dataset:{},querySelector:(selector) => selector === '[role="switch"]' ? button : null, addEventListener(){}};
  const document = {documentElement:{dataset:{},lang:"en-GB"},visibilityState:"visible",head:{append(){}},
    querySelector:(selector) => selector === "#analytics-preference" ? controls : selector === "#session-analytics-opt-in" ? {hidden:true,querySelector:() => checkbox} : selector.includes("readership-events") ? {content:"on"} : null,
    addEventListener:(name,listener) => {documentListeners[name] = listener;}};
  const local = new Map([["ashton_readership_preference_v1","basic"]]);
  runInNewContext(await response.text(), {
    URL, navigator:{language:"en-GB"}, location:{href:"https://ashtonmilton.net/writing/",origin:"https://ashtonmilton.net",hostname:"ashtonmilton.net",pathname:"/writing/"}, document,
    localStorage:{getItem:(key) => local.get(key),setItem:(key,value) => local.set(key,value)},
    sessionStorage:{getItem:(key) => session.get(key) || null,setItem:(key,value) => session.set(key,value),removeItem:(key) => session.delete(key)},
    crypto:{randomUUID:() => "123e4567-e89b-42d3-a456-426614174000"},setInterval:() => 1,clearInterval(){},addEventListener(){},
    fetch:async (_,request) => {events.push(JSON.parse(request.body));return {ok:true};}
  });
  assert.deepEqual(events.map(({kind}) => kind),["page"]);
  assert.equal(events[0].sessionId,undefined);
  checkbox.checked = true;
  documentListeners.change({target:checkbox});
  assert.equal(events.at(-1).kind,"session-start");
  assert.equal(events.at(-1).sessionId,"123e4567-e89b-42d3-a456-426614174000");
  const link = {origin:"https://ashtonmilton.net",pathname:"/research/",matches:() => false};
  documentListeners.click({target:{closest:(selector) => selector === "a[href]" ? link : null}});
  assert.equal(events.at(-1).kind,"navigate");
  assert.equal(events.at(-1).sessionConsent,true);
});
