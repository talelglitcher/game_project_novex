/*
 * Know Your Caller — game engine.
 * Reads everything from window.GAME_DATA (data.js). No call, profile or rule is hard-coded here.
 */
(function () {
  "use strict";

  const DATA = window.GAME_DATA;
  const $ = (id) => document.getElementById(id);

  // ---------- Small helpers ----------
  function el(tag, className, html) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (html !== undefined) node.innerHTML = html;
    return node;
  }
  function esc(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function money(n) {
    return "$" + Math.round(n).toLocaleString("en-US");
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function fmtClock(minutes) {
    const h = Math.floor(minutes / 60) % 24;
    const m = Math.floor(minutes % 60);
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
  }
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // ---------- State ----------
  const state = {
    day: null,
    callIndex: -1,
    clock: 0,
    satisfaction: 70,
    speed: 70,
    losses: 0,
    saved: 0,
    strikes: 0,
    results: [],      // one entry per finished call
    dayFlags: {},     // bribeAccepted, colleagueTrusted...
    call: null,       // current call data
    cs: null,         // current call state
    busy: false,      // true while lines are being "spoken"
    debug: false,
    lineDelay: 380    // ms between lines; set to 0 by tests via Verified.setFast()
  };

  function newCallState() {
    return {
      asked: [],
      questionsLeft: 3,
      logChecked: false,
      callbackResult: null,
      emailResult: null,
      strongCheck: false,
      flags: {},
      firedEvents: [],
      usedDialogue: [],
      found: [],        // contradictions the agent caught
      misses: 0,        // challenges that were wrong
      startClock: state.clock,
      notes: []
    };
  }

  // ---------- Presentation layer (animation only — never touches game rules) ----------
  // Every blocking animation goes through FX.wait(), which resolves at once when
  // Verified.setFast() is active, so automated runs stay as fast as before.
  const reducedMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const FX = {
    fast: () => state.lineDelay === 0,
    reduced: () => reducedMQ.matches,
    // Decorative waits are shortened under prefers-reduced-motion.
    wait(ms, reducedMs) {
      if (FX.fast() || ms <= 0) return Promise.resolve();
      return sleep(FX.reduced() ? (reducedMs === undefined ? Math.min(ms, 200) : reducedMs) : ms);
    },
    // Restart a CSS animation class on an element.
    replay(node, cls) {
      if (!node) return;
      node.classList.remove(cls);
      void node.offsetWidth;
      node.classList.add(cls);
    }
  };
  const ui = {
    phase: "idle",          // idle | ringing | connected
    revealFile: false,      // stagger the dossier fields on the next render
    freshLog: false,        // animate the log box on the next render
    highlight: null,        // dossier field currently compared with an answer
    shown: { sat: null, speed: null, losses: null, queue: null, qleft: null },
    tweens: {},
    lastFocus: null
  };
  // Which dossier field a verification question is compared against (presentation only).
  const QUESTION_FIELDS = {
    name: "name", dob: "dob", address: "address", phoneLast4: "phone",
    accountCreated: "accountCreated", firstDeposit: "firstDeposit",
    lastWithdrawal: "withdrawals", usualDevice: "devices"
  };

  function tween(key, from, to, dur, onFrame) {
    cancelAnimationFrame(ui.tweens[key]);
    if (FX.fast() || FX.reduced() || from === null || from === to || dur <= 0) { onFrame(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      onFrame(from + (to - from) * e);
      if (p < 1) ui.tweens[key] = requestAnimationFrame(step);
    };
    ui.tweens[key] = requestAnimationFrame(step);
  }

  function renderGauge(key, value) {
    const fill = $("gauge-" + key);
    const num = $(key + "-value");
    fill.style.transform = "scaleX(" + (clamp(value, 0, 100) / 100) + ")";
    fill.classList.remove("good", "warn", "bad");
    fill.classList.add(gaugeColor(value));
    const prev = ui.shown[key];
    ui.shown[key] = value;
    tween(key, prev, value, 900, (v) => { num.textContent = Math.round(v); });
  }

  function renderQueue(n) {
    const q = $("queue");
    const box = $("queue-stat");
    q.textContent = n;
    // The day starts with 7 callers waiting; above that the backlog is building.
    box.classList.toggle("warm", n === 8);
    box.classList.toggle("hot", n > 8);
    if (ui.shown.queue !== null && n > ui.shown.queue) FX.replay(box, "pulse");
    ui.shown.queue = n;
  }

  // Fraud losses: rolling digits like a till counter (transform-only animation).
  function renderLosses(amount) {
    const box = $("losses");
    const str = money(amount);
    box.setAttribute("aria-label", str);
    $("losses-stat").classList.toggle("has-loss", amount > 0);
    if (box.dataset.value === str) return;
    const rebuild = !box.dataset.value || box.dataset.value.length !== str.length;
    box.dataset.value = str;
    if (rebuild) {
      box.innerHTML = str.split("").map((ch) => /\d/.test(ch)
        ? '<span class="odo-digit" aria-hidden="true"><span class="odo-col">' +
          "0123456789".split("").map((d) => "<span>" + d + "</span>").join("") + "</span></span>"
        : '<span class="odo-ch" aria-hidden="true">' + ch + "</span>").join("");
      void box.offsetWidth; // let new columns start at 0 and roll up
    }
    const cols = box.querySelectorAll(".odo-digit .odo-col");
    let i = 0;
    str.split("").forEach((ch) => {
      if (!/\d/.test(ch)) return;
      const col = cols[i++];
      if (col) col.style.transform = "translateY(" + (-Number(ch) * 10) + "%)";
    });
  }

  function renderQuestionsLeft(n) {
    const num = $("questions-left");
    num.textContent = n;
    const pips = document.querySelectorAll(".q-pips i");
    pips.forEach((p, idx) => {
      const used = idx >= n;
      if (used && !p.classList.contains("used") && ui.shown.qleft !== null) FX.replay(p, "spent");
      p.classList.toggle("used", used);
    });
    if (ui.shown.qleft !== null && n < ui.shown.qleft) FX.replay(num, "bump");
    ui.shown.qleft = n;
  }

  function renderChecks() {
    const box = $("checks");
    if (!state.cs) { box.innerHTML = ""; return; }
    const cs = state.cs;
    const cls = (r) => r === null ? "" : r === "confirmed" ? "ok" : r === "denied" ? "ko" : "na";
    box.innerHTML =
      '<span class="check-chip' + (cs.logChecked ? " done" : "") + '">Log</span>' +
      '<span class="check-chip ' + cls(cs.callbackResult) + '">Callback</span>' +
      '<span class="check-chip ' + cls(cs.emailResult) + '">Email</span>';
  }

  function clearDecisionFx() {
    $("stamp-layer").innerHTML = "";
  }

  function initials(name) {
    return String(name).replace(/["“”]/g, "").split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  }
  function icon(id) {
    return '<svg class="ic" aria-hidden="true"><use href="#i-' + id + '"/></svg>';
  }

  // ---------- Rendering: top bar ----------
  function backlog() {
    // Extra callers pile up when the desk runs behind the target pace.
    const done = state.results.length;
    const expected = state.day.startTime + done * DATA.targetCallMinutes;
    return Math.max(0, Math.floor((state.clock - expected) / 4));
  }
  function queueCount() {
    const remaining = state.day.calls.length - Math.max(0, state.callIndex) - (state.cs ? 1 : 0);
    return Math.max(0, remaining) + backlog();
  }
  function gaugeColor(v) {
    return v >= 60 ? "good" : v >= 35 ? "warn" : "bad";
  }
  function renderTopbar() {
    $("clock").textContent = fmtClock(state.clock);
    renderQueue(queueCount());
    renderGauge("sat", state.satisfaction);
    renderGauge("speed", state.speed);
    renderLosses(state.losses);
    if (state.cs) {
      renderQuestionsLeft(state.cs.questionsLeft);
      $("call-time").textContent = Math.round(state.clock - state.cs.startClock) + " min";
    }
    renderChecks();
    $("call-counter").textContent = state.callIndex >= 0 ? (state.callIndex + 1) + " / " + state.day.calls.length : "";
  }

  // ---------- Rendering: manual ----------
  function renderManual() {
    const day = state.day;
    const rel = { low: "LOW — leaked", medium: "MEDIUM", high: "HIGH — behavioural" };
    let html = "<h3>Rules of the day</h3><ol>";
    day.rules.forEach((r) => { html += '<li class="rule-today">' + esc(r.text) + "</li>"; });
    html += "</ol><h3>Standing procedures</h3><ul>";
    DATA.standingProcedures.forEach((p) => { html += "<li>" + esc(p) + "</li>"; });
    html += "</ul><h3>Question reliability</h3><ul>";
    DATA.questions.forEach((q) => {
      html += "<li>" + esc(q.label) + ' <span class="rel ' + q.reliability + '">[' + rel[q.reliability] + "]</span></li>";
    });
    html += "</ul><h3>Catching a lie</h3><p>Click something the caller said, then the entry in the customer file that contradicts it. " +
      "A real contradiction rattles a fraudster. Accusing a genuine customer costs satisfaction.</p>";
    html += "<h3>Warning signs</h3><ul>" +
      "<li>Knows public data perfectly but not their own history.</li>" +
      "<li>Pauses, whispering, answers that sound read out or arrive one question late.</li>" +
      "<li>Pressure: urgency, tears, threats, flattery, name-dropping.</li>" +
      "<li>New device or foreign IP, especially right after a 2FA or contact change.</li>" +
      "<li>Withdrawal to a brand-new address.</li>" +
      "</ul><p class=\"manual-note\">Novex Support Handbook v3.2 — page 1 of 212 (the rest is about the coffee machine).</p>";
    $("manual").innerHTML = html;
    const badge = document.getElementById("manual-badge");
    if (badge) badge.textContent = day.rules.length;
  }

  // ---------- Rendering: dossier ----------
  function renderDossier() {
    const box = $("dossier");
    box.classList.remove("reveal");
    if (!state.call) {
      box.innerHTML = '<div class="placeholder">' + icon("file") + "<div>No active call.<br>Customer file will load when a call connects.</div></div>";
      return;
    }
    if (ui.phase === "ringing") {
      box.innerHTML = '<div class="skeleton" aria-label="Loading customer file">' +
        '<div class="sk-caption dots">Locating customer file</div>' +
        '<div class="sk-line sk-head"></div><div class="sk-line" style="width:92%"></div><div class="sk-line" style="width:70%"></div>' +
        '<div class="sk-line" style="width:84%"></div><div class="sk-line" style="width:56%"></div><div class="sk-line" style="width:78%"></div></div>';
      return;
    }
    const p = state.call.profile;
    let i = 0;
    const n = () => ' style="--i:' + (i++) + '"';
    // kv rows: [label, value (escaped html), field key, data value shown in monospace]
    const kv = (rows) => '<dl class="kv">' + rows.map((r) =>
      '<div class="row"' + (r[2] ? ' data-field="' + r[2] + '"' : "") + "><dt" + n() + ">" + r[0] + "</dt><dd" + (r[3] ? ' class="mono"' : "") + n() + ">" + r[1] + "</dd></div>").join("") + "</dl>";

    let html = '<div class="file-head" data-field="name"' + n() + '><div class="avatar" aria-hidden="true">' + esc(initials(p.name)) + "</div>" +
      '<div class="file-id"><div class="name">' + esc(p.name) + '</div><div class="sub">' + esc(p.id) + " · " + esc(p.country) + "</div></div>" +
      '<div class="file-balance"><label>Balance</label><b>' + money(p.balance) + "</b></div></div>";
    html += '<div class="request-card" data-field="request"' + n() + "><label>" + icon("alert") + "Pending request</label><p>" + esc(state.call.request.label) + "</p></div>";
    html += '<section class="fsec"' + n() + "><h4>Identity</h4>" + kv([
      ["Date of birth", esc(p.dob), "dob", true],
      ["Country", esc(p.country), "country"],
      ["Address", esc(p.address), "address"]
    ]) + "</section>";
    html += '<section class="fsec"' + n() + "><h4>Account &amp; security</h4>" + kv([
      ["Account created", esc(p.accountCreated), "accountCreated", true],
      ["2FA", p.twoFA ? '<span class="tag on">ACTIVE</span>' : '<span class="tag off">OFF</span>'],
      ["Registered phone", esc(p.phone), "phone", true],
      ["Registered email", esc(p.email), "email"],
      ["Balance", money(p.balance), "balance", true],
      ["First deposit", money(p.firstDeposit.amount) + " on " + esc(p.firstDeposit.date), "firstDeposit", true]
    ]) + "</section>";
    html += '<section class="fsec" data-field="devices"' + n() + '><h4>Known devices</h4><ul class="dev-list">' +
      p.knownDevices.map((d) => "<li>" + esc(d) + "</li>").join("") + "</ul></section>";
    html += '<section class="fsec"' + n() + "><h4>Last login</h4>" + kv([
      ["Time", esc(p.lastLogin.time), "lastLogin", true],
      ["IP", esc(p.lastLogin.ip), "lastLogin", true],
      ["Country", esc(p.lastLogin.country), "lastLogin"],
      ["Device", esc(p.lastLogin.device), "devices"]
    ]) + "</section>";
    html += '<section class="fsec"' + n() + '><h4>Recent deposits &amp; withdrawals</h4><table class="tx"><thead><tr><th>Date</th><th>Type</th><th class="amt">Amount</th><th>Detail</th></tr></thead><tbody>' +
      p.transactions.map((t) => {
        const pending = /pending|hold/i.test(t.type);
        const out = /withdrawal/i.test(t.type);
        return "<tr class=\"" + (pending ? "pending" : out ? "out" : "in") + '"' + (' data-field="' + (out ? "withdrawals" : "deposits") + '"') + "><td>" + esc(t.date) +
          '</td><td class="tx-type">' + esc(t.type) + '</td><td class="amt">' + money(t.amount) + "</td><td>" + esc(t.detail) + "</td></tr>";
      }).join("") + "</tbody></table></section>";
    if (p.flags && p.flags.length) {
      html += '<section class="fsec"' + n() + '><h4>Account notes</h4><ul class="flags">' +
        p.flags.map((f) => '<li class="flagline" data-field="notes">' + icon("alert") + "<span>" + esc(f) + "</span></li>").join("") + "</ul></section>";
    }
    if (state.cs && state.cs.logChecked) {
      const l = state.call.log;
      html += '<div class="logbox' + (ui.freshLog ? " fresh" : "") + '"><h4>' + icon("log") + "Session log — this call</h4>" + kv([
        ["Time", esc(l.time), "log-time", true],
        ["IP", esc(l.ip), "log-ip", true],
        ["Country", esc(l.country), "log-country"],
        ["Device", esc(l.device), "log-device"],
        ["Note", esc(l.note), "log-note"]
      ]) + "</div>";
      ui.freshLog = false;
    }
    box.innerHTML = html;
    if (ui.revealFile) {
      box.classList.add("reveal"); ui.revealFile = false;
      // Drop the reveal class once the fields are in, so it can never replay.
      clearTimeout(ui.revealTimer);
      ui.revealTimer = setTimeout(() => box.classList.remove("reveal"), FX.fast() ? 0 : 2000);
    }
    applyHighlight(false);
  }

  // Highlight the dossier field the latest answer should be compared with.
  function applyHighlight(flash) {
    const box = $("dossier");
    (ui.contradicted || []).forEach((f) => box.querySelectorAll('[data-field="' + f + '"]').forEach((n) => n.classList.add("contradicted")));
    box.querySelectorAll(".hl").forEach((n) => n.classList.remove("hl", "hl-flash"));
    if (!ui.highlight) return;
    const nodes = box.querySelectorAll('[data-field="' + ui.highlight + '"]');
    nodes.forEach((node) => {
      node.classList.add("hl");
      if (flash) FX.replay(node, "hl-flash");
    });
    if (flash && nodes[0]) nodes[0].scrollIntoView({ block: "nearest", behavior: FX.fast() || FX.reduced() ? "auto" : "smooth" });
  }

  // ---------- Rendering: call panel ----------
  function renderCallHeader() {
    const c = state.call;
    document.body.classList.toggle("on-call", !!c && ui.phase === "connected");
    if (!c) {
      $("call-header").innerHTML = '<div class="ch waiting"><div class="ch-icon">' + icon("phone") + '</div><div class="ch-main">' +
        '<div class="ch-state">Line idle</div><div class="meta dots">Waiting for next caller</div></div></div>';
      return;
    }
    const waited = c.waitMinutes + backlog() * 2;
    const ringing = ui.phase === "ringing";
    const ended = ui.phase === "ended";
    $("call-header").innerHTML =
      '<div class="ch ' + (ringing ? "ringing" : ended ? "ended" : "connected") + '"><div class="ch-icon">' + icon("phone") + '</div><div class="ch-main">' +
      '<div class="ch-state' + (ringing ? " dots" : "") + '">' + (ringing ? "Incoming call" : ended ? "Call ended" : "Connected") + "</div>" +
      '<div class="ch-top"><span class="num">' + esc(c.caller.number) + '</span><span class="meta' + (waited > DATA.targetCallMinutes ? " late" : "") + '">Waited ' + waited + " min</span></div>" +
      '<div class="reason">Stated reason: <strong>' + esc(c.claimedReason) + "</strong></div></div></div>";
  }

  function scrollTranscript() {
    const t = $("transcript");
    t.scrollTop = t.scrollHeight;
  }

  // Returns a promise that resolves when the line has finished appearing.
  function addLine(line) {
    const t = $("transcript");
    let node;
    let done = Promise.resolve();
    if (line.who === "tell") {
      node = el("div", "tell", esc(line.text));
    } else if (line.who === "system") {
      node = el("div", "sys", esc(line.text));
      done = typewrite(node, line.text);
    } else {
      const label = line.label || (line.who === "agent" ? "You" : line.who === "caller" ? "Caller" : "Other");
      node = el("div", "bubble " + line.who, '<span class="who">' + esc(label) + "</span>" + esc(line.text));
      if (line.debugMark) {
        node.appendChild(el("span", "debug-mark " + line.debugMark.cls, line.debugMark.text));
      }
      if (line.src && (line.who === "caller" || line.who === "other")) {
        node.dataset.src = line.src;
        node.title = "Click to challenge this statement";
      }
    }
    t.appendChild(node);
    scrollTranscript();
    return done;
  }

  // Terminal-style typing for system lines. Screen readers get the full text at once.
  function typewrite(node, text) {
    if (FX.fast() || FX.reduced()) return Promise.resolve();
    const dur = Math.min(650, 140 + text.length * 9);
    node.innerHTML = '<span class="sr-only">' + esc(text) + '</span><span class="tw" aria-hidden="true"></span><span class="tw-cursor" aria-hidden="true"></span>';
    const out = node.querySelector(".tw");
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        out.textContent = text.slice(0, Math.ceil(text.length * p));
        if (p < 1) requestAnimationFrame(step);
        else { const c = node.querySelector(".tw-cursor"); if (c) c.remove(); resolve(); }
      };
      requestAnimationFrame(step);
    });
  }

  // "typing…" indicator shown before the caller (or a third party) speaks.
  async function showTyping(line) {
    if (FX.fast()) return;
    const t = $("transcript");
    const label = line.label || (line.who === "caller" ? "Caller" : "Other");
    const node = el("div", "typing " + line.who,
      '<span class="who">' + esc(label) + '</span><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="sr-only">is typing</span>');
    t.appendChild(node);
    scrollTranscript();
    await FX.wait(clamp(260 + line.text.length * 6, 450, 1150), 250);
    node.remove();
  }

  async function playLines(lines) {
    state.busy = true;
    updateActionButtons();
    for (const line of lines) {
      if (line.who === "fx") { await line.run(); continue; }
      if (line.who === "caller" || line.who === "other") await showTyping(line);
      const shown = addLine(line);
      if (state.lineDelay) await Promise.all([shown, sleep(line.who === "tell" ? state.lineDelay * 1.4 : state.lineDelay)]);
    }
    state.busy = false;
    updateActionButtons();
  }

  // Call-specific reply chips (e.g. talking a scam victim down).
  function availableDialogue() {
    if (!state.call || !state.cs) return [];
    return (state.call.dialogue || []).filter((d) =>
      !state.cs.usedDialogue.includes(d.id) && (!d.requires || state.cs.flags[d.requires]) &&
      !(d.blockedBy && state.cs.flags[d.blockedBy]));
  }
  function renderReplies() {
    const box = $("replies");
    box.innerHTML = "";
    const opts = availableDialogue();
    if (!opts.length) return;
    box.appendChild(el("div", "label", "Your reply"));
    opts.forEach((d, idx) => {
      const b = el("button", "chip", esc(d.label));
      b.style.setProperty("--i", idx);
      b.dataset.dialogue = d.id;
      b.disabled = state.busy || isModalOpen();
      b.onclick = () => sayDialogue(d.id);
      box.appendChild(b);
    });
  }

  function updateActionButtons() {
    const active = !!state.cs && !state.busy && !isModalOpen();
    document.querySelectorAll("#actions button").forEach((b) => {
      b.disabled = !active || !actionAllowed(b.dataset.action);
    });
    document.querySelectorAll("#replies .chip:not(.timed)").forEach((b) => { b.disabled = !active; });
  }
  function actionAllowed(action) {
    const cs = state.cs;
    if (!cs) return false;
    if (action === "ask") return cs.questionsLeft > 0 && cs.asked.length < DATA.questions.length;
    if (action === "log") return !cs.logChecked;
    if (action === "callback") return cs.callbackResult === null;
    if (action === "email") return cs.emailResult === null;
    return true;
  }

  function renderAll() {
    renderDebug();
    renderTopbar();
    renderCallHeader();
    renderDossier();
    renderReplies();
    updateActionButtons();
  }

  // ---------- Modals ----------
  function isModalOpen() {
    return !$("modal-layer").classList.contains("hidden");
  }
  function openModal(html, opts) {
    const layer = $("modal-layer");
    const m = $("modal");
    if (!isModalOpen()) ui.lastFocus = document.activeElement;
    m.className = "modal" + (opts && opts.cls ? " " + opts.cls : "");
    layer.className = opts && opts.layer ? "layer-" + opts.layer : ""; // also removes "hidden"
    m.innerHTML = html;
    m.scrollTop = 0;
    addWindowClose(m);
    updateActionButtons();
    const target = m.querySelector(".btn.primary:not(:disabled), [data-q]:not(:disabled), [data-choice], input, button:not(:disabled)");
    if (target) target.focus({ preventScroll: true });
    return m;
  }
  // Red close button in a dialog's title bar. It runs the dialog's natural
  // way out (Cancel, Next caller, Start shift); dialogs that need a choice get none.
  function addWindowClose(m) {
    const target = m.querySelector("#btn-cancel, #btn-next, #btn-start");
    if (!target) return;
    const b = el("button", "win-close", "×");
    b.type = "button";
    b.setAttribute("aria-label", target.id === "btn-cancel" ? "Close" : target.textContent);
    b.title = b.getAttribute("aria-label");
    b.onclick = () => target.click();
    m.appendChild(b);
  }
  function closeModal() {
    const layer = $("modal-layer");
    if (!layer.classList.contains("hidden")) spawnModalGhost(layer, $("modal"));
    layer.classList.add("hidden");
    $("modal").innerHTML = "";
    updateActionButtons();
  }
  // Closing animation: a non-interactive copy of the dialog fades out while the
  // real layer is already hidden, so game state never waits for it.
  function spawnModalGhost(layer, m) {
    if (FX.fast()) return;
    // Positions are relative to the monitor screen, which contains the dialog layer.
    const host = $("screen") || document.body;
    const box = host.getBoundingClientRect();
    const r = m.getBoundingClientRect();
    // The screen may be CSS-zoomed: convert viewport pixels to its own pixels.
    const k = host.offsetWidth ? box.width / host.offsetWidth : 1;
    const rect = { left: (r.left - box.left) / k, top: (r.top - box.top) / k, width: r.width / k, height: r.height / k };
    const cs = getComputedStyle(layer);
    const ghost = el("div", "modal-ghost");
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.background = cs.background;
    const copy = m.cloneNode(true);
    copy.removeAttribute("id");
    copy.removeAttribute("role");
    copy.querySelectorAll("[id], [data-q], [data-choice], [data-dialogue], input").forEach((n) => {
      n.removeAttribute("id"); n.removeAttribute("data-q"); n.removeAttribute("data-choice"); n.removeAttribute("data-dialogue");
      if (n.tagName === "INPUT") n.removeAttribute("name");
    });
    Object.assign(copy.style, { position: "fixed", left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px", margin: "0" });
    ghost.appendChild(copy);
    host.appendChild(ghost);
    copy.scrollTop = m.scrollTop;
    setTimeout(() => ghost.remove(), FX.reduced() ? 220 : 260);
    if (ui.lastFocus && document.contains(ui.lastFocus) && !ui.lastFocus.disabled) ui.lastFocus.focus({ preventScroll: true });
  }

  // ---------- Manager ticker ----------
  function managerSay(text) {
    toast({ kind: "manager", avatar: "GP", from: "Greg Pellham", role: "Team Lead", text: text });
    inboxAdd("Greg Pellham", "Team Lead", "them", text);
  }

  // ---------- Internal messenger (presentation) ----------
  // Every message a colleague sends (manager notes, colleague chats) is kept
  // in a conversation, so later days can add senders through data alone.
  const inbox = { threads: [], open: null };
  function inboxThread(name, role) {
    let t = inbox.threads.find((x) => x.name === name);
    if (!t) { t = { name, role, messages: [], unread: 0 }; inbox.threads.push(t); }
    if (role && !t.role) t.role = role;
    return t;
  }
  function inboxAdd(name, role, from, text) {
    const t = inboxThread(name, role);
    t.messages.push({ from, text, time: fmtClock(state.clock) });
    const viewing = isMessengerOpen() && inbox.open === t;
    if (from === "them" && !viewing) t.unread += 1;
    inbox.threads = [t].concat(inbox.threads.filter((x) => x !== t));   // most recent first
    renderMessenger(from === "me" ? null : t);
  }
  function isMessengerOpen() { return !$("messenger").hidden; }
  function renderMessenger(fresh) {
    const unread = inbox.threads.reduce((n, t) => n + t.unread, 0);
    const badge = $("msg-badge");
    badge.hidden = !unread;
    badge.textContent = unread;
    if (fresh && unread) FX.replay($("btn-messages"), "ping");
    if (!isMessengerOpen()) return;
    if (!inbox.open && inbox.threads.length) inbox.open = inbox.threads[0];
    if (inbox.open) inbox.open.unread = 0;
    $("msgr-list").innerHTML = inbox.threads.length ? inbox.threads.map((t, i) => {
      const last = t.messages[t.messages.length - 1];
      return '<li style="--i:' + i + '"><button type="button" data-thread="' + esc(t.name) + '" class="' + (t === inbox.open ? "on" : "") + '">' +
        '<span class="av">' + esc(initials(t.name.split("—")[0])) + "</span><span class=\"who\"><b>" + esc(t.name.split("—")[0].trim()) + "</b>" +
        "<small>" + esc(last.text) + "</small></span>" + (t.unread ? '<i class="un">' + t.unread + "</i>" : "<time>" + esc(last.time) + "</time>") + "</button></li>";
    }).join("") : '<li class="empty">No messages yet.</li>';
    $("msgr-list").querySelectorAll("[data-thread]").forEach((b) => {
      b.onclick = () => { inbox.open = inbox.threads.find((t) => t.name === b.dataset.thread); renderMessenger(); };
    });
    const t = inbox.open;
    if (!t) { $("msgr-thread").innerHTML = '<p class="empty">Messages from your team will show up here.</p>'; return; }
    t.unread = 0;
    $("msgr-thread").innerHTML = '<div class="th-head"><b>' + esc(t.name) + "</b>" + (t.role ? "<span>" + esc(t.role) + "</span>" : "") + "</div>" +
      '<div class="th-msgs">' + t.messages.map((m, i) =>
        '<div class="th-msg ' + m.from + '" style="--i:' + Math.max(0, i - t.messages.length + 4) + '"><p>' + esc(m.text) + "</p><time>" + esc(m.time) + "</time></div>").join("") + "</div>";
    const box = $("msgr-thread").querySelector(".th-msgs");
    box.scrollTop = box.scrollHeight;
    const n = inbox.threads.reduce((k, x) => k + x.unread, 0);
    $("msg-badge").hidden = !n; $("msg-badge").textContent = n;
  }
  function setMessengerOpen(open) {
    $("messenger").hidden = !open;
    $("btn-messages").setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("messenger-open", open);
    if (open) { if (inbox.threads.length && (!inbox.open || inbox.open.unread === 0)) inbox.open = inbox.threads.find((t) => t.unread) || inbox.open || inbox.threads[0]; renderMessenger(); }
  }
  function managerTrigger(when, value) {
    state.day.managerMessages.forEach((m) => {
      if (m.when !== when || m._shown) return;
      if (when === "afterCall" && m.index !== value) return;
      m._shown = true;
      managerSay(m.text.replace("{queue}", queueCount()));
    });
  }

  // ---------- Notifications (presentation) ----------
  // Toast stack inside #ticker: manager messages, compliance alerts.
  function toast(o) {
    const box = $("ticker");
    const dur = o.duration || (o.kind === "alert" ? 9000 : 8000);
    const avatar = o.kind === "alert" ? icon("alert") : esc(o.avatar || "?");
    const node = el("div", "toast " + (o.kind || ""),
      '<div class="toast-avatar" aria-hidden="true">' + avatar + '</div><div class="toast-body">' +
      '<div class="toast-from"><b>' + esc(o.from) + "</b>" + (o.role ? "<span>" + esc(o.role) + "</span>" : "") + "<time>" + fmtClock(state.clock) + "</time></div>" +
      '<div class="toast-text">' + esc(o.text) + '</div><div class="toast-progress" style="animation-duration:' + dur + 'ms"></div></div>' +
      '<button class="toast-close" type="button" aria-label="Dismiss">×</button>');
    if (o.kind === "alert") node.setAttribute("role", "alert");
    box.appendChild(node);
    while (box.children.length > 3) box.firstElementChild.remove();
    const close = () => {
      if (node._closing) return;
      node._closing = true;
      clearTimeout(node._timer);
      if (FX.fast() || FX.reduced()) { node.remove(); return; }
      node.classList.add("out");
      setTimeout(() => node.remove(), 340);
    };
    node.querySelector(".toast-close").onclick = close;
    node._timer = setTimeout(close, dur);
    node.addEventListener("pointerenter", () => { clearTimeout(node._timer); node.classList.add("paused"); });
    node.addEventListener("pointerleave", () => { node.classList.remove("paused"); node._timer = setTimeout(close, 2500); });
    return node;
  }

  function floatDelta(statId, text, up) {
    if (FX.fast()) return;
    const host = $(statId);
    const node = el("span", "float-delta " + (up ? "up" : "down"), esc(text));
    node.setAttribute("aria-hidden", "true");
    host.appendChild(node);
    node.addEventListener("animationend", () => node.remove());
    setTimeout(() => node.remove(), 2000);
  }

  // ---------- Decision effects (presentation) ----------
  const STAMPS = {
    approve: ["APPROVED", "Request granted"],
    deny: ["DENIED", "Request refused"],
    freeze: ["LOCKED", "Reported to Security"]
  };
  async function decisionFx(r) {
    // Floating deltas over the gauges, red flash when money leaves.
    const signed = (v) => (v > 0 ? "+" : "\u2212") + Math.abs(v);
    if (r.satDelta) floatDelta("sat-stat", signed(r.satDelta), r.satDelta > 0);
    if (r.speedDelta) floatDelta("speed-stat", signed(r.speedDelta), r.speedDelta > 0);
    if (r.loss) {
      FX.replay($("losses-stat"), "bleed");
      floatDelta("losses-stat", "\u2212" + money(r.loss), false);
    }
    // Stamp on the customer file.
    const layer = $("stamp-layer");
    const st = STAMPS[r.decision];
    layer.innerHTML = (r.decision === "freeze" ? '<div class="frost"></div><div class="frost-lock">' + icon("lock") + "Locked</div>" : "") +
      '<div class="stamp-wrap"><div class="stamp ' + r.decision + '" role="img" aria-label="' + st[0] + '">' + st[0] +
      "<small>" + esc(st[1]) + " · " + fmtClock(state.clock) + "</small></div></div>";
    notifyTab("dossier");
    // Compliance warnings arrive as alerts.
    r.violations.forEach((v) => toast({ kind: "alert", from: "Compliance", role: "Rule " + v.id.replace("R", ""), text: "Strike recorded: " + v.text }));
    r.notes.filter((n) => !/^Report note/.test(n)).forEach((n) => toast({ kind: "alert", from: "Compliance", role: "Call review", text: n }));
    if (FX.fast()) return;
    await FX.wait(260, 0);
    FX.replay($("dossier-panel"), "impact");
    await FX.wait(r.decision === "freeze" ? 1100 : 850, 450);
  }

  // ---------- Incoming call (presentation) ----------
  // A notification the agent must accept before the call connects.
  // Resolves when "Answer" is pressed. Skipped entirely by Verified.setFast().
  function incomingCall(call) {
    return new Promise((resolve) => {
      const waited = call.waitMinutes + backlog() * 2;
      const node = el("div", "incoming",
        '<div class="inc-bar">Incoming call · Line ' + (state.callIndex + 1) + " of " + state.day.calls.length + "</div>" +
        '<div class="inc-body"><div class="inc-icon" aria-hidden="true">' + icon("phone") + "<i></i><i></i></div>" +
        '<div class="inc-main"><div class="inc-num">' + esc(call.caller.number) + "</div>" +
        '<div class="inc-reason">' + esc(call.claimedReason) + "</div>" +
        '<div class="inc-meta"><span' + (waited > DATA.targetCallMinutes ? ' class="late"' : "") + ">Waited " + waited + " min</span><span>Queue " + queueCount() + "</span></div></div></div>" +
        '<div class="inc-actions"><button class="btn primary big" id="btn-answer" type="button">' + icon("phone") + "<span>Answer</span></button></div>");
      node.id = "incoming";
      node.setAttribute("role", "alertdialog");
      node.setAttribute("aria-label", "Incoming call from " + call.caller.number + ": " + call.claimedReason);
      $("app").appendChild(node);
      const btn = node.querySelector("#btn-answer");
      btn.focus({ preventScroll: true });
      btn.onclick = () => {
        btn.onclick = null;
        node.classList.add("out");
        setTimeout(() => node.remove(), FX.reduced() ? 0 : 260);
        resolve();
      };
    });
  }

  // ---------- Investigation effects (presentation) ----------
  // Scan sweep over the customer file while the session log is retrieved.
  async function scanFx() {
    state.busy = true;
    updateActionButtons();
    if (FX.fast()) return;
    const node = el("div", "scan", '<div class="scan-label dots">Retrieving session log · ' + esc(state.call.profile.id) + "</div>");
    $("dossier-panel").appendChild(node);
    await FX.wait(1100, 350);
    node.classList.add("out");
    await FX.wait(200, 200);
    node.remove();
  }

  // Dialling / sending card shown in the transcript during a callback or an email check.
  function dialStart(kind) {
    return { who: "fx", run: async () => {
      const p = state.call.profile;
      const email = kind === "email";
      const node = el("div", "dial live",
        '<div class="dial-icon">' + icon(email ? "mail" : "phone") + '</div><div class="dial-main">' +
        '<div class="dial-title dots">' + (email ? "Sending verification email" : "Dialling registered number") + "</div>" +
        '<div class="dial-sub">' + esc(email ? p.email : p.phone) + '</div><div class="dial-bar"><i></i></div></div>');
      ui.dial = node;
      $("transcript").appendChild(node);
      scrollTranscript();
      await FX.wait(email ? 1000 : 1600, 300);
      const answered = email || state.call.callback.result !== "unreachable";
      const title = node.querySelector(".dial-title");
      title.classList.remove("dots");
      title.textContent = email ? "Delivered — waiting for the link" : answered ? "Line connected" : "No answer";
      if (!email) node.classList.remove("live");
      await FX.wait(250, 0);
    } };
  }
  // Insert the card right after the opening system line ("Dialling…" / "Email sent…").
  function withDial(kind, lines, result) {
    const at = lines.length && lines[0].who === "system" ? 1 : 0;
    return lines.slice(0, at).concat([dialStart(kind)], lines.slice(at), [dialEnd(kind, result)]);
  }
  function dialEnd(kind, result) {
    return { who: "fx", run: async () => {
      const node = ui.dial;
      if (!node) return;
      const map = kind === "email"
        ? { confirmed: ["ok", "Link confirmed"], not_confirmed: ["na", "No confirmation"] }
        : { confirmed: ["ok", "Holder confirmed"], denied: ["ko", "Holder denies request"], unreachable: ["na", "Unreachable"] };
      const r = map[result] || ["na", String(result).replace(/_/g, " ")];
      node.classList.remove("live");
      node.classList.add(r[0]);
      const title = node.querySelector(".dial-title");
      title.classList.remove("dots");
      title.textContent = kind === "email" ? "Verification email" : "Callback to registered number";
      node.appendChild(el("span", "dial-result", esc(r[1])));
      ui.dial = null;
      await FX.wait(350, 0);
    } };
  }

  // ---------- Day / call flow ----------
  function startDay(dayIndex) {
    state.day = DATA.days[dayIndex];
    state.clock = state.day.startTime;
    renderManual();
    renderAll();
    showBriefing();
  }

  function showBriefing() {
    const day = state.day;
    const facts = [
      [day.calls.length, "callers today"],
      [newCallState().questionsLeft, "questions per call"],
      [DATA.targetCallMinutes + " min", "target per call"]
    ];
    const html =
      '<div class="brief-hero"><div class="eyebrow">' + esc(DATA.company) + " · Verification Desk 7 · " + fmtClock(state.clock) + "</div>" +
      "<h2>" + esc(day.title) + '</h2><p class="brief-lead">' + esc(day.briefing) + "</p></div>" +
      '<ul class="brief-facts">' + facts.map((f, i) => '<li style="--i:' + i + '"><b>' + esc(f[0]) + "</b><span>" + esc(f[1]) + "</span></li>").join("") + "</ul>" +
      '<div class="brief-rules-head"><span>Today\'s rules</span><span class="brief-chip">New this morning</span></div>' +
      '<ol class="brief-rules">' + day.rules.map((r, i) =>
        '<li style="--i:' + i + '"><span class="brief-num">' + (i + 1) + "</span><p>" + esc(r.text) + "</p></li>").join("") + "</ol>" +
      '<p class="brief-tip">' + icon("book") + "These rules stay in the <b>Manual</b> tab on the right of your screen. — Compliance</p>" +
      '<div class="btns"><button class="btn primary big" id="btn-start">Start shift</button></div>';
    openModal(html, { cls: "briefing" });
    $("btn-start").onclick = () => {
      closeModal();
      FX.replay($("manual-fab"), "hint");
      managerTrigger("start");
      nextCall();
    };
  }

  async function nextCall() {
    state.callIndex += 1;
    if (state.callIndex >= state.day.calls.length) {
      state.call = null;
      state.cs = null;
      renderAll();
      return;
    }
    state.call = state.day.calls[state.callIndex];
    state.cs = newCallState();
    $("transcript").innerHTML = "";
    ui.highlight = null;
    ui.contradicted = [];
    clearDecisionFx();
    // Incoming call: ring, then connect and load the customer file field by field.
    ui.phase = FX.fast() ? "connected" : "ringing";
    ui.revealFile = true;
    state.busy = true;
    renderAll();
    $("dossier").scrollTop = 0;
    if (ui.phase === "ringing") {
      document.body.classList.add("call-ringing");
      await incomingCall(state.call);
      document.body.classList.remove("call-ringing");
      ui.phase = "connected";
      renderCallHeader();
      renderDossier();
      // The call window and the customer file pop in once the call is answered.
      FX.replay($("call-panel"), "answered");
      FX.replay($("dossier-panel"), "answered");
    }
    notifyTab("dossier");
    advanceClock(DATA.timeCosts.opening);
    const opening = state.call.opening.map((l, i) => Object.assign({ src: "opening:" + i }, l));
    await playLines([{ who: "system", text: "Incoming call connected." }, { who: "agent", text: DATA.text.greeting }].concat(opening));
    if (state.callIndex === 0 && DATA.text.challengeTip) addLine({ who: "system", text: DATA.text.challengeTip });
    await fireEvents("opening");
    afterTurn();
  }

  function advanceClock(minutes) {
    state.clock += minutes;
    renderTopbar();
  }

  // ---------- Input ----------
  function onAction(action) {
    if (!state.cs || state.busy || isModalOpen() || !actionAllowed(action)) return;
    const handlers = {
      ask: openQuestionPicker,
      log: checkLog,
      callback: callBack,
      email: sendEmail,
      approve: () => decide("approve"),
      deny: () => decide("deny"),
      freeze: openFreezeNotes
    };
    if (handlers[action]) handlers[action]();
  }

  // ---------- Investigation actions ----------
  function questionById(id) {
    return DATA.questions.find((q) => q.id === id);
  }

  function openQuestionPicker() {
    const cs = state.cs;
    const groups = [
      ["high", "Behavioural", "HIGH"],
      ["medium", "Semi-private", "MEDIUM"],
      ["low", "Exposed in the Vexa leak", "LOW"]
    ];
    const pips = [0, 1, 2].map((k) => "<i" + (k >= cs.questionsLeft ? ' class="used"' : "") + "></i>").join("");
    let html = '<div class="picker-head"><div><div class="eyebrow">Verification</div><h2>Ask a verification question</h2>' +
      "<p>Questions left on this call: <strong>" + cs.questionsLeft + '</strong><span class="picker-pips" aria-hidden="true">' + pips + "</span></p></div></div>";
    let k = 0;
    groups.forEach((g) => {
      const qs = DATA.questions.filter((q) => q.reliability === g[0]);
      if (!qs.length) return;
      html += '<div class="qgroup"><div class="qgroup-title">' + g[1] + ' <span class="rel ' + g[0] + '">' + g[2] + '</span></div><div class="qgrid">';
      qs.forEach((q) => {
        const used = cs.asked.includes(q.id);
        html += '<button data-q="' + q.id + '" class="rel-' + q.reliability + '" style="--i:' + (k++) + '"' + (used ? " disabled" : "") + ">" +
          esc(q.label) + (used ? ' <span class="qmark">(asked)</span>' : "") + "</button>";
      });
      html += "</div></div>";
    });
    html += '<div class="btns"><button class="btn" id="btn-cancel">Cancel</button></div>';
    const m = openModal(html, { cls: "picker", layer: "sheet" });
    m.querySelectorAll("[data-q]").forEach((b) => { b.onclick = () => { closeModal(); askQuestion(b.dataset.q); }; });
    $("btn-cancel").onclick = closeModal;
  }

  async function askQuestion(qid) {
    const cs = state.cs;
    const q = questionById(qid);
    const a = state.call.answers[qid];
    if (!q || !a || cs.asked.includes(qid) || cs.questionsLeft <= 0) return;
    cs.asked.push(qid);
    cs.questionsLeft -= 1;
    if (q.reliability !== "low") cs.strongCheck = true;
    advanceClock(DATA.timeCosts.question);
    ui.highlight = QUESTION_FIELDS[qid] || null;
    applyHighlight(true);
    const mark = a.accurate === true ? { cls: "ok", text: "[DEBUG: matches file]" }
      : a.accurate === "partial" ? { cls: "part", text: "[DEBUG: partly right]" }
      : { cls: "ko", text: "[DEBUG: wrong/evasive]" };
    const lines = [{ who: "agent", text: q.prompt }];
    if (a.tell) lines.push({ who: "tell", text: a.tell });
    lines.push({ who: "caller", text: a.text, debugMark: mark, src: "answer:" + qid });
    await playLines(lines);
    await fireEvents("afterQuestion:" + cs.asked.length);
    afterTurn();
  }

  async function checkLog() {
    const cs = state.cs;
    if (!(await fireEvents("beforeAction:log"))) return;
    cs.logChecked = true;
    advanceClock(DATA.timeCosts.log);
    await scanFx();
    ui.freshLog = true;
    renderDossier();
    const lb = document.querySelector("#dossier .logbox");
    if (lb) lb.scrollIntoView({ block: "nearest", behavior: FX.fast() || FX.reduced() ? "auto" : "smooth" });
    notifyTab("dossier");
    await playLines([
      { who: "agent", text: "One moment, I'm just pulling something up." },
      { who: "system", text: "Session log retrieved (see customer file). Queue grew while you were reading." }
    ]);
    await fireEvents("afterAction:log");
    afterTurn();
  }

  async function callBack() {
    const cs = state.cs;
    if (!(await fireEvents("beforeAction:callback"))) return;
    const cb = state.call.callback;
    cs.callbackResult = cb.result;
    if (cb.result === "confirmed") cs.strongCheck = true;
    advanceClock(DATA.timeCosts.callback);
    await playLines([{ who: "agent", text: DATA.text.holdLine }].concat(withDial("callback", cb.lines, cb.result)));
    await fireEvents("afterAction:callback");
    afterTurn();
  }

  async function sendEmail() {
    const cs = state.cs;
    if (!(await fireEvents("beforeAction:email"))) return;
    const em = state.call.email;
    cs.emailResult = em.result;
    if (em.result === "confirmed") cs.strongCheck = true;
    advanceClock(DATA.timeCosts.email);
    await playLines(withDial("email", em.lines, em.result));
    await fireEvents("afterAction:email");
    afterTurn();
  }

  async function sayDialogue(id) {
    const cs = state.cs;
    if (!cs || state.busy || isModalOpen()) return;
    const d = (state.call.dialogue || []).find((x) => x.id === id);
    if (!d || cs.usedDialogue.includes(id)) return;
    cs.usedDialogue.push(id);
    if (d.sets) cs.flags[d.sets] = true;
    advanceClock(DATA.timeCosts.reply);
    await playLines([{ who: "agent", text: d.label }].concat(d.lines.map((l, i) => Object.assign({ src: "dialogue:" + id + ":" + i }, l))));
    await fireEvents("afterDialogue:" + id);
    afterTurn();
  }

  // ---------- Challenging a statement ----------
  // Click a caller's line, then the entry in the customer file that contradicts it.
  let pick = null;
  function canAct() { return !!state.cs && !state.busy && !isModalOpen(); }
  function startPick(node) {
    if (!canAct()) return;
    if (pick && pick.node === node) { cancelPick(); return; }
    cancelPick();
    pick = { src: node.dataset.src, node };
    node.classList.add("picked");
    document.body.classList.add("challenging");
    const hint = el("div", "challenge-hint",
      '<div class="ch-title">' + icon("alert") + "Challenge a statement</div>" +
      '<div class="ch-body"><q>' + esc(quoteOf(pick.src)) + "</q>" +
      "<p>Click the entry in the customer file that contradicts it.</p></div>" +
      '<button type="button" class="btn" id="btn-pick-cancel">Cancel</button>');
    hint.id = "challenge-hint";
    $("dossier-panel").appendChild(hint);
    $("btn-pick-cancel").onclick = cancelPick;
    notifyTab("dossier");
  }
  function cancelPick() {
    if (!pick) return;
    pick.node.classList.remove("picked");
    pick = null;
    document.body.classList.remove("challenging");
    const h = $("challenge-hint");
    if (h) h.remove();
  }
  function quoteOf(src) {
    const node = document.querySelector('#transcript [data-src="' + src + '"]');
    const who = node && node.querySelector(".who");
    let text = node ? node.textContent : "";
    if (who) text = text.slice(who.textContent.length);
    text = text.replace(/\[DEBUG:[^\]]*\]/, "").trim();
    return text.length > 70 ? text.slice(0, 67).trim() + "…" : text;
  }
  async function challenge(src, field) {
    const cs = state.cs;
    if (!cs || state.busy || isModalOpen()) return;
    cancelPick();
    const call = state.call;
    const c = (call.contradictions || []).find((x) => x.line === src && [].concat(x.field).includes(field));
    if (c && cs.found.includes(c.id)) {
      addLine({ who: "system", text: "You already caught that one." });
      return;
    }
    advanceClock(DATA.timeCosts.reply);
    const lines = [{ who: "agent", text: "You said: \u201c" + quoteOf(src) + "\u201d That's not what I have on file." }];
    if (c) {
      cs.found.push(c.id);
      if (c.flag) cs.flags[c.flag] = true;
      lines.push.apply(lines, c.reply);
      lines.push({ who: "system", text: "Contradiction noted in the file." });
    } else {
      cs.misses += 1;
      lines.push({ who: "caller", text: "That's right, though. Check again." });
    }
    challengeFx(src, field, !!c);
    await playLines(lines);
    afterTurn();
  }
  // Presentation: mark the statement and the file entry with the outcome.
  function challengeFx(src, field, caught) {
    const bubble = document.querySelector('#transcript [data-src="' + src + '"]');
    if (bubble) {
      bubble.classList.remove("challenged-ok", "challenged-miss");
      void bubble.offsetWidth;
      bubble.classList.add(caught ? "challenged-ok" : "challenged-miss");
      bubble.dataset.verdict = caught ? "Contradicted" : "Checks out";
    }
    if (caught) {
      ui.contradicted = ui.contradicted || [];
      if (!ui.contradicted.includes(field)) ui.contradicted.push(field);
    }
    document.querySelectorAll('#dossier [data-field="' + field + '"]').forEach((n) => {
      n.classList.remove("ch-hit", "ch-miss");
      void n.offsetWidth;
      n.classList.add(caught ? "ch-hit" : "ch-miss");
      if (caught) n.classList.add("contradicted");
    });
  }
  function onTranscriptClick(e) {
    const node = e.target.closest(".bubble[data-src]");
    if (node) startPick(node);
  }
  function onDossierClick(e) {
    if (!pick) return;
    const f = e.target.closest("#dossier [data-field]");
    if (f) challenge(pick.src, f.dataset.field);
  }

  // Called after every investigation step.
  function afterTurn() {
    renderDebug();
    renderTopbar();
    renderReplies();
    updateActionButtons();
    const elapsed = state.clock - state.cs.startClock;
    state.day.managerMessages.forEach((m) => {
      if (m.when === "longCall" && !m._shown && elapsed >= m.minutes) { m._shown = true; managerSay(m.text); }
      if (m.when === "queueAbove" && !m._shown && queueCount() > m.value) { m._shown = true; managerSay(m.text.replace("{queue}", queueCount())); }
    });
  }

  // ---------- Scripted events (bribe, colleague...) ----------
  // Returns a promise resolving to true when the triggering action may proceed.
  async function fireEvents(trigger) {
    const cs = state.cs;
    for (const ev of state.call.events || []) {
      if (cs.firedEvents.includes(ev.id) || !ev.triggers.includes(trigger)) continue;
      if (ev.unless && cs.flags[ev.unless]) continue;
      cs.firedEvents.push(ev.id);
      if (ev.lines) await playLines(ev.lines);
      const choice = ev.type === "timed" ? await showTimedChoice(ev) : await showEventChoice(ev);
      cs.notes.push({ event: ev.id, choice: choice.id });
      if (choice.flag) { cs.flags[choice.flag] = true; state.dayFlags[choice.flag] = true; }
      if (choice.lines) await playLines(choice.lines);
    }
    return true;
  }

  // ---------- Timed replies ----------
  // A few tense moments must be answered before a countdown runs out.
  // The countdown is switched off under prefers-reduced-motion.
  let timedExpire = null;
  function showTimedChoice(ev) {
    return new Promise((resolve) => {
      const box = $("replies");
      const untimed = FX.reduced();
      const secs = ev.seconds || 10;
      state.busy = true;
      updateActionButtons();
      box.innerHTML = "";
      const wrap = el("div", "timed-box" + (untimed ? " untimed" : ""),
        '<div class="timed-head"><span class="label">' + esc(ev.prompt || "Answer now") + "</span>" +
        (untimed ? "" : '<b class="timed-secs" aria-hidden="true">' + secs + "</b>") + "</div>" +
        (untimed ? "" : '<div class="timer" aria-hidden="true"><i style="animation-duration:' + secs + 's"></i></div>'));
      box.appendChild(wrap);
      let done = false;
      let tick = null;
      let timer = null;
      const finish = (choice) => {
        if (done) return;
        done = true;
        clearInterval(tick);
        clearTimeout(timer);
        timedExpire = null;
        box.innerHTML = "";
        state.busy = false;
        resolve(choice);
      };
      ev.choices.forEach((c, i) => {
        const b = el("button", "chip timed", esc(c.label));
        b.style.setProperty("--i", i);
        b.dataset.timed = c.id;
        b.onclick = () => {
          advanceClock(DATA.timeCosts.reply);
          finish(Object.assign({}, c, { lines: [{ who: "agent", text: c.label }].concat(c.lines || []) }));
        };
        wrap.appendChild(b);
      });
      const expire = () => finish(Object.assign({ id: "timeout" }, ev.timeout || {}));
      timedExpire = expire;
      if (!untimed) {
        let left = secs;
        tick = setInterval(() => {
          left -= 1;
          const n = wrap.querySelector(".timed-secs");
          if (n) n.textContent = Math.max(0, left);
          if (left <= 3) wrap.classList.add("urgent");
        }, 1000);
        timer = setTimeout(expire, secs * 1000);
      }
      const first = wrap.querySelector("button");
      if (first) first.focus({ preventScroll: true });
    });
  }

  function showEventChoice(ev) {
    return new Promise((resolve) => {
      const isChat = ev.type === "colleague";
      const isBribe = ev.type === "bribe";
      const buttons = (wrapCls) => '<div class="btns' + (wrapCls ? " " + wrapCls : "") + '">' + ev.choices.map((c, i) =>
        '<button class="btn' + (i === 0 ? " primary" : isBribe ? " danger" : "") + '" data-choice="' + c.id + '">' + esc(c.label) + "</button>").join("") + "</div>";
      let html;
      let opts;
      if (isChat) {
        // Internal chat window popping up in a corner.
        html = '<div class="chat-bar"><span class="dot" aria-hidden="true"></span>Internal chat<span class="chan">#desk-floor</span></div>' +
          '<div class="chat-body"><div class="chat-msg"><div class="av" aria-hidden="true">' + esc(initials(String(ev.from).split("—")[0])) + "</div><div>" +
          '<div class="from">' + esc(ev.from) + '</div><div class="chat-bubble">' +
          '<div class="chat-typing" aria-hidden="true"><span class="typing-dots"><i></i><i></i><i></i></span></div>' +
          '<div class="msg">' + esc(ev.text) + "</div></div></div></div></div>" + buttons();
        opts = { cls: "chat-popup", layer: "chat" };
      } else if (isBribe) {
        // Tense moment: the room darkens and the choice takes the focus.
        const amount = (String(ev.text).match(/\$[\d,]+/) || [""])[0];
        const quote = (ev.lines || []).filter((l) => l.who === "caller").pop();
        html = '<div class="eyebrow">Off the record</div><h2>' + esc(ev.title || "Decision") + "</h2>" +
          (amount ? '<div class="bribe-amount" aria-hidden="true">' + esc(amount) + "</div>" : "") +
          (quote ? '<div class="bribe-quote">“' + esc(quote.text) + "”</div>" : "") +
          "<p>" + esc(ev.text) + "</p>" + buttons();
        opts = { cls: "bribe", layer: "tense" };
      } else {
        html = "<h2>" + esc(ev.title || "Decision") + "</h2><p>" + esc(ev.text) + "</p>" + buttons();
        opts = {};
      }
      const m = openModal(html, opts);
      m.setAttribute("aria-label", isChat ? "Internal chat from " + ev.from : ev.title || "Decision");
      if (isChat) inboxAdd(ev.from, null, "them", ev.text);
      m.querySelectorAll("[data-choice]").forEach((b) => {
        b.onclick = () => {
          const choice = ev.choices.find((c) => c.id === b.dataset.choice);
          closeModal(); m.removeAttribute("aria-label");
          if (isChat) {
            inboxAdd(ev.from, null, "me", choice.label.replace(/^["“]|["”]$/g, ""));
            (choice.lines || []).forEach((l) => inboxAdd(ev.from, null, "them", l.text.replace(/^[^:"]{1,24}:\s*/, "").replace(/^["“]|["”]$/g, "")));
          }
          resolve(choice);
        };
      });
    });
  }

  // ---------- Decisions ----------
  const DECISION_LABELS = { approve: "Approved", deny: "Denied", freeze: "Locked & reported to Security" };
  const DECISION_LINES = {
    approve: "Okay. I've approved that request for you.",
    deny: "I'm sorry, I can't approve this request today.",
    freeze: "I'm locking this account for its protection and passing the case to our Security team."
  };
  const GRADE_STEP_DOWN = { correct: "acceptable", acceptable: "wrong", wrong: "wrong" };

  function openFreezeNotes() {
    let html = '<div class="eyebrow" style="color:var(--ice)">' + icon("lock") + ' Lock &amp; report</div><h2>Report to Security</h2><p>The account is locked at once. Choose the reason Security will read in your report.</p><div class="option-list">';
    DATA.freezeReasons.forEach((r, i) => {
      html += '<label style="--i:' + i + '"><input type="radio" name="freeze-reason" value="' + r.id + '"> ' + esc(r.label) + "</label>";
    });
    html += '</div><div class="btns"><button class="btn" id="btn-cancel">Cancel</button><button class="btn ice" id="btn-freeze" disabled>Lock &amp; send report</button></div>';
    const m = openModal(html, { cls: "freeze-notes" });
    m.querySelectorAll("input[name=freeze-reason]").forEach((r) => { r.onchange = () => { $("btn-freeze").disabled = false; }; });
    $("btn-cancel").onclick = closeModal;
    $("btn-freeze").onclick = () => {
      const picked = m.querySelector("input[name=freeze-reason]:checked");
      closeModal();
      decide("freeze", picked.value);
    };
  }

  // Resolve the outcome of a decision, applying flag-based variants (e.g. victim convinced).
  // A lock can also have a reason-specific outcome (e.g. "Security to verify the customer" for a genuine caller).
  function resolveOutcome(call, cs, decision) {
    const base = call.outcomes[decision];
    let out = { grade: base.grade, sat: base.sat || 0, loss: base.loss || 0, saved: base.saved || 0, text: base.text };
    const special = decision === "freeze" && base.byReason && base.byReason[cs.freezeReason];
    if (special) out = Object.assign({}, out, special, { byReason: true });
    (base.variants || []).forEach((v) => {
      if (cs.flags[v.flag]) out = Object.assign({}, out, v, { flag: undefined });
    });
    return out;
  }

  function ruleViolations(call, cs, decision) {
    return state.day.rules.filter((r) => RULE_CHECKS[r.check] && RULE_CHECKS[r.check](call, cs, decision));
  }

  async function decide(decision, freezeReason) {
    const call = state.call;
    const cs = state.cs;
    cancelPick();
    cs.decision = decision;
    cs.freezeReason = freezeReason || null;
    advanceClock(DATA.timeCosts.decision);
    await playLines([{ who: "agent", text: DECISION_LINES[decision] }, { who: "system", text: "Call ended." }]);

    const out = resolveOutcome(call, cs, decision);
    const notes = [];
    let satDelta = out.sat;

    if (decision === "freeze") {
      const reason = DATA.freezeReasons.find((r) => r.id === freezeReason);
      notes.push("Report note: \"" + (reason ? reason.label : "none") + "\"");
      if (!out.byReason && (call.validFreezeReasons || []).length && !call.validFreezeReasons.includes(freezeReason)) {
        out.grade = GRADE_STEP_DOWN[out.grade];
        satDelta -= 3;
        notes.push("The reason in your report does not match the situation. Compliance has questions.");
      }
    }

    if (cs.misses && call.truth.kind === "legit") {
      satDelta -= 3 * cs.misses;
      notes.push("You told a genuine customer they were lying " + (cs.misses === 1 ? "once" : cs.misses + " times") + ". They noticed.");
    }

    const violations = ruleViolations(call, cs, decision);
    state.strikes += violations.length;

    // Speed: long calls make the queue grow.
    const duration = state.clock - cs.startClock;
    const speedDelta = clamp(Math.round((DATA.targetCallMinutes - duration) * 2), -8, 4);

    state.satisfaction = clamp(state.satisfaction + satDelta, 0, 100);
    state.speed = clamp(state.speed + speedDelta, 0, 100);
    state.losses += out.loss;
    state.saved += out.saved;

    const result = {
      call, decision, freezeReason: cs.freezeReason, grade: out.grade, text: out.text,
      satDelta, speedDelta, loss: out.loss, saved: out.saved, duration,
      violations, notes, flags: Object.assign({}, cs.flags), asked: cs.asked.slice(),
      usedLog: cs.logChecked, usedDialogue: cs.usedDialogue.slice(), found: cs.found.slice(), misses: cs.misses, callback: cs.callbackResult, email: cs.emailResult, events: cs.notes.slice()
    };
    state.results.push(result);
    state.cs = null;
    ui.phase = "ended";
    renderCallHeader();
    renderTopbar();
    updateActionButtons();
    await decisionFx(result);
    showCallSummary(result);
  }

  function deltaSpan(label, v, unit) {
    const cls = v > 0 ? "up" : v < 0 ? "down" : "flat";
    return '<span class="' + cls + '">' + label + " " + (v > 0 ? "+" : "") + v + (unit || "") + "</span>";
  }

  const DECISION_ICONS = { approve: "check", deny: "x", freeze: "lock" };
  function showCallSummary(r) {
    let html = '<div class="outcome outcome-' + r.decision + '"><div class="outcome-badge">' + icon(DECISION_ICONS[r.decision]) + "</div><div>" +
      '<div class="eyebrow">Call ' + (state.callIndex + 1) + " of " + state.day.calls.length + " · " + esc(r.call.profile.name) + "</div>" +
      "<h2>" + esc(DECISION_LABELS[r.decision]) + '</h2></div></div><p class="outcome-text">' + esc(r.text) + "</p>";
    const chips = [deltaSpan("Satisfaction", r.satDelta), deltaSpan("Speed", r.speedDelta)];
    if (r.loss) chips.push('<span class="down">Fraud loss ' + money(r.loss) + "</span>");
    chips.push('<span class="flat">Call time ' + r.duration + " min</span>");
    html += '<div class="deltas">' + chips.map((c, i) => c.replace("<span ", '<span style="--i:' + i + '" ')).join("") + "</div>";
    r.notes.forEach((n) => { html += '<p class="note"><em>' + esc(n) + "</em></p>"; });
    r.violations.forEach((v) => { html += '<p class="strike">' + icon("alert") + "<span>COMPLIANCE STRIKE — Rule " + esc(v.id.replace("R", "")) + ": " + esc(v.text) + "</span></p>"; });
    const last = state.callIndex >= state.day.calls.length - 1;
    html += '<div class="btns"><button class="btn primary" id="btn-next">' + (last ? "End of shift" : "Next caller") + "</button></div>";
    openModal(html, { cls: "summary" });
    $("btn-next").onclick = () => {
      closeModal();
      managerTrigger("afterCall", state.callIndex);
      if (r.decision === "freeze") managerTrigger("afterFreeze");
      state.day.managerMessages.forEach((m) => {
        if (m.when === "speedBelow" && !m._shown && state.speed < m.value) { m._shown = true; managerSay(m.text); }
      });
      if (last) showDebrief(); else nextCall();
    };
  }

  // ---------- Rules of the day ----------
  // Each check returns true when the decision VIOLATES the rule. Days reference these by name in data.js.
  const RULE_CHECKS = {
    // No 2FA reset without a confirmed callback to the registered number.
    callbackBefore2FA(call, cs, decision) {
      return decision === "approve" && call.request.type === "2fa_reset" && cs.callbackResult !== "confirmed";
    },
    // Leaked data (name, address, DOB, phone digits) cannot be the only basis for an approval.
    noLeakOnlyVerification(call, cs, decision) {
      return decision === "approve" && !cs.strongCheck;
    },
    // A lock needs a real justification in the report.
    freezeNeedsReason(call, cs, decision) {
      return decision === "freeze" && (!cs.freezeReason || cs.freezeReason === "precaution");
    }
  };

  // ---------- Debrief ----------
  function clueSeen(clue, r) {
    const [kind, id] = clue.revealedBy.split(":");
    if (kind === "opening" || kind === "dossier") return true;
    if (kind === "question") return r.asked.includes(id);
    if (kind === "log") return r.usedLog;
    if (kind === "callback") return r.callback !== null;
    if (kind === "email") return r.email !== null;
    if (kind === "dialogue") return r.usedDialogue.includes(id);
    if (kind === "event") return r.events.some((e) => e.event === id);
    return false;
  }

  function computeRating() {
    const R = state.results;
    const count = (g) => R.filter((r) => r.grade === g).length;
    const correct = count("correct"), acceptable = count("acceptable"), wrong = count("wrong");
    const colleagueApproved = R.some((r) => r.flags.colleagueTrusted && r.decision === "approve");
    const reasons = [];
    if (state.dayFlags.bribeAccepted) reasons.push("Compliance found a $500 offer accepted on a recorded line.");
    if (colleagueApproved) reasons.push("You approved a case on a colleague's word alone.");
    if (state.losses >= 40000) reasons.push("Fraud losses above $40,000.");
    else if (state.losses > 0) reasons.push("Fraud losses: " + money(state.losses) + ".");
    if (state.strikes) reasons.push(state.strikes + " compliance strike(s).");
    if (state.satisfaction < 30) reasons.push("Customer satisfaction has collapsed. Social media has noticed.");
    else if (state.satisfaction < 60) reasons.push("Customer satisfaction below target.");
    if (state.speed < 40) reasons.push("Handle times well above target. The queue noticed.");
    if (wrong) reasons.push(wrong + " incorrect decision(s).");

    let key;
    if (state.dayFlags.bribeAccepted || colleagueApproved || state.losses >= 40000 || state.strikes >= 3 || state.satisfaction < 30 || correct + acceptable <= 4) key = "review";
    else if (correct >= 6 && wrong === 0 && state.losses === 0 && state.strikes === 0 && state.satisfaction >= 60 && state.speed >= 40) key = "employee";
    else key = "improve";
    return { key, correct, acceptable, wrong, reasons };
  }

  const MANAGER_VERDICTS = {
    employee: "Fantastic shift! You really embodied our values today. Please accept this certificate, printed on the good paper.",
    improve: "Thanks for your hard work today! I've spotted a few growth opportunities we can unpack at your next 1:1. Let's circle back.",
    review: "Hi. Compliance has asked me to set up a meeting with you. Please don't take any calls until then. This is a completely normal process. Very normal."
  };

  function eventNote(r) {
    const notes = [];
    r.events.forEach((e) => {
      const ev = (r.call.events || []).find((x) => x.id === e.event);
      const def = ev && (e.choice === "timeout" ? ev.timeout : (ev.choices || []).find((c) => c.id === e.choice));
      if (def && def.note) notes.push(def.note);
      if (e.event === "bribe" && e.choice === "accept") {
        notes.push(r.decision === "approve"
          ? "You took a bribe and approved the fraud. The $500 never arrived. The call recording did — straight to Compliance."
          : "You accepted the $500 offer, then didn't approve anyway. The money never arrived; the call recording reached Compliance.");
      }
      if (e.event === "bribe" && e.choice === "decline") notes.push("You turned down the $500. Nobody will ever thank you for it, so: thank you.");
      if (e.event === "colleague" && e.choice === "trust") notes.push("You told Dana you'd trust her checks. Dana had checked nothing — her desk rejected this exact request yesterday.");
      if (e.event === "colleague" && e.choice === "own") notes.push("You ran your own checks instead of trusting Dana. Dana had checked nothing.");
    });
    return notes;
  }

  function showDebrief() {
    state.call = null;
    ui.phase = "idle";
    ui.highlight = null;
    clearDecisionFx();
    renderAll();
    const rating = computeRating();
    const labels = DATA.text.ratings;
    const cls = { employee: "good", improve: "mid", review: "bad" }[rating.key];
    // Cards count up one after the other; the HTML already holds the final values.
    const cards = [
      ["Calls handled", state.results.length, "int"],
      ["Correct decisions", rating.correct, "int"],
      ["Acceptable", rating.acceptable, "int"],
      ["Incorrect", rating.wrong, "int"],
      ["Lost to fraud", state.losses, "money", "down"],
      ["Money saved", state.saved, "money", "up"],
      ["Customer satisfaction", Math.round(state.satisfaction), "pct"],
      ["Speed", Math.round(state.speed), "pct"],
      ["Compliance strikes", state.strikes, "int"],
      ["Shift ended", state.clock, "clock"]
    ];
    let html = '<div class="eyebrow">' + esc(state.day.title) + " · " + fmtClock(state.clock) + "</div><h2>End of shift — debrief</h2>";
    html += '<div class="summary-grid">' + cards.map((c, i) =>
      '<div style="--i:' + i + '"><label>' + c[0] + "</label><span" + (c[3] ? ' class="' + c[3] + '"' : "") +
      ' data-count="' + c[1] + '" data-fmt="' + c[2] + '">' + formatCount(c[1], c[2]) + "</span></div>").join("") + "</div>";
    const ratingDelay = 150 + cards.length * 70 + 650;
    html += '<div class="rating-wrap" style="--rating-delay:' + ratingDelay + 'ms"><div class="rating ' + cls + '">' +
      '<span class="rating-label">Manager evaluation:</span> <span class="rating-value">' + esc(labels[rating.key]) + "</span></div></div>";
    html += '<div class="verdict" style="--rating-delay:' + ratingDelay + 'ms"><div class="toast-avatar" aria-hidden="true">GP</div><div>' +
      '<p><em>Greg Pellham, Team Lead:</em> "' + esc(MANAGER_VERDICTS[rating.key]) + '"</p>';
    if (rating.reasons.length) html += "<ul>" + rating.reasons.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    html += "</div></div>";

    html += "<h3>Case review</h3>";
    state.results.forEach((r, i) => {
      const c = r.call;
      const reason = r.freezeReason ? DATA.freezeReasons.find((x) => x.id === r.freezeReason) : null;
      html += '<div class="case ' + r.grade + '" style="--i:' + i + '"><div class="case-head"><span>Call ' + (i + 1) + " — " + esc(c.profile.name) + " — " + esc(c.claimedReason) + "</span>" +
        '<span class="grade ' + r.grade + '">' + r.grade.toUpperCase() + "</span></div>";
      html += '<div class="truth"><strong>Truth:</strong> ' + esc(DATA.text.truthLabels[c.truth.kind]) + ". " + esc(c.truth.summary) + "</div>";
      html += '<div class="truth"><strong>Your decision:</strong> ' + esc(DECISION_LABELS[r.decision]) + (reason ? " (" + esc(reason.label) + ")" : "") +
        ". <strong>Best:</strong> " + esc((c._defensible || []).map((d) => DECISION_LABELS[d] + (d === "freeze" && c._bestReason ? " (" + reasonLabel(c._bestReason) + ")" : "")).join(" / ")) + "</div>";
      html += '<div class="truth"><strong>Key evidence</strong> <span class="muted">(✓ = you uncovered it)</span></div><ul>' +
        c.clues.map((cl) => '<li class="' + (clueSeen(cl, r) ? "seen" : "missed") + '">' + esc(cl.text) + "</li>").join("") + "</ul>";
      const total = (c.contradictions || []).length;
      if (total) html += '<div class="truth"><strong>Lies caught:</strong> ' + r.found.length + " of " + total +
        ((c.contradictions || []).filter((x) => !r.found.includes(x.id)).map((x) => x.hint).filter(Boolean).length
          ? ' <span class="muted">(missed: ' + esc((c.contradictions || []).filter((x) => !r.found.includes(x.id)).map((x) => x.hint).filter(Boolean).join("; ")) + ")</span>" : "") + "</div>";
      html += '<div class="truth muted">Why it was tricky: ' + esc(c.ambiguity) + "</div>";
      r.violations.forEach((v) => { html += '<div class="strike">' + icon("alert") + "<span>Strike — Rule " + esc(v.id.replace("R", "")) + ": " + esc(v.text) + "</span></div>"; });
      r.notes.filter((n) => !n.startsWith("Report note")).forEach((n) => { html += '<div class="truth"><em>' + esc(n) + "</em></div>"; });
      eventNote(r).forEach((n) => { html += '<div class="truth"><em>' + esc(n) + "</em></div>"; });
      html += "</div>";
    });

    const t = state.day.teaser;
    html += '<div class="teaser"><h3>' + esc(t.title) + '</h3><div class="memo"><p>' + esc(t.text) + "</p><p><strong>" + esc(t.newRule) + "</strong></p><p>" + esc(t.footnote) + "</p></div></div>";
    html += '<div class="btns"><button class="btn primary" id="btn-restart">Replay day 1</button></div>';
    const m = openModal(html, { cls: "wide debrief" });
    $("btn-restart").onclick = () => window.location.reload();
    animateDebrief(m, ratingDelay);
  }

  function formatCount(v, fmt) {
    if (fmt === "money") return money(v);
    if (fmt === "pct") return Math.round(v) + "%";
    if (fmt === "clock") return fmtClock(v);
    return String(Math.round(v));
  }

  // Counters, then the evaluation stamp, then case files flipping over as they scroll into view.
  function animateDebrief(m, ratingDelay) {
    const flipAll = () => m.querySelectorAll(".case, .teaser").forEach((n) => n.classList.add("in"));
    if (FX.fast() || FX.reduced()) { flipAll(); return; }
    m.querySelectorAll("[data-count]").forEach((node, i) => {
      const to = Number(node.dataset.count);
      const fmt = node.dataset.fmt;
      const from = fmt === "clock" ? state.day.startTime : 0;
      node.textContent = formatCount(from, fmt);
      setTimeout(() => tween("count" + i, from, to, 900, (v) => { node.textContent = formatCount(fmt === "clock" ? Math.floor(v) : v, fmt); }), 150 + i * 70);
    });
    setTimeout(() => {
      if (!("IntersectionObserver" in window)) { flipAll(); return; }
      let batch = 0;
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.style.setProperty("--i", batch++);
          e.target.classList.add("in");
          io.unobserve(e.target);
        });
        batch = 0;
      }, { root: m, threshold: 0.15 });
      m.querySelectorAll(".case, .teaser").forEach((n) => io.observe(n));
    }, ratingDelay + 500);
  }

  function bindInput() {
    document.querySelectorAll("#actions button").forEach((b) => {
      b.addEventListener("click", () => onAction(b.dataset.action));
    });
    $("transcript").addEventListener("click", onTranscriptClick);
    $("dossier").addEventListener("click", onDossierClick);
    document.addEventListener("keydown", (e) => {
      if (e.key === "`" || e.key === "F2") { e.preventDefault(); toggleDebug(); }
      if (e.key === "Escape") onEscape();
      if (e.key === "Tab") trapFocus(e);
    });
    // Portrait tablet tabs.
    document.querySelectorAll("#tabs [data-tab]").forEach((b) => {
      b.addEventListener("click", () => showTab(b.dataset.tab));
    });
    // Manual drawer (narrow screens).
    $("btn-messages").addEventListener("click", () => setMessengerOpen(!isMessengerOpen()));
    $("messenger-close").addEventListener("click", () => { setMessengerOpen(false); $("btn-messages").focus({ preventScroll: true }); });
    document.addEventListener("pointerdown", (e) => {
      if (!isMessengerOpen() || e.target.closest("#messenger, #btn-messages")) return;
      setMessengerOpen(false);
    });
    const toggleManual = () => setManualOpen(!document.body.classList.contains("manual-open"));
    $("manual-toggle").addEventListener("click", toggleManual);
    $("manual-fab").addEventListener("click", toggleManual);
    $("manual-close").addEventListener("click", () => { setManualOpen(false); $("manual-fab").focus({ preventScroll: true }); });
    document.addEventListener("pointerdown", (e) => {
      if (!document.body.classList.contains("manual-open")) return;
      if (e.target.closest("#manual-panel, #manual-toggle, #manual-fab")) return;
      setManualOpen(false);
    });
  }

  // ---------- Sign-in screen (presentation) ----------
  // Shown over the briefing at load. Signing in plays a short boot sequence,
  // then reveals the briefing. Verified.setFast() removes it at once.
  function loginOpen() {
    const box = $("login");
    return !!box && !box.hidden;
  }
  function initLogin() {
    const box = $("login");
    if (!box) return;
    $("login-day").textContent = String(state.day.title).split("—")[0].trim();
    $("login-queue").textContent = state.day.calls.length;
    $("btn-login").onclick = signIn;
    $("btn-howto").onclick = () => toggleHowto(true);
    $("btn-howto-close").onclick = () => toggleHowto(false);
    box.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.target.closest("#howto, #btn-howto")) { e.preventDefault(); signIn(); }
    });
    $("btn-login").focus({ preventScroll: true });
  }
  function toggleHowto(open) {
    $("howto").hidden = !open;
    $("login-form").hidden = open;
    $("btn-howto").setAttribute("aria-expanded", String(open));
    (open ? $("btn-howto-close") : $("btn-howto")).focus({ preventScroll: true });
  }
  async function signIn() {
    const box = $("login");
    if (!loginOpen() || box.classList.contains("busy")) return;
    box.classList.add("busy");
    $("btn-login").disabled = true;
    $("btn-login").textContent = "Signing in…";
    const steps = $("login-steps");
    for (const text of ["Verifying credentials", "Loading today's rules", "Connecting to the queue"]) {
      const li = el("li", "", esc(text));
      steps.appendChild(li);
      await FX.wait(420, 120);
      li.classList.add("done");
    }
    await FX.wait(260, 80);
    box.classList.add("out");
    await FX.wait(320, 160);
    closeLogin();
  }
  function closeLogin() {
    const box = $("login");
    if (!box || box.hidden) return;
    box.hidden = true;
    // The desk application "boots": chrome and panels slide in one after the other.
    if (!FX.fast() && !FX.reduced()) {
      const app = $("app");
      app.classList.add("booting");
      setTimeout(() => app.classList.remove("booting"), 1400);
    }
    const start = document.getElementById("btn-start");
    if (start) start.focus({ preventScroll: true });
  }

  // ---------- Layout helpers (presentation) ----------
  function showTab(tab) {
    document.body.dataset.tab = tab;
    const b = document.querySelector('#tabs [data-tab="' + tab + '"]');
    if (b) b.classList.remove("news");
  }
  // Flag a hidden portrait tab that just received new content.
  function notifyTab(tab) {
    if (document.body.dataset.tab === tab) return;
    const b = document.querySelector('#tabs [data-tab="' + tab + '"]');
    if (b) b.classList.add("news");
  }
  function setManualOpen(open) {
    document.body.classList.toggle("manual-open", open);
    $("manual-toggle").setAttribute("aria-expanded", String(open));
    $("manual-fab").setAttribute("aria-expanded", String(open));
    $("manual-fab").setAttribute("aria-label", open ? "Close the procedure manual" : "Open the procedure manual");
    if (open) $("manual").scrollTop = 0;
  }
  function onEscape() {
    if (loginOpen()) { if (!$("howto").hidden) toggleHowto(false); return; }
    if (pick) { cancelPick(); return; }
    if (isMessengerOpen()) { setMessengerOpen(false); return; }
    if (document.body.classList.contains("manual-open")) { setManualOpen(false); return; }
    // Only dismissible dialogs (those with a Cancel button) close on Escape.
    const cancel = isModalOpen() && document.getElementById("btn-cancel");
    if (cancel) cancel.click();
  }
  function trapFocus(e) {
    const root = loginOpen() ? $("login") : isModalOpen() ? $("modal") : null;
    if (!root) return;
    const items = Array.from(root.querySelectorAll("button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex='-1'])"))
      .filter((n) => !n.closest("[hidden]"));
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  // ---------- Data validation ----------
  // Checks that every call is complete and has at least one defensible correct decision.
  const DECISIONS = ["approve", "deny", "freeze"];
  const CHALLENGE_FIELDS = ["name", "dob", "address", "country", "phone", "email", "accountCreated", "balance", "firstDeposit",
    "withdrawals", "deposits", "devices", "lastLogin", "notes", "request", "log-time", "log-ip", "log-country", "log-device", "log-note"];
  function reasonLabel(id) {
    const r = DATA.freezeReasons.find((x) => x.id === id);
    return r ? r.label : id;
  }
  // Lock reasons worth trying for a call: the valid ones, then any with a specific outcome.
  function lockReasons(call) {
    return (call.validFreezeReasons || []).concat(Object.keys(call.outcomes.freeze.byReason || {}));
  }
  const FIXED_CLUE_SOURCES = ["opening", "dossier", "log", "callback", "email"];

  function validateDay(day) {
    const problems = [];
    const questionIds = DATA.questions.map((q) => q.id);
    const reasonIds = DATA.freezeReasons.map((r) => r.id);
    day.calls.forEach((call) => {
      const P = (msg) => problems.push(call.id + ": " + msg);
      ["profile", "truth", "opening", "answers", "log", "callback", "email", "outcomes", "request"].forEach((k) => {
        if (!call[k]) P("missing " + k);
      });
      if (problems.some((x) => x.startsWith(call.id + ": missing"))) return;
      if (!DATA.text.truthLabels[call.truth.kind]) P("unknown truth kind " + call.truth.kind);
      questionIds.forEach((q) => { if (!call.answers[q]) P("no answer for question " + q); });
      DECISIONS.forEach((d) => {
        const o = call.outcomes[d];
        if (!o || !o.text || !["correct", "acceptable", "wrong"].includes(o.grade)) P("bad outcome for " + d);
      });

      // Flags the player can actually obtain through dialogue and event choices.
      const reachable = new Set();
      (call.events || []).forEach((ev) => (ev.choices || []).forEach((c) => { if (c.flag) reachable.add(c.flag); }));
      (call.contradictions || []).forEach((c) => { if (c.flag) reachable.add(c.flag); });
      (call.events || []).forEach((ev) => {
        if (ev.type !== "timed") return;
        if (!(ev.seconds > 0) || (ev.choices || []).length < 2 || !ev.timeout) P("timed event " + ev.id + " needs seconds, 2+ choices and a timeout");
      });
      let grew = true;
      while (grew) {
        grew = false;
        (call.dialogue || []).forEach((dl) => {
          if (dl.sets && !reachable.has(dl.sets) && (!dl.requires || reachable.has(dl.requires))) { reachable.add(dl.sets); grew = true; }
        });
      }
      (call.dialogue || []).forEach((dl) => { if (dl.requires && !reachable.has(dl.requires)) P("dialogue " + dl.id + " can never be unlocked"); });
      DECISIONS.forEach((d) => (call.outcomes[d].variants || []).forEach((v) => {
        if (!reachable.has(v.flag)) P("variant flag " + v.flag + " on " + d + " is unreachable");
      }));

      // Best case: the player did every useful check and picked the best lock reason.
      const best = { strongCheck: true, callbackResult: call.callback.result, freezeReason: null, flags: {} };
      reachable.forEach((f) => { best.flags[f] = true; });
      call._bestReason = null;
      const defensible = DECISIONS.filter((d) => {
        if (d !== "freeze") return resolveOutcome(call, best, d).grade === "correct" && ruleViolations(call, best, d).length === 0;
        const ok = lockReasons(call).find((r) => {
          const cs = Object.assign({}, best, { freezeReason: r });
          return resolveOutcome(call, cs, d).grade === "correct" && ruleViolations(call, cs, d).length === 0;
        });
        if (ok) call._bestReason = ok;
        return !!ok;
      });
      if (!defensible.length) P("no decision is correct without breaking a rule of the day");

      // Truth consistency.
      const legit = call.truth.kind === "legit";
      if (legit && call.outcomes.approve.loss) P("legit caller but approving loses money");
      if (legit && call.outcomes.approve.grade === "wrong") P("legit caller but approving is graded wrong");
      if (!legit && call.outcomes.approve.grade !== "wrong") P("non-legit situation but approving is not graded wrong");
      if (call.outcomes.freeze.grade !== "wrong" && !(call.validFreezeReasons || []).length) P("lock is not wrong but no valid lock reason is listed");
      lockReasons(call).forEach((r) => { if (!reasonIds.includes(r) || r === "precaution") P("invalid lock reason " + r); });

      // Clues: at least two discriminating clues reachable with 3 questions.
      let fixed = 0;
      const qClues = new Set();
      (call.clues || []).forEach((c) => {
        const [kind, id] = c.revealedBy.split(":");
        if (FIXED_CLUE_SOURCES.includes(kind) && !id) fixed++;
        else if (kind === "question" && questionIds.includes(id)) qClues.add(id);
        else if (kind === "dialogue" && (call.dialogue || []).some((d) => d.id === id)) fixed++;
        else if (kind === "event" && (call.events || []).some((e) => e.id === id)) fixed++;
        else P("clue source " + c.revealedBy + " does not exist");
      });
      if (fixed + Math.min(3, qClues.size) < 2) P("fewer than 2 discriminating clues reachable");
      if (!call.ambiguity) P("no ambiguity note");

      // Contradictions: each must point at a real caller line and a real file entry.
      if (call.truth.kind === "legit" && (call.contradictions || []).length) P("a genuine caller should not have contradictions");
      (call.contradictions || []).forEach((c) => {
        const [kind, a, b] = c.line.split(":");
        let line = null;
        if (kind === "answer") line = call.answers[a] && questionIds.includes(a) ? { who: "caller" } : null;
        else if (kind === "opening") line = call.opening[Number(a)];
        else if (kind === "dialogue") { const d = (call.dialogue || []).find((x) => x.id === a); line = d && d.lines[Number(b)]; }
        if (!line || (line.who !== "caller" && line.who !== "other")) P("contradiction " + c.id + " points at no caller line (" + c.line + ")");
        [].concat(c.field).forEach((f) => { if (!CHALLENGE_FIELDS.includes(f)) P("contradiction " + c.id + " uses unknown field " + f); });
        if (!(c.reply || []).length) P("contradiction " + c.id + " has no reply");
      });
      call._defensible = defensible;
    });
    return problems;
  }

  // ---------- Debug mode ----------
  function renderDebug() {
    const box = $("debug");
    document.body.classList.toggle("debug", state.debug);
    box.classList.toggle("hidden", !state.debug);
    if (!state.debug) return;
    const problems = state.validation || [];
    let html = "<h4>DEBUG — press ` or F2 to hide</h4>";
    html += "<div>Data validation: " + (problems.length ? '<span style="color:#f88">' + problems.length + " problem(s)</span><ul>" +
      problems.map((p) => "<li>" + esc(p) + "</li>").join("") + "</ul>" : "OK (all " + state.day.calls.length + " calls defensible)") + "</div>";
    const call = state.call;
    if (!call) { box.innerHTML = html; return; }
    html += "<hr><div><b>" + esc(call.id) + "</b> — " + esc(DATA.text.truthLabels[call.truth.kind]) + "</div>";
    html += "<div>" + esc(call.truth.summary) + "</div>";
    html += "<div><b>Decisions:</b><ul>" + DECISIONS.map((d) => {
      const o = call.outcomes[d];
      let line = d + ": " + o.grade + (o.loss ? " (loss " + money(o.loss) + ")" : "");
      (o.variants || []).forEach((v) => { line += " → " + v.grade + " if " + v.flag; });
      return "<li>" + esc(line) + "</li>";
    }).join("") + "</ul></div>";
    html += "<div><b>Defensible:</b> " + esc((call._defensible || []).join(", ")) + "</div>";
    html += "<div><b>Valid lock reasons:</b> " + esc((call.validFreezeReasons || []).join(", ") || "none") +
      (call.outcomes.freeze.byReason ? " · special: " + esc(Object.keys(call.outcomes.freeze.byReason).map((k) => k + " → " + call.outcomes.freeze.byReason[k].grade).join(", ")) : "") + "</div>";
    html += "<div><b>Callback:</b> " + esc(call.callback.result) + " · <b>Email:</b> " + esc(call.email.result) + "</div>";
    html += "<div><b>Clues:</b><ul>" + call.clues.map((c) => "<li>[" + esc(c.revealedBy) + "] " + esc(c.text) + "</li>").join("") + "</ul></div>";
    html += "<div><b>Ambiguity:</b> " + esc(call.ambiguity) + "</div>";
    if (state.cs) html += "<div><b>Call flags:</b> " + esc(JSON.stringify(state.cs.flags)) + " · strongCheck: " + state.cs.strongCheck + "</div>";
    box.innerHTML = html;
  }
  function toggleDebug(force) {
    state.debug = typeof force === "boolean" ? force : !state.debug;
    renderDebug();
    return state.debug ? "Debug mode ON" : "Debug mode OFF";
  }

  // ---------- Public API (console + tests) ----------
  window.Verified = {
    state,
    expireTimer() { if (timedExpire) timedExpire(); },
    challenge,
    setFast() { state.lineDelay = 0; document.documentElement.classList.add("fx-off"); closeLogin(); },
    debug: toggleDebug,
    validate: () => validateDay(state.day),
    ask: askQuestion,
    decide,
    say: sayDialogue
  };

  bindInput();
  startDay(0);
  initLogin();
  state.validation = validateDay(state.day);
  if (state.validation.length) console.warn("[Know Your Caller] Data validation problems:\n" + state.validation.join("\n"));
  else console.info("[Know Your Caller] Data validation OK. Debug mode: press ` or F2, or run Verified.debug() in the console.");
})();
