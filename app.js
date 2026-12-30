"use strict";
/* Upway Photo Studio: front end. Talks only to the local server (studio/demo_app.py).
   Screens (address after #): / folders · /f/<id>[/studio|details|damage] · /360/<id> · /camera · /activity ·
   /database · /backoffice (demo only). The demo player lives in demo.js. */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ------------------------------------------------------------------ icons */
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  folders: svg('<path fill="currentColor" d="M2.500 6.500A2 2 0 0 1 4.500 4.500h4.200a2 2 0 0 1 1.600.8l1.200 1.600h8a2 2 0 0 1 2 2V17.500a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z"/>'),
  spin: svg('<path d="M20 12c0 2.2-3.6 4-8 4s-8-1.800-8-4 3.6-4 8-4c2.5 0 4.700.6 6.200 1.500"/><path d="M18.500 5.800v3.900h-3.900"/><path d="M10 13.800 12.400 16 10 18.200"/>'),
  camera: svg('<path d="M4 8h3l1.6-2.4h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.4" r="3.6"/>'),
  send: svg('<path d="M7 18a4.5 4.5 0 0 1-.6-8.960A6 6 0 0 1 17.800 9.500 4.300 4.300 0 0 1 17 18"/><path d="M12 12v8M9 14.500l3-3 3 3"/>'),
  activity: svg('<path d="M3 12h4l2.500 6 5-13 2.500 7h4"/>'),
  data: svg('<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v12c0 1.500 3.100 2.800 7 2.800s7-1.300 7-2.800V6M5 12c0 1.500 3.100 2.800 7 2.800s7-1.300 7-2.800"/>'),
  more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  search: svg('<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4.300-4.300"/>'),
  image: svg('<rect x="3.500" y="4.500" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.600"/><path d="m4 17 5-4.500 4 3.500 3-2.500 4.500 4"/>'),
  upload: svg('<path d="M12 16V5M7.500 9.500 12 5l4.500 4.500M5 19h14"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  left: svg('<path d="m15 5-7 7 7 7"/>'),
  right: svg('<path d="m9 5 7 7-7 7"/>'),
  check: svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'),
  play: svg('<path d="M8 5.500v13l11-6.500z" fill="currentColor"/>'),
  pause: svg('<path d="M9 6v12M15 6v12" stroke-width="2.600"/>'),
  step: svg('<path d="M6 5.500v13l9-6.500z" fill="currentColor"/><path d="M18 6v12" stroke-width="2.400"/>'),
  restart: svg('<path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4"/>'),
  sliders: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
};
$$("[data-icon]").forEach(el => (el.innerHTML = ICON[el.dataset.icon]));

/* ------------------------------------------------------------------ state + helpers */
const S = {
  state: null, bike: null, bo: null, db: null, route: { view: "home" }, lastActive: undefined, keys: {},
  filter: "all", query: "", show: "cutout", viewer: null,
  v360: { idx: 0, playing: false, speed: 1, mode: "cutout", timer: null },
  demo: { sample: "", mistake: "none", order: false },
};
const PROD = () => !!(S.state && S.state.mode === "production");
const hhmm = t => (t ? new Date(t * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");
/* A folder is called by its Bike ID. Until it has one, by the time it was opened. */
const bikeIdOf = id => { const f = S.state && [...S.state.bikes, ...S.state.uploaded].find(x => x.id === id); return (f && f.bike_id) || ""; };
const nm = id => bikeIdOf(id) || (/^SH\d{6}/.test(id) ? `No ID ${id.slice(2, 4)}:${id.slice(4, 6)}` : id);
const mb = b => (b / 1e6).toFixed(b > 1e8 ? 0 : 1) + " MB";
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;
const ROLE_GROUP = r => (r.startsWith("studio_") ? "studio" : r.startsWith("damage") ? "damage" : "details");

const asset = u => (window.StaticDemo ? StaticDemo.asset(u) : u);      // the public web demo draws its own pictures
async function api(path, body, raw) {
  if (window.StaticDemo) return StaticDemo.api(path, body);
  const opt = body === undefined ? {} : raw
    ? { method: "POST", headers: { "X-Studio": "1", "Content-Type": body.type || "application/octet-stream" }, body }
    : { method: "POST", headers: { "X-Studio": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const r = await fetch(path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 3600); }
const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message); } };

/** Put HTML into an element only when it changed; keep keyboard focus on the same control. */
function paint(el, html) {
  if (!el || S.keys[el.id] === html) return false;
  S.keys[el.id] = html;
  const a = document.activeElement, key = a && el.contains(a) && a.dataset.key;
  el.innerHTML = html;
  if (key) { const n = el.querySelector(`[data-key="${CSS.escape(key)}"]`); if (n) n.focus({ preventScroll: true }); }
  return true;
}

/* ------------------------------------------------------------------ dialogs */
let modalDone = null, modalReturn = null;
function openModal(html, { wide, onClose } = {}) {
  const m = $("#modal");
  modalReturn = document.activeElement;
  modalDone = onClose || null;
  m.innerHTML = `<div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <button class="iconbtn modal-x" data-close aria-label="Close">${ICON.close}</button>${html}</div>`;
  m.hidden = false;
  (m.querySelector("[autofocus]") || m.querySelector(".modal-x")).focus();
}
function closeModal(result) {
  const m = $("#modal");
  if (m.hidden) return;
  m.hidden = true; m.innerHTML = "";
  const done = modalDone; modalDone = null;
  if (modalReturn && modalReturn.isConnected) modalReturn.focus();
  if (done) done(result);
}
function ask({ title, body, ok, cancel = "Cancel", input }) {
  return new Promise(resolve => {
    openModal(`<h2 id="modal-title">${esc(title)}</h2><p class="muted">${body}</p>
      ${input !== undefined ? `<input class="input" id="ask-input" value="${esc(input)}" aria-label="${esc(title)}" autofocus>` : ""}
      <div class="modal-actions"><button class="btn" data-close>${esc(cancel)}</button><button class="btn primary" id="ask-ok" ${input === undefined ? "autofocus" : ""}>${esc(ok)}</button></div>`,
      { onClose: r => resolve(r ?? null) });
    $("#ask-ok").onclick = () => closeModal(input !== undefined ? $("#ask-input").value : true);
    if (input !== undefined) $("#ask-input").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); closeModal(e.target.value); } };   // scanners end with Enter
  });
}

/* ------------------------------------------------------------------ what a shoot is doing */
function statusOf(b) {
  const j = b.job || {}, c = b.counts, busy = j.state === "running" || j.state === "queued";
  const steps = [!b.missing, c.cutouts >= 7, !!(b.upload.allowed || b.handover), !!b.handover];
  let text, tone = "", group = "progress";
  if (busy) text = j.kind === "upload" ? "Sending" : "Cleaning backgrounds";
  else if (b.handover) { text = PROD() ? "Waiting for Backoffice" : "Sent"; tone = "ok"; group = "sent"; }
  else if (c.errors) { text = plural(c.errors, "mistake"); tone = "err"; group = "you"; }
  else if (b.missing) text = b.photos ? "Waiting for photos" : "Empty";
  else if (c.review) { text = "Needs review"; tone = "warn"; group = "you"; }
  else if (b.upload.allowed) { text = "Ready to send"; tone = "accent"; group = "you"; }
  else { text = "Ready to clean"; group = "you"; }
  return { text, tone, group, steps, busy };
}
function allFolders() {
  const st = S.state;
  const open = st.bikes.map(b => ({ id: b.id, open: true, b, when: b.created, photos: b.photos, cover: b.cover, s: statusOf(b) }));
  const sent = st.uploaded.filter(u => !st.bikes.some(b => b.id === u.id))
    .map(u => ({ id: u.id, open: false, u, when: u.when, photos: u.files, cover: u.cover, s: { text: "In the Backoffice", tone: "ok", group: "sent", steps: [1, 1, 1, 1] } }));
  return [...open, ...sent].sort((a, b) => b.when - a.when);      // newest first
}

/* ------------------------------------------------------------------ covers */
/* Folder icons drawn in the style of the two computers the app runs on (Mac: blue, Windows: yellow), with the
   cover photo as a print on the front. theme.js picks the style from the computer; the library panel can change it. */
const FOLDERS = {
  mac: { back: "M4 12Q4 6 10 6H33Q37 6 40 9L42 11Q44 13 48 13H90Q96 13 96 19V70Q96 76 90 76H10Q4 76 4 70Z",
         front: "M4 25Q4 20 9 20H91Q96 20 96 25V70Q96 76 90 76H10Q4 76 4 70Z", edge: "M7 21.300H93", backFill: "#3b97d3" },
  win: { back: "M3 10Q3 6 7 6H34Q37 6 39 8L45 14H93Q97 14 97 18V72Q97 76 93 76H7Q3 76 3 72Z",
         front: "M3 26Q3 22 7 22H37Q40 22 42 20.500L44 19Q46 17.500 49 17.500H93Q97 17.500 97 21.500V72Q97 76 93 76H7Q3 76 3 72Z", edge: "M6 23.300H38Q41 23.300 43 21.800L45 20.300Q47 18.900 50 18.900H94", backFill: "#dc9a1c" },
};
const folderStyle = () => (document.documentElement.dataset.folders === "win" ? "win" : "mac");
const folderArt = (photo = "") => { const k = folderStyle(), f = FOLDERS[k];
  return `<span class="fold"><svg viewBox="0 0 100 80" aria-hidden="true" focusable="false"><path d="${f.back}" fill="${f.backFill}"/><g class="f-flap"><path d="${f.front}" fill="url(#folder-${k})"/><path class="f-edge" d="${f.edge}"/></g></svg>${photo ? `<span class="fold-photo">${photo}</span>` : ""}</span>`; };
const coverHTML = (id, cover, alt = "") => (cover ? folderArt(`<img src="${asset(`/cover/${id}?v=${cover.v}`)}" alt="${esc(alt)}">`) : folderArt());

async function pickCover(id) {
  const open = S.state.bikes.some(b => b.id === id);
  const detail = open ? await api("/api/bike/" + id) : null;
  const info = allFolders().find(f => f.id === id);
  const current = info && info.cover;
  const photos = detail ? detail.photos : [];
  openModal(`<h2 id="modal-title">Cover for ${esc(nm(id))}</h2>
    <p class="muted">Shown on the folder only. It is never sent to the Backoffice.</p>
    ${photos.length ? `<div class="picker">${photos.map(p => `<button class="pick ${current && current.pid === p.id ? "on" : ""}" data-pick="${p.id}" data-bid="${id}">
      <img src="${asset(`/media/${id}/${p.id}/${p.cutout ? "white" : "thumb"}/t.jpg?w=360`)}" alt=""><span>${esc(p.label)}</span></button>`).join("")}</div>`
      : `<p class="note">${open ? "No photos in this folder yet." : "The photos of this shoot are no longer on this computer."} You can still upload a picture.</p>`}
    <div class="modal-actions split">
      <button class="btn" data-upload-cover="${id}">${ICON.upload}<span>Upload a picture</span></button>
      ${current ? `<button class="btn ghost" data-clear-cover="${id}">Use the default folder</button>` : ""}
    </div>`, { wide: true });
}
async function afterCover(msg) { closeModal(); toast(msg); await poll(); }
$("#cover-file").addEventListener("change", guard(async e => {
  const f = e.target.files[0], id = e.target.dataset.bid;
  e.target.value = "";
  if (!f) return;
  await api(`/api/bike/${id}/cover/upload`, f, true);
  await afterCover("Cover updated");
}));

/* ------------------------------------------------------------------ routing */
function parseRoute() {
  const p = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (p[0] === "f" && p[1]) return { view: "folder", id: p[1], tab: ["studio", "details", "damage"].includes(p[2]) ? p[2] : "all" };
  if (p[0] === "360") return { view: "spin", id: p[1] || null };
  if (["camera", "activity", "database", "backoffice"].includes(p[0])) return { view: p[0] };
  return { view: "home" };
}
const go = hash => { if (location.hash !== hash) location.hash = hash; };
window.addEventListener("hashchange", guard(async () => {
  const before = S.route;
  S.route = parseRoute();
  if (S.viewer) closeViewer();
  closeModal();
  if (before.view === "spin" && S.route.view !== "spin") play360(false);
  if (before.view !== S.route.view || before.id !== S.route.id) { S.bike = null; window.scrollTo(0, 0); }
  delete S.keys.main; $("#main").dataset.view = "";
  await poll();
}));

/* ------------------------------------------------------------------ polling */
let polling = null;
async function poll() {
  if (polling) return polling;
  polling = (async () => {
    try {
      const st = await api("/api/state");
      S.state = st;
      document.body.dataset.mode = st.mode;
      if (!S.viewer && $("#modal").hidden) {
        // the next bike: if you were watching the folder that was receiving photos, move on with it
        if (st.active && S.lastActive && st.active !== S.lastActive && S.route.view === "folder" && S.route.id === S.lastActive) go(`#/f/${st.active}`);
        S.lastActive = st.active;
      }
      const r = S.route;
      const want = r.view === "folder" || r.view === "spin" ? r.id || st.active || (st.bikes[0] && st.bikes[0].id) : null;
      S.bike = want && st.bikes.some(b => b.id === want) ? await api("/api/bike/" + want) : null;
      if (r.view === "folder" && !S.bike && st.uploaded.some(u => u.id === r.id) && !PROD()) {
        if (!S.bo || S.bo.id !== r.id) S.bo = await api("/api/bo/bike/" + r.id).catch(() => null);
      }
      if (r.view === "database") S.db = await api("/api/db");
      render();
    } catch (e) { if (!S.state) paint($("#main"), `<div class="empty-page"><h1>Cannot reach the studio</h1><p class="muted">The app on this computer is not answering. Start it again, then reload.</p></div>`); }
  })();
  try { await polling; } finally { polling = null; }
}

/* ------------------------------------------------------------------ shell */
function navItems() {
  return [
    { v: "home", h: "#/", t: "Folders", i: "folders" },
    { v: "spin", h: "#/360", t: "360° view", s: "360°", i: "spin" },
    { v: "camera", h: "#/camera", t: "Camera & import", s: "Camera", i: "camera" },
    ...(PROD() ? [] : [{ v: "backoffice", h: "#/backoffice", t: "Backoffice (mock)", s: "Backoffice", i: "send" }]),
    { v: "activity", h: "#/activity", t: "Activity", i: "activity" },
    ...(window.StaticDemo ? [] : [{ v: "database", h: "#/database", t: "Database", i: "data" }]),
  ];
}
function nowLine() {
  const st = S.state, cam = st.camera, imp = cam.importing;
  if (imp.state === "importing") return ["busy", `Importing ${imp.done} of ${imp.total} photos from ${imp.volume}`];
  const busy = st.bikes.find(b => ["running", "queued"].includes(b.job.state));
  if (busy) return ["busy", busy.job.kind === "upload" ? `Sending ${nm(busy.id)} to the Backoffice` : `Cleaning ${nm(busy.id)}${busy.job.current ? `: ${busy.job.current}` : ""} (${busy.job.done || 0} of ${busy.job.total || "…"})`];
  const bad = st.bikes.find(b => b.job.state === "error");
  if (bad) return ["err", `${nm(bad.id)} stopped: ${bad.job.error}`];
  const cur = st.bikes.find(b => b.id === st.active);
  if (cur && cur.photos) return ["on", `New photos go into ${nm(cur.id)}`];
  return ["", "Ready for the next bike"];
}
/* The left panel, as in a photo library: the filters, then every bike folder. */
function renderLibrary() {
  const all = allFolders(), r = S.route;
  paint($("#library"), `<section class="lib"><h2>Library</h2>${FILTERS.map(([k, t]) => {
      const on = r.view === "home" && S.filter === k;
      return `<button class="libitem ${on ? "on" : ""}" data-filter="${k}" data-key="lf-${k}" aria-pressed="${on}"><span class="tx">${k === "all" ? "All folders" : t}</span><span class="n">${k === "all" ? all.length : all.filter(f => f.s.group === k).length}</span></button>`; }).join("")}</section>
    <section class="lib"><h2>Folders</h2>${all.length ? all.map(f => `<a class="libitem ${r.view === "folder" && r.id === f.id ? "on" : ""}" href="#/f/${f.id}" data-key="lb-${f.id}" title="${esc(nm(f.id))}: ${esc(f.s.text)}">${ICON.folders}<span class="tx">${esc(nm(f.id))}</span><i class="lab ${f.s.tone}" aria-label="${esc(f.s.text)}"></i><span class="n">${f.photos}</span></a>`).join("") : '<p class="note">No folders yet.</p>'}</section>
    <section class="lib"><h2>Folder icons</h2><div class="seg" role="group" aria-label="Folder icons">${[["mac", "Mac"], ["win", "Windows"]].map(([k, t]) => `<button data-folders="${k}" data-key="fi-${k}" class="${folderStyle() === k ? "on" : ""}" aria-pressed="${folderStyle() === k}">${t}</button>`).join("")}</div></section>`);
}
function renderShell() {
  const st = S.state, r = S.route;
  const on = r.view === "folder" ? "home" : r.view;
  const link = (n, short) => `<a class="navitem ${on === n.v ? "on" : ""}" href="${n.h}" data-key="nav-${n.v}" ${on === n.v ? 'aria-current="page"' : ""} title="${n.t}"><span class="ic">${ICON[n.i]}</span><span class="tx">${short ? n.s || n.t : n.t}</span></a>`;
  paint($("#nav"), navItems().map(n => `<a class="module ${on === n.v ? "on" : ""}" href="${n.h}" data-key="nav-${n.v}" ${on === n.v ? 'aria-current="page"' : ""} title="${n.t}">${n.s || n.t}</a>`).join(""));
  renderLibrary();
  const tabs = navItems().filter(n => ["home", "spin", "camera", "activity"].includes(n.v));
  paint($("#tabbar"), tabs.map(n => link(n, true)).join("") + `<button class="navitem" data-more data-key="more"><span class="ic">${ICON.more}</span><span class="tx">More</span></button>`);
  const modes = st.peer
    ? `<div class="modes" role="group" aria-label="Which copy">${[["production", "Live"], ["demo", "Demo"]].map(([m, t]) => st.mode === m
        ? `<span class="on" aria-current="true">${t}</span>` : `<a href="${esc(st.peer)}">${t}</a>`).join("")}</div>`
    : `<div class="modes single"><span class="on">${PROD() ? "Live" : window.StaticDemo ? "Web demo" : "Demo"}</span></div>`;
  paint($("#mode"), modes);
  if (st.site) paint($("#site"), esc(st.site));
  paint($("#top-right"), st.peer ? `<a class="btn small mob-only" href="${esc(st.peer)}">${PROD() ? "Open demo" : "Go live"}</a>` : "");
  const [tone, text] = nowLine();
  paint($("#now"), `<span class="dot ${tone}"></span><span>${esc(text)}</span>`);

  const cur = st.bikes.find(b => b.id === st.active && !b.handover && b.job.kind !== "upload");
  paint($("#capture"), PROD() ? `<button class="btn wide" data-next data-key="next">${ICON.plus}<span>Start next bike</span></button>` : "");
  const c = st.camera;
  const camText = c.usb.length ? c.usb[0].name : c.mounts.length ? `Card: ${c.mounts[0].name}` : "No camera";
  paint($("#camchip"), `<span class="dot ${c.usb.length || c.mounts.length ? "on" : ""}"></span><span class="tx"><b>${esc(camText)}</b><small>Auto import ${c.auto_import ? "on" : "off"}</small></span>`);
}

function render() {
  if (!S.state) return;
  renderShell();
  const main = $("#main"), r = S.route;
  if (main.dataset.view !== r.view) { main.dataset.view = r.view; main.innerHTML = ""; delete S.keys.main; Object.keys(S.keys).filter(k => k.startsWith("v-")).forEach(k => delete S.keys[k]); }
  ({ home: renderHome, folder: renderFolder, spin: render360, camera: renderCamera, activity: renderActivity, database: renderDb, backoffice: renderBackoffice }[r.view])(main);
  if (S.viewer) refreshViewer();
  if (window.Player) Player.render();
}

/* ------------------------------------------------------------------ folders (home) */
const FILTERS = [["all", "All"], ["you", "Needs you"], ["progress", "In progress"], ["sent", "Sent"]];
function renderHome(main) {
  if (!$("#v-grid")) {
    main.innerHTML = `<div class="page-head"><div><h1>Folders</h1><p class="muted" id="v-count"></p></div>
        <label class="search">${ICON.search}<input id="q" type="search" placeholder="Search folders" aria-label="Search folders" value="${esc(S.query)}" autocomplete="off"><kbd>/</kbd></label></div>
      <div class="chips" id="v-chips" role="group" aria-label="Filter folders"></div>
      <div class="folders" id="v-grid"></div>`;
    ["v-count", "v-chips", "v-grid"].forEach(k => delete S.keys[k]);
  }
  const all = allFolders(), q = S.query.trim().toLowerCase();
  const rows = all.filter(f => (S.filter === "all" || f.s.group === S.filter) && (!q || `${nm(f.id)} ${f.id} ${f.s.text} ${hhmm(f.when)}`.toLowerCase().includes(q)));
  paint($("#v-count"), all.length ? esc(plural(all.length, "bike folder")) : "No bikes yet");
  paint($("#v-chips"), FILTERS.map(([k, t]) => { const n = k === "all" ? all.length : all.filter(f => f.s.group === k).length;
    return `<button class="chip ${S.filter === k ? "on" : ""}" data-filter="${k}" data-key="f-${k}" aria-pressed="${S.filter === k}">${t}<span>${n}</span></button>`; }).join(""));
  const empty = !all.length
    ? `<div class="empty-page">${folderArt()}<h2>No folders yet</h2><p class="muted">${PROD() ? "The first photo from a camera, card or the hot folder opens one." : "Press Play to run a demo bike."}</p></div>`
    : `<div class="empty-page"><h2>Nothing matches</h2><p class="muted">Try another word, or show all folders.</p><button class="btn" data-filter="all">Show all folders</button></div>`;
  paint($("#v-grid"), rows.length ? rows.map(f => `<article class="folder">
      <a class="cover" href="#/f/${f.id}" data-key="c-${f.id}" aria-label="Open ${esc(nm(f.id))}">${coverHTML(f.id, f.cover)}</a>
      <button class="iconbtn cover-btn" data-cover="${f.id}" data-key="cb-${f.id}" aria-label="Change cover of ${esc(nm(f.id))}" title="Change cover">${ICON.image}</button>
      <div class="f-title"><a href="#/f/${f.id}">${esc(nm(f.id))}</a>${f.id === S.state.active && f.open && PROD() ? '<span class="live">gets new photos</span>' : ""}<time>${hhmm(f.when)}</time></div>
      <div class="f-meta"><span class="badge ${f.s.tone}">${esc(f.s.text)}</span><span>${plural(f.photos, "photo")}</span></div>
      <div class="mini" aria-hidden="true">${f.s.steps.map(d => `<i class="${d ? "d" : ""}"></i>`).join("")}</div>
    </article>`).join("") : empty);
}

/* ------------------------------------------------------------------ one folder */
const issueOf = (p, sev) => p.issues.filter(i => i.severity === sev);
const SLOT = { dash: "Cockpit (dash)", motor: "Motor", drivetrain: "Drivetrain", fork: "Fork" };
function tileHTML(p, bid, busy) {
  const showCut = S.show === "cutout" && !!p.cutout;
  const src = asset(`/media/${bid}/${p.id}/${showCut ? "white" : "thumb"}/t.jpg?w=720`);
  const errs = issueOf(p, "error");
  const state = errs.length ? ["err", errs[0].title] : p.status === "review" ? ["warn", "Review"] : p.status === "accepted" ? ["ok", "Accepted"] : p.status === "ok" ? ["ok", "OK"] : ["", "Not checked"];
  return `<button class="tile ${p.status} l-${state[0]}" data-pid="${p.id}" data-key="t-${p.id}" aria-label="${esc(p.label)}: ${esc(state[1])}. Open">
    <span class="frame ${showCut ? "" : "orig"}"><img src="${src}" alt="" loading="lazy" decoding="async">${busy && p.cutout_needed && !p.cutout ? '<i class="shimmer"></i>' : ""}</span>
    <span class="cap">${flagHTML(state[0])}<span>${esc(p.label)}${p.cutout_needed ? "" : "<em>unedited</em>"}</span><span class="badge ${state[0]}">${esc(state[1])}</span></span></button>`;
}
const FLAG = { ok: '<path d="M6 21V4M6 5h11l-2.500 3.500L17 12H6"/>', warn: '<path d="M12 4 21 19H3zM12 10v4M12 16.500v.5"/>', err: '<path d="M7 7l10 10M17 7 7 17"/>' };
const flagHTML = tone => (FLAG[tone] ? `<i class="flag ${tone}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${FLAG[tone]}</svg></i>` : "");
const slotHTML = label => `<div class="slot"><span class="frame">${ICON.camera}</span><span class="cap"><span>${esc(label)}</span><em>waiting</em></span></div>`;

function journey(b, ev, running) {
  const items = [
    ["Import", ev.missing.length ? `${10 - ev.missing.length} of 10 photos` : plural(b.photos.length, "photo"), !ev.missing.length],
    ["Clean", `${ev.counts.cutouts} of 7 backgrounds`, ev.counts.cutouts >= 7],
    ["Review", ev.counts.errors ? plural(ev.counts.errors, "mistake") : ev.counts.review ? `${ev.counts.review} to check` : ev.counts.cutouts >= 7 ? "All checked" : "After cleaning", ev.upload.allowed || !!b.handover],
    ["Backoffice", b.handover ? `Sent ${hhmm(b.handover.when)}` : "Not sent yet", !!b.handover],
  ];
  const now = items.findIndex(i => !i[2]);
  return `<ol class="journey" aria-label="Progress of this bike">${items.map((s, i) => `<li class="${s[2] ? "done" : i === now ? "now" : ""} ${i === now && running ? "busy" : ""}" ${i === now ? 'aria-current="step"' : ""}>
    <span class="node">${s[2] ? ICON.check : ""}</span><b>${s[0]}</b><small>${esc(s[1])}</small></li>`).join("")}</ol>`;
}

function renderFolder(main) {
  const b = S.bike, r = S.route;
  if (!b) return renderGone(main);
  const ev = b.evaluation, byRole = Object.fromEntries(b.photos.map(p => [p.role, p]));
  const errors = b.photos.filter(p => p.status === "error"), reviews = b.photos.filter(p => p.status === "review");
  const running = b.job.state === "running" || b.job.state === "queued";
  const pend = ev.counts.cutouts < 7 || b.photos.some(p => p.status === "pending");
  const sum = S.state.bikes.find(x => x.id === b.id) || {};
  let status;
  if (running) status = b.job.kind === "upload" ? `${b.job.current || "Sending"}: ${b.job.done} of ${b.job.total}` : `Cleaning ${b.job.current || ""} (${b.job.done || 0} of ${b.job.total || "…"})`;
  else if (b.handover) status = `Sent at ${hhmm(b.handover.when)}. Waiting for the Backoffice.`;
  else if (ev.missing.length) status = `Waiting for ${plural(ev.missing.length, "more photo")}.`;
  else if (pend) status = "All photos are in. Backgrounds are not cleared yet.";
  else if (ev.counts.errors) status = `${plural(ev.counts.errors, "mistake")} to fix before it can be sent.`;
  else if (ev.counts.review) status = `${plural(ev.counts.review, "photo")} waiting for your review.`;
  else status = "Everything passed. Ready to send to the Backoffice.";

  let primary = "";
  if (!running && !b.handover) {
    if (errors.length) primary = `<button class="btn primary" data-review data-key="primary">Show the mistakes</button>`;
    else if (pend && !ev.missing.length) primary = `<button class="btn primary" data-process data-key="primary">Clean backgrounds</button>`;
    else if (reviews.length) primary = `<button class="btn primary" data-review data-key="primary">Review ${plural(reviews.length, "photo")}</button>`;
    else if (ev.upload.allowed) primary = `<button class="btn primary" data-send data-key="primary">${ICON.send}<span>Send to Backoffice</span></button>`;
  }

  const groups = [
    ["studio", "Studio", "Six fixed cameras", [45, 90, 135, 225, 270, 315].map(a => { const p = byRole[`studio_${String(a).padStart(3, "0")}`]; return p ? tileHTML(p, b.id, running) : slotHTML(`Camera ${a}°`); })],
    ["details", "Cockpit & details", "Handheld, sorted by capture time", Object.keys(SLOT).map(k => (byRole[k] ? tileHTML(byRole[k], b.id, running) : slotHTML(SLOT[k])))],
    ["damage", "Damage", "Count varies per bike", b.photos.filter(p => p.role.startsWith("damage")).map(p => tileHTML(p, b.id, running))],
  ];
  const counts = { all: b.photos.length, studio: 0, details: 0, damage: 0 };
  b.photos.forEach(p => counts[ROLE_GROUP(p.role)]++);
  const tabs = [["all", "All photos"], ["studio", "Studio"], ["details", "Cockpit & details"], ["damage", "Damage"]];

  const parked = PROD() && !b.handover && !(running && b.job.kind === "upload") && b.id !== S.state.active;
  const notes =
    (b.upload_error ? `<div class="notice err"><h3>The Backoffice did not confirm</h3><p>${esc(b.upload_error)} The folder was kept. Nothing was deleted.</p></div>` : "") +
    (parked ? `<div class="notice warn row"><div><h3>New photos are not going into this folder</h3><p>${S.state.active ? `They go into ${esc(nm(S.state.active))}.` : "The next one opens a new folder."}</p></div><button class="btn" data-add-to="${b.id}" data-key="addto">Add photos to this folder</button></div>` : "") +
    (errors.length ? `<div class="notice err"><h3>${plural(errors.length, "photo")} taken or filed wrongly</h3><ul>${errors.map(p => `<li><button class="link" data-open="${p.id}">${esc(p.label)}</button> ${esc(issueOf(p, "error")[0].title.replace(/[.?!]?$/, m => m || "."))} ${esc(issueOf(p, "error")[0].detail.split(". ")[0].replace(/\.$/, ""))}.</li>`).join("")}</ul></div>` : "") +
    (!errors.length && reviews.length && !running ? `<div class="notice warn"><h3>${reviews.length} photo${reviews.length > 1 ? "s need" : " needs"} a quick look</h3><p>Open each one, then accept or flag it.</p></div>` : "");

  const done = !b.photos.some(p => p.status === "pending") && ev.counts.photos > 0;
  const checks = [
    [!ev.missing.length, window.StaticDemo ? "All required photos are in the folder" : "All 10 required photos are in the folder"],
    [ev.counts.cutouts >= 7, "7 backgrounds cleared (6 studio and the cockpit)"],
    [done && !ev.counts.errors, "No mistakes: angle, order, duplicates, quality"],
    [done && !ev.counts.review, "Every flagged photo checked by a person"],
  ];
  const handNote = PROD()
    ? `Goes to <code>${esc(S.state.handover_folder)}</code>. Cutouts as JPEG on flat white. The local copy is kept.`
    : "Goes to the mock Backoffice. The local folder is deleted after it confirms.";

  paint(main, `
    <div class="doc"><div class="doc-main">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#/">Folders</a>${ICON.right}<span>${esc(nm(b.id))}</span></nav>
    <div class="folder-head">
      <button class="head-cover" data-cover="${b.id}" data-key="hc" aria-label="Change cover" title="Change cover">${coverHTML(b.id, sum.cover)}<span>${ICON.image}</span></button>
      <div class="head-text"><div class="head-title"><h1>${esc(nm(b.id))}</h1>${b.handover ? "" : `<button class="btn small ${b.bike_id ? "ghost" : "primary"}" data-bike-id="${b.id}" data-key="bikeid">${b.bike_id ? "Change ID" : "Add Bike ID"}</button>`}</div><p class="muted">${esc(status)}</p></div>
      <div class="head-actions"><a class="btn" href="#/360/${b.id}" data-key="to360">${ICON.spin}<span>360°</span></a></div>
    </div>
    ${notes}
    <div class="toolbar">
      <div class="tabs" role="tablist" aria-label="Sections of this folder">${tabs.map(([k, t]) => `<a role="tab" aria-selected="${r.tab === k}" class="${r.tab === k ? "on" : ""}" data-key="tab-${k}" href="#/f/${b.id}${k === "all" ? "" : "/" + k}">${t}<span>${counts[k]}</span></a>`).join("")}</div>
      <div class="seg" role="group" aria-label="Show">${[["cutout", "Cleaned"], ["orig", "Original"]].map(([k, t]) => `<button data-show="${k}" data-key="s-${k}" class="${S.show === k ? "on" : ""}" aria-pressed="${S.show === k}">${t}</button>`).join("")}</div>
    </div>
    ${groups.filter(g => r.tab === "all" || r.tab === g[0]).map(([k, title, sub, tiles]) => `<section class="group">
      <header><h2>${title}</h2><p>${sub}</p></header>
      <div class="grid ${k}">${tiles.length ? tiles.join("") : `<p class="note">No damage photos in this folder.</p>`}</div></section>`).join("")}
    </div>
    <aside class="inspector" aria-label="About this folder">
      ${primary ? `<div class="insp-action">${primary}</div>` : ""}
      <section class="insp-progress"><h2>Progress</h2>${journey(b, ev, running)}</section>
      <section class="insp-checks"><h2>Before it can be sent</h2><ul class="gate">${checks.map(c => `<li class="${c[0] ? "ok" : ""}"><span>${c[0] ? ICON.check : ""}</span>${c[1]}</li>`).join("")}</ul></section>
      <section class="insp-delivery"><h2>Delivery</h2><p>${handNote}</p>${b.handover ? `<p><b>Sent ${b.handover.files} files (${mb(b.handover.bytes)}) at ${hhmm(b.handover.when)}.</b></p>` : ""}</section>
    </aside></div>`);
}

function renderGone(main) {
  const r = S.route, up = S.state.uploaded.find(u => u.id === r.id);
  if (!up) return paint(main, `<div class="empty-page">${folderArt()}<h1>That folder is not here</h1><p class="muted">It may have been removed by a demo reset.</p><a class="btn" href="#/">Back to folders</a></div>`);
  const files = S.bo && S.bo.id === up.id ? S.bo.files : [];
  paint(main, `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/">Folders</a>${ICON.right}<span>${esc(nm(up.id))}</span></nav>
    <div class="folder-head"><button class="head-cover" data-cover="${up.id}" data-key="hc" aria-label="Change cover">${coverHTML(up.id, up.cover)}<span>${ICON.image}</span></button>
      <div class="head-text"><h1>${esc(nm(up.id))} is in the Backoffice</h1><p class="muted">Confirmed as ${esc(up.confirmation)}.${window.StaticDemo ? "" : ` Local folder deleted, ${mb(up.freed_bytes)} freed.`}</p></div>
      <div class="head-actions"><a class="btn primary" href="#/backoffice">Open Backoffice</a></div></div>
    <section class="group"><header><h2>What the Backoffice received</h2><p>${plural(up.files, "file")}${window.StaticDemo ? "" : `, ${mb(up.bytes_sent)}`} (mock previews)</p></header>
      <div class="grid studio">${files.map(f => `<figure class="slot filled"><span class="frame"><img src="${asset(`/bomedia/${up.id}/${f.file}`)}" alt="" loading="lazy"></span><figcaption class="cap"><span>${esc(f.label)}</span></figcaption></figure>`).join("")}</div></section>`);
}

/* ------------------------------------------------------------------ 360° view (the six fixed cameras, stepped) */
const CAM_ANGLES = [45, 90, 135, 225, 270, 315];
const frames360 = b => { const by = Object.fromEntries(b.photos.map(p => [p.role, p])); return CAM_ANGLES.map(a => ({ a, p: by[`studio_${String(a).padStart(3, "0")}`] })); };
const frameSrc = (b, p, w) => asset(`/media/${b.id}/${p.id}/${S.v360.mode === "cutout" && p.cutout ? "white" : "thumb"}/t.jpg?w=${w}`);
function render360(main) {
  const b = S.bike, v = S.v360, open = S.state.bikes.filter(x => x.photos);
  const picker = open.length > 1 ? `<label class="field inline">Folder<select class="input" id="spin-pick">${open.map(x => `<option value="${x.id}" ${b && x.id === b.id ? "selected" : ""}>${esc(nm(x.id))}</option>`).join("")}</select></label>` : "";
  const head = `<div class="page-head"><div><h1>360° view</h1><p class="muted">${b ? esc(nm(b.id)) : "Six fixed cameras"}</p></div>${picker}</div>`;
  const fr = b ? frames360(b) : [];
  if (!b || !fr.some(f => f.p)) return paint(main, head + `<div class="empty-page">${folderArt()}<h2>No studio photos yet</h2><p class="muted">Cameras at ${CAM_ANGLES.join("°, ")}°.</p></div>`);
  if (!fr[v.idx] || !fr[v.idx].p) v.idx = fr.findIndex(f => f.p);
  const changed = paint(main, head + `<div class="spin">
      <div class="spin-view" id="vcanvas" role="img" aria-label="Bike seen from six angles">${fr.map((f, i) => (f.p ? `<img data-f="${i}" src="${frameSrc(b, f.p, 1400)}" alt="" draggable="false">` : "")).join("")}<div class="deg" id="v360deg"></div></div>
      <div class="spin-bar">
        <button class="round" id="v360prev" data-key="p" aria-label="Previous angle">${ICON.left}</button>
        <button class="round solid" id="v360play" data-key="pl" aria-label="Play or pause"></button>
        <button class="round" id="v360next" data-key="n" aria-label="Next angle">${ICON.right}</button>
        <label class="speed">Speed<input type="range" id="v360speed" min="0.5" max="3" step="0.5" value="${v.speed}"><span id="v360sv">${v.speed}x</span></label>
        <div class="seg">${[["cutout", "Cleaned"], ["orig", "Original"]].map(([k, t]) => `<button data-vm="${k}" data-key="vm-${k}" class="${v.mode === k ? "on" : ""}">${t}</button>`).join("")}</div>
      </div>
      <div class="spin-thumbs">${fr.map((f, i) => (f.p ? `<button data-frame="${i}" data-key="fr-${i}" aria-label="Camera ${f.a} degrees"><img src="${asset(`/media/${b.id}/${f.p.id}/thumb/t.jpg?w=240`)}" alt=""><b>${f.a}°</b></button>` : `<button class="missing" disabled>${f.a}°<br>missing</button>`)).join("")}</div>
      <p class="note">Six still angles. There is no camera at 0° or 180°.</p>
    </div>`);
  if (changed) bind360();
  set360(v.idx);
  playIcon();
}
function playIcon() { const pb = $("#v360play"); if (pb) pb.innerHTML = S.v360.playing ? ICON.pause : ICON.play; }
function set360(i) {
  const b = S.bike, v = S.v360; if (!b) return;
  const fr = frames360(b); if (!fr[i] || !fr[i].p) return;
  v.idx = i;
  $$("#vcanvas img").forEach(im => im.classList.toggle("on", +im.dataset.f === i));
  $$(".spin-thumbs [data-frame]").forEach(bt => bt.classList.toggle("on", +bt.dataset.frame === i));
  const d = $("#v360deg"); if (d) d.innerHTML = `${fr[i].a}°<small>${esc(fr[i].p.label)}${fr[i].p.cutout || v.mode === "orig" ? "" : " · not cleaned yet"}</small>`;
}
function step360(dir) {
  if (!S.bike) return;
  const fr = frames360(S.bike), n = fr.length; let i = S.v360.idx;
  for (let k = 0; k < n; k++) { i = (i + dir + n) % n; if (fr[i].p) break; }
  set360(i);
}
function play360(on) {
  const v = S.v360; v.playing = on; clearInterval(v.timer);
  if (on) v.timer = setInterval(() => { if (S.route.view !== "spin" || !S.bike) return play360(false); step360(1); }, 1200 / v.speed);
  playIcon();
}
function bind360() {
  const c = $("#vcanvas"); if (!c) return;
  let drag = null;
  c.addEventListener("pointerdown", e => { drag = { x: e.clientX, acc: 0 }; c.setPointerCapture(e.pointerId); play360(false); });
  c.addEventListener("pointermove", e => { if (!drag) return; const k = Math.round(-(e.clientX - drag.x) / (c.clientWidth / 6)); if (k !== drag.acc) { const dir = k > drag.acc ? 1 : -1; for (let n = 0; n < Math.abs(k - drag.acc); n++) step360(dir); drag.acc = k; } });
  c.addEventListener("pointerup", () => { drag = null; });
  c.addEventListener("pointercancel", () => { drag = null; });
}

/* ------------------------------------------------------------------ camera & import */
function renderCamera(main) {
  const st = S.state, c = st.camera, imp = c.importing, li = c.last_import;
  const cams = c.usb.length
    ? c.usb.map(u => `<div class="line"><span class="dot on"></span><b>Camera connected: ${esc(u.name)}</b>${u.simulated ? '<span class="badge warn">simulated (test)</span>' : ""}</div>`).join("")
    : `<div class="line"><span class="dot"></span><b>No camera detected</b></div>`;
  const vols = c.mounts.map(m => {
    let txt;
    if (imp.state === "importing" && imp.volume === m.name) txt = `<p><b>Importing ${imp.done} of ${imp.total}</b> ${esc(imp.current || "")}</p><div class="bar"><i style="width:${imp.total ? (100 * imp.done) / imp.total : 0}%"></i></div>`;
    else if (m.state === "settling") txt = "<p>Drive found, waiting for it to settle…</p>";
    else if (m.state === "waiting") txt = `<p>${plural(m.new, "new photo")} waiting. Auto import is off.</p><button class="btn small" data-mount="${esc(m.path)}" data-key="mount">Import now</button>`;
    else if (m.state === "error") txt = `<p class="bad">Import failed: ${esc(m.error || "")}</p>`;
    else txt = `<p>${plural(m.photos, "photo")} on the card, none of them new.</p>`;
    return `<div class="vol"><div class="line"><span class="dot on"></span><b>${esc(m.name)}</b><span class="badge ${m.simulated ? "warn" : "ok"}">${m.simulated ? "simulated card (test)" : "drive"}</span></div>${txt}</div>`;
  }).join("");
  const sw = (id, on, title, help) => `<label class="switch"><span class="tx"><b>${title}</b><small>${help}</small></span><input type="checkbox" role="switch" id="${id}" data-key="${id}" ${on ? "checked" : ""}><i></i></label>`;
  const sample = st.samples.length && !st.samples.some(s => s.id === S.demo.sample) ? (S.demo.sample = st.samples[0].id) : S.demo.sample;
  const demo = PROD() ? "" : `<section class="panel"><header><h2>Manual demo controls</h2><p>Stand-in photos, simulated cameras.</p></header>
      <div class="form">
        <label class="field">Bike<select class="input" id="sample" data-key="sample">${st.samples.map(s => `<option value="${s.id}" ${s.id === sample ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select></label>
        <label class="field">Mistake to show<select class="input" id="mistake" data-key="mistake">${MISTAKES.map(([v, t]) => `<option value="${v}" ${v === S.demo.mistake ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      </div>
      <div class="btnrow"><button class="btn" data-fire data-key="fire">Fire 6 cameras</button><button class="btn" data-handheld data-key="hand">Import handheld</button></div>
      <label class="check"><input type="checkbox" id="hand-order" ${S.demo.order ? "checked" : ""}> Handheld shots out of order</label>
      <label class="check"><input type="checkbox" id="bo-fail" ${st.bo.fail_next ? "checked" : ""}> Make the next hand-over fail, to show the folder is kept</label>
      <div class="btnrow"><button class="btn ghost danger-text" data-reset data-key="reset">Reset demo</button></div></section>`;
  paint(main, `<div class="page-head"><div><h1>Camera &amp; import</h1></div></div>
    <div class="panels">
      <section class="panel"><header><h2>Camera</h2><p>${c.os === "Darwin" || c.os === "Windows" ? "Checked every few seconds." : `Camera listing is not supported on ${esc(c.os)}. Cards are still found.`}</p></header>
        ${cams}${vols}
        ${c.ptp_hint ? `<div class="notice warn"><p><b>The camera shows up, but no drive appeared.</b> Cameras in PTP or MTP mode do not appear as a drive, so photos cannot be copied by themselves. Use the memory card in a reader, set the camera to USB mass storage, or export with the camera maker's tool into the hot folder.</p></div>` : ""}
        ${li ? `<p class="note">Last import: ${plural(li.imported, "new photo")} from ${esc(li.volume)}${li.skipped ? `, ${li.skipped} already imported` : ""}${li.failed ? `, ${li.failed} failed` : ""} at ${hhmm(li.t)}.</p>` : ""}
        <p class="note"><b>Tested with a fake card only, not with a real camera.</b></p></section>
      <section class="panel"><header><h2>Automatic</h2></header>
        ${sw("auto-import", c.auto_import, "Import new photos", `Cards are only read. Photos older than ${c.lookback_hours} hours are skipped.`)}
        ${sw("auto-clean", st.auto_clean, "Clean backgrounds", "Starts when all 10 required photos are in.")}</section>
      <section class="panel"><header><h2>Folders on this computer</h2></header>
        <p class="field-label">Hot folder (the camera tool saves here)</p><code class="path">${esc(st.hotfolder.path)}</code>
        ${st.hotfolder.waiting.length ? `<p class="note">Waiting to be filed: ${esc(st.hotfolder.waiting.join(", "))}</p>` : ""}
        <p class="note">Name studio shots <code>CAM045_…jpg</code> (45, 90, 135, 225, 270, 315). Photos without a camera tag count as handheld and are sorted by capture time.</p>
        <p class="field-label">Backoffice watch folder</p><code class="path">${esc(st.handover_folder)}</code></section>
      ${demo}
    </div>`);
}
const MISTAKES = [["none", "None (clean shoot)"], ["wrong_angle", "Wrong angle: two cables swapped"], ["blurry", "Soft focus on one camera"], ["wrong_bike", "Photo from another session"], ["duplicate", "Same photo in two slots"]];

/* ------------------------------------------------------------------ activity, database, Backoffice */
function renderActivity(main) {
  const a = S.state.activity;
  paint(main, `<div class="page-head"><div><h1>Activity</h1></div></div>
    ${a.length ? `<ol class="log">${a.map(e => `<li class="${e.level}"><time>${hhmm(e.t)}</time><span>${esc(e.msg)}</span></li>`).join("")}</ol>` : `<div class="empty-page"><h2>Nothing yet</h2><p class="muted">Imports, cleaning and hand-overs appear here.</p></div>`}`);
}
const TIMECOLS = new Set(["t", "created", "started", "finished", "accepted_at", "closed_at"]);
function cell(k, v) {
  if (v === null || v === undefined) return "";
  if (TIMECOLS.has(k)) return esc(new Date(v * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  if (k === "sha256") return `<span title="${esc(v)}">${esc(String(v).slice(0, 10))}…</span>`;
  if (["bytes", "size", "bytes_sent", "freed_bytes"].includes(k)) return mb(v);
  return esc(v);
}
function renderDb(main) {
  const d = S.db;
  if (!d) return paint(main, `<div class="empty-page"><h2>Opening the database…</h2></div>`);
  const i = d.info, labels = { shoots: "Shoots", photos: "Photos", events: "Activity", deliveries: "Deliveries", imports: "Card imports" };
  paint(main, `<div class="page-head"><div><h1>Database</h1><p class="muted">Read only</p></div></div>
    <dl class="stats">${Object.entries(d.counts).map(([t, n]) => `<div><dt>${labels[t]}</dt><dd>${n}</dd></div>`).join("")}</dl>
    <p class="note">${esc(i.engine)}, schema ${i.schema_version}, journal ${esc(i.journal_mode)}, ${(i.size_bytes / 1024).toFixed(0)} KB. <code>${esc(i.path)}</code></p>
    ${Object.entries(d.recent).map(([t, rows]) => { const cols = rows.length ? Object.keys(rows[0]) : [];
      return `<section class="group"><header><h2>${labels[t]}</h2><p>Newest ${rows.length} of ${d.counts[t]}</p></header>
      ${rows.length ? `<div class="table-wrap" tabindex="0"><table><thead><tr>${cols.map(c => `<th scope="col">${c.replace(/_/g, " ")}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c === "msg" ? "msg" : ""}">${cell(c, r[c])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<p class="note">No rows yet.</p>`}</section>`; }).join("")}`);
}
function renderBackoffice(main) {
  if (PROD()) return paint(main, `<div class="empty-page"><h1>The Backoffice is your real system</h1><p class="muted">Finished folders go to <code>${esc(S.state.handover_folder)}</code>.</p></div>`);
  if (!$("#bo-frame", main)) main.innerHTML = `<iframe id="bo-frame" title="Backoffice (mock)" src="${window.StaticDemo ? "backoffice.html" : "/backoffice?embed=1"}"></iframe>`;
}

/* ------------------------------------------------------------------ photo preview */
function currentPhoto() { return S.bike && S.viewer && S.bike.photos.find(p => p.id === S.viewer.pid); }
function openViewer(pid) {
  if (!S.bike) return;
  const p = S.bike.photos.find(x => x.id === pid);
  if (!p) return;
  S.viewer = { pid, bid: S.bike.id, mode: p.cutout ? "cutout" : "orig", scale: 1, tx: 0, ty: 0, cmp: 50, back: document.activeElement };
  $("#viewer").hidden = false;
  document.body.classList.add("locked");
  buildViewer();
}
function closeViewer() {
  const back = S.viewer && S.viewer.back;
  S.viewer = null; const v = $("#viewer"); v.hidden = true; v.innerHTML = ""; delete S.keys["v-panel"]; delete S.keys["v-strip"];
  document.body.classList.remove("locked");
  if (back && back.isConnected) back.focus({ preventScroll: true });
}
function refreshViewer() { if (!S.viewer) return; if (!S.bike || S.bike.id !== S.viewer.bid || !currentPhoto()) return closeViewer(); updatePanel(); }
function qrow(status, title, detail, val) { return `<div class="qrow"><span class="mk ${status}">${{ ok: "✓", review: "!", error: "✕", info: "i", na: "–" }[status]}</span><div><b>${title}</b><small>${detail}</small></div><div class="val">${val}</div></div>`; }
function qualityRows(p) {
  const q = p.quality, m = q && q.metrics, th = q && q.thresholds;
  if (window.StaticDemo) return qrow("info", "Web demo", "Quality checks run in the installed app, not here.", "");
  if (!q) return qrow("na", "Not checked yet", 'Use "Clean backgrounds" on the folder.', "");
  const f = code => p.issues.find(i => i.code === code);
  const row = (code, title, okText, val) => { const i = f(code); return qrow(i ? i.severity : "ok", title, i ? esc(i.detail) : okText, val); };
  let h = row("below_4k", "Size (4K)", `Target: long side at least ${th.min_long_side} px`, `${m.width}×${m.height}`);
  h += row("heavy_jpeg", "JPEG quality", `At least about ${th.min_jpeg_quality}, so zoomed views stay clean`, m.jpeg_q_est != null ? "≈ " + m.jpeg_q_est : "n/a");
  h += row("soft_focus", "Sharpness at full size", "Compared with this bike's similar photos", m.hf_rel_pct != null ? m.hf_rel_pct + "%" : "n/a");
  if (p.cutout_needed) {
    h += row("soft_cut_edge", "Cutout edge softness", `Soft zone at full size, limit ${th.max_edge_band_px} px`, m.edge_band_px + " px");
    h += row("clipped_tones", "Blown or crushed tones", "Share of bike pixels pure white or black", Math.max(m.clipped_hi_pct || 0, m.clipped_lo_pct || 0) + "%");
    if (p.score) h += qrow(p.score.altered_px === 0 ? "ok" : "error", "Bike pixels unchanged", "Inside the cutout, colours equal the original. Cleaning only changes transparency.", p.score.unchanged_pct + "%");
  }
  return h;
}
function buildViewer() {
  $("#viewer").innerHTML = `<div class="viewer" role="dialog" aria-modal="true" aria-label="Photo preview">
    <div class="vmain">
      <div class="vstage" id="vstage"><div class="pan" id="pan"></div>
        <div class="vtop"><span class="pillchip" id="vchip"></span><span class="pillchip quiet" id="vzoom"></span></div>
        <button class="round vnav prev" id="vprev" aria-label="Previous photo">${ICON.left}</button><button class="round vnav next" id="vnext" aria-label="Next photo">${ICON.right}</button></div>
      <div class="vtools" id="vbar"></div>
      <div class="strip" id="v-strip"></div>
    </div>
    <aside class="vpanel"><button class="iconbtn" id="vclose" aria-label="Close preview">${ICON.close}</button><div id="v-panel"></div></aside></div>`;
  delete S.keys["v-panel"]; delete S.keys["v-strip"];
  loadStage(true); updatePanel(); bindStage();
  $("#vclose").focus();
}
function updatePanel() {
  const p = currentPhoto(), sev = p.status;
  const badge = { ok: ["ok", "Passed"], accepted: ["ok", "Accepted after review"], review: ["warn", "Needs review"], error: ["err", "Mistake"], pending: ["", "Not checked yet"] }[sev];
  const cards = p.issues.filter(i => i.source !== "quality");
  const acts = [];
  if (sev === "review") acts.push(`<button class="btn primary wide" data-act="accept" data-key="accept">${ICON.check}<span>Accept and next</span><kbd>A</kbd></button>`);
  if (sev === "accepted") acts.push(`<button class="btn wide" data-act="unaccept" data-key="unaccept">Undo accept</button>`);
  if (p.kind === "studio" && S.bike.sample) acts.push(`<button class="btn wide" data-act="reshoot" data-key="reshoot">Re-shoot this camera (simulated)</button>`);
  if (p.kind === "handheld") {
    const others = S.bike.photos.filter(o => o.kind === "handheld" && o.id !== p.id);
    if (others.length) acts.push(`<div class="swap"><select class="input" id="swap-with" aria-label="Swap with">${others.map(o => `<option value="${o.id}">${esc(o.label)}</option>`).join("")}</select><button class="btn" data-act="swap" data-key="swap">Swap slots</button></div>`);
  }
  acts.push(p.manual_flag ? `<button class="btn ghost wide" data-act="unflag" data-key="unflag">Remove my flag</button>` : `<button class="btn ghost wide" data-act="flag" data-key="flag">Flag as wrong</button>`);
  const changed = paint($("#v-panel"), `<h2>${esc(p.label)}</h2><p class="muted small">${window.StaticDemo ? (window.DEMO_PHOTOS ? "Real test photo" : "Drawing, not a photo") : `${esc(p.name)}<br>${p.width}×${p.height}, ${mb(p.bytes)}`}</p><span class="badge ${badge[0]}">${badge[1]}</span>
    <div class="vactions">${acts.join("")}</div>
    ${cards.length ? `<h3>Attention</h3>${cards.map(i => `<div class="issue ${i.severity}"><b>${esc(i.title)}</b><span>${esc(i.detail)}</span></div>`).join("")}` : ""}
    <h3>Quality checks</h3><div class="q">${qualityRows(p)}</div>
    <p class="keys">Arrows: next photo. 0 fit, 1 full size, 2 double. Esc closes.</p>`);
  const i = S.bike.photos.indexOf(p);
  $("#vchip").textContent = `${p.label} · ${i + 1} of ${S.bike.photos.length}`;
  paint($("#v-strip"), S.bike.photos.map(q => `<button data-strip="${q.id}" data-key="st-${q.id}" class="${q.id === p.id ? "on" : ""} ${q.status}" aria-label="${esc(q.label)}"><img src="${asset(`/media/${S.bike.id}/${q.id}/thumb/t.jpg?w=160`)}" alt=""></button>`).join(""));
  if (changed || !$("#vbar").innerHTML) renderBar();
}
function renderBar() {
  const p = currentPhoto(), v = S.viewer, hasCut = !!p.cutout;
  const modes = [["orig", "Original"], ...(hasCut ? [["cutout", "Cleaned"], ["compare", "Compare"]] : [])];
  $("#vbar").innerHTML = `<div class="seg" id="vmodes">${modes.map(([k, t]) => `<button data-m="${k}" class="${v.mode === k ? "on" : ""}" aria-pressed="${v.mode === k}">${t}</button>`).join("")}</div>
    ${v.mode === "compare" ? `<input type="range" id="cmp" min="0" max="100" value="${v.cmp}" aria-label="Compare position">` : ""}
    <div class="seg" id="vzooms"><button data-z="fit">Fit</button><button data-z="1">Full size</button><button data-z="2">2×</button></div>`;
}
function loadStage(reset) {
  const p = currentPhoto(), v = S.viewer, pan = $("#pan");
  const base = `/media/${S.bike.id}/${p.id}`;
  if (v.mode !== "orig" && !p.cutout) v.mode = "orig";
  const orig = `<img src="${asset(`${base}/orig/o.jpg`)}" width="${p.width}" height="${p.height}" alt="${esc(p.label)}, original">`;
  const cutImg = `<img src="${asset(`${base}/cutout/c.png`)}" width="${p.width}" height="${p.height}" alt="${esc(p.label)}, cleaned">`;
  pan.style.width = p.width + "px"; pan.style.height = p.height + "px";
  pan.innerHTML = v.mode === "cutout" ? `<div class="layer white">${cutImg}</div>` : orig + (v.mode === "compare" ? `<div class="layer white" id="cutlayer" style="clip-path:inset(0 0 0 ${v.cmp}%)">${cutImg}</div><div class="handle" id="handle" style="left:${v.cmp}%"></div>` : "");
  if (reset) fitView();
  applyView();
}
const stageSize = () => { const r = $("#vstage").getBoundingClientRect(); return [r.width, r.height]; };
function fitView() {
  const p = currentPhoto(), v = S.viewer, [sw, sh] = stageSize();
  v.fit = Math.min(sw / p.width, sh / p.height) * 0.94; v.scale = v.fit;
  v.tx = (sw - p.width * v.scale) / 2; v.ty = (sh - p.height * v.scale) / 2;
}
function zoomTo(scale, cx, cy) {
  const v = S.viewer, [sw, sh] = stageSize();
  cx = cx ?? sw / 2; cy = cy ?? sh / 2;
  const k = scale / v.scale;
  v.tx = cx - (cx - v.tx) * k; v.ty = cy - (cy - v.ty) * k; v.scale = scale;
  applyView();
}
function applyView() {
  const v = S.viewer; if (!v) return;
  const pan = $("#pan"); if (!pan) return;
  pan.style.transform = `translate(${v.tx}px, ${v.ty}px) scale(${v.scale})`;
  pan.style.setProperty("--inv", 1 / v.scale);
  pan.classList.toggle("pix", v.scale > 2.2 / (window.devicePixelRatio || 1));
  const native = v.scale * (window.devicePixelRatio || 1);
  $("#vzoom").textContent = Math.abs(native - 1) < 0.02 ? "Full size: 1 photo pixel to 1 screen pixel" : `${Math.round(native * 100)}% of full size`;
}
function bindStage() {
  const st = $("#vstage");
  const pts = new Map(); let drag = null, pinch = null;
  st.addEventListener("pointerdown", e => {
    if (e.target.closest(".vnav,.vtop")) return;
    pts.set(e.pointerId, e); st.setPointerCapture(e.pointerId);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), s: S.viewer.scale }; drag = null; }
    else { drag = { x: e.clientX, y: e.clientY, tx: S.viewer.tx, ty: S.viewer.ty }; st.classList.add("drag"); }
  });
  st.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, e);
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], r = st.getBoundingClientRect(); zoomTo(Math.min(8, Math.max(S.viewer.fit * 0.5, pinch.s * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d)), (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top); return; }
    if (!drag) return; S.viewer.tx = drag.tx + e.clientX - drag.x; S.viewer.ty = drag.ty + e.clientY - drag.y; applyView();
  });
  const up = e => { pts.delete(e.pointerId); pinch = null; drag = null; st.classList.remove("drag"); };
  st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);
  st.addEventListener("wheel", e => { e.preventDefault(); const r = st.getBoundingClientRect(); const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)); zoomTo(Math.min(8, Math.max(S.viewer.fit * 0.5, S.viewer.scale * f)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  st.addEventListener("dblclick", e => { if (e.target.closest(".vnav")) return; const r = st.getBoundingClientRect(); const nat = 1 / (window.devicePixelRatio || 1); zoomTo(Math.abs(S.viewer.scale - nat) < 0.01 ? S.viewer.fit : nat, e.clientX - r.left, e.clientY - r.top); });
}
function showPhoto(pid) {
  S.viewer.pid = pid;
  const p = currentPhoto(); if (!p.cutout) S.viewer.mode = "orig"; else if (S.viewer.mode === "orig" && S.viewer.autoOrig) S.viewer.mode = "cutout";
  S.viewer.autoOrig = !p.cutout;
  loadStage(true); updatePanel(); renderBar();
}
function stepPhoto(d) { const n = S.bike.photos.length, i = S.bike.photos.indexOf(currentPhoto()); showPhoto(S.bike.photos[(i + d + n) % n].id); }
async function photoAction(act) {
  const p = currentPhoto(), bid = S.bike.id;
  const url = `/api/bike/${bid}/photo/${p.id}/${act}`;
  if (act === "flag") {
    const note = await ask({ title: "What is wrong with this photo?", body: "It stays blocked until you remove the flag or replace the photo.", ok: "Flag photo", input: "Wrong angle for this slot" });
    if (note === null) return;
    await api(url, { note });
  } else if (act === "swap") await api(url, { with: $("#swap-with").value });
  else if (act === "reshoot") { await api(url, {}); toast("New photo sent to the hot folder. It replaces this one."); closeViewer(); }
  else await api(url, {});
  await poll();
  if (act === "accept" && S.viewer) {
    const i = S.bike.photos.findIndex(q => q.id === p.id);
    const next = S.bike.photos.slice(i + 1).concat(S.bike.photos.slice(0, i)).find(q => q.status === "review");
    if (next) showPhoto(next.id); else { toast("All flagged photos are checked."); closeViewer(); }
  }
}

/* ------------------------------------------------------------------ next bike */
async function startNextBike() {
  const st = S.state, cur = st.bikes.find(b => b.id === st.active);
  const missing = cur && cur.upload.reasons.find(r => r.includes("missing"));
  const waiting = st.hotfolder.waiting.length;
  if (missing || waiting) {
    const lines = [missing ? `<b>${esc(nm(cur.id))}</b>: ${esc(missing)}.` : "", waiting ? `${plural(waiting, "photo")} in the hot folder ${waiting === 1 ? "is" : "are"} not filed yet and would go to the next bike.` : "",
      "Check that this bike's memory card photos are in first. The unfinished folder stays in the list."].filter(Boolean);
    if (!(await ask({ title: "Start the next bike?", body: lines.join("<br><br>"), ok: "Start next bike" }))) return;
  }
  const id = await ask({ title: "Scan or type the Bike ID", body: "It names the folder. A barcode scanner types it and presses Enter. Leave it empty to add it later.", ok: "Start", input: "" });
  if (id === null) return;
  const r = await api("/api/bike", id.trim() ? { bike_id: id } : {});
  await poll();
  go(`#/f/${r.id}`);
}

/* ------------------------------------------------------------------ events */
document.addEventListener("click", guard(async e => {
  const t = e.target;
  let el;
  if (t.id === "modal" || t.closest("[data-close]")) return closeModal();
  if ((el = t.closest("[data-pick]"))) { await api(`/api/bike/${el.dataset.bid}/cover`, { pid: el.dataset.pick }); return afterCover("Cover updated"); }
  if ((el = t.closest("[data-clear-cover]"))) { await api(`/api/bike/${el.dataset.clearCover}/cover`, { pid: null }); return afterCover("Default folder restored"); }
  if ((el = t.closest("[data-upload-cover]"))) { const f = $("#cover-file"); f.dataset.bid = el.dataset.uploadCover; return f.click(); }
  if (t.closest("[data-more]")) return openModal(`<h2 id="modal-title">More</h2><div class="morelist">${navItems().filter(n => ["backoffice", "database"].includes(n.v)).map(n => `<a class="btn wide" href="${n.h}">${ICON[n.i]}<span>${n.t}</span></a>`).join("")}</div>`);
  if ((el = t.closest("[data-cover]"))) return pickCover(el.dataset.cover);
  if ((el = t.closest("[data-filter]"))) { S.filter = el.dataset.filter; if (S.route.view !== "home") location.hash = "#/"; if (S.filter === "all") { S.query = ""; const q = $("#q"); if (q) q.value = ""; } return render(); }
  if ((el = t.closest("button[data-folders]"))) { window.setFolderStyle(el.dataset.folders); return render(); }
  if (t.closest("[data-next]")) return startNextBike();
  if ((el = t.closest("[data-bike-id]"))) {
    const id = el.dataset.bikeId;
    const value = await ask({ title: "Bike ID", body: "Scan it or type it. It names the folder.", ok: "Save", input: bikeIdOf(id) });
    if (value === null) return;
    await api(`/api/bike/${id}/bike-id`, { bike_id: value });
    return poll();
  }
  if ((el = t.closest("[data-add-to]"))) { await api("/api/activate", { id: el.dataset.addTo }); toast("New photos now go into this folder"); return poll(); }
  if ((el = t.closest("[data-pid]"))) return openViewer(el.dataset.pid);
  if ((el = t.closest("[data-open]"))) return openViewer(el.dataset.open);
  if ((el = t.closest("[data-show]"))) { S.show = el.dataset.show; return render(); }
  if (t.closest("[data-process]")) { await api(`/api/bike/${S.bike.id}/process`, {}); return poll(); }
  if (t.closest("[data-review]")) { const p = S.bike.photos.find(p => p.status === "error") || S.bike.photos.find(p => p.status === "review"); return p && openViewer(p.id); }
  if (t.closest("[data-send]")) { await api(`/api/bike/${S.bike.id}/upload`, {}); return poll(); }
  if ((el = t.closest("[data-frame]"))) { play360(false); return set360(+el.dataset.frame); }
  if ((el = t.closest("[data-vm]"))) { S.v360.mode = el.dataset.vm; return render(); }
  if (t.closest("#v360play")) return play360(!S.v360.playing);
  if (t.closest("#v360prev")) { play360(false); return step360(-1); }
  if (t.closest("#v360next")) { play360(false); return step360(1); }
  if ((el = t.closest("[data-mount]"))) { const r = await api("/api/camera/import-mount", { mount: el.dataset.mount }); toast(`${plural(r.files.length, "new photo")} imported`); return; }
  if (t.closest("[data-fire]")) { await api("/api/camera/fire", { sample: S.demo.sample, mistake: S.demo.mistake }); toast("Six cameras fired into the hot folder"); return; }
  if (t.closest("[data-handheld]")) { await api("/api/camera/handheld", { sample: S.demo.sample, mistake: S.demo.order ? "wrong_order" : "none" }); toast("Handheld photos imported (simulated)"); return; }
  if (t.closest("[data-reset]")) {
    if (!(await ask({ title: "Reset the demo?", body: "Every demo folder, cover and history entry is deleted. The live app is not touched.", ok: "Reset demo" }))) return;
    await api("/api/reset", {}); S.bo = null; if (window.Player) Player.reset(); toast("Demo reset"); await poll(); return go("#/");
  }
  if ((el = t.closest("[data-strip]"))) return showPhoto(el.dataset.strip);
  if ((el = t.closest("#vmodes [data-m]"))) { S.viewer.mode = el.dataset.m; S.viewer.autoOrig = false; loadStage(false); renderBar(); return; }
  if ((el = t.closest("#vzooms [data-z]"))) { const z = el.dataset.z, dpr = window.devicePixelRatio || 1; if (z === "fit") { fitView(); applyView(); } else zoomTo((z === "2" ? 2 : 1) / dpr); return; }
  if ((el = t.closest("[data-act]"))) return photoAction(el.dataset.act);
  if (t.closest("#vclose")) return closeViewer();
  if (t.closest("#vprev")) return stepPhoto(-1);
  if (t.closest("#vnext")) return stepPhoto(1);
}));
document.addEventListener("input", e => {
  const id = e.target.id;
  if (id === "q") { S.query = e.target.value; render(); }
  else if (id === "v360speed") { S.v360.speed = +e.target.value; $("#v360sv").textContent = S.v360.speed + "x"; if (S.v360.playing) play360(true); }
  else if (id === "cmp" && S.viewer) { S.viewer.cmp = +e.target.value; const cl = $("#cutlayer"), h = $("#handle"); if (cl) cl.style.clipPath = `inset(0 0 0 ${S.viewer.cmp}%)`; if (h) h.style.left = S.viewer.cmp + "%"; }
});
document.addEventListener("change", guard(async e => {
  const t = e.target;
  if (t.id === "bo-fail") await api("/api/bo/fail-next", { on: t.checked });
  if (t.id === "auto-import") { const r = await api("/api/usb/auto", { on: t.checked }); toast(r.auto_import ? "Auto import is on" : "Auto import is off"); }
  if (t.id === "auto-clean") { const r = await api("/api/settings", { auto_clean: t.checked }); toast(r.auto_clean ? "Backgrounds will be cleaned automatically" : "Automatic cleaning is off"); }
  if (t.id === "sample") S.demo.sample = t.value;
  if (t.id === "mistake") S.demo.mistake = t.value;
  if (t.id === "hand-order") S.demo.order = t.checked;
  if (t.id === "spin-pick") go(`#/360/${t.value}`);
}));
document.addEventListener("keydown", guard(async e => {
  if (!$("#modal").hidden) { if (e.key === "Escape") closeModal(); else if (e.key === "Tab") trapTab(e, $("#modal")); return; }
  if (e.target.matches?.("input:not([type=checkbox]),select,textarea")) { if (e.key === "Escape") e.target.blur(); return; }
  if (S.viewer) {
    if (e.key === "Escape") closeViewer();
    else if (e.key === "Tab") trapTab(e, $("#viewer"));
    else if (e.key === "ArrowRight") stepPhoto(1);
    else if (e.key === "ArrowLeft") stepPhoto(-1);
    else if (e.key === "0") { fitView(); applyView(); }
    else if (e.key === "1") zoomTo(1 / (window.devicePixelRatio || 1));
    else if (e.key === "2") zoomTo(2 / (window.devicePixelRatio || 1));
    else if (e.key.toLowerCase() === "a" && currentPhoto().status === "review") photoAction("accept");
    return;
  }
  if (e.key === "/" && S.route.view === "home") { e.preventDefault(); $("#q").focus(); return; }
  if (S.route.view === "spin" && S.bike) {
    if (e.key === "ArrowRight") { play360(false); step360(1); } else if (e.key === "ArrowLeft") { play360(false); step360(-1); }
  }
}));
function trapTab(e, root) {
  const f = $$('button:not([disabled]),a[href],input:not([type=hidden]),select,[tabindex="0"]', root).filter(x => x.offsetParent !== null);
  if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
}
window.addEventListener("resize", () => { if (S.viewer) { fitView(); applyView(); } });

S.route = parseRoute();
poll();
setInterval(poll, 1000);
