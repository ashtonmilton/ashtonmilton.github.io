import { editableWriting, listWriting, preparePublication, publicationStatus, publishingForm, PublishError, readForm, reviseWriting, submitPublication } from "./publishing.mjs";
import { endSession, localLoginReady, loginInput, matchesPassword, startSession, validSession } from "./session.mjs";
import { editablePages, translatedPages, openCopy, saveCopy, uploadFile } from "./content.mjs";
import {draftAction, draftDestination, draftList, finishDraft} from "./drafts.mjs";
import {discardUnusedImage, draftImage, draftImages, stageImage} from "./draft-media.mjs";
import {releasePages} from "./page-release.mjs";
import { readership, readershipRange } from "./readership.mjs";
import {eligibleFeatured, featuredSettings, imageLimit, saveFeatured, savePhotoEssay, uploadedImages} from "./editorial.mjs";
import {changeVisibility, listAssets, removeAsset} from "./removal.mjs";
import {editorScript} from "./editor-script.mjs";
import {availableRelated, relatedChoices} from "./related.mjs";

const origin = "https://ashtonmilton.net";
const adminHost = "admin.ashtonmilton.net";
const workflow = "https://github.com/ashtonmilton/ashtonmilton.github.io/actions";
const isoDate = (date) => date.toISOString().slice(0, 10);
const escape = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const number = (value) => Number.isFinite(value) ? new Intl.NumberFormat("en-GB").format(value) : "Unavailable";
const css = `*{box-sizing:border-box}body{margin:0;background:#16352c;color:#faf6ed;font:1rem/1.55 Avenir,system-ui,sans-serif}header,main{max-width:72rem;margin:auto;padding:1.5rem}header,section{border-bottom:1px solid #faf6ed55}section{padding:1rem 0 1.75rem}h1{font-size:2rem;margin:.25rem 0}h2{font-size:1.4rem}h3{font-size:1rem}a{color:#ead28d}a:focus-visible{outline:2px solid #fff;outline-offset:3px}table{width:100%;border-collapse:collapse;table-layout:fixed}caption{text-align:left;font-weight:600;margin:.5rem 0}th,td{text-align:left;padding:.45rem 0;border-bottom:1px solid #faf6ed33;overflow-wrap:anywhere}th:last-child,td:last-child{text-align:right;width:8rem}.tables{display:grid;gap:1.25rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))}dt{font-weight:600}dd{margin:0 0 .75rem}small{color:#faf6edda}.metric-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:.75rem;margin:1rem 0}.metric{border-top:2px solid #c5a253;padding:.65rem 0}.metric strong{display:block;font-size:1.65rem;font-weight:500}.range-form{display:flex;flex-wrap:wrap;align-items:end;gap:.75rem}.range-form label{min-width:12rem}.range-form button{min-height:2.5rem}.trend{display:grid;gap:.4rem;list-style:none;padding:0}.trend li{display:grid;grid-template-columns:6rem minmax(3rem,1fr) 3rem;align-items:center;gap:.65rem;font-variant-numeric:tabular-nums}.trend-bar{height:.65rem;background:#c5a253;min-width:2px}.trend time{font-size:.875rem}.report-note{max-width:58rem;color:#faf6edda}@media(max-width:38rem){header,main{padding:1rem}.trend li{grid-template-columns:4.4rem minmax(2rem,1fr) 2.5rem;gap:.4rem}}`;

const publishingCss = `.form-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem}.form-fields .wide{grid-column:1/-1}label{display:block;font-weight:600}input:not([type=checkbox]),textarea,select{display:block;width:100%;margin-top:.35rem;padding:.55rem;border:1px solid #faf6ed70;background:#102c25;color:#faf6ed;font:inherit}textarea{resize:vertical}.publish-confirm{margin:1.25rem 0}button{font:inherit;font-weight:600;padding:.6rem 1rem;background:#ead28d;color:#182923;border:0;cursor:pointer}button:focus-visible{outline:2px solid white;outline-offset:3px}.publish-status{border-inline-start:2px solid #ead28d;padding-inline-start:1rem}`;
const editorCss = `[hidden]{display:none!important}.photo-edit-grid{display:grid;grid-template-columns:minmax(0,13rem) minmax(0,1fr);gap:1rem;padding:.75rem 0 1rem}.photo-preview,.media-list img{width:100%;aspect-ratio:4/3;object-fit:contain;display:block;background:#102c25}.photo-actions{display:flex;flex-wrap:wrap;gap:.35rem;margin-top:.35rem}.photo-actions button{width:2.75rem;height:2.75rem;padding:0}.photo-actions button:disabled{opacity:.45;cursor:default}[data-drag]{cursor:grab}[data-photo]{border-block-end:1px solid #faf6ed55;padding:.65rem 0}.media-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1rem}.media-list h2{overflow-wrap:anywhere}@media(max-width:40rem){.photo-edit-grid{grid-template-columns:minmax(0,1fr)}.photo-preview{max-width:20rem}}`;
const copyEditorCss = `.copy-group,.related-editor{min-width:0;margin:1.25rem 0;padding:1rem;border:1px solid #faf6ed55}.copy-group legend,.related-editor legend{font-weight:650;padding:0 .35rem}.related-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:.6rem}.related-options{display:grid;gap:.5rem;max-height:26rem;overflow:auto;padding:.25rem}.related-option{display:flex;gap:.5rem;align-items:baseline;font-weight:400}.related-option input{flex:none}.related-option:has(input:disabled){opacity:.65}.related-caption{padding:.15rem 0 .65rem 1.5rem;font-size:.875rem}.related-caption input{margin-top:.15rem}.related-row:not(:has(input[name=related]:checked)) .related-caption{display:none}.copy-editor a:focus-visible,textarea:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #ead28d;outline-offset:2px}`;

function reply(body, type, status = 200) {
  return new Response(body, { status, headers: {
    "Content-Type": type,
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' https://ashtonmilton.net blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  }});
}

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, redirect: "manual", signal: AbortSignal.timeout(5500) });
  if (!response.ok) throw new Error("Upstream unavailable");
  return response;
}

function redirect(path, session) {
  const response = reply(null, "text/plain; charset=utf-8", 303);
  response.headers.set("Location", new URL(path, `https://${adminHost}`).href);
  if (session) response.headers.set("Set-Cookie", session);
  return response;
}

function loginPage(message = "", status = 200) {
  return reply(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign In | Ashton Milton</title><link rel="stylesheet" href="/style.css">
    <main class="login"><p class="site-name">Ashton Milton</p><h1>Site Administration</h1>
    ${message ? `<p role="alert">${escape(message)}</p>` : ""}
    <form method="post" action="/login"><label>Admin Password<input type="password" name="password" required maxlength="64" autocomplete="current-password"></label><button type="submit">Sign In</button></form></main></html>`, "text/html; charset=utf-8", status);
}

function editPage(body, status = 200, title = "Edit Work") {
  return reply(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} | Ashton Milton</title><link rel="stylesheet" href="/style.css"><script src="/editor.js" defer></script><main>${editorialNav()}<h1>${escape(title)}</h1>${body}</main></html>`, "text/html; charset=utf-8", status);
}

const approved = '<label class="publish-confirm"><input type="checkbox" name="confirm" value="yes" required> I approve this for publication.</label>';
const option = (value, label, selected) => `<option value="${escape(value)}"${value === selected ? " selected" : ""}>${escape(label)}</option>`;
const editorialLinks = [["/", "Overview"], ["/readership", "Readership"], ["/drafts", "Drafts"], ["/content", "Pages"], ["/edit", "Work"], ["/featured", "Featured Work"], ["/photos", "New Photo Essay"], ["/media", "Public Files"]];
const editorialNav = () => `<nav class="admin-nav" aria-label="Editorial tools">${editorialLinks.map(([href,label]) => `<a href="${href}">${label}</a>`).join("")}</nav>`;
const workflowCss = `.admin-nav{display:flex;flex-wrap:wrap;gap:.25rem 1rem;margin:0 0 1rem}.admin-nav a{padding:.35rem 0}.admin-nav [aria-current]{color:#faf6ed;font-weight:650;text-underline-offset:.25em}.draft-tools{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:1rem 0}.draft-tools p{flex-basis:100%;margin:0}.draft-tools button{background:none;border:1px solid #faf6ed70;color:#faf6ed}.list-tools{display:flex;flex-wrap:wrap;align-items:end;gap:.75rem}.list-tools label{flex:1 1 12rem}.work-list{padding-inline-start:1.25rem}.work-list li{padding:.35rem 0}`;
const draftTools = '<div class="draft-tools" data-draft-tools hidden><button type="button" data-draft-save>Save Private Draft</button><button type="button" data-draft-restore hidden>Restore Draft</button><button type="button" data-draft-discard hidden>Discard Draft</button><p role="status"></p></div>';
const publicLink = (path) => typeof path === "string" && /^\/(?:[a-z0-9-]+\/)*$/.test(path) ?
  `<a href="${origin}${escape(path)}" target="_blank" rel="noopener">View Live Page</a>` : "";

async function liveWorkTitles() {
  const rows = await request(origin + "/assets/search-index.json", {cache:"no-store"}).then((response) => response.json()).catch(() => null);
  if (!Array.isArray(rows)) return null;
  return new Map(rows.filter(({url,title}) => typeof title === "string" && /^\/writing\/[a-z0-9-]+\/$/.test(url || "")).map(({url,title}) => [url,title]));
}
const dateValue = (data) => /^\d{4}-\d{2}-\d{2}$/.test(data.date || "") ? data.date : "";
function articleFields(data) {
  return `<label class="wide">Title<input name="title" maxlength="120" required value="${escape(data.title || "")}"></label>
    <label class="wide">Archive Summary<textarea name="summary" required maxlength="300" rows="2">${escape(data.summary || "")}</textarea></label>
    <label>Publication Date<input type="date" name="date" value="${escape(dateValue(data))}"></label>
    <label>Tags<input name="tags" maxlength="350" value="${escape(Array.isArray(data.tags) ? data.tags.join(", ") : "")}"></label>
    <label class="wide">Search Title<input name="metaTitle" maxlength="180" value="${escape(data.metaTitle || "")}"></label>
    <label class="wide">Search Description<textarea name="description" maxlength="500" rows="2">${escape(data.description || "")}</textarea></label>`;
}

async function relatedFields(data = {}) {
  const choices = await availableRelated().then((available) => relatedChoices(available, data.permalink || data.adminArchivedUrl, data.relatedReading || [])).catch(() => null);
  if (!choices) return '<fieldset><legend>Related Work</legend><p>The Work list is temporarily unavailable. Existing selections will be kept.</p></fieldset>';
  return `<fieldset class="related-editor" data-related-editor><legend>Related Work</legend><input type="hidden" name="related-enabled" value="yes">
    <p>Choose the links to show at the end. When none are selected, the site suggests related pieces.</p>
    <div class="related-actions"><button type="button" data-related-all>Select All</button><button type="button" data-related-clear>Clear Selection</button></div>
    <div class="related-options">${choices.map(({url,label,title,checked,available}) => `<div class="related-row"><label class="related-option"><input type="checkbox" name="related" value="${escape(url)}"${checked && available ? " checked" : ""}${available ? "" : " disabled"}> ${escape(title)}${available ? "" : " (no longer public)"}</label>${available ? `<label class="related-caption">Link Text<input name="related-label:${escape(url)}" maxlength="180" value="${escape(label)}"></label>` : ""}</div>`).join("")}</div></fieldset>`;
}

function removalForm(item) {
  const restore = item.data.status === "archived";
  return `<section><h2>${restore ? "Restore to Website" : "Remove From Website"}</h2><form method="post" action="/visibility">
    <input type="hidden" name="slug" value="${escape(item.slug)}"><input type="hidden" name="previous" value="${escape(item.previous)}"><input type="hidden" name="action" value="${restore ? "restore" : "archive"}">
    <label class="publish-confirm"><input type="checkbox" name="confirm" value="yes" required> ${restore ? "Restore this piece to its public URL." : "Unpublish this piece. Keep its text and original URL for restoration."}</label>
    <button type="submit">${restore ? "Restore" : "Unpublish"}</button></form></section>`;
}

async function removalPage(req, env, url) {
  if (!env.GITHUB_PUBLISH_TOKEN) return editPage("<p>Publishing is not configured.</p>", 503, "Manage Public Content");
  try {
    if (req.method === "POST") {
      if (req.headers.get("Origin") !== url.origin) return reply("Same-origin submission required.", "text/plain; charset=utf-8", 403);
      const form = await readForm(req);
      const commit = url.pathname === "/media" ? await removeAsset(form, env.GITHUB_PUBLISH_TOKEN) : await changeVisibility(form, env.GITHUB_PUBLISH_TOKEN);
      return redirect(url.pathname === "/media" ? `/media?commit=${commit}` : `/edit?post=${encodeURIComponent(String(form.get("slug")))}&commit=${commit}`);
    }
    if (req.method !== "GET" || url.pathname !== "/media") return reply("Method not allowed", "text/plain; charset=utf-8", 405);
    const assets = await listAssets(env.GITHUB_PUBLISH_TOKEN);
    const sha = url.searchParams.get("commit") || "";
    const notice = /^[a-f0-9]{40}$/.test(sha) ? `<p class="publish-status">${escape(await publicationStatus(sha) || "Removal recorded. Check GitHub Actions for deployment status.")}</p>` : "";
    return editPage(`${notice}<p><a href="/upload">Upload a Public File</a></p>${assets.length ? `<div class="media-list">${assets.map((path) => {
      const filename = path.split("/").at(-1);
      return `<section><h2><a href="${origin}${escape(path)}">${escape(filename)}</a></h2>${path.endsWith(".pdf") ? "" : `<img src="${origin}${escape(path)}" alt="" loading="lazy">`}<form method="post"><input type="hidden" name="asset" value="${escape(path)}"><label class="publish-confirm"><input type="checkbox" name="confirm" value="yes" required> Remove this public file.</label><button type="submit">Remove File</button></form></section>`;
    }).join("")}</div>` : "<p>No public files have been uploaded here.</p>"}`, 200, "Public Files");
  } catch (error) {
    return editPage(`<p role="alert">${escape(error instanceof PublishError ? error.message : "GitHub did not confirm removal. Check the deployment before retrying.")}</p><p><a href="${url.pathname === "/media" ? "/media" : "/edit"}">Return to Editing</a></p>`, error instanceof PublishError ? error.status : 502, "Manage Public Content");
  }
}

async function editorialPage(req, env, url) {
  const photos = url.pathname === "/photos";
  const title = photos ? "Photo Essay" : "Featured Work";
  if (!env.GITHUB_PUBLISH_TOKEN) return editPage("<p>Publishing is not configured.</p>", 503, title);
  if (req.method === "POST" && req.headers.get("Origin") !== url.origin) return reply("Same-origin submission required.", "text/plain; charset=utf-8", 403);
  try {
    if (req.method === "POST") {
      const form = await readForm(req);
      if (photos) {
        const {slug, sha} = await savePhotoEssay(form, env.GITHUB_PUBLISH_TOKEN, env.EDITORIAL_DB);
        await finishDraft(env.EDITORIAL_DB,`/photos:${form.get("previous") ? slug : "new"}`,form.get("private-draft-revision"));
        return redirect(`/photos?post=${encodeURIComponent(slug)}&commit=${sha}`);
      }
      const sha = await saveFeatured(form, env.GITHUB_PUBLISH_TOKEN);
      return redirect(`/featured?commit=${sha}`);
    }
    if (req.method !== "GET") return reply("Method not allowed", "text/plain; charset=utf-8", 405);
    if (!photos) {
      const [selection, candidates, live] = await Promise.all([featuredSettings(env.GITHUB_PUBLISH_TOKEN), eligibleFeatured(env.GITHUB_PUBLISH_TOKEN), liveWorkTitles()]);
      const sha = url.searchParams.get("commit") || "";
      const notice = /^[a-f0-9]{40}$/.test(sha) ? `<p class="publish-status">${escape(await publicationStatus(sha) || "Featured work saved. Check GitHub Actions for deployment status.")}</p>` : "";
      if (!live) return editPage("<p>The live Work archive could not be checked. Reopen this page before changing the homepage selections.</p>", 503, title);
      const publicCandidates = candidates.filter((value) => value === "/policy-analysis/" || live.has(value));
      const choices = selection.values.map((selected, i) => `<label>${["Lead Feature", "Second Feature", "Third Feature"][i]}<select required name="slot-${i + 1}">${publicCandidates.includes(selected) ? "" : option("", "Choose Published Work", "")}${publicCandidates.map((value) => option(value, value === "/policy-analysis/" ? "Policy Analysis" : live.get(value), selected)).join("")}</select></label>`).join("");
      return editPage(`${notice}<form method="post"><input type="hidden" name="previous" value="${escape(selection.sha)}"><div class="form-fields">${choices}</div>${approved}<button type="submit">Publish Featured Work</button></form>`, 200, title);
    }
    const post = url.searchParams.get("post");
    const [images, article, staged] = await Promise.all([uploadedImages(env.GITHUB_PUBLISH_TOKEN), post ? editableWriting(post, env.GITHUB_PUBLISH_TOKEN) : null, draftImages(env.EDITORIAL_DB)]);
    if (article && !Array.isArray(article.photos)) throw new PublishError("This piece does not use the photo essay editor.", 409);
    const data = article?.data || {};
    const stagedLookup = new Map(staged.map((entry) => [entry.path,entry]));
    const available = [...new Set([...(article?.photos || []).map((photo) => photo.src), ...images,...stagedLookup.keys()])];
    const photoOption = (path,selected) => {
      const upload = stagedLookup.get(path);
      return upload ? `<option data-preview="${escape(upload.preview)}" value="${escape(path)}"${path === selected ? " selected" : ""}>${escape(upload.label)} (private)</option>` : option(path,path.split("/").at(-1),selected);
    };
    const rows = Array.from({length: imageLimit}, (_, i) => {
      const n = i + 1, item = article?.photos[i] || {};
      return `<details data-photo${n <= 2 || item.src ? " open" : ""}><summary data-number>Photograph ${n}</summary>
        <div class="photo-edit-grid"><div><img class="photo-preview" alt=""${item.src ? ` src="${origin}${escape(item.src)}"` : " hidden"}><div class="photo-actions">
        <button type="button" data-drag draggable="true" title="Drag to reorder" aria-label="Drag to reorder">↕</button><button type="button" data-up title="Move up" aria-label="Move photograph up">↑</button><button type="button" data-down title="Move down" aria-label="Move photograph down">↓</button><button type="button" data-remove title="Remove photograph from essay" aria-label="Remove photograph from essay">×</button></div></div>
        <div class="form-fields">
        <label class="wide">Image<select name="photo-${n}" data-field="photo">${option("", "No Image", item.src || "")}${available.map((image) => photoOption(image,item.src)).join("")}</select></label>
        <label>Width in Pixels<input type="number" min="1" max="20000" name="width-${n}" data-field="width" value="${escape(item.width || "")}"></label><label>Height in Pixels<input type="number" min="1" max="20000" name="height-${n}" data-field="height" value="${escape(item.height || "")}"></label>
        <label>Location<input name="place-${n}" data-field="place" maxlength="100" value="${escape(item.place || "")}"></label><label>Image Description<input name="alt-${n}" data-field="alt" maxlength="350" value="${escape(item.alt || "")}"></label>
        <label class="wide">Caption<textarea name="caption-${n}" data-field="caption" maxlength="1000" rows="2">${escape(item.caption || "")}</textarea></label><label class="wide">Note After Image<textarea name="notes-${n}" data-field="notes" maxlength="4000" rows="3">${escape(item.notes || "")}</textarea></label>
        <label class="wide"><input type="checkbox" name="pair-${n}" data-field="pair" value="yes"${item.pair ? " checked" : ""}> Share a spread with the previous photograph</label></div></div></details>`;
    }).join("");
    const identityFields = article ? `<input type="hidden" name="slug" value="${escape(article.slug)}"><input type="hidden" name="previous" value="${escape(article.previous)}">` : "";
    const sha = url.searchParams.get("commit") || "";
    const notice = /^[a-f0-9]{40}$/.test(sha) ? `<p class="publish-status">${escape(await publicationStatus(sha) || "Change recorded in GitHub.")}</p>` : "";
    return editPage(`${notice}${data.status !== "archived" && data.permalink ? `<p>${publicLink(data.permalink)}</p>` : ""}<form method="post" data-draft="${escape(article?.slug || "new")}">${identityFields}${draftTools}<div class="form-fields">${articleFields(data)}
      <label class="wide">Opening Question<input name="question" required maxlength="300" value="${escape(data.question || "")}"></label><label class="wide">Introduction<textarea name="writing" rows="5">${escape(article?.writing || "")}</textarea></label></div>
      <section data-photo-editor><h2>Photographs</h2><label>Choose Images<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-new-images></label><button type="button" data-upload-images>Upload Private Images</button><p>Private images are not public until you publish a photo essay. Save a private draft to keep selections, captions and order.</p><p role="status" data-photo-status></p>
      <div data-photo-cards>${rows}</div></section>${await relatedFields(data)}${approved}<button type="submit">${data.status === "archived" ? "Save Unpublished Changes" : article ? "Publish Changes" : "Publish Photo Essay"}</button></form>${article ? removalForm(article) : ""}`, 200, article?.data.title || title);
  } catch (error) {
    return editPage(`<p role="alert">${escape(error instanceof PublishError ? error.message : "GitHub did not confirm this request. Check the repository before submitting again.")}</p><p><a href="${escape(url.pathname + url.search)}">Return to ${escape(title)}</a></p>`, error instanceof PublishError ? error.status : 502, title);
  }
}

async function contentEditor(req, env, url) {
  const upload = url.pathname === "/upload";
  const title = upload ? "Upload a Public File" : "Edit Site Copy";
  if (!env.GITHUB_PUBLISH_TOKEN) return editPage("<p>Publishing is not configured.</p>", 503, title);
  if (req.method === "POST" && req.headers.get("Origin") !== url.origin) return reply("Same-origin submission required.", "text/plain; charset=utf-8", 403);
  try {
    if (req.method === "POST") {
      const form = await readForm(req, upload ? 4 * 1024 * 1024 + 8192 : 480 * 1024);
      if (upload) {
        const {sha, path} = await uploadFile(env.GITHUB_PUBLISH_TOKEN, form);
        if (req.headers.get("Accept") === "application/json") return reply(JSON.stringify({sha, path}), "application/json; charset=utf-8", 201);
        return redirect(`/upload?asset=${encodeURIComponent(path)}&commit=${sha}`);
      }
      const id = String(form.get("id") || "");
      const sha = await saveCopy(id, env.GITHUB_PUBLISH_TOKEN, form);
      await finishDraft(env.EDITORIAL_DB,`/content:${id}`,form.get("private-draft-revision"));
      return redirect(`/content?page=${encodeURIComponent(id)}&commit=${sha}`);
    }
    if (req.method !== "GET") return reply("Method not allowed", "text/plain; charset=utf-8", 405);
    const sha = url.searchParams.get("commit") || "";
    const deployment = /^[a-f0-9]{40}$/.test(sha) ? await publicationStatus(sha) : null;
    const notice = /^[a-f0-9]{40}$/.test(sha) ? `<p class="publish-status">${escape(deployment || "Change recorded. Check GitHub Actions for deployment status.")}</p>` : "";
    if (upload) {
      const asset = url.searchParams.get("asset") || "";
      const urlNotice = /^\/assets\/uploads\/[a-z0-9-]+\.(pdf|jpe?g|png|webp)$/.test(asset) ? `<p>Public path after deployment: <a href="${origin}${escape(asset)}">${escape(asset)}</a></p>` : "";
      return editPage(`${notice}${urlNotice}<form method="post" enctype="multipart/form-data"><label>Public File<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required></label><p>PDF, JPEG, PNG or WebP, up to 4 MiB. Give each file a unique name.</p><label class="publish-confirm"><input type="checkbox" name="confirm" value="yes" required> I approve this file for public release.</label><button type="submit">Upload Public File</button></form>`, 200, title);
    }
    const id = url.searchParams.get("page");
    if (!id) {
      const links = (rows) => rows.map(([key, label]) => `<li><a href="/content?page=${encodeURIComponent(key)}">${escape(label)}</a></li>`).join("");
      return editPage(`<h2>Main Pages</h2><ul>${links(editablePages.filter(([id]) => !id.startsWith("about-")))}</ul><details><summary>Language Profiles</summary><ul>${links([...editablePages.filter(([id]) => id.startsWith("about-")),...translatedPages])}</ul></details><p><a href="/edit">Edit Articles, Notes and Photo Essays</a></p>`, 200, title);
    }
    if (/^article:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return redirect(`/edit?post=${encodeURIComponent(id.slice(8))}`);
    const page = await openCopy(id, env.GITHUB_PUBLISH_TOKEN);
    const groups = new Map();
    const documentPage = ["research", "policy"].includes(id);
    const fieldLanguage = page.edition ? ` lang="${escape(page.edition.lang)}" dir="${page.edition.dir}"` : "";
    for (const [i, {label, value, group, compact, type}] of page.fields.entries()) {
      const body = type.startsWith("document-"), references = type.startsWith("references-");
      const control = compact && value.length < 145 && !/[\r\n]/.test(value) ? `<input name="copy-${i}" value="${escape(value)}"${fieldLanguage}>` :
        `<textarea name="copy-${i}"${fieldLanguage} rows="${Math.min(body || references ? 16 : 7, Math.max(2, value.split("\n").length + Math.ceil(value.length / 105)))}">${escape(value)}</textarea>`;
      const tools = body ? `<div class="related-actions"><button type="button" data-copy-heading="##">Add Heading</button>${id === "research" ? '<button type="button" data-copy-heading="###">Add Subheading</button>' : ""}</div><small>Separate paragraphs with a blank line.</small>` : references ? "<small>Separate reference entries with a blank line.</small>" : "";
      groups.set(group, (groups.get(group) || "") + `<div class="wide" ${body ? "data-copy-body" : ""}><label>${escape(label)}${control}</label>${tools}</div>`);
    }
    const fields = [...groups].sort(([a],[b]) => Number(a === "Search and Sharing") - Number(b === "Search and Sharing")).map(([group, controls]) =>
      documentPage || page.edition || group === "Search and Sharing" ? `<details class="copy-group"${["Page Header","Document Title and Details","Profile"].includes(group) ? " open" : ""}><summary>${escape(group)}</summary><div class="form-fields">${controls}</div></details>` :
        `<fieldset class="copy-group"><legend>${escape(group)}</legend><div class="form-fields">${controls}</div></fieldset>`).join("");
    const liveLink = publicLink(page.edition?.url || /^permalink: "([^"]+)"$/m.exec(page.source)?.[1]);
    return editPage(`${notice}<p><a href="/content">Choose Another Page</a>${liveLink ? ` · ${liveLink}` : ""}</p><form method="post" class="copy-editor" data-draft="${escape(id)}"><input type="hidden" name="id" value="${escape(id)}"><input type="hidden" name="previous" value="${page.previous}">${draftTools}${fields}<label class="publish-confirm"><input type="checkbox" name="confirm" value="yes" required> I approve these changes for publication.</label><button type="submit">Publish Changes</button></form>`, 200, `Edit ${page.title}`);
  } catch (error) {
    if (upload && req.headers.get("Accept") === "application/json") return reply(JSON.stringify({error: error instanceof PublishError ? error.message : "GitHub did not confirm this upload."}), "application/json; charset=utf-8", error instanceof PublishError ? error.status : 502);
    return editPage(`<p role="alert">${escape(error instanceof PublishError ? error.message : "The change could not be confirmed. Check GitHub before trying again.")}</p><p><a href="${escape(url.pathname + url.search)}">Return to ${escape(title)}</a></p>`, error instanceof PublishError ? error.status : 502, title);
  }
}

const trafficQuery = `query Readership($zone: string, $from: Date, $to: Date) {
  viewer { zones(filter: {zoneTag: $zone}) {
    time: httpRequestsAdaptiveGroups(limit: 31, orderBy: [date_ASC], filter: {
      date_geq: $from, date_leq: $to, requestSource: "eyeball", clientRequestHTTPHost: "ashtonmilton.net"
    }) { count dimensions { date } }
    paths: httpRequestsAdaptiveGroups(limit: 15, orderBy: [count_DESC], filter: {
      date_geq: $from, date_leq: $to, requestSource: "eyeball", clientRequestHTTPHost: "ashtonmilton.net",
      clientRequestPath_like: "/writing/%", edgeResponseStatus: 200, edgeResponseContentTypeName: "html"
    }) { count dimensions { clientRequestPath } }
    countries: httpRequestsAdaptiveGroups(limit: 10, orderBy: [count_DESC], filter: {
      date_geq: $from, date_leq: $to, requestSource: "eyeball", clientRequestHTTPHost: "ashtonmilton.net"
    }) { count dimensions { clientCountryName } }
  } }
}`;

async function traffic(env) {
  if (!env.CF_ZONE_ID || !env.CF_ANALYTICS_TOKEN) return null;
  const now = new Date();
  const from = new Date(now.getTime() - 7 * 86400000);
  const response = await request("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({query: trafficQuery, variables: { zone: env.CF_ZONE_ID, from: isoDate(from), to: isoDate(now) }})
  });
  const data = await response.json();
  if (data.errors?.length) throw new Error("Edge analytics unavailable");
  return data.data?.viewer?.zones?.[0] ?? null;
}

async function existingTraffic(env) {
  if (typeof env.ANALYTICS_SQL?.query !== "function") return null;
  const {data} = await env.ANALYTICS_SQL.query({query: `SELECT toDate(timestamp) AS label, COUNT(*) AS total FROM events.httpRequests
    WHERE timestamp >= NOW() - INTERVAL '7' DAY AND clientRequestHttpHost = 'ashtonmilton.net'
    GROUP BY label ORDER BY label ASC LIMIT 8`});
  return Array.isArray(data) ? data : null;
}

function table(title, key, rows, dimension) {
  if (!rows?.length) return `<p>${escape(title)}: no rows returned.</p>`;
  return `<table><caption>${escape(title)}</caption><thead><tr><th scope="col">${escape(key)}</th><th scope="col">Requests</th></tr></thead><tbody>${
    rows.map((row) => `<tr><td>${escape(row.dimensions?.[dimension] ?? "Unknown")}</td><td>${number(row.count)}</td></tr>`).join("")
  }</tbody></table>`;
}

function readershipTable({title, rows}) {
  if (!rows?.length) return `<div><h3>${escape(title)}</h3><p>${rows ? "No reportable activity in this period." : "Data unavailable."}</p></div>`;
  return `<table><caption>${escape(title)}</caption><thead><tr><th scope="col">Item</th><th scope="col">Count</th></tr></thead><tbody>${rows.map(({label, total}) =>
    `<tr><td>${escape(label)}</td><td>${number(Number(total))}</td></tr>`).join("")}</tbody></table>`;
}

function readershipView(report, period, checked, native, requestParams = {}) {
  const reports = report?.reports || [];
  const byTitle = new Map(reports.map((item) => [item.title, item]));
  const totals = new Map((byTitle.get("Event Totals")?.rows || []).map(({label,total}) => [label, Number(total)]));
  const views = totals.get("page") || 0;
  const clicks = totals.get("work-click") || 0;
  const downloads = totals.get("download") || 0;
  const engagement = totals.get("engagement") || 0;
  const search = totals.get("search") || 0;
  const activeSeconds = byTitle.get("Average Active Viewing Seconds")?.rows?.[0]?.total;
  const sessions = byTitle.get("Opted-in Session Starts")?.rows?.[0]?.total;
  const unavailable = !report || reports.every(({rows}) => !rows);
  const daily = byTitle.get("Page Views by Day")?.rows;
  const max = Math.max(1, ...(daily || []).map(({total}) => Number(total) || 0));
  const bars = daily?.length ? `<ol class="trend" aria-label="Daily page views">${daily.map(({label,total}) => {
    const value = Number(total) || 0;
    const date = String(label).slice(0, 10);
    const width = Math.max(value ? 2 : 0, Math.round(value / max * 100));
    return `<li><time datetime="${escape(date)}">${escape(date.slice(5))}</time><span class="trend-bar" style="width:${width}%" aria-hidden="true"></span><span>${number(value)}</span></li>`;
  }).join("")}</ol>` : `<p>${daily ? "No page-view events in this period." : "Trend data unavailable."}</p>`;
  const list = (title) => {
    const item = byTitle.get(title);
    return item ? readershipTable(item) : `<div><h3>${escape(title)}</h3><p>Data unavailable.</p></div>`;
  };
  const description = unavailable ? "The readership collector is not connected to a queryable Analytics Engine dataset." :
    "These reports cover browser events permitted by the visitor’s settings; they are not a census of all readers. Basic events use no visitor identifier. Session-level measures appear only for tabs that explicitly opted in.";
  const range = report || readershipRange(requestParams);
  const customStart = escape(requestParams.from || range.from || "");
  const customEnd = escape(requestParams.to || range.to || "");
  const requestedPeriod = Number(requestParams.period || (typeof period === "number" ? period : 30));
  return `<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Readership | Site Administration | Ashton Milton</title><link rel="stylesheet" href="/style.css"><script src="/editor.js" defer></script>
    <header><p><strong>Site Administration</strong></p><p>ashtonmilton.net · Private</p>${native ? '<form method="post" action="/logout"><button type="submit">Sign Out</button></form>' : ""}</header><main>${editorialNav()}
    <h1>Readership</h1><p class="report-note">${escape(description)}</p><p><small>Last checked ${escape(checked)} UTC. Analytics Engine retains three months; reports can cover no more than 90 days.</small></p>
    <form class="range-form" method="get"><label>Quick Period<select name="period">${[[1,"Today"],[7,"7 Days"],[30,"30 Days"],[90,"90 Days"]].map(([days,label]) => `<option value="${days}"${days === requestedPeriod ? " selected" : ""}>${label}</option>`).join("")}<option value="365" disabled>12 Months (Unavailable)</option></select></label><label>From<input type="date" name="from" value="${customStart}" max="${new Date().toISOString().slice(0,10)}"></label><label>To<input type="date" name="to" value="${customEnd}" max="${new Date().toISOString().slice(0,10)}"></label><button type="submit">Update Report</button></form><p><small>Custom dates must fall within the latest 90 days. A twelve-month archive requires a separate storage and retention setup; no historical data is being invented.</small></p>
    ${unavailable ? "<p role=\"status\">No readership reports are available yet. Confirm that the public Worker is writing to the expected dataset and that this Worker has its Analytics SQL binding.</p>" : `<div class="metric-grid" aria-label="Readership summary"><div class="metric"><span>Measured Page Views</span><strong>${number(views)}</strong></div><div class="metric"><span>Publication Clicks</span><strong>${number(clicks)}</strong></div><div class="metric"><span>Download Link Clicks</span><strong>${number(downloads)}</strong></div><div class="metric"><span>Scroll Events</span><strong>${number(engagement)}</strong></div><div class="metric"><span>Search Topic Selections</span><strong>${number(search)}</strong></div><div class="metric"><span>Mean Active Viewing Seconds</span><strong>${activeSeconds == null ? "—" : number(Number(activeSeconds))}</strong></div><div class="metric"><span>Opted-in Tab Sessions</span><strong>${sessions == null ? "—" : number(Number(sessions))}</strong></div></div>`}
    <section><h2>Readership Trends</h2><p>Page-view events by day, week and month. The charts report measured browser activity, not unique people.</p>${bars}<div class="tables">${list("Page Views by Week")}${list("Page Views by Month")}</div></section>
    <section><h2>Content and Discovery</h2><div class="tables">${list("Most Viewed Pages")}${list("Most Viewed Publications")}${list("Publication Clicks")}${list("Download Link Clicks")}${list("Work Search Topics")}${list("Outbound Link Clicks")}${list("Referral Sources")}${list("Referring Domains")}${list("Campaign Sources")}</div></section>
    <section><h2>Audience and Devices</h2><div class="tables">${list("Reader Countries")}${list("Page Language")}${list("Browser Language")}${list("Devices")}${list("Browsers")}</div><p class="report-note">Geography is the country inferred by Cloudflare, not a precise location. The reports do not currently distinguish a location-triggered language route from a manually opened language URL.</p></section>
    <section><h2>Reading and Performance Signals</h2><div class="tables">${list("Scroll Depth")}${list("Average Active Viewing Seconds")}${list("Page Performance Signals")}${list("Traffic Classification")}</div><p class="report-note">Scroll depth includes 25%, 50%, 75%, 90% and page-end events; reaching the end does not prove the text was read. Active viewing time is an estimate based on a visible tab and recent interaction, not reading comprehension. Browser-observed performance values are not official percentile-based Core Web Vitals. Traffic classification labels script-enabled events and verified crawlers only when Cloudflare exposes that signal; it does not establish that a visitor is human. Collector validation failures are not retained as readership data.</p></section>
    <section><h2>Optional Session Measures</h2><div class="tables">${list("Opted-in Session Starts")}${list("Session Entry Pages")}${list("Opted-in Return Visits")}${list("Internal Navigation")}${list("Apparent Session Exit Pages")}</div><p class="report-note">Session measures are collected only after a visitor separately opts in. A 30-minute inactive period begins a new tab session. Entry pages are taken from the first recorded event; apparent exit pages use page-hide signals and may be incomplete when the browser is closed, suspended or navigated in an unusual way. The identifier is temporary and tab-scoped; the system does not infer people or cross-device visits.</p></section>
    <p><a href="https://search.google.com/search-console/">Google Search Console</a> provides Google search queries and impressions. Cloudflare’s edge request totals, including automated requests, remain in the Overview and Cloudflare dashboard.</p></main></html>`;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.host !== adminHost || url.protocol !== "https:") return reply("Not found", "text/plain; charset=utf-8", 404);
    const native = localLoginReady(env);
    if (native && req.method === "GET" && url.pathname === "/style.css") {
      return reply(css + publishingCss + editorCss + copyEditorCss + workflowCss + ".login{max-width:28rem;margin:10vh auto}.login button{margin-top:1rem}.site-name{color:#ead28d}", "text/css; charset=utf-8");
    }
    if (native && req.method === "POST" && url.pathname === "/login") {
      if (req.headers.get("Origin") !== url.origin) return reply("Same-origin submission required.", "text/plain; charset=utf-8", 403);
      try {
        const limit = await env.ADMIN_LOGIN_LIMIT.limit({key: req.headers.get("CF-Connecting-IP") || "unknown"});
        if (!limit.success) return loginPage("Too many sign-in attempts. Try again in a minute.", 429);
        if (!await matchesPassword(await loginInput(req), env.ADMIN_LOGIN_KEY)) return loginPage("The admin password is incorrect.", 401);
        return redirect("/", await startSession(env.ADMIN_LOGIN_KEY));
      } catch { return loginPage("Sign-in is temporarily unavailable.", 503); }
    }
    if (native && req.method === "POST" && url.pathname === "/logout") {
      if (req.headers.get("Origin") !== url.origin) return reply("Same-origin submission required.", "text/plain; charset=utf-8", 403);
      return redirect("/", endSession());
    }
    if (native) {
      if (!await validSession(req, env.ADMIN_LOGIN_KEY)) {
        if (req.method === "GET" && url.pathname === "/") return loginPage();
        return reply("Sign-in required", "text/plain; charset=utf-8", 401);
      }
    } else if (!ctx?.access || !env.ACCESS_AUDIENCE || ctx.access.aud !== env.ACCESS_AUDIENCE || !env.ADMIN_EMAILS) {
      return reply("Access required", "text/plain; charset=utf-8", 403);
    } else {
      let user;
      try { user = await ctx.access.getIdentity(); } catch { /* Fail closed. */ }
      const allowed = env.ADMIN_EMAILS.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
      if (!user?.email || !allowed.includes(String(user.email).toLowerCase())) {
        return reply("Access required", "text/plain; charset=utf-8", 403);
      }
    }
    if (url.pathname === "/draft-image" || url.pathname.startsWith("/draft-image/")) {
      if (!env.EDITORIAL_DB) return reply(JSON.stringify({error:"Private image storage is unavailable."}),"application/json; charset=utf-8",503);
      try {
        if (url.pathname === "/draft-image") return reply(JSON.stringify(await stageImage(req,env.EDITORIAL_DB,url)),"application/json; charset=utf-8",201);
        if (req.method !== "GET") return reply("Method not allowed.","text/plain; charset=utf-8",405);
        const image = await draftImage(env.EDITORIAL_DB,url.pathname.split("/").at(-1));
        return image ? reply(image.bytes,image.type) : reply("Image not found.","text/plain; charset=utf-8",404);
      } catch (error) {
        return reply(JSON.stringify({error:error instanceof PublishError ? error.message : "The private image could not be stored or retrieved."}),"application/json; charset=utf-8",error instanceof PublishError ? error.status : 503);
      }
    }
    if (url.pathname === "/drafts" || url.pathname === "/draft-data") {
      const json = (body,status=200) => reply(JSON.stringify(body),"application/json; charset=utf-8",status);
      const db = env.EDITORIAL_DB;
      if (!db) return url.pathname === "/draft-data" ? json({error:"Private draft storage is unavailable."},503) : editPage("<p>Private draft storage is unavailable.</p>",503,"Private Drafts");
      try {
        if (url.pathname === "/draft-data") return json(await draftAction(req,db,url));
        if (req.method === "POST") {
          if (req.headers.get("Origin") !== url.origin) return reply("Same-origin submission required.","text/plain; charset=utf-8",403);
          const form = await readForm(req);
          if (form.has("unused-image")) {
            if (form.get("confirm") !== "yes") throw new PublishError("Confirm removal of this private image.");
            await discardUnusedImage(db,String(form.get("unused-image")));
            return redirect("/drafts");
          }
          if (!env.GITHUB_PUBLISH_TOKEN) throw new PublishError("Publishing is not configured.",503);
          return redirect(`/drafts?commit=${await releasePages(db,env.GITHUB_PUBLISH_TOKEN,form)}`);
        }
        if (req.method !== "GET") return reply("Method not allowed.", "text/plain; charset=utf-8",405);
        const [rows,images] = await Promise.all([draftList(db),draftImages(db)]);
        const commit = url.searchParams.get("commit") || "";
        const deployment = /^[a-f0-9]{40}$/.test(commit) ? `<p class="publish-status">${escape(await publicationStatus(commit) || "Release recorded. Check GitHub Actions for deployment status.")}</p>` : "";
        const date = new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/London"});
        const pageRows = rows.filter(({draft_key}) => draft_key.startsWith("/content:"));
        const otherRows = rows.filter(({draft_key}) => !draft_key.startsWith("/content:"));
        const row = ({draft_key,title,updated}) => `<a href="${escape(draftDestination(draft_key))}">${escape(title)}</a> · <small>${escape(date.format(new Date(updated)))}</small>`;
        const pageList = pageRows.length ? `<h2>Page Drafts</h2><form method="post">${pageRows.map((entry) => `<p><input type="checkbox" name="page-release" aria-label="Publish ${escape(entry.title)}" value="${escape(entry.draft_key)}|${entry.revision}"> ${row(entry)}</p>`).join("")}<p>Select up to 10 page drafts to publish in one deployment.</p>${approved}<button type="submit">Publish Selected Pages</button></form>` : "";
        const workList = otherRows.length ? `<h2>Work Drafts</h2><ul>${otherRows.map((entry) => `<li>${row(entry)}</li>`).join("")}</ul>` : "";
        const imageList = images.length ? `<details><summary>Private Images (${images.length})</summary><ul>${images.map(({path,preview,label}) => `<li><a href="${escape(preview)}">${escape(label)}</a> <form method="post"><input type="hidden" name="unused-image" value="${escape(path)}"><label><input type="checkbox" name="confirm" value="yes" required> Confirm Removal</label><button type="submit">Remove Unused Image</button></form></li>`).join("")}</ul></details>` : "";
        return editPage(`${deployment}<p>Drafts are private and do not deploy the website. Open an item to restore or discard its draft.</p>${pageList || workList ? pageList+workList : "<p>No private drafts.</p>"}${imageList}`,200,"Private Drafts");
      } catch (error) {
        const message = error instanceof PublishError ? error.message : "Private draft storage could not be reached.";
        const status = error instanceof PublishError ? error.status : 503;
        return url.pathname === "/draft-data" ? json({error:message},status) : editPage(`<p role="alert">${escape(message)}</p>`,status,"Private Drafts");
      }
    }
    if (url.pathname === "/content" || url.pathname === "/upload") return contentEditor(req, env, url);
    if (url.pathname === "/featured" || url.pathname === "/photos") return editorialPage(req, env, url);
    if (url.pathname === "/visibility" || url.pathname === "/media") return removalPage(req, env, url);
    if (req.method === "POST" && (url.pathname === "/publish" || url.pathname === "/edit")) {
      if (req.headers.get("Origin") !== url.origin) return reply("Same-origin submission required.", "text/plain; charset=utf-8", 403);
      if (!env.GITHUB_PUBLISH_TOKEN) return reply("Publishing is not configured.", "text/plain; charset=utf-8", 503);
      try {
        const publication = url.pathname === "/edit" ? await reviseWriting(req, env.GITHUB_PUBLISH_TOKEN) : await preparePublication(req);
        const commit = await submitPublication(publication, env.GITHUB_PUBLISH_TOKEN);
        await finishDraft(env.EDITORIAL_DB,url.pathname === "/edit" ? `/edit:${publication.slug}` : "/:new",publication.draftRevision);
        if (url.pathname === "/edit") return redirect(`/edit?post=${encodeURIComponent(publication.slug)}&commit=${commit}`);
        const destination = new URL("/", url.origin);
        destination.searchParams.set("commit", commit);
        destination.searchParams.set("post", publication.slug);
        const response = reply(null, "text/plain; charset=utf-8", 303);
        response.headers.set("Location", destination.href);
        return response;
      } catch (error) {
        const message = error instanceof PublishError ? error.message : "The submission could not be processed.";
        return reply(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Publication Not Confirmed</title><link rel="stylesheet" href="/style.css"><main><h1>Publication Not Confirmed</h1><p>${escape(message)}</p><p>Use your browser’s Back button to return to your draft.</p><p><a href="/">Return to Administration</a></p></main></html>`,
          "text/html; charset=utf-8", error instanceof PublishError ? error.status : 500);
      }
    }
    if (req.method !== "GET") return reply("Method not allowed", "text/plain; charset=utf-8", 405);
    if (url.pathname === "/readership") {
      const period = readershipRange(Object.fromEntries(url.searchParams));
      const [report] = await Promise.allSettled([readership(env, Object.fromEntries(url.searchParams))]);
      const value = report.status === "fulfilled" ? report.value : undefined;
      const checked = new Intl.DateTimeFormat("en-GB", {dateStyle:"medium",timeStyle:"medium",timeZone:"UTC"}).format(new Date());
      return reply(readershipView(value, period, checked, native, Object.fromEntries(url.searchParams)), "text/html; charset=utf-8");
    }
    if (url.pathname === "/style.css") return reply(css + publishingCss + editorCss + copyEditorCss + workflowCss, "text/css; charset=utf-8");
    if (url.pathname === "/editor.js") return reply(editorScript, "application/javascript; charset=utf-8");
    if (url.pathname === "/edit") {
      if (!env.GITHUB_PUBLISH_TOKEN) return editPage("<p>Publishing is not configured.</p>", 503);
      try {
        const slug = url.searchParams.get("post");
        if (!slug) {
          const [names, live] = await Promise.all([listWriting(env.GITHUB_PUBLISH_TOKEN), liveWorkTitles()]);
          const entries = names.map((name) => ({name, title: live?.get(`/writing/${name}/`) || name.replace(/-/g, " "), status: live ? live.has(`/writing/${name}/`) ? "live" : "not-live" : "unknown"}));
          entries.sort((a,b) => a.title.localeCompare(b.title,"en-GB"));
          return editPage(`<p><a href="/#publish-work">New Article or Note</a> · <a href="/photos">New Photo Essay</a></p>
            ${live ? "" : "<p>Live status is temporarily unavailable.</p>"}
            <div data-work-library><div class="list-tools" hidden><label>Find Work<input type="search" data-find-work></label>${live ? '<label>Live Status<select data-work-status><option value="">All Work</option><option value="live">On the Website</option><option value="not-live">Not on the Website</option></select></label>' : ""}</div><p role="status"></p>
            <ul class="work-list">${entries.map(({name,title,status}) => `<li data-entry-status="${status}"><a href="/edit?post=${name}">${escape(title)}</a>${status === "not-live" ? " <small>Not listed on the public site</small>" : ""}</li>`).join("")}</ul></div>`);
        }
        const item = await editableWriting(slug, env.GITHUB_PUBLISH_TOKEN);
        const commit = url.searchParams.get("commit") || "";
        if (item.photos) return redirect(`/photos?post=${encodeURIComponent(slug)}${/^[a-f0-9]{40}$/.test(commit) ? `&commit=${commit}` : ""}`);
        const notice = /^[a-f0-9]{40}$/.test(commit) ? `<p class="publish-status">${escape(await publicationStatus(commit) || "Change recorded in GitHub.")}</p>` : "";
        const categories = [...new Set(["Independent work", "Notes", "Essays & reflections", "Selected academic work", item.data.category].filter(Boolean))];
        return editPage(`${notice}${item.data.status === "archived" ? '<p class="publish-status">Unpublished</p>' : `<p>${publicLink(item.data.permalink)}</p>`}<form method="post" action="/edit" data-draft="${escape(item.slug)}"><input type="hidden" name="slug" value="${escape(item.slug)}"><input type="hidden" name="previous" value="${escape(item.previous)}">${draftTools}
          <div class="form-fields">${articleFields(item.data)}<label>Category<select name="category">${categories.map((value) => option(value, value, item.data.category)).join("")}</select></label>
          <label class="wide">Writing<textarea name="writing" rows="20" required maxlength="102400">${escape(item.writing)}</textarea></label></div>
          ${await relatedFields(item.data)}${approved}<button type="submit">${item.data.status === "archived" ? "Save Unpublished Changes" : "Publish Changes"}</button></form>${removalForm(item)}`, 200, item.data.title || "Edit Work");
      } catch (error) {
        const message = error instanceof PublishError ? error.message : "The work could not be opened.";
        return editPage(`<p>${escape(message)}</p><p><a href="/edit">Return to Work</a></p>`, error instanceof PublishError ? error.status : 502);
      }
    }
    if (url.pathname !== "/") return reply("Not found", "text/plain; charset=utf-8", 404);

    const commit = url.searchParams.get("commit") || "";
    const post = url.searchParams.get("post") || "";
    const receipt = /^[a-f0-9]{40}$/.test(commit) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post);
    const [health, catalogue, stats, deployment, historic] = await Promise.allSettled([
      request(origin + "/?source=admin-health", {method: "HEAD"}),
      request(origin + "/catalogue.json").then((response) => response.json()),
      traffic(env),
      receipt ? publicationStatus(commit) : null,
      existingTraffic(env)
    ]);
    const items = catalogue.status === "fulfilled" && Array.isArray(catalogue.value) ? catalogue.value : null;
    const statsData = stats.status === "fulfilled" ? stats.value : null;
    const checked = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" }).format(new Date());
    return reply(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Site Administration | Ashton Milton</title><link rel="stylesheet" href="/style.css"><script src="/editor.js" defer></script>
      <header><h1>Site Administration</h1><p>ashtonmilton.net · Private</p>${native ? '<form method="post" action="/logout"><button type="submit">Sign Out</button></form>' : ""}</header><main>
      <section id="publish-work"><h2>Publish Work</h2>
      ${receipt ? `<div class="publish-status"><p>${escape(deployment.value || "Submission recorded. Check GitHub Actions for deployment status.")}</p>
      <p><a href="https://github.com/ashtonmilton/ashtonmilton.github.io/commit/${commit}">View Commit</a> · <a href="${origin}/writing/${post}/">Open Public URL</a> · <a href="${workflow}">Deployment Runs</a></p></div>` : ""}
      ${env.GITHUB_PUBLISH_TOKEN ? editorialNav() + publishingForm(await relatedFields(), draftTools) : "<p>Publishing is unavailable until the repository connection is configured.</p>"}</section>
      <section><h2>Infrastructure</h2><dl><dt>HTTPS availability</dt><dd>${health.status === "fulfilled" ? "Public site responded successfully." : "Public site check failed."} Checked ${escape(checked)} UTC.</dd>
      <dt>Deployment and monitoring</dt><dd><a href="${workflow}">GitHub Actions</a></dd>
      <dt>DNS and security events</dt><dd><a href="https://dash.cloudflare.com/">Open Cloudflare</a></dd></dl></section>
      <section id="readership"><h2>Readership</h2><p>Consent-based browser activity reports are available for 7, 30 or 90 days. Counts do not represent unique readers.</p>
      <p><a href="/readership">Open Detailed Readership</a></p>
      <p><a href="https://search.google.com/search-console/">Google Search Console</a> reports search queries from Google, rather than searches within Work.</p></section>
      <section><h2>Edge Traffic</h2><p>Cloudflare edge requests, last seven days plus today (UTC). Counts can be sampled and include bots. They are not unique people or browser page views.</p>
      ${statsData ? `<div class="tables">${table("Daily Traffic", "Day", statsData.time, "date")}${table("Writing Requests", "Path", statsData.paths, "clientRequestPath")}${table("Countries", "Country", statsData.countries, "clientCountryName")}</div>`
        : Array.isArray(historic.value) ? readershipTable({title: "Daily Requests", rows: historic.value}) : "<p>Edge analytics unavailable for this account or period.</p>"}
      <p><a href="https://dash.cloudflare.com/">Open Cloudflare Web Analytics</a> for browser readership and performance, once enabled.</p></section>
      <section><h2>Downloadable Publications</h2>${items ? items.length ? "<ul>" + items.map((item) => `<li>${escape(item.title)} · ${escape(item.type)} · ${escape(item.version)}</li>`).join("") + "</ul>" :
        "<p>No downloadable publications have been released.</p>" : "<p>The public catalogue could not be checked.</p>"}</section>
      <section><h2>Enquiries and Subscribers</h2><p>No inbox or newsletter data source is connected.</p></section></main></html>`, "text/html; charset=utf-8");
  }
};
