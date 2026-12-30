"use strict";
/* The demo player: Play and Pause through one bike, from the cameras to the Backoffice. Demo copy only: the server
   refuses every simulated control in the live app. Uses the helpers of app.js. */

const Player = (() => {
  const P = { i: 0, status: "idle", bid: null, note: "", token: 0, once: false, options: false, running: false, picked: false };
  const nap = ms => new Promise(r => setTimeout(r, ms));
  class Stop extends Error {}       // the player was reset or restarted
  class Blocked extends Error {}    // something needs a person before the show can go on

  const detail = () => api("/api/bike/" + P.bid);
  async function until(token, cond, what, secs = 300) {
    const end = Date.now() + secs * 1000;
    while (Date.now() < end) {
      if (token !== P.token) throw new Stop();
      const v = await cond();
      if (v) return v;
      await nap(600);
    }
    throw new Blocked(`${what} took too long.`);
  }
  async function hold(token) {       // wait here while paused
    while (P.status === "paused") await nap(150);
    if (token !== P.token) throw new Stop();
  }
  async function beat(token, ms) { await nap(ms); await hold(token); }
  const settled = d => d.job.state !== "running" && d.job.state !== "queued";
  async function clean(token) {
    const d = await detail();
    if (settled(d) && (d.evaluation.counts.cutouts < 7 || d.photos.some(p => p.status === "pending"))) await api(`/api/bike/${P.bid}/process`, {});
    await until(token, async () => { const x = await detail(); if (x.job.state === "error") throw new Blocked(x.job.error); return settled(x) && x.evaluation.counts.cutouts >= 7 && x.photos.every(p => p.status !== "pending"); }, "Cleaning", 600);
  }

  /* The background removal made visible: each picture as shot, then a line sweeps across and leaves the cutout. */
  const SHOWN = ["studio_090", "studio_045", "studio_270"];
  async function removal(token) {
    const d = await detail();
    const list = SHOWN.map(role => d.photos.find(p => p.role === role && p.cutout)).filter(Boolean);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = document.createElement("div");
    el.className = "wipe"; el.setAttribute("role", "img");
    document.body.appendChild(el);
    try {
      for (const [n, p] of list.entries()) {
        const src = kind => asset(`/media/${P.bid}/${p.id}/${kind}/t.jpg?w=1400`);
        el.setAttribute("aria-label", `${p.label}: background removed`);
        el.innerHTML = `<div class="wipe-card"><p><b>${esc(p.label)}</b><span>Removing the background, ${n + 1} of ${list.length}</span></p>
          <div class="wipe-frame"><img src="${src("thumb")}" alt=""><img class="after" src="${src("white")}" alt=""><i></i><em class="was">Original</em><em class="now">Cleaned</em></div></div>`;
        await Promise.all([...el.querySelectorAll("img")].map(i => i.decode().catch(() => {})));
        const after = el.querySelector(".after"), line = el.querySelector("i");
        const at = x => { after.style.clipPath = `inset(0 0 0 ${x}%)`; line.style.left = x + "%"; };   // cleaned from x to the right
        at(100);
        await beat(token, 900);
        if (!still) for (let x = 100; x >= 0; x -= 2) { at(x); await beat(token, 30); if (token !== P.token) throw new Stop(); }
        at(0); line.hidden = true;
        await beat(token, 1100);
      }
    } finally { el.remove(); }
  }

  /* A wrong photo, shown large with the check's own words. `list` holds [{photo, title, detail}]. */
  const picture = (p, kind, w = 1400) => asset(`/media/${P.bid}/${p.id}/${kind}/t.jpg?w=${w}`);
  async function panel(token, head, note, tiles, why, tone, ms) {
    const el = document.createElement("div");
    el.className = "wipe"; el.setAttribute("role", "status");
    el.innerHTML = `<div class="wipe-card"><p><b>${esc(head)}</b><span>${esc(note)}</span></p>
      <div class="shots ${tone} ${tiles.length > 1 ? "many" : ""}">${tiles.map(t => `<figure><img src="${t.src}" alt=""><figcaption>${esc(t.label)}</figcaption></figure>`).join("")}</div>
      <div class="why ${tone}">${why.map(([a, b]) => `<p><b>${esc(a)}</b> ${esc(b)}</p>`).join("")}</div></div>`;
    document.body.appendChild(el);
    try { await beat(token, ms); } finally { el.remove(); }
  }
  const caught = d => d.photos.filter(p => p.status === "error" || (p.status === "review" && p.issues.some(i => i.code === "soft_focus")));
  const FAULT_NAMES = { blurry: "One camera is out of focus", wrong_angle: "Two cameras are swapped", wrong_bike: "One photo is from another bike", duplicate: "One photo is in two slots" };
  async function catchMistakes(token) {
    let d = await detail();
    const bad = caught(d), fault = S.demo.mistake;
    const web = window.DEMO_PHOTOS;
    if (!bad.length) {
      if (FAULT_NAMES[fault]) await panel(token, "Not caught", "A person has to spot this one",
        d.photos.filter(p => p.kind === "studio").map(p => ({ src: picture(p, "white", 500), label: p.label })),
        [[FAULT_NAMES[fault] + ".", "The app's checks did not flag it on this bike."]], "warn", 4500);
      return;
    }
    const zoom = web && fault === "blurry" && web.faults[d.sample].blurry.zoom;     // blur only shows close up
    const tiles = zoom ? [{ src: zoom.bad, label: "This shot, close up" }, { src: zoom.good, label: "A sharp shot, close up" }]
      : bad.map(p => ({ src: picture(p, "thumb"), label: p.label }));
    const reasons = new Map();
    bad.forEach(p => p.issues.filter(i => i.severity !== "info").forEach(i => reasons.has(i.title) || reasons.set(i.title, `${p.label}: ${i.detail}`)));
    await panel(token, `Mistake caught on ${bad.length === 1 ? bad[0].label : bad.length + " photos"}`, "The bike cannot be sent like this",
      tiles, [...reasons].slice(0, 3), "bad", 6000);
    const again = bad.filter(p => p.kind === "studio");
    for (const p of again) { await hold(token); await api(`/api/bike/${P.bid}/photo/${p.id}/reshoot`, {}).catch(() => {}); }   // one re-shoot may replace two
    const old = new Set(again.map(p => p.id));
    await until(token, async () => { const x = await detail(); return x.photos.filter(p => p.kind === "studio").length === 6 && !x.photos.some(p => old.has(p.id)); }, "The re-shoot", 90);
    await clean(token); await poll();
    d = await detail();
    if (!caught(d).length) await panel(token, "Re-shot and checked again", "No mistake found",
      d.photos.filter(p => again.some(q => q.role === p.role)).map(p => ({ src: picture(p, "white"), label: p.label })),
      [["Fixed.", "The new photos pass, so the run carries on."]], "ok", 3000);
  }

  /* In the web demo each run takes the next test bike and the next fault, so every Play shows something new.
     Every pair here is one the app's checks do catch; pick "No mistake" or any other pair in the settings. */
  const RUNS = [[0, "blurry"], [1, "wrong_angle"], [2, "wrong_bike"], [3, "duplicate"], [4, "duplicate"], [5, "wrong_angle"], [6, "wrong_bike"]];
  let run = 0;
  function nextRun() {
    if (!window.DEMO_PHOTOS || P.picked) return;
    const [bike, fault] = RUNS[run++ % RUNS.length];
    S.demo.sample = S.state.samples[bike].id; S.demo.mistake = fault;
  }

  const STEPS = [
    { label: "New bike", say: "Opening a folder", async run(t) {
      nextRun();
      P.bid = (await api("/api/bike", {})).id;
      await poll(); go(`#/f/${P.bid}`); await beat(t, 900);
    } },
    { label: "Cameras", say: "Firing 6 cameras (simulated)", async run(t) {
      if (!S.demo.sample) S.demo.sample = S.state.samples[0].id;
      await api("/api/camera/fire", { sample: S.demo.sample, mistake: S.demo.mistake });
      await until(t, async () => (await detail()).photos.filter(p => p.kind === "studio").length === 6, "Filing the camera photos", 60);
      await poll(); await beat(t, 900);
    } },
    { label: "Auto import", say: "Importing handheld photos (simulated)", async run(t) {
      await api("/api/camera/handheld", { sample: S.demo.sample, mistake: S.demo.order ? "wrong_order" : "none" });
      await until(t, async () => !(await detail()).evaluation.missing.length, "The import", 60);
      await poll(); await beat(t, 900);
    } },
    { label: "Clean", say: "Clearing backgrounds", async run(t) {
      await clean(t); await poll(); await removal(t); await beat(t, 300);
    } },
    { label: "Review", say: "Checking for mistakes", async run(t) {
      await clean(t);                // a re-shot photo needs cleaning first
      await catchMistakes(t);
      let d = await detail();
      const bad = d.photos.filter(p => p.status === "error");
      if (bad.length) { go(`#/f/${P.bid}`); throw new Blocked(`The studio caught a mistake on ${bad.map(p => p.label).join(", ")}. Open it and fix it, then press Play.`); }
      for (const p of d.photos.filter(p => p.status === "review")) {
        await hold(t);
        await api(`/api/bike/${P.bid}/photo/${p.id}/accept`, { by: "demo player" });
        await poll(); await beat(t, 350);
      }
      await beat(t, 700);
    } },
    { label: "Backoffice", say: "Sending to the mock Backoffice", async run(t) {
      const d = await detail().catch(() => null);
      if (d) {
        await api(`/api/bike/${P.bid}/upload`, {});
        await until(t, async () => {
          const st = await api("/api/state");
          if (st.uploaded.some(u => u.id === P.bid)) return true;
          const b = st.bikes.find(x => x.id === P.bid);
          if (b && b.upload_error && b.job.state === "idle") throw new Blocked(`${b.upload_error} The folder was kept. Press Play to try again.`);
          return false;
        }, "Sending", 180);
      }
      await poll(); go("#/backoffice"); await beat(t, 2200);
      const sort = await until(t, async () => { const f = document.querySelector("#bo-frame"); const b = f && f.contentDocument && f.contentDocument.querySelector("#sort"); return b && !b.disabled ? b : null; }, "The Backoffice page", 30).catch(e => { if (e instanceof Stop) throw e; return null; });
      if (sort) { await hold(t); sort.click(); }
      await beat(t, 600);
    } },
  ];

  async function loop() {
    if (P.running) return;
    P.running = true;
    const token = P.token;
    try {
      while (P.i < STEPS.length) {
        await hold(token);
        render();
        await STEPS[P.i].run(token);
        if (token !== P.token) throw new Stop();
        P.i++;
        if (P.once && P.i < STEPS.length) { P.once = false; P.status = "paused"; render(); }
      }
      P.status = "done";
    } catch (e) {
      if (!(e instanceof Stop)) { P.status = "blocked"; P.note = e.message; toast(e.message); }
    } finally {
      P.running = false;
      render();
      if (token !== P.token && P.status === "playing") loop();   // restarted while running
    }
  }

  document.addEventListener("change", e => { if (e.target.id === "sample" || e.target.id === "mistake") P.picked = true; });   // chosen by hand: stop rotating

  function play() {
    if (!S.state || S.state.mode !== "demo") return;
    if (P.status === "playing") { P.status = "paused"; P.once = false; return render(); }
    if (P.status === "done") { P.i = 0; P.bid = null; }
    P.status = "playing"; P.note = ""; P.options = false;
    render(); loop();
  }
  function step() {                    // exactly one step, then pause
    if (P.status === "playing") return;
    if (P.status === "done") { P.i = 0; P.bid = null; }
    P.status = "playing"; P.once = true; P.note = "";
    render(); loop();
  }
  function reset() { P.token++; Object.assign(P, { i: 0, status: "idle", bid: null, note: "", once: false, options: false, picked: false }); render(); }

  function render() {
    const el = $("#player"), demo = S.state && S.state.mode === "demo";
    el.hidden = !demo;
    document.body.classList.toggle("has-player", !!demo);
    if (!demo) return;
    const playing = P.status === "playing";
    const caption = P.status === "blocked" ? P.note
      : P.status === "done" ? "Done. The bike is in the mock Backoffice."
      : P.status === "idle" ? "Press Play to run one bike."
      : `${P.status === "paused" ? "Paused. Next: " : ""}${STEPS[Math.min(P.i, STEPS.length - 1)].say}`;
    const samples = S.state.samples;
    paint(el, `
      ${P.options ? `<div class="p-options" role="group" aria-label="Demo settings">
        <label class="field">Bike<select class="input" id="sample" data-key="p-sample">${samples.map(s => `<option value="${s.id}" ${s.id === (S.demo.sample || samples[0].id) ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select></label>
        <label class="field">Mistake to show<select class="input" id="mistake" data-key="p-mistake">${MISTAKES.map(([v, t]) => `<option value="${v}" ${v === S.demo.mistake ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>` : ""}
      <div class="p-bar ${P.status}">
        <button class="round solid" data-play data-key="play" aria-label="${playing ? "Pause demo" : "Play demo"}">${playing ? ICON.pause : ICON.play}</button>
        <div class="p-mid">
          <ol class="p-steps">${STEPS.map((s, i) => `<li class="${i < P.i ? "done" : i === P.i && P.status !== "idle" ? "now" : ""}"><i></i><span>${s.label}</span></li>`).join("")}</ol>
          <p class="p-say" aria-live="polite">${esc(caption)}</p>
        </div>
        <button class="iconbtn" data-step data-key="step" aria-label="Run one step" title="Run one step" ${playing ? "disabled" : ""}>${ICON.step}</button>
        <button class="iconbtn" data-restart data-key="restart" aria-label="Start over" title="Start over">${ICON.restart}</button>
        <button class="iconbtn ${P.options ? "on" : ""}" data-options data-key="options" aria-label="Demo settings" aria-expanded="${P.options}" title="Demo settings">${ICON.sliders}</button>
      </div>`);
  }

  document.addEventListener("click", e => {
    if (e.target.closest("[data-play]")) play();
    else if (e.target.closest("[data-step]")) step();
    else if (e.target.closest("[data-restart]")) reset();
    else if (e.target.closest("[data-options]")) { P.options = !P.options; render(); }
  });
  document.addEventListener("keydown", e => {
    if (e.key === " " && !S.viewer && $("#modal").hidden && (e.target === document.body || e.target.id === "main") && S.state && S.state.mode === "demo") { e.preventDefault(); play(); }
  });
  return { render, reset, play, step, state: () => ({ step: P.i, status: P.status, bid: P.bid }) };
})();
window.Player = Player;
