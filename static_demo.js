"use strict";
/* Stand-in for the studio server, used ONLY by the public web demo (built by scripts/build_static_demo.py).
   The steps are simulated and run in the visitor's browser; nothing is uploaded anywhere. Built with --photos, the
   bikes are real test photos and "cleaning" shows their real cutouts, computed beforehand by the build. Built without
   it, the bikes are drawings. No bike ID or company data belongs in this file. */

window.StaticDemo = (() => {
  const SITE = "Hannover Upcenter";
  const now = () => Date.now() / 1000;
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const REAL = window.DEMO_PHOTOS || null;          // photos.js, written by the build with --photos
  const SAMPLES = REAL ? REAL.samples : [
    { id: "indigo", label: "Drawn e-bike, black", color: "#1d1d1f", bike_id: "DEMO01" },
    { id: "orange", label: "Drawn trekking bike, orange", color: "#d8671c", bike_id: "DEMO02" },
    { id: "red", label: "Drawn mountain bike, red", color: "#a8232f", bike_id: "DEMO03" },
    { id: "green", label: "Drawn city bike, green", color: "#1f6f55", bike_id: "DEMO04" },
  ];
  const colorOf = s => (SAMPLES.find(x => x.id === s) || SAMPLES[0]).color;
  const sampleAt = i => SAMPLES[i % SAMPLES.length].id;
  const idOf = sample => (SAMPLES.find(x => x.id === sample) || {}).bike_id || null;
  /* A simulated bike brings its own Bike ID, as if it had been scanned. A typed one is kept. */
  const useSample = (b, sample) => { if (!b.bike_id || b.bike_id === idOf(b.sample)) b.bike_id = idOf(sample); b.sample = sample; b.color = colorOf(sample); return b; };

  /* ---------------------------------------------------------------- drawings */
  const svg = body => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">${body}</svg>`);
  const room = (clean, floorAt = 590) => (clean ? '<rect width="1200" height="800" fill="#fff"/>'
    : `<rect width="1200" height="800" fill="#d8d7dc"/><rect y="${floorAt}" width="1200" height="${800 - floorAt}" fill="#b6b4bc"/>`);
  const line = (x1, y1, x2, y2, c, w) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  function wheel(cx, cy) {
    let s = "";
    for (let a = 0; a < 180; a += 15) { const r = (a * Math.PI) / 180, dx = 140 * Math.cos(r), dy = 140 * Math.sin(r); s += line(cx - dx, cy - dy, cx + dx, cy + dy, "#8b8a94", 2); }
    return `${s}<circle cx="${cx}" cy="${cy}" r="148" fill="none" stroke="#1d1c22" stroke-width="30"/><circle cx="${cx}" cy="${cy}" r="128" fill="none" stroke="#9c9ba5" stroke-width="5"/><circle cx="${cx}" cy="${cy}" r="16" fill="#3a3942"/>`;
  }
  const VIEW = { 45: 0.72, 90: 1, 135: 0.6, 225: -0.72, 270: -1, 315: -0.6 };
  function bike(color, angle, clean) {
    const frame = [[370, 520, 520, 340], [520, 340, 585, 535], [585, 535, 370, 520], [585, 535, 770, 385], [525, 345, 750, 345]].map(l => line(...l, color, 22)).join("");
    const parts = wheel(370, 520) + wheel(830, 520) + frame + line(750, 320, 830, 520, color, 20)
      + line(750, 330, 738, 270, "#24232a", 14) + line(700, 262, 772, 262, "#24232a", 18) + line(520, 340, 508, 300, "#24232a", 12)
      + '<path d="M462 292q52-22 96-2l-6 16q-46-6-86 4z" fill="#24232a"/><rect x="548" y="500" width="92" height="66" rx="26" fill="#2c2b33"/>'
      + '<circle cx="585" cy="535" r="26" fill="none" stroke="#b9b8c2" stroke-width="7"/>' + line(585, 535, 622, 590, "#24232a", 12) + line(606, 592, 650, 592, "#24232a", 14);
    const stand = line(330, 690, 450, 690, "#2b2a31", 16) + line(390, 690, 370, 535, "#2b2a31", 12);
    const scene = clean ? "" : '<ellipse cx="600" cy="692" rx="470" ry="72" fill="#8d8b95"/>';
    return svg(`${room(clean)}${scene}<g transform="translate(600 0) scale(${VIEW[angle] || 1} 1) translate(-600 0)">${parts}${stand}</g>`);
  }
  function detail(role, color, clean) {
    if (role === "dash") return svg(`${room(clean, 420)}${line(230, 330, 970, 330, "#24232a", 34)}${line(150, 330, 290, 330, "#4a4952", 56)}${line(910, 330, 1050, 330, "#4a4952", 56)}
      ${line(600, 330, 600, 720, color, 70)}<rect x="512" y="255" width="176" height="112" rx="22" fill="#1d1c22"/><rect x="530" y="272" width="140" height="72" rx="8" fill="#8fd0c0"/>
      <path d="M330 345C380 520 520 450 575 600M870 345C820 520 690 450 628 600" fill="none" stroke="#1d1c22" stroke-width="9"/>`);
    const bg = room(false, 0);
    if (role === "motor") return svg(`${bg}${line(120, 140, 560, 380, color, 92)}${line(640, 400, 1100, 250, color, 80)}<rect x="360" y="290" width="470" height="300" rx="130" fill="#2c2b33"/>
      <circle cx="560" cy="440" r="112" fill="#44434d"/><circle cx="560" cy="440" r="36" fill="#b9b8c2"/>${line(560, 440, 780, 650, "#1d1c22", 46)}${line(730, 660, 900, 660, "#1d1c22", 54)}`);
    if (role === "drivetrain") {
      const cogs = [220, 180, 142, 106, 70].map(r => `<circle cx="760" cy="420" r="${r}" fill="none" stroke="#3a3942" stroke-width="16" stroke-dasharray="14 9"/>`).join("");
      return svg(`${bg}${cogs}<circle cx="760" cy="420" r="30" fill="#24232a"/><path d="M120 300L760 200M140 560L760 640" stroke="#6d6c76" stroke-width="22" stroke-dasharray="26 12" fill="none"/><circle cx="330" cy="430" r="130" fill="none" stroke="#24232a" stroke-width="26" stroke-dasharray="20 14"/>`);
    }
    if (role === "fork") return svg(`${bg}${line(560, 60, 480, 760, color, 76)}${line(760, 90, 690, 760, color, 76)}${line(540, 170, 760, 185, "#24232a", 96)}${line(512, 470, 466, 760, "#1d1c22", 58)}${line(722, 470, 690, 760, "#1d1c22", 58)}`);
    return svg(`${bg}${line(-40, 560, 1240, 240, color, 210)}<path d="M430 420l190-52M470 462l120-20M640 372l60-30M520 398l40 44" stroke="#f1eee8" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="560" cy="405" r="170" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="20 16" opacity=".8"/>`);
  }
  function picture(b, p, clean) {
    const white = clean && p.cutout;
    if (REAL) { const f = p.src || REAL.files[b.sample][p.pic || p.role]; return (white && f.white) || f.raw; }
    return p.kind === "studio" ? bike(b.color, p.angle, white) : detail(p.pic || p.role, b.color, white);
  }

  /* ---------------------------------------------------------------- state */
  const ANGLES = [45, 90, 135, 225, 270, 315];
  const HAND = [["dash", "Cockpit (dash)"], ["motor", "Motor"], ["drivetrain", "Drivetrain"], ["fork", "Fork"], ["damage_1", "Damage 1"], ["damage_2", "Damage 2"]];
  const S = { bikes: [], uploaded: [], covers: {}, activity: [], active: null, failNext: false, autoImport: true, autoClean: false, n: 0 };
  const log = (msg, level = "info") => { S.activity.unshift({ t: now(), msg, level }); S.activity.length = Math.min(S.activity.length, 60); };
  const find = id => S.bikes.find(b => b.id === id);
  const need = id => { const b = find(id); if (!b) throw new Error("unknown shoot"); return b; };

  function newBike(sample, at = now()) {
    const d = new Date(at * 1000), two = x => String(x).padStart(2, "0");
    let id = `SH${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
    while (find(id) || S.uploaded.some(u => u.id === id)) id = `SH${String(Number(id.slice(2)) + 1).padStart(6, "0")}`;
    const b = { id, bike_id: idOf(sample), created: at, sample, color: colorOf(sample), photos: [], job: { state: "idle" }, handover: null, upload_error: null, mistake: "none" };
    S.bikes.unshift(b); S.active = id;
    log(`New folder ${id} opened`);
    return b;
  }
  const target = sample => useSample(find(S.active) || newBike(sample), sample);
  function photo(role, label, kind, angle, sample) {
    const f = REAL && REAL.files[sample][role];
    return { id: `p${++S.n}`, role, label, kind, angle, name: `${role}.jpg`, width: f ? f.w : 1200, height: f ? f.h : 800, bytes: 0, cutout: false, checked: false, accepted: false, manual_flag: null };
  }
  const faultOf = b => (REAL && b.mistake !== "none" && REAL.faults[b.sample][b.mistake]) || null;
  const handOf = sample => (REAL ? REAL.samples.find(s => s.id === sample).hand : HAND);
  function put(b, p) { b.photos = b.photos.filter(q => q.role !== p.role).concat(p); b.photos.sort((x, y) => (x.kind === y.kind ? (x.angle || 0) - (y.angle || 0) : x.kind === "studio" ? -1 : 1)); }
  function fire(sample, mistake = "none") {
    const b = target(sample); b.mistake = mistake;
    S.bikes = S.bikes.filter(x => x === b || x.bike_id !== b.bike_id);          // one folder per bike: shooting it again replaces the old one
    S.uploaded = S.uploaded.filter(u => u.bike_id !== b.bike_id);
    const bad = faultOf(b);
    ANGLES.forEach(a => {
      const p = photo(`studio_${String(a).padStart(3, "0")}`, `Studio ${a}°`, "studio", a, sample);
      if (bad && bad.files[p.role]) p.src = bad.files[p.role];                              // the faulty picture itself
      put(b, p);
    });
    log("6 cameras fired (simulated)"); autoClean(b);
    return b;
  }
  function handheld(sample, mistake = "none") {
    const b = target(sample);
    handOf(sample).forEach(([role, label]) => { const p = photo(role, label, "handheld", null, sample); if (mistake === "wrong_order" && (role === "motor" || role === "drivetrain")) p.pic = role === "motor" ? "drivetrain" : "motor"; put(b, p); });
    log("Handheld photos imported (simulated)"); autoClean(b);
    return b;
  }

  const WRONG = {
    wrong_angle: [["studio_045", "studio_135"], "Wrong angle?", "Two cameras look swapped."],
    blurry: [["studio_225"], "Soft focus", "This camera is out of focus."],
    wrong_bike: [["studio_315"], "From another session", "Taken long after the other five."],
    duplicate: [["studio_270"], "Same photo twice", "This picture is also in another slot."],
  };
  function issues(b, p) {
    const out = [];
    if (p.manual_flag) out.push({ severity: "error", code: "manual", title: "Flagged by a person", detail: p.manual_flag });
    if (!p.checked) return out;
    if (REAL) {
      const f = faultOf(b);
      return out.concat(((f && f.issues[p.role]) || []).map(i => ({ severity: i.severity, code: i.code, title: i.title, detail: i.detail, source: i.source })));
    }
    const w = WRONG[b.mistake];
    if (w && w[0].includes(p.role)) out.push({ severity: "error", code: "mistake", title: w[1], detail: `${w[2]} Simulated.` });
    if (p.role === "studio_090" || p.role === "dash") out.push({ severity: "review", code: "edge", title: "Check the cutout edge", detail: "Flagged so you can see the review step. Simulated." });
    return out;
  }
  const needsCut = p => p.kind === "studio" || p.role === "dash";
  function view(b, p) {
    const is = issues(b, p);
    const status = is.some(i => i.severity === "error") ? "error" : !p.checked ? "pending" : p.accepted ? "accepted" : is.some(i => i.severity === "review") ? "review" : "ok";
    return { ...p, issues: is, status, cutout: p.cutout ? { file: "drawing" } : null, cutout_needed: needsCut(p), quality: null, score: null };
  }
  function evaluate(b) {
    const photos = b.photos.map(p => view(b, p)), have = new Set(b.photos.map(p => p.role));
    const wanted = handOf(b.sample).map(h => h[0]).filter(r => !r.startsWith("damage"));   // a bike without a fork close-up is not asked for one
    const missing = [...ANGLES.map(a => `studio_${String(a).padStart(3, "0")}`), ...wanted].filter(r => !have.has(r));
    const counts = { photos: photos.length, cutouts: photos.filter(p => p.cutout).length, cutouts_needed: 7,
      errors: photos.filter(p => p.status === "error").length, review: photos.filter(p => p.status === "review").length,
      ok: photos.filter(p => p.status === "ok" || p.status === "accepted").length };
    const reasons = [];
    if (missing.length) reasons.push(`${missing.length} required photos missing`);
    if (counts.cutouts < 7) reasons.push("Backgrounds not cleared");
    if (counts.errors) reasons.push("Mistakes to fix");
    if (counts.review) reasons.push("Photos to review");
    return { photos, ev: { missing, counts, upload: { allowed: !reasons.length, reasons } } };
  }

  /* ---------------------------------------------------------------- jobs */
  const busy = b => b.job.state === "running" || b.job.state === "queued";
  async function process(b) {
    if (busy(b)) return;
    const todo = b.photos.filter(p => !p.checked);
    b.job = { state: "running", kind: "process", done: 0, total: todo.length, current: "" };
    for (const p of todo) {
      b.job.current = p.label; await nap(420);
      p.cutout = needsCut(p); p.checked = true; b.job.done++;
    }
    b.job = { state: "idle" };
    log(`Backgrounds cleared and checked: ${b.id}`);
    autoClean(b);
  }
  function autoClean(b) {
    if (S.autoClean && !busy(b) && !evaluate(b).ev.missing.length && b.photos.some(p => !p.checked)) process(b);
  }
  function deliver(b) {
    S.uploaded.unshift({ id: b.id, bike_id: b.bike_id, when: now(), files: b.photos.length, bytes_sent: 0, freed_bytes: 0, confirmation: `MOCK-${b.id.slice(2)}`, color: b.color, sample: b.sample, photos: b.photos });
    S.bikes = S.bikes.filter(x => x !== b);
    if (S.active === b.id) S.active = null;
    log(`Sent to the mock Backoffice: ${b.id}`);
  }
  async function upload(b) {
    if (!evaluate(b).ev.upload.allowed) throw new Error("Not ready: finish the checks first");
    b.upload_error = null;
    b.job = { state: "running", kind: "upload", done: 0, total: b.photos.length, current: "Sending" };
    for (let i = 0; i < b.photos.length; i++) { await nap(110); b.job.done = i + 1; }
    b.job = { state: "idle" };
    if (S.failNext) { S.failNext = false; b.upload_error = "The mock Backoffice did not answer."; log(b.upload_error, "error"); return; }
    deliver(b);
  }

  /* ---------------------------------------------------------------- what the screens ask for */
  function coverInfo(id) { const c = S.covers[id]; return c ? { v: c.v, kind: c.kind, pid: c.pid } : null; }
  const summary = b => { const { ev } = evaluate(b); return { id: b.id, bike_id: b.bike_id, photos: b.photos.length, counts: ev.counts, upload: ev.upload, job: { ...b.job }, cover: coverInfo(b.id), missing: ev.missing.length, sample: b.sample, created: b.created, upload_error: b.upload_error, handover: null }; };
  function state() {
    return { now: now(), mode: "demo", site: SITE, active: S.active, bikes: S.bikes.map(summary), uploaded: S.uploaded.map(u => ({ ...u, photos: undefined, cover: coverInfo(u.id) })),
      activity: S.activity.slice(0, 30), auto_clean: S.autoClean, peer: null, hotfolder: { path: "Hot folder (in the installed app)", waiting: [] },
      handover_folder: "Backoffice watch folder (in the installed app)", samples: SAMPLES.map(({ id, label }) => ({ id, label })), bo: { fail_next: S.failNext, mock: true },
      camera: { os: "Windows", usb: [], mounts: [], importing: { state: "idle" }, last_import: null, auto_import: S.autoImport, lookback_hours: 12, ptp_hint: false } };
  }
  const boFiles = u => u.photos.map(p => ({ file: `${p.role}.jpg`, label: p.label, section: p.kind === "studio" ? "studio" : p.role === "dash" ? "dash" : "details" }));

  async function api(path, body) {
    const q = path.split("?")[0].split("/").filter(Boolean);        // ["api", ...]
    if (body === undefined) {
      if (q[1] === "state") return state();
      if (q[1] === "bike") { const b = need(q[2]), { photos, ev } = evaluate(b); return { id: b.id, bike_id: b.bike_id, photos, evaluation: ev, job: { ...b.job }, handover: null, upload_error: b.upload_error, sample: b.sample }; }
      if (q[1] === "bo" && q[2] === "bikes") return S.uploaded.map(u => ({ id: u.id }));
      if (q[1] === "bo") { const u = S.uploaded.find(x => x.id === q[3]); if (!u) throw new Error("unknown"); return { id: u.id, bike_id: u.bike_id, files: boFiles(u), confirmation: u.confirmation }; }
      return { info: { engine: "none", schema_version: 0, journal_mode: "none", size_bytes: 0, path: "" }, counts: {}, recent: {} };
    }
    const what = q.slice(1).join("/");
    if (what === "bike") { const cur = find(S.active); return { id: cur && !cur.photos.length ? cur.id : newBike((cur && cur.sample) || sampleAt(0)).id }; }
    if (what === "activate") { need(body.id); S.active = body.id; return { ok: true }; }
    if (what === "camera/fire") { fire(body.sample, body.mistake); return { ok: true }; }
    if (what === "camera/handheld") { handheld(body.sample, body.mistake); return { ok: true }; }
    if (what === "camera/import-mount") return { files: [] };
    if (what === "usb/auto") { S.autoImport = !!body.on; return { auto_import: S.autoImport }; }
    if (what === "settings") { S.autoClean = !!body.auto_clean; S.bikes.forEach(autoClean); return { auto_clean: S.autoClean }; }
    if (what === "bo/fail-next") { S.failNext = !!body.on; return { ok: true }; }
    if (what === "reset") { seed(); return { ok: true }; }
    if (q[1] !== "bike") throw new Error("Not available in the web demo");
    const id = q[2];
    if (q[3] === "bike-id") {
      const v = String(body.bike_id || "").trim().toUpperCase();
      if (v && !/^[A-Z0-9]{4,12}$/.test(v)) throw new Error("A Bike ID is 4 to 12 letters and numbers, for example AB12CD");
      need(id).bike_id = v || null; return { ok: true };
    }
    if (q[3] === "process") { process(need(id)); return { ok: true }; }
    if (q[3] === "upload") { const b = need(id); if (!evaluate(b).ev.upload.allowed) throw new Error("Not ready: finish the checks first"); upload(b); return { ok: true }; }
    if (q[3] === "cover") {
      const v = Date.now();
      if (q[4] === "upload") S.covers[id] = { v, kind: "upload", url: URL.createObjectURL(body) };      // stays in this browser
      else if (body.pid === null) delete S.covers[id];
      else S.covers[id] = { v, kind: "photo", pid: body.pid };
      return { ok: true };
    }
    const b = need(id), p = b.photos.find(x => x.id === q[4]), act = q[5];
    if (!p) throw new Error("unknown photo");
    if (act === "accept") p.accepted = true;
    else if (act === "unaccept") p.accepted = false;
    else if (act === "flag") p.manual_flag = String(body.note || "Flagged").slice(0, 120);
    else if (act === "unflag") p.manual_flag = null;
    else if (act === "reshoot") {
      put(b, photo(p.role, p.label, p.kind, p.angle, b.sample));
      if (REAL && b.mistake === "wrong_angle") b.photos.filter(x => x.src).forEach(x => put(b, photo(x.role, x.label, x.kind, x.angle, b.sample)));   // cables swapped back: both cameras
      const w = WRONG[b.mistake], f = faultOf(b);
      if (REAL ? f && !b.photos.some(x => x.src) : w && w[0].includes(p.role)) b.mistake = "none";   // every faulty shot replaced
      autoClean(b);
    }
    else if (act === "swap") { const o = b.photos.find(x => x.id === body.with); if (o) { const a = p.pic || p.role, c = o.pic || o.role; p.pic = c; o.pic = a; } }
    return { ok: true };
  }

  function asset(url) {
    const q = url.split("?")[0].split("/").filter(Boolean);
    const shoot = id => find(id) || S.uploaded.find(u => u.id === id);
    if (q[0] === "cover") {
      const c = S.covers[q[1]], b = shoot(q[1]);
      if (!c || !b) return "";
      if (c.kind === "upload") return c.url;
      const p = b.photos.find(x => x.id === c.pid);
      return p ? picture(b, p, true) : "";
    }
    const b = shoot(q[1]);
    if (!b) return "";
    const p = q[0] === "media" ? b.photos.find(x => x.id === q[2]) : b.photos.find(x => `${x.role}.jpg` === q[2]);
    if (!p) return "";
    return picture(b, p, q[0] === "bomedia" || q[3] === "white" || q[3] === "cutout");
  }

  function seed() {
    Object.assign(S, { bikes: [], uploaded: [], covers: {}, activity: [], active: null, failNext: false, autoClean: false });
    const ready = (sample, mistake, minutesAgo) => {
      const b = newBike(sample, now() - minutesAgo * 60);
      fire(sample, mistake); handheld(sample);
      b.photos.forEach(p => { p.checked = true; p.cutout = needsCut(p); });
      S.covers[b.id] = { v: b.created, kind: "photo", pid: b.photos.find(p => p.role === "studio_090").id };
      return b;
    };
    if (REAL) {                  // one folder per test bike; two already sent, one of each kind of warning
      const state = ["none", "wrong_angle", "blurry", "duplicate", "none", "none", "none"];
      for (let i = SAMPLES.length - 1; i >= 0; i--) {
        const b = ready(sampleAt(i), state[i] || "none", 8 + i * 7);
        if (i === 4 || i === 5) { b.photos.forEach(p => (p.accepted = true)); deliver(b); S.uploaded[0].when = b.created; }
      }
    } else {
      const sent = ready(sampleAt(3), "none", 30);
      sent.photos.forEach(p => (p.accepted = true));
      deliver(sent);
      S.uploaded[0].when = sent.created;
      ready(sampleAt(1), "none", 18);
      ready(sampleAt(2), "wrong_angle", 9);
    }
    S.active = null; S.activity = []; log(REAL ? "Web demo ready. Real test photos, simulated steps." : "Web demo ready. Drawings and simulated steps only.");
  }
  seed();
  return { api, asset };
})();
