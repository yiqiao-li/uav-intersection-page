/* Animations for the project page. Data: window.DEMO (assets/demo_data.js) and window.SIGNAL (assets/signal_data.js),
   anchor-frame pixels at half resolution. */
(function () {
  "use strict";
  const D = window.DEMO;
  const BG = new Image();
  BG.src = window.BG_SRC || "assets/background.jpg";

  const APPROACH_COLOR = { NB: "#ff6b6b", SB: "#c77dff", EB: "#2ec4b6", WB: "#ffd166" };
  const UNKNOWN = "#cfd8e3";
  const IN_COL = "34,184,230", OUT_COL = "245,165,36";
  const REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TURN = { L: "Left", T: "Through", R: "Right" };

  // ---------- helpers ----------
  function lerpAngle(a, b, f) {
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return a + d * f;
  }
  function at(track, t, hz) {
    const p = track.p, n = p.length / 3, k = t * hz - track.k0;
    if (k < 0 || k > n - 1) return null;
    const i = Math.min(Math.floor(k), n - 2), f = n > 1 ? k - i : 0, j = 3 * i;
    if (n === 1) return { x: p[0], y: p[1], a: p[2] };
    return { x: p[j] + (p[j + 3] - p[j]) * f, y: p[j + 1] + (p[j + 4] - p[j + 1]) * f, a: lerpAngle(p[j + 2], p[j + 5], f) };
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function fmtClock(s) {
    const m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ":" + String(r).padStart(2, "0");
  }

  // ---------- Stage: canvas, view transform, playback ----------
  function Stage(root, opts) {
    this.root = root;
    this.canvas = root.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.view = opts.view;
    this.dur = opts.dur;
    this.draw = opts.draw;
    this.onSeek = opts.onSeek || function () {};
    this.clockFmt = opts.clock || function (t) { return t.toFixed(1) + " s"; };
    this.t = 0;
    this.playing = !REDUCED;
    this.visible = false;
    this.endHold = opts.endHold || 2.5;
    this.held = 0;
    this.btn = root.querySelector(".play");
    this.scrub = root.querySelector(".scrub");
    this.clockEl = root.querySelector(".clock");
    this.speedEl = root.querySelector(".speed");
    const self = this;
    this.btn.addEventListener("click", function () { self.playing = !self.playing; self.syncBtn(); });
    this.scrub.addEventListener("input", function () {
      self.t = (self.scrub.value / 1000) * self.dur;
      self.held = 0;
      self.onSeek(self.t);
      self.render();
    });
    this.resize();
    window.addEventListener("resize", function () { self.resize(); self.render(); });
    new IntersectionObserver(function (es) { self.visible = es[0].isIntersecting; }, { threshold: 0.15 }).observe(root);
    this.syncBtn();
  }
  Stage.prototype.syncBtn = function () {
    this.btn.innerHTML = this.playing ? "&#10074;&#10074;" : "&#9654;";
  };
  Stage.prototype.resize = function () {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || this.root.clientWidth;
    const h = Math.round(w * this.view.h / this.view.w);
    this.canvas.style.height = h + "px";
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.k = this.canvas.width / this.view.w;     // screen px per data px
    this.css = this.canvas.width / w;             // device px per CSS px
  };
  Stage.prototype.sx = function (x) { return (x - this.view.x) * this.k; };
  Stage.prototype.sy = function (y) { return (y - this.view.y) * this.k; };
  Stage.prototype.tick = function (dt) {
    if (!this.playing || !this.visible) return;
    if (this.t >= this.dur) {
      this.held += dt;
      if (this.held > this.endHold) { this.t = 0; this.held = 0; this.onSeek(0); }
    } else {
      this.t = Math.min(this.dur, this.t + dt * parseFloat(this.speedEl.value));
    }
    this.render();
  };
  Stage.prototype.render = function () {
    const c = this.ctx, v = this.view;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#0d141c";
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (BG.complete && BG.naturalWidth) {
      c.drawImage(BG, v.x, v.y, v.w, v.h, 0, 0, this.canvas.width, this.canvas.height);
      c.fillStyle = "rgba(8,14,22,0.28)";
      c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.draw(this, this.t);
    this.scrub.value = Math.round((this.t / this.dur) * 1000);
    this.clockEl.textContent = this.clockFmt(this.t);
  };
  Stage.prototype.poly = function (pts) {
    const c = this.ctx;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(this.sx(p[0]), this.sy(p[1])) : c.moveTo(this.sx(p[0]), this.sy(p[1]))));
    c.closePath();
  };
  Stage.prototype.box = function (x, y, a, L, W, fill, stroke, lw) {
    const c = this.ctx, k = this.k;
    c.save();
    c.translate(this.sx(x), this.sy(y));
    c.rotate(a);
    roundRect(c, -L * k / 2, -W * k / 2, L * k, W * k, Math.min(W * k * 0.25, 4 * this.css));
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = (lw || 1.5) * this.css; c.stroke(); }
    // windshield tick shows the heading
    if (fill) {
      c.fillStyle = "rgba(0,0,0,0.35)";
      c.fillRect(L * k * 0.18, -W * k * 0.38, L * k * 0.1, W * k * 0.76);
    }
    c.restore();
  };
  Stage.prototype.label = function (text, x, y, opt) {
    const c = this.ctx, s = this.css;
    opt = opt || {};
    c.font = (opt.weight || 600) + " " + (opt.size || 12) * s + "px system-ui, sans-serif";
    const w = c.measureText(text).width, pad = 4 * s, h = (opt.size || 12) * s + 2 * pad;
    let X = this.sx(x) + (opt.dx || 0) * s, Y = this.sy(y) + (opt.dy || 0) * s;
    if (opt.center) X -= w / 2 + pad;
    c.fillStyle = opt.bg || "rgba(13,20,28,0.82)";
    roundRect(c, X, Y - h / 2, w + 2 * pad, h, 4 * s);
    c.fill();
    c.fillStyle = opt.color || "#fff";
    c.textBaseline = "middle";
    c.fillText(text, X + pad, Y + 0.5 * s);
  };
  Stage.prototype.hud = function (text, color) {
    const c = this.ctx, s = this.css;
    c.font = "600 " + 13 * s + "px system-ui, sans-serif";
    const w = c.measureText(text).width;
    c.fillStyle = "rgba(13,20,28,0.85)";
    roundRect(c, 10 * s, 10 * s, w + (color ? 34 : 20) * s, 28 * s, 6 * s);
    c.fill();
    let x = 20 * s;
    if (color) {
      c.fillStyle = color;
      c.beginPath(); c.arc(x + 5 * s, 24 * s, 6 * s, 0, 2 * Math.PI); c.fill();
      x += 16 * s;
    }
    c.fillStyle = "#fff";
    c.textBaseline = "middle";
    c.fillText(text, x, 24.5 * s);
  };

  const stages = [];
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    stages.forEach((s) => s.tick(dt));
    requestAnimationFrame(loop);
  }

  function gateLabelPos(g) {
    const pts = D.gates[g];
    return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  }

  // ---------- A. turning counts ----------
  function setupCounting() {
    const C = D.counting, root = document.querySelector('[data-demo="counting"]');
    const panel = root.parentElement.querySelector(".panel");
    const tbody = panel.querySelector(".tmc tbody"), log = panel.querySelector(".log");
    const cells = {};
    ["NB", "SB", "EB", "WB"].forEach(function (a) {
      const tr = document.createElement("tr");
      tr.innerHTML = '<td><i class="dot" style="background:' + APPROACH_COLOR[a] + '"></i>' + a + "</td>" +
        '<td data-m="' + a + '_L">0</td><td data-m="' + a + '_T">0</td><td data-m="' + a + '_R">0</td><td class="total" data-a="' + a + '">0</td>';
      tbody.appendChild(tr);
      ["L", "T", "R"].forEach((m) => (cells[a + "_" + m] = tr.querySelector('[data-m="' + a + "_" + m + '"]')));
      cells[a] = tr.querySelector('[data-a="' + a + '"]');
    });
    const byId = {};
    C.tracks.forEach((t) => (byId[t.id] = t));
    let shown = 0;
    const gateHit = {};

    function setCounts(t, flash) {
      const n = C.events.filter((e) => e.t <= t).length;
      if (n === shown) return;
      const counts = {};
      C.events.slice(0, n).forEach((e) => (counts[e.mv] = (counts[e.mv] || 0) + 1));
      Object.keys(cells).forEach(function (k) {
        if (k.length === 2) {
          cells[k].textContent = ["L", "T", "R"].reduce((s, m) => s + (counts[k + "_" + m] || 0), 0);
        } else {
          cells[k].textContent = counts[k] || 0;
        }
      });
      if (flash && n > shown) {
        C.events.slice(shown, n).forEach(function (e) {
          const cell = cells[e.mv];
          cell.classList.add("hit");
          setTimeout(() => cell.classList.remove("hit"), 60);
          const li = document.createElement("li");
          li.innerHTML = "<b style='color:" + APPROACH_COLOR[e.mv.slice(0, 2)] + "'>" + e.mv.slice(0, 2) + " " +
            TURN[e.mv[3]] + "</b><span>" + fmtClock(C.t0 + e.t) + "</span>";
          log.prepend(li);
          while (log.children.length > 5) log.removeChild(log.lastChild);
          gateHit[e.id] = e.t;
        });
      }
      if (!flash) log.innerHTML = "";
      shown = n;
    }

    const stage = new Stage(root, {
      view: { x: 0, y: 0, w: 1920, h: 1080 },
      dur: C.dur,
      clock: (t) => fmtClock(C.t0 + t),
      onSeek: function (t) { shown = -1; setCounts(t, false); },
      draw: function (s, t) {
        const c = s.ctx;
        // gates
        Object.keys(D.gates).forEach(function (g) {
          if (g === "CENTRAL_CONFLICT_ZONE") return;
          const col = g.endsWith("_IN") ? IN_COL : OUT_COL;
          s.poly(D.gates[g]);
          c.fillStyle = "rgba(" + col + ",0.20)";
          c.fill();
          c.strokeStyle = "rgba(" + col + ",0.95)";
          c.lineWidth = 1.6 * s.css;
          c.stroke();
        });
        // vehicles and trails
        const active = [];
        C.tracks.forEach(function (tr) {
          const p = at(tr, t, C.hz);
          if (!p) return;
          const col = tr.mv ? APPROACH_COLOR[tr.mv.slice(0, 2)] : UNKNOWN;
          c.beginPath();
          for (let q = Math.max(0, t - 2); q <= t; q += 0.2) {
            const r = at(tr, q, C.hz);
            if (r) c.lineTo(s.sx(r.x), s.sy(r.y));
          }
          c.strokeStyle = col + "66";
          c.lineWidth = 2 * s.css;
          c.stroke();
          s.box(p.x, p.y, p.a, tr.L, tr.W, col, "rgba(0,0,0,0.6)", 1);
          active.push([tr, p]);
        });
        // count pop-ups
        active.forEach(function ([tr, p]) {
          const th = gateHit[tr.id];
          if (th !== undefined && t - th < 1.6 && t >= th) {
            s.label("+1 " + tr.mv.replace("_", " "), p.x, p.y, { dx: 10, dy: -14, bg: APPROACH_COLOR[tr.mv.slice(0, 2)], color: "#111" });
          }
        });
        Object.keys(D.gates).forEach(function (g) {
          if (g === "CENTRAL_CONFLICT_ZONE") return;
          const q = gateLabelPos(g), isIn = g.endsWith("_IN");
          const name = isIn ? g.slice(0, 2) + " in" : g.split("_")[0].charAt(0) + g.split("_")[0].slice(1).toLowerCase() + " out";
          s.label(name, q[0], q[1], { center: true, size: 10, color: isIn ? "#bfeeff" : "#ffe3b0" });
        });
        setCounts(t, true);
      },
    });
    return stage;
  }

  // ---------- B. conflict flag ----------
  function setupConflict() {
    const K = D.conflict, M = K.meta, root = document.querySelector('[data-demo="conflict"]');
    const panel = root.parentElement.querySelector(".panel");
    const flag = panel.querySelector(".flag"), flagText = panel.querySelector(".flag-text");
    const chart = panel.querySelector(".chart"), cc = chart.getContext("2d");
    const roTtc = panel.querySelector(".ro-ttc"), roDrac = panel.querySelector(".ro-drac");
    panel.querySelector(".ro-mv").textContent = mvName(M.mv_other) + " × " + mvName(M.mv_subject);
    const pair = [M.subject, M.other].map(String);
    const colOf = {};
    colOf[M.subject] = APPROACH_COLOR[M.mv_subject.slice(0, 2)];
    colOf[M.other] = APPROACH_COLOR[M.mv_other.slice(0, 2)];
    const series = K.series;
    const tFirstFlag = (series.find((r) => r.ttc < 1.5) || {}).t;

    function mvName(m) { return m.slice(0, 2) + " " + TURN[m[3]].toLowerCase(); }
    function rowAt(t) {
      let r = null;
      for (const x of series) { if (x.t <= t + 1e-6) r = x; else break; }
      return r && t - r.t < 0.15 ? r : null;
    }

    function drawChart(t) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = chart.clientWidth, H = chart.clientHeight;
      chart.width = W * dpr; chart.height = H * dpr;
      cc.setTransform(dpr, 0, 0, dpr, 0, 0);
      cc.clearRect(0, 0, W, H);
      const l = 30, r = 8, top = 8, b = 20, ymax = 5;
      const X = (x) => l + (x / M.dur) * (W - l - r), Y = (y) => top + (1 - Math.min(y, ymax) / ymax) * (H - top - b);
      cc.font = "11px system-ui, sans-serif";
      cc.fillStyle = "#5a6776";
      cc.strokeStyle = "#e3e8ee";
      cc.lineWidth = 1;
      [0, 1, 2, 3, 4, 5].forEach(function (y) {
        cc.beginPath(); cc.moveTo(l, Y(y)); cc.lineTo(W - r, Y(y)); cc.stroke();
        cc.fillText(y + " s", 2, Y(y) + 4);
      });
      cc.setLineDash([4, 3]);
      cc.strokeStyle = "#e5383b";
      cc.beginPath(); cc.moveTo(l, Y(1.5)); cc.lineTo(W - r, Y(1.5)); cc.stroke();
      cc.setLineDash([]);
      cc.fillStyle = "#e5383b";
      cc.fillText("1.5 s flag", W - r - 56, Y(1.5) - 4);
      cc.strokeStyle = "#0b6bcb";
      cc.lineWidth = 2;
      cc.beginPath();
      let started = false;
      series.forEach(function (x) {
        if (x.t > t) return;
        if (!started) { cc.moveTo(X(x.t), Y(x.ttc)); started = true; } else cc.lineTo(X(x.t), Y(x.ttc));
      });
      cc.stroke();
      cc.strokeStyle = "#16202b";
      cc.lineWidth = 1;
      cc.beginPath(); cc.moveTo(X(t), top); cc.lineTo(X(t), H - b); cc.stroke();
      cc.fillStyle = "#5a6776";
      cc.fillText("time (s)", W - r - 44, H - 5);
    }

    const stage = new Stage(root, {
      view: { x: 380, y: 215, w: 760, h: 475 },
      dur: M.dur,
      endHold: 3,
      draw: function (s, t) {
        const c = s.ctx;
        s.poly(D.gates.CENTRAL_CONFLICT_ZONE);
        c.setLineDash([6 * s.css, 5 * s.css]);
        c.strokeStyle = "rgba(255,80,80,0.75)";
        c.lineWidth = 1.5 * s.css;
        c.stroke();
        c.setLineDash([]);
        const row = rowAt(t);
        const flagged = tFirstFlag !== undefined && t >= tFirstFlag;
        const pos = {};
        K.tracks.forEach(function (tr) {
          const p = at(tr, t, M.hz);
          if (!p) return;
          const key = String(tr.id);
          if (pair.indexOf(key) < 0) {
            s.box(p.x, p.y, p.a, tr.L, tr.W, "rgba(205,215,227,0.55)", "rgba(0,0,0,0.4)", 1);
          } else {
            pos[key] = [p, tr];
          }
        });
        // prediction to contact
        if (row && row.pred) {
          pair.forEach(function (id) {
            const pr = row.pred[id], cur = pos[id];
            if (!pr || !cur) return;
            c.setLineDash([5 * s.css, 4 * s.css]);
            c.strokeStyle = colOf[id];
            c.lineWidth = 1.8 * s.css;
            c.beginPath(); c.moveTo(s.sx(cur[0].x), s.sy(cur[0].y)); c.lineTo(s.sx(pr[0]), s.sy(pr[1])); c.stroke();
            c.setLineDash([]);
            s.box(pr[0], pr[1], pr[2], cur[1].L, cur[1].W, null, colOf[id], 2);
          });
          const a = row.pred[pair[0]], b = row.pred[pair[1]];
          if (a && b) {
            const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
            const hot = row.ttc < 1.5;
            c.beginPath();
            c.arc(s.sx(mx), s.sy(my), (8 + 4 * Math.sin(t * 12)) * s.css, 0, 2 * Math.PI);
            c.strokeStyle = hot ? "#ff4d4f" : "#ffffff";
            c.lineWidth = 2 * s.css;
            c.stroke();
            s.label("contact in " + row.ttc.toFixed(2) + " s", mx, my, { dx: -80, dy: 38, bg: hot ? "#e5383b" : "rgba(13,20,28,0.85)" });
          }
        }
        pair.forEach(function (id) {
          const cur = pos[id];
          if (!cur) return;
          const p = cur[0];
          if (flagged) s.box(p.x, p.y, p.a, cur[1].L + 3, cur[1].W + 3, null, "#ff4d4f", 2.5);
          s.box(p.x, p.y, p.a, cur[1].L, cur[1].W, colOf[id], "rgba(0,0,0,0.7)", 1.2);
          const mv = id === String(M.subject) ? M.mv_subject : M.mv_other;
          s.label(mvName(mv), p.x, p.y, { dx: 12, dy: -18, bg: colOf[id], color: "#111" });
        });
        if (flagged) s.hud("Flagged: " + M.type + ", " + mvName(M.mv_other) + " × " + mvName(M.mv_subject), "#ff4d4f");
        else s.hud("Screening all vehicle pairs, 10 times per second");
        // panel
        flag.hidden = !flagged;
        flagText.textContent = M.type.charAt(0).toUpperCase() + M.type.slice(1) + " · " + mvName(M.mv_other) + " × " +
          mvName(M.mv_subject) + " · min TTC₂D " + M.min_ttc.toFixed(2) + " s";
        roTtc.textContent = row ? row.ttc.toFixed(2) + " s" : (t > M.t_min ? "not closing" : "> 5 s");
        roDrac.textContent = row ? row.drac.toFixed(1) + " m/s²" : "–";
        drawChart(t);
      },
    });
    window.addEventListener("resize", () => drawChart(stage.t));
    return stage;
  }

  // ---------- C. lane queues ----------
  function setupQueue() {
    const Q = D.queue, root = document.querySelector('[data-demo="queue"]');
    const panel = root.parentElement.querySelector(".panel");
    const phase = panel.querySelector(".phase"), bars = panel.querySelector(".bars");
    const LANE_COL = { Left: "#4cc9f0", Middle: "#ffd166", Right: "#ff6b6b" };
    const LANE_RGB = { Left: "76,201,240", Middle: "255,209,102", Right: "255,107,107" };
    const MAXV = Math.max(6, ...Object.values(Q.lanes).map((d) => Math.max(d.gt, d.la, d.short)));
    const F = Q.frame, G = Q.lane_geo, CAR_HALF = 2.4;

    // lane frame (metres along / across the approach) -> anchor-frame pixels
    function lanePt(sAlong, lat) {
      const mx = F.c0[0] + F.u[0] * sAlong + F.left[0] * lat, my = F.c0[1] + F.u[1] * sAlong + F.left[1] * lat;
      const M = F.M, w = M[2][0] * mx + M[2][1] * my + M[2][2];
      return [(M[0][0] * mx + M[0][1] * my + M[0][2]) / w, (M[1][0] * mx + M[1][1] * my + M[1][2]) / w];
    }
    const a0 = lanePt(0, 0), a1 = lanePt(1, 0), LANE_ANG = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]);
    const PXM = D.px_per_m;

    const laneEls = {};
    Q.lane_order.forEach(function (ln) {
      const d = Q.lanes[ln];
      const el = document.createElement("div");
      el.className = "lane";
      el.innerHTML = '<div class="name"><b style="color:' + LANE_COL[ln] + '">&#9632;</b>&nbsp;' + ln + ' lane<span>manual ' + d.gt + "</span></div>" +
        '<div class="row"><div class="fill la" style="width:0"></div><div class="gt" style="left:' + (100 * d.gt / MAXV) + '%"></div><span class="val la-v">0</span></div>' +
        '<div class="row"><div class="fill sz" style="width:0"></div><div class="gt" style="left:' + (100 * d.gt / MAXV) + '%"></div><span class="val sz-v">0</span></div>' +
        '<div class="ext"></div>';
      bars.appendChild(el);
      laneEls[ln] = { la: el.querySelector(".fill.la"), sz: el.querySelector(".fill.sz"), laV: el.querySelector(".la-v"),
                      szV: el.querySelector(".sz-v"), ext: el.querySelector(".ext") };
    });
    const byId = {};
    Q.tracks.forEach((t) => (byId[t.id] = t));
    const stopped = Q.stopped.slice().sort((a, b) => (a.t_gate ?? 99) - (b.t_gate ?? 99));
    stopped.forEach((v, i) => (v.n = i + 1));
    const stoppedIds = new Set();
    stopped.forEach((v) => v.ids.forEach((id) => stoppedIds.add(id)));

    function where(v, t) {
      for (const id of v.ids) {
        const tr = byId[id];
        if (!tr) continue;
        const p = at(tr, t, Q.hz);
        if (p) return { p: p, tr: tr };
      }
      return null;
    }
    function assignedAt(t) {
      const out = {};
      Q.lane_order.forEach((ln) => (out[ln] = []));
      if (t >= Q.pre) stopped.forEach((v) => { if (v.la_lane && t >= Q.pre + v.t_gate) out[v.la_lane].push(v); });
      return out;
    }
    function extent(list, ln) {
      return list.length ? G[ln].s_stop - (Math.min(...list.map((v) => v.s)) - CAR_HALF) : 0;
    }

    let lastKey = "";
    function updatePanel(t, asg) {
      const green = t >= Q.pre;
      const sz = {};
      Q.lane_order.forEach((ln) => (sz[ln] = 0));
      if (green) stopped.forEach((v) => { if (v.short_lane) sz[v.short_lane]++; });
      const key = JSON.stringify([Q.lane_order.map((ln) => asg[ln].length), sz, green]);
      if (key === lastKey) return;
      lastKey = key;
      phase.textContent = green ? "Green: following stopped vehicles" : "Red signal";
      phase.classList.toggle("green", green);
      Q.lane_order.forEach(function (ln) {
        const e = laneEls[ln], n = asg[ln].length;
        e.la.style.width = (100 * n / MAXV) + "%";
        e.sz.style.width = (100 * sz[ln] / MAXV) + "%";
        e.laV.textContent = green ? n : "";
        e.szV.textContent = green ? sz[ln] : "";
        e.ext.textContent = n ? "Look-Ahead queue reaches " + extent(asg[ln], ln).toFixed(0) + " m from the stop line" : "";
      });
    }

    function strip(s, ln, sFrom, sTo, lo, hi) {
      const pts = [lanePt(sFrom, lo), lanePt(sTo, lo), lanePt(sTo, hi), lanePt(sFrom, hi)];
      s.poly(pts);
    }

    const stage = new Stage(root, {
      view: { x: 0, y: 280, w: 720, h: 360 },
      dur: Q.dur,
      endHold: 5,
      clock: (t) => (t < Q.pre ? "−" + (Q.pre - t).toFixed(1) : "+" + (t - Q.pre).toFixed(1)) + " s",
      draw: function (s, t) {
        const c = s.ctx, green = t >= Q.pre, asg = assignedAt(t);
        // lane strips up the approach and the stop line of each lane
        Q.lane_order.forEach(function (ln) {
          const g = G[ln];
          strip(s, ln, g.s_stop, g.s_stop - 70, g.lo, g.hi);
          c.fillStyle = "rgba(" + LANE_RGB[ln] + ",0.07)";
          c.fill();
          // queue band: stop line to the rear of the farthest vehicle assigned to this lane so far
          if (asg[ln].length) {
            strip(s, ln, g.s_stop, g.s_stop - extent(asg[ln], ln), g.lo + 0.15, g.hi - 0.15);
            c.fillStyle = "rgba(" + LANE_RGB[ln] + ",0.30)";
            c.fill();
            c.strokeStyle = "rgba(" + LANE_RGB[ln] + ",0.95)";
            c.lineWidth = 1.6 * s.css;
            c.stroke();
          }
        });
        // lane lines
        c.setLineDash([7 * s.css, 6 * s.css]);
        c.strokeStyle = "rgba(255,255,255,0.75)";
        c.lineWidth = 1.2 * s.css;
        const lats = [];
        Q.lane_order.forEach((ln) => { lats.push(G[ln].lo, G[ln].hi); });
        [...new Set(lats.map((x) => x.toFixed(2)))].map(Number).forEach(function (lat) {
          const sStop = Math.max(...Q.lane_order.map((ln) => G[ln].s_stop));
          const p = lanePt(sStop, lat), q = lanePt(sStop - 70, lat);
          c.beginPath(); c.moveTo(s.sx(p[0]), s.sy(p[1])); c.lineTo(s.sx(q[0]), s.sy(q[1])); c.stroke();
        });
        c.setLineDash([]);
        // stop lines
        Q.lane_order.forEach(function (ln) {
          const g = G[ln], p = lanePt(g.s_stop, g.lo), q = lanePt(g.s_stop, g.hi);
          c.strokeStyle = "#ffffff";
          c.lineWidth = 2.5 * s.css;
          c.beginPath(); c.moveTo(s.sx(p[0]), s.sy(p[1])); c.lineTo(s.sx(q[0]), s.sy(q[1])); c.stroke();
        });
        // short zone outline (only for comparison)
        if (green) {
          s.poly(D.gates[Q.gate]);
          c.setLineDash([3 * s.css, 3 * s.css]);
          c.strokeStyle = "rgba(220,226,232,0.8)";
          c.lineWidth = 1.2 * s.css;
          c.stroke();
          c.setLineDash([]);
        }
        // other traffic
        Q.tracks.forEach(function (tr) {
          if (stoppedIds.has(tr.id)) return;
          const p = at(tr, t, Q.hz);
          if (p) s.box(p.x, p.y, p.a, tr.L, tr.W, "rgba(205,215,227,0.55)", "rgba(0,0,0,0.5)", 1);
        });
        // where each assigned vehicle stood at green onset, in its lane colour
        Q.lane_order.forEach(function (ln) {
          asg[ln].forEach(function (v) {
            const p = lanePt(v.s, v.lat);
            s.box(p[0], p[1], LANE_ANG, 4.8 * PXM, 2.0 * PXM, "rgba(" + LANE_RGB[ln] + ",0.35)", LANE_COL[ln], 1.5);
          });
        });
        // the stopped vehicles themselves
        stopped.forEach(function (v) {
          const w = where(v, t);
          if (!w) return;
          const assigned = green && v.la_lane && t >= Q.pre + v.t_gate;
          const col = assigned ? LANE_COL[v.la_lane] : green ? "#ffffff" : "rgba(205,215,227,0.85)";
          s.box(w.p.x, w.p.y, w.p.a, w.tr.L, w.tr.W, col, "rgba(0,0,0,0.7)", 1.2);
          if (green) {
            s.label(String(v.n), w.p.x, w.p.y, { dx: -6, dy: -15, size: 11, bg: assigned ? LANE_COL[v.la_lane] : "#0b6bcb", color: assigned ? "#111" : "#fff" });
          }
        });
        // per-lane tallies at the stop line
        Q.lane_order.forEach(function (ln) {
          const g = G[ln], n = asg[ln].length, p = lanePt(g.s_stop + 2.5, g.centre);
          const txt = ln + (green ? ": " + n + (n ? " veh, " + extent(asg[ln], ln).toFixed(0) + " m" : "") : "");
          s.label(txt, p[0], p[1], { size: 11, bg: "rgba(13,20,28,0.85)", color: LANE_COL[ln] });
        });
        if (!green) s.hud("Red: " + (Q.pre - t).toFixed(1) + " s to green onset", "#e5383b");
        else {
          const done = Q.lane_order.reduce((k, ln) => k + asg[ln].length, 0);
          s.hud("Green + " + (t - Q.pre).toFixed(1) + " s · " + done + " of " + stopped.length + " stopped vehicles assigned to a lane", "#2fbf5b");
        }
        updatePanel(t, asg);
      },
    });
    return stage;
  }


  // ---------- D. signal timing and drone-to-sim (window.SIGNAL, assets/signal_data.js) ----------
  function setupSignal() {
    const G = window.SIGNAL, root = document.querySelector('[data-demo="signal"]');
    if (!G || !root) return null;
    const panel = root.parentElement.querySelector(".panel");
    const chart = panel.querySelector(".timeline"), tl = chart.getContext("2d");
    const btns = panel.querySelectorAll(".mode button"), ghostBox = panel.querySelector(".ghost");
    const LAMP = { G: "#2fbf5b", g: "#2fbf5b", y: "#f5b700", r: "#e5383b", s: "#e5383b" };
    const LABEL = { replay: "Sim · as operated", old: "Sim · old timing", new: "Sim · new timing" };
    let mode = "replay";
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        mode = b.dataset.mode;
        btns.forEach((x) => x.classList.toggle("on", x === b));
        ghostBox.disabled = mode !== "replay";
        panel.querySelector(".ro-loss").textContent = G.modes[mode].delay_s.toFixed(1) + " s/veh (LOS " + G.modes[mode].los + ")";
        const cy = G.compare.cycle_s[mode];
        panel.querySelector(".ro-cycle").textContent = mode === "replay" ? cy.toFixed(1) + " s (mean, as operated)" : cy.toFixed(0) + " s at maximum greens (actuated)";
        stage.render();
      });
    });
    ghostBox.addEventListener("change", () => stage.render());

    function stateAt(g, t) {
      const str = G.modes[mode].signal[g];
      return str[Math.max(0, Math.min(str.length - 1, Math.round(t * G.hz)))];
    }
    function drawTimeline(t) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), W = chart.clientWidth, rowH = 17, top = 4;
      const H = top + G.groups.length * rowH + 22;
      chart.style.height = H + "px";
      chart.width = W * dpr; chart.height = H * dpr;
      tl.setTransform(dpr, 0, 0, dpr, 0, 0);
      tl.clearRect(0, 0, W, H);
      const l = 46, r = 8, X = (x) => l + (x / G.dur) * (W - l - r);
      tl.font = "11px system-ui, sans-serif";
      tl.textBaseline = "middle";
      G.groups.forEach(function (g, i) {
        const str = G.modes[mode].signal[g], y = top + i * rowH;
        tl.fillStyle = "#5b6b7d";
        tl.fillText(g.replace("_", " "), 0, y + rowH / 2);
        tl.fillStyle = "#eef1f5";
        tl.fillRect(l, y + 3, W - l - r, rowH - 6);
        let k = 0;
        while (k < str.length) {
          let j = k;
          while (j < str.length && str[j] === str[k]) j++;
          const c = str[k];
          if (c !== "r" && c !== "s") {
            tl.fillStyle = c === "y" ? "#f5b700" : c === "g" ? "#9ddcb0" : "#2fbf5b";
            tl.fillRect(X(k / G.hz), y + 3, Math.max(1, X(j / G.hz) - X(k / G.hz)), rowH - 6);
          }
          k = j;
        }
      });
      const yb = top + G.groups.length * rowH;
      tl.fillStyle = "#5b6b7d";
      [0, 30, 60, 90, 120].forEach(function (x) { tl.fillText(fmtClock(G.t0 + x), X(x) - 12, yb + 11); });
      tl.strokeStyle = "#13253a"; tl.lineWidth = 2;
      tl.beginPath(); tl.moveTo(X(t), 0); tl.lineTo(X(t), yb); tl.stroke();
    }

    const stage = new Stage(root, {
      view: { x: 150, y: 0, w: 1200, h: 960 },
      dur: G.dur,
      clock: (t) => fmtClock(G.t0 + t),
      draw: function (s, t) {
        const c = s.ctx, M = G.modes[mode];
        let stopped = 0;
        if (mode === "replay" && ghostBox.checked) {
          G.drone.forEach(function (tr) {
            const p = at(tr, t, G.hz);
            if (!p) return;
            c.setLineDash([4 * s.css, 3 * s.css]);
            s.box(p.x, p.y, p.a, tr.L, tr.W, null, "rgba(255,255,255,0.95)", 1.4);
            c.setLineDash([]);
          });
        }
        M.tracks.forEach(function (tr) {
          const p = at(tr, t, G.hz);
          if (!p) return;
          const q = at(tr, Math.max(0, t - 0.5), G.hz);
          if (q && Math.hypot(p.x - q.x, p.y - q.y) < 0.5 * 11.6 * 0.5) stopped++;
          s.box(p.x, p.y, p.a, tr.L, tr.W, tr.mv ? APPROACH_COLOR[tr.mv.slice(0, 2)] + "dd" : UNKNOWN, "rgba(0,0,0,0.6)", 1);
        });
        // signal lamps at each approach
        Object.keys(G.lamps).forEach(function (g) {
          const st = stateAt(g, t), p = G.lamps[g], R = 7 * s.css;
          c.beginPath(); c.arc(s.sx(p[0]), s.sy(p[1]), R + 2 * s.css, 0, 2 * Math.PI);
          c.fillStyle = "rgba(13,20,28,0.9)"; c.fill();
          c.beginPath(); c.arc(s.sx(p[0]), s.sy(p[1]), R, 0, 2 * Math.PI);
          if (st === "g") { c.strokeStyle = LAMP.g; c.lineWidth = 2.5 * s.css; c.stroke(); }
          else { c.fillStyle = LAMP[st]; c.fill(); }
          c.fillStyle = st === "g" ? "#bff0cc" : "#111";
          c.font = "700 " + 8 * s.css + "px system-ui, sans-serif";
          c.textAlign = "center"; c.textBaseline = "middle";
          c.fillText(g.endsWith("_L") ? "L" : "T", s.sx(p[0]), s.sy(p[1]) + 0.5 * s.css);
          c.textAlign = "left";
        });
        s.hud(LABEL[mode] + " · " + stopped + " stopped");
        // legend (bottom left): solid = simulated vehicle, dashed = drone-observed position of the same vehicle
        (function legend() {
          const k = s.css, ghosts = mode === "replay" && ghostBox.checked;
          const items = [["solid", "Simulated vehicle (SUMO)"]];
          if (ghosts) items.push(["dashed", "Same vehicle as seen by the drone"]);
          c.font = "600 " + 12 * k + "px system-ui, sans-serif";
          const w = Math.max.apply(null, items.map((it) => c.measureText(it[1]).width)) + 46 * k;
          const h = (10 + 20 * items.length) * k, x0 = 10 * k, y0 = s.canvas.height - h - 10 * k;
          c.fillStyle = "rgba(13,20,28,0.85)";
          roundRect(c, x0, y0, w, h, 6 * k);
          c.fill();
          items.forEach(function (it, i) {
            const y = y0 + (15 + 20 * i) * k, bx = x0 + 10 * k;
            roundRect(c, bx, y - 5 * k, 22 * k, 10 * k, 2 * k);
            if (it[0] === "solid") { c.fillStyle = APPROACH_COLOR.EB; c.fill(); }
            else { c.setLineDash([4 * k, 3 * k]); c.strokeStyle = "#fff"; c.lineWidth = 1.4 * k; c.stroke(); c.setLineDash([]); }
            c.fillStyle = "#fff";
            c.textBaseline = "middle";
            c.fillText(it[1], bx + 30 * k, y + 0.5 * k);
          });
        })();
        drawTimeline(t);
      },
    });
    const st = G.stats;
    panel.querySelector(".sig-note").innerHTML =
      "Inferred green onsets matched " + st.onsets_matched + " of " + st.onsets_total + " manually recorded onsets within 10 s (median error " +
      st.onset_median_err_s.toFixed(1) + " s). With the inferred signal replayed, " + st.same_green_pct + "% of the " + st.n_vehicles +
      " simulated vehicles cross their stop line in the same green as in the video (mean timing error " + st.stopline_mae_s.toFixed(1) +
      " s). Filled boxes are simulated vehicles; dashed outlines (as operated) are the drone's positions for the same vehicles. Pale green: left turn on a permissive green. " +
      "\u201cAs operated\u201d re-uses the exact greens these vehicles received, so it serves as the check against the video; the old and new timings are compared with each other below.";
    btns[0].click();
    return stage;
  }

  // ---------- D results: old vs new timing (window.SIGNAL.compare) ----------
  function setupSignalResults() {
    const G = window.SIGNAL, root = document.getElementById("signal-results");
    if (!G || !G.compare || !root) return;
    const C = G.compare, O = C.overall.old, N = C.overall.new;
    const pct = (a, b) => (100 * (b / a - 1));
    const sgn = (x, d) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d === undefined ? 0 : d);
    function tile(title, a, b, unit, better, deltaTxt) {
      const cls = better === null ? "" : better ? "down" : "up";
      return "<div><b>" + a + " → " + b + unit + "</b><span>" + title + " <strong class='" + cls + "'>" + deltaTxt + "</strong></span></div>";
    }
    root.querySelector(".sig-stats").innerHTML =
      tile("mean control delay per vehicle (LOS " + O.los + " → " + N.los + "),", O.delay_s.toFixed(1), N.delay_s.toFixed(1), " s",
        C.diff.ci95[1] < 0 ? true : C.diff.ci95[0] > 0 ? false : null,
        sgn(pct(O.delay_s, N.delay_s)) + "% (" + sgn(C.diff.delay_s, 1) + " s; 95% CI " + sgn(C.diff.ci95[0], 1) + " to " + sgn(C.diff.ci95[1], 1) + " s)") +
      tile("mean stopped delay per vehicle,", O.stopped_delay_s.toFixed(1), N.stopped_delay_s.toFixed(1), " s", N.stopped_delay_s < O.stopped_delay_s, sgn(pct(O.stopped_delay_s, N.stopped_delay_s)) + "%") +
      tile("vehicles that stop at least once,", O.stop_pct.toFixed(0), N.stop_pct.toFixed(0), "%", N.stop_pct < O.stop_pct, sgn(N.stop_pct - O.stop_pct) + " points") +
      tile("cycle at maximum greens (actuated)", C.cycle_s.old.toFixed(0), C.cycle_s.new.toFixed(0), " s", null, "");
    const appr = ["NB", "SB", "EB", "WB"].filter((a) => C.by_approach[a]);
    const max = Math.max.apply(null, appr.map((a) => Math.max(C.by_approach[a].old.delay_s, C.by_approach[a].new.delay_s)));
    root.querySelector(".pairbars").innerHTML = appr.map(function (a) {
      const r = C.by_approach[a];
      const bar = (k, cls) => "<div class='pb-bar'><i class='" + cls + "' style='width:" + (100 * r[k].delay_s / max * 0.8).toFixed(1) + "%'></i>" + r[k].delay_s.toFixed(1) + " (" + r[k].los + ")</div>";
      return "<div class='pb-row'><b>" + a + "</b>" + bar("old", "old") + bar("new", "new") + "</div>";
    }).join("");
    root.querySelector(".sig-table tbody").innerHTML = appr.concat(["All"]).map(function (a) {
      const r = a === "All" ? C.overall : C.by_approach[a];
      const cell = (k, d, u, pts) => {
        const o = r.old[k], n = r.new[k];
        const ch = pts ? sgn(n - o) + " pts" : sgn(pct(o, n)) + "%";
        return "<td>" + o.toFixed(d) + u + " → " + n.toFixed(d) + u + "<span class='chg'>" + ch + "</span></td>";
      };
      return "<tr" + (a === "All" ? " style='font-weight:700'" : "") + "><td>" + a + " <small>(" + r.old.n + ")</small></td>" +
        cell("delay_s", 1, "") + "<td>" + r.old.los + " → " + r.new.los + "</td>" + cell("stopped_delay_s", 1, "") + cell("stop_pct", 0, "%", true) + "</tr>";
    }).join("");
    const verdict = C.diff.ci95[0] > 0 || C.diff.ci95[1] < 0 ? "" :
      "<strong>The difference in control delay is within the run-to-run variation of the simulation: its 95% confidence interval (" +
      sgn(C.diff.ci95[0], 1) + " to " + sgn(C.diff.ci95[1], 1) + " s per vehicle) includes zero, so the new timing is not clearly better at this demand.</strong> ";
    root.querySelector(".sig-fine").innerHTML = verdict +
      "Old timing: the observed signal's settings, with each group's maximum green estimated as the " + Math.round(100 * C.max_green_quantile) +
      "th percentile of its observed greens. New timing: maximum greens from a simulation search over cycle length and split (Webster splits, observed phase order). " +
      "Both are actuated: a green ends early after 3 s without a vehicle at its detectors (7-s minimum green). Stopped delay is time spent below 0.1 m/s. " +
      "For reference, the signal as operated gives " + C.overall.replay.delay_s.toFixed(1) + " s/veh; the old timing run as a fixed-time plan " + C.old_fixed_delay_s.toFixed(1) +
      " s/veh; Webster's fixed-time plan (" + C.webster.cycle_s.toFixed(0) + " s) " + C.webster.delay_s.toFixed(1) + " s/veh. " +
      "The plan search scored candidates on 3 simulation seeds; the comparison above uses " + C.diff.n_seeds + " other seeds, the same for both timings (paired), so picking the best candidate does not flatter the result. " +
      "The timing was still searched and tested on the same 20 minutes of a single flight, and pedestrians are not modelled, so these are simulated estimates, not field results.";
  }

  function start() {
    stages.push(setupCounting(), setupConflict(), setupQueue());
    setupSignalResults();
    const sig = setupSignal();
    if (sig) stages.push(sig);
    stages.forEach((s) => s.render());
    requestAnimationFrame(loop);
  }
  if (BG.complete) start(); else { BG.onload = start; BG.onerror = start; }
})();
