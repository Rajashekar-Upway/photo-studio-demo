"use strict";
/* The demo player: Play and Pause through one bike, from the cameras to the Backoffice. Demo copy only: the server
   refuses every simulated control in the live app. Uses the helpers of app.js. */

const Player = (() => {
  const P = { i: 0, status: "idle", bid: null, note: "", token: 0, once: false, options: false, running: false };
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

  const STEPS = [
    { label: "New bike", say: "Opening a folder", async run(t) {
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
      await clean(t); await poll(); await beat(t, 900);
    } },
    { label: "Review", say: "Accepting flagged photos (demo only)", async run(t) {
      await clean(t);                // a re-shot photo needs cleaning first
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
  function reset() { P.token++; Object.assign(P, { i: 0, status: "idle", bid: null, note: "", once: false, options: false }); render(); }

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
