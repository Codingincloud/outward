/* Outward: joins four scenes into one trip. The page scrolls as any page does; the camera follows the scroll with a short, soft delay.
   Every scene draws itself (see scenes/). This file decides which one is on screen and hands one point of light from each scene to
   the next, so the trip never cuts: Earth and Moon shrink into a point, Saturn's rings sweep over it; Saturn, the Earth and the Sun
   shrink into a point, and that is the Sun among the stars; at the end the same place is marked in the galaxy.
   Solid things never fade, only the stars behind them do. It also moves the words, loads the next scene in the background
   and watches how fast the machine is. */
(() => {
  "use strict";
  const root = document.documentElement, $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const main = $("main"), shade = $(".shade"), rim = $(".rim"), marks = $(".marks"), farText = $(".far"), S = window.OutwardScenes;
  const LENGTH = 13;                                    // screens to scroll; the same number as --length in outward.css
  // Where each scene lies along the way, in screens, and which part of it is used. Neighbours overlap: that is the join.
  const WAY = [
    { name: "moon", title: "the Moon", a: 0, b: 2.75, p0: 0.12, p1: 0.913 },
    { name: "saturn", title: "Saturn", a: 2.6, b: 5.85, p0: 0, p1: 0.9465 },
    { name: "stars", title: "the stars", a: 5.3, b: 10.0, p0: 0, p1: 0.88 },
    { name: "galaxy", title: "the galaxy", a: 9.5, b: 13, p0: 0, p1: 1 },
  ];
  WAY.forEach((w) => { w.scene = S && S[w.name]; w.state = "none"; w.fails = w.next = 0; });
  const KEYS = [0, 1.35, 4.5, 6.3, 8.4, LENGTH];          // where the Up and Down keys stop
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const placeIn = (w, t) => w.p0 + (w.p1 - w.p0) * clamp((t - w.a) / (w.b - w.a), 0, 1);

  // ---------- the scroll ----------
  const screen1 = () => main.offsetHeight / (LENGTH + 1);
  const scrolled = () => clamp(scrollY / screen1(), 0, LENGTH);
  let cur = 0, vel = 0, travel = null;                   // where the camera is, its speed, and a trip started by a button or key

  function go(to) {
    const from = scrolled(), way = Math.abs(to - from);
    if (way < 0.02) return;
    const lo = Math.min(from, to), hi = Math.max(from, to), open = WAY.every((w) => w.state === "ready" || w.b <= lo || w.a >= hi);
    if (!open && way > 3.5) { travel = null; scrollTo(0, to * screen1()); }     // the way is not loaded yet: a short dark moment instead
    else travel = { from, to, t0: performance.now(), ms: Math.min(6000, 1100 + way * 480) };
    wake();
  }
  const letGo = () => { travel = null; };                // the visitor's own hand always wins

  // ---------- the graphics ----------
  const phone = () => innerWidth <= 700;
  let cv = $(".view"), gl = null, W = 1, H = 1, scale = 1, best = 1;
  function begin() {
    if (gl) return true;
    if (!S || WAY.some((w) => !w.scene)) return false;
    gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) return false;
    S.galaxy.last = true;                                // nothing follows it: it settles instead of fading
    scale = best = Math.min(devicePixelRatio || 1, root.dataset.level === "light" ? 1 : 1.5);
    return true;
  }
  function fit() {
    W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight;
    const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  }

  // One scene at a time: the one the visitor waits for first, then the next one on the way out, then the one behind.
  let loading = null, busyUntil = 0, broken = 0, turn = 0;
  function load(want, here, now) {
    if (loading) return;
    // Building a scene can cost a frame or two, so it waits until the camera rests, or until a third of the scene on screen is behind us.
    const calmly = Math.abs(vel) < 0.03 || cur > WAY[here].a + (WAY[here].b - WAY[here].a) * 0.33;
    const free = (w) => w && w.state === "none" && now >= w.next;
    const pick = WAY[want].state === "none" ? (free(WAY[want]) ? want : -1) : now < busyUntil || !calmly ? -1 : [here, here + 1, here - 1].find((i) => free(WAY[i]));
    if (pick === undefined || pick < 0) return;
    const w = loading = WAY[pick], mine = ++turn, old = () => mine !== turn; w.state = "loading";
    w.scene.load(gl, root.dataset.level === "light" ? "light" : "full", phone()).then(() => {
      if (old()) return;
      if (!w.scene.ready) throw new Error(w.name + " did not finish loading");
      w.state = "fresh"; w.fails = 0;                    // drawn once, very small, before it is needed: see paint()
    }).catch((e) => {
      if (old()) return;
      console.warn("Outward:", e); try { w.scene.dispose(gl); } catch {}
      w.state = "none";
      if (/shader|^Saturn: |^Galaxy, |^stars: /.test(e && e.message)) { if (++broken > 1) return quit(); }      // the graphics chip refuses: no use trying for ever
      // A file did not arrive. What is already here stays, and this one is tried again: after 1, 2, 4 ... at most 30 seconds, or as soon as the connection is back.
      w.fails++; w.next = performance.now() + Math.min(30000, 1000 * 2 ** (w.fails - 1)) * (0.85 + Math.random() * 0.3);
    }).finally(() => { if (old()) return; loading = null; busyUntil = performance.now() + 900; wake(); });
  }
  addEventListener("online", () => { for (const w of WAY) w.next = 0; wake(); });

  // ---------- one picture ----------
  let time = 20, drift = 1, intro = 0, mx = 0, my = 0, wantX = 0, wantY = 0, yaw = 0, pitch = 0, vYaw = 0, vPitch = 0;
  const view = (w, t) => {
    let p = placeIn(w, t);
    if (w.name === "moon") p *= 1 - (1 - intro) ** 3;    // the opening: the Moon comes out of the dark by itself, once
    const turn = w.name === "stars" ? smooth(5.95, 6.25, t) * (1 - smooth(8.9, 9.4, t)) : 0;
    const o = { w: W, h: H, scale: cv.width / W, p, time, calm: false, mx, my, yaw: yaw * turn, pitch: pitch * turn }, handed = smooth(2.62, 2.74, t);
    // what is handed over at the joins: see the top of this file
    if (w.name === "moon") { o.sky = 1 - smooth(2.52, 2.74, t); if (t > 1.7) o.home = { ...S.saturn.earthAt(view(WAY[1], Math.max(t, WAY[1].a))), k: 1 - handed }; }
    if (w.name === "saturn") { o.point = handed; o.sky = smooth(2.6, 2.85, t) * (1 - smooth(5.2, 5.55, t)); if (t > 4.9) o.goal = S.stars.sunAt(view(WAY[2], Math.max(t, WAY[2].a))); }
    if (w.name === "stars") { o.quiet = quiet(); if (t > 8.8) o.goal = S.galaxy.sunAt(view(WAY[3], Math.max(t, WAY[3].a))); }
    return o;
  };
  function scenesAt(t) { const on = WAY.filter((w) => w.state === "ready" && t >= w.a && t <= w.b); return on.length ? on : []; }
  function paint(t) {
    fit();
    for (const w of WAY) if (w.state === "fresh") {      // a tiny hidden picture, so the driver does its first-use work now
      w.scene.draw(gl, { w: 16, h: 16, scale: 1, p: 0.4, time: 0, calm: true, mx: 0, my: 0, yaw: 0, pitch: 0 }); w.state = "ready";
    }
    const [A, B] = scenesAt(t);
    if (!A) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
    if (!B) { A.scene.draw(gl, view(A, t)); return; }
    // The join: what is farther away is painted first. Saturn stands in front of the Earth and in front of the stars; the stars stand in front of the galaxy.
    const back = B.name === "saturn" ? A : B, front = back === A ? B : A;
    back.scene.draw(gl, view(back, t)); front.scene.draw(gl, { ...view(front, t), over: true });
  }

  // ---------- the words ----------
  const caps = $$("[data-cap]").map((el) => ({ el, in0: 0, o: -1, at: el.dataset.cap.split(" ").map(Number), dark: el.matches(".cap--title, #moon .cap") ? 0.35 : el.matches("#orion .cap") ? 0.7 : 0.9 }));
  const starCap = $(".cap--star"), stops = $$(".stops a"), earthMark = $(".mark--earth"), hereMark = $(".mark--here");
  let fact = null, factMix = 0, tags = [], saidFar = "", waitSince = 0;
  const say = (el, o, y) => { el.style.opacity = o.toFixed(3); el.style.transform = `translateY(${y.toFixed(1)}px)`; el.classList.toggle("on", o > 0.5); };

  function showFact(L) {
    if (fact === L) return;
    fact = L; boxes = null; tags.forEach((g) => g.el.classList.toggle("picked", g.L === L));
    if (L) {
      const h = document.createElement("h2"), a = document.createElement("p"), b = document.createElement("p");
      h.textContent = L.name; a.textContent = L.far + "."; b.textContent = L.left + "."; starCap.replaceChildren(h, a, b);
    }
    wake();
  }
  function makeTags() {
    if (tags.length) return;
    const box = document.createDocumentFragment();
    tags = S.stars.labels.map((L) => {
      const el = document.createElement("button"), s = document.createElement("span");
      el.type = "button"; el.className = "tag" + (L.name === "The Sun" ? " sun" : ""); el.tabIndex = -1; s.textContent = L.name; el.append(s);
      el.addEventListener("click", (e) => { if (e.detail === 0) showFact(fact === L ? null : L); });   // by keyboard; the pointer is handled below
      box.append(el); return { L, el, o: -1, tab: false };
    });
    marks.append(box);
  }

  // Boxes where words stand, so the stars can be dimmer there: [left, top, right, bottom, how much], CSS pixels.
  let boxes = null, capBox = null; const NAMES = [".tools", ".stops", ".far"];
  function quiet() {
    if (!boxes) boxes = NAMES.map((n) => $(n)).concat(caps.filter((c) => c.el.matches("#orion .cap")).map((c) => c.el), starCap).map((el) => { const r = el.getBoundingClientRect(); return [r.left - (el.matches(".far") && innerWidth > 700 ? 90 : 6), r.top - 4, r.right + 6, r.bottom + 4, 0.8]; });
    let k = 0, box = [0, 0, 0, 0, 0];
    boxes.slice(3).forEach((b, i) => { const el = i < boxes.length - 4 ? caps.filter((c) => c.el.matches("#orion .cap"))[i] : null, o = el ? el.o || 0 : factMix; if (o > k) { k = o; box = b; } });
    capBox = k > 0.05 ? box : null;
    return [...boxes.slice(0, 3), [...box.slice(0, 4), 0.8 * k]];
  }
  const two = (v) => { const k = 10 ** (Math.floor(Math.log10(v)) - 1); return Math.round(v / k) * k; };
  const LY = 9.4607e12;                                  // kilometres
  function distance(km) {
    if (km < 1e6) return (Math.round(km / 1e3) * 1e3).toLocaleString("en") + " km";
    if (km < 1e9) return +two(km / 1e6).toPrecision(2) + " million km";
    if (km < 0.1 * LY) return (+two(km / 1e9).toPrecision(2)).toLocaleString("en") + " billion km";
    const v = +two(km / LY).toPrecision(2); return v.toLocaleString("en") + (v === 1 ? " light year" : " light years");
  }
  // True distance of each camera from the Earth; between two scenes the number runs evenly from one to the other.
  const km = (w) => w.name === "stars" ? Math.max(S.stars.ly * LY, 1.42e9) : w.name === "galaxy" ? S.galaxy.ly * LY : w.scene.km;

  // names give way to the page's own words: the header, the stops, the distance
  const low = (L) => L.ring !== undefined && W > 700 && W - L.x < 215 && Math.abs(L.y - innerHeight / 2) < 130;      // beside the stops there is no room for the Sun's name: it goes below
  const clear = (L) => {
    const phone = W <= 700, x = L.x + (L.side < 0 ? -45 : 45);
    if (capBox && x > capBox[0] - 40 && x < capBox[2] + 40 && L.y > capBox[1] - 14 && L.y < capBox[3] + 10) return 0;
    if (low(L)) return 1;
    return smooth(44, 66, L.y) * smooth(phone ? 60 : 30, phone ? 100 : 60, innerHeight - L.y)
    * (phone ? 1 : 1 - (1 - smooth(98, 132, W - L.x - (L.side > 0 ? 80 : 0))) * (1 - smooth(92, 112, Math.abs(L.y - innerHeight / 2)))); };
  function words(t, veil, now, waiting) {
    const show = booted ? veil : 1, small = W <= 700;
    const stars = WAY[2].state === "ready" && t >= WAY[2].a && t <= WAY[2].b;
    if (fact && (!stars || t < 6 || t > 9)) showFact(null);
    factMix += ((fact ? 1 : 0) - factMix) * 0.16; if (Math.abs(factMix - (fact ? 1 : 0)) < 0.004) factMix = fact ? 1 : 0;
    let dark = 0;
    for (const c of caps) {
      const [a, b, d, e] = c.at, inn = smooth(a, b || 1e-6, t), out = smooth(d, e, t);
      const o = (b ? inn : 1) * (1 - out) * show * (stars ? 1 - factMix : 1);
      dark = Math.max(dark, o * (small ? 1 : c.dark));
      const y = (b ? (1 - inn) * 26 : 0) - out * 26, key = o.toFixed(3) + y.toFixed(1);
      c.o = o; if (key !== c.key) { c.key = key; say(c.el, o, y); }
    }
    const f = factMix * show; if (f !== starCap.o) { starCap.o = f; say(starCap, f, (1 - factMix) * 10); }
    dark = Math.max(dark, f * (small ? 1 : 0.7));
    if (dark !== shade.o) { shade.o = dark; shade.style.opacity = dark.toFixed(3); }

    // a soft dark edge where Saturn's rings and the galaxy pass under the stops
    const edge = Math.max(0.75 * smooth(2.8, 3.1, t) * (1 - smooth(3.7, 4.2, t)), smooth(9.8, 10.3, t) * (1 - smooth(11.7, 12.3, t))) * show;
    if (edge !== rim.o) { rim.o = edge; rim.style.opacity = edge.toFixed(3); }

    // marks that belong to a place in the picture
    const sat = WAY[1].state === "ready" && t >= WAY[1].a && t <= WAY[1].b ? S.saturn.earth : null, sun = WAY[3].state === "ready" && t >= WAY[3].a ? S.galaxy.sun : null;
    for (const [el, m] of [[earthMark, sat], [hereMark, sun]]) {
      const o = m ? m.show * show : 0;
      if (o || el.o) { el.o = o; el.style.opacity = o.toFixed(3); if (m) el.style.transform = `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px)`; }
    }
    if (WAY[2].state === "ready") {
      makeTags();
      for (const g of tags) {
        const o = stars ? g.L.word * show * clear(g.L) : 0, tab = o > 0.4;
        if (o || g.o) { g.o = o; g.el.style.opacity = o.toFixed(3); g.el.style.transform = `translate(${g.L.x.toFixed(1)}px,${g.L.y.toFixed(1)}px)`; g.el.classList.toggle("l", g.L.side < 0); g.el.classList.toggle("low", low(g.L)); if (g.L.ring !== undefined && g.ring !== g.L.ring) { g.ring = g.L.ring; g.el.style.setProperty("--ring", g.ring.toFixed(2)); } }
        if (tab !== g.tab) { g.tab = tab; g.el.tabIndex = tab ? 0 : -1; g.el.style.pointerEvents = tab ? "" : "none"; }
      }
    }
    const turns = stars && t > 6 && t < 9; if (turns !== main.o) { main.o = turns; main.classList.toggle("turns", turns); }

    const at = jump ? scrolled() : t; current(at < 2.75 ? 0 : at < 5.75 ? 1 : at < 9.75 ? 2 : 3);

    // the distance, or what we are waiting for
    let text = saidFar;
    if (waiting) { waitSince = waitSince || now; if (now - waitSince > 450) text = waiting.fails ? "No connection to " + waiting.title + ". Trying again" : "Loading " + waiting.title; }
    else {
      waitSince = 0;
      const [A, B] = scenesAt(t);
      if (A) { let d = km(A); if (B) { const k = smooth(B.a, A.b, t); d = Math.exp(Math.log(d) * (1 - k) + Math.log(Math.max(d, km(B))) * k); } text = distance(d) + " from Earth"; }
    }
    if (text !== saidFar) farText.textContent = saidFar = text;
  }

  function current(at) { if (at !== stops.o) { stops.o = at; stops.forEach((a, i) => i === at ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")); } }
  // on the page of still pictures the stops follow the plain scroll
  const passed = () => { if (!live()) current(Math.max(0, $$("main > section").slice(1).filter((s) => s.getBoundingClientRect().top < innerHeight * 0.5).length - 1)); };

  // ---------- the machine: fewer pixels when pictures come late ----------
  const pace = { n: 0, sum: 0, before: 0, tried: 0, off: 0, skip: 20, good: 0, ups: 0 }, level = root.dataset.level;
  function judge(now, gap) {
    if (now < pace.off || loading || now < busyUntil || gap > 250 || pace.skip-- > 0) { pace.n = pace.sum = 0; return; }
    pace.n++; pace.sum += gap;
    if (pace.sum < 1000) return;
    const mean = pace.sum / pace.n; pace.n = pace.sum = 0;
    if (pace.before) {                                   // did the last step help? If not, the pixels were not the problem.
      if (mean > pace.before * 0.92) { scale = pace.was; pace.off = now + 30000; pace.before = 0; return; }
      pace.before = 0;
    }
    if (mean > 28 && scale > 0.55) {
      pace.before = mean; pace.was = scale; scale = Math.max(0.55, scale * 0.78); pace.skip = 15;
      if (++pace.tried > 1) root.dataset.level = "light";                 // what is still to load comes in its simpler form
      pace.good = 0;
    } else if (scale < best && pace.ups < 3) {           // the machine was only busy for a while: after four smooth seconds the pixels come back
      if (mean > 22) pace.good = 0;
      else if (++pace.good > 3) { scale = Math.min(best, scale / 0.78); pace.good = 0; pace.ups++; pace.skip = 15; if (scale === best) { root.dataset.level = level; pace.tried = 0; } }
    }
  }

  // On a slow connection the finished still picture stands in until the first scene is ready.
  let poster = null, began = 0;
  function picture(t) {
    if (poster) return;
    poster = new Image(); poster.fetchPriority = "high"; poster.className = "poster"; poster.alt = "";
    poster.onload = () => { if (poster) poster.classList.add("on"); }; poster.onerror = () => { if (poster) poster.remove(); };
    poster.src = "stills/" + (t < 0.7 ? "open" : t < 2.75 ? "moon" : t < 5.75 ? "saturn" : t < 7.4 ? "orion" : t < 9.75 ? "apart" : "galaxy") + (phone() ? "-s" : "") + ".webp";
    cv.before(poster);
  }

  // ---------- every frame ----------
  let raf = 0, last = 0, veil = 0, jump = true, booted = false, quietFrames = 0, touched = performance.now();
  const wake = () => { quietFrames = 0; if (!raf && gl && root.classList.contains("live")) { last = performance.now(); pace.skip = 20; raf = requestAnimationFrame(frame); } };
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const gap = Math.max(0, now - last), dt = Math.min(0.05, gap / 1000); last = now;
    if (travel) {
      const k = clamp((now - travel.t0) / travel.ms, 0, 1), e = k * k * k * (k * (k * 6 - 15) + 10);
      scrollTo(0, (travel.from + (travel.to - travel.from) * e) * screen1());
      if (k >= 1) travel = null;
    }
    const target = scrolled();
    const sceneOf = (t) => { for (let i = 0; i < 3; i++) if (t < (WAY[i + 1].a + WAY[i].b) / 2) return i; return 3; };
    const want = sceneOf(target), here = jump ? want : sceneOf(cur);
    load(want, here, now);

    let waiting = null;
    if (!jump && !travel && Math.abs(target - cur) > 3.5) jump = true;       // End key, scroll bar: no use racing through everything
    if (jump) {
      veil = Math.max(0, veil - dt / 0.26);
      if (WAY[want].state === "none" || WAY[want].state === "loading") { waiting = WAY[want]; if (!booted && now - began > 700) picture(target); }
      else if (veil === 0) {
        const w = WAY[want], first = !booted;
        // come in a little behind the place asked for, so the last bit is still a movement
        cur = first ? target : clamp(target - 0.3 * Math.sign(target - cur || 1), want ? WAY[want - 1].b : 0, want < 3 ? WAY[want + 1].a : LENGTH);
        cur = clamp(cur, w.a, w.b); vel = 0; jump = false; booted = true; intro = first && target < 0.4 && !poster ? 0 : 1; busyUntil = now + (intro ? 300 : 2400);
      }
    } else {
      veil = Math.min(1, veil + dt / (poster ? 1.1 : 0.5));
      if (poster && veil === 1) { poster.remove(); poster = null; }
      if (intro < 1) intro = Math.min(1, intro + dt / 2.6);
      // the camera may only go where the scenes are ready
      let lo = 0, hi = LENGTH;
      for (let i = here; i < 3; i++) if (WAY[i + 1].state !== "ready" && WAY[i + 1].state !== "fresh") { hi = WAY[i + 1].a; break; }
      for (let i = here; i > 0; i--) if (WAY[i - 1].state !== "ready" && WAY[i - 1].state !== "fresh") { lo = WAY[i - 1].b; break; }
      const to = clamp(target, Math.min(lo, cur), Math.max(hi, cur));
      if (to !== target && Math.abs(to - cur) < 0.05) waiting = WAY[clamp(here + (target > to ? 1 : -1), 0, 3)];
      // a spring that never swings past its mark: soft start, soft stop
      const k = 7.5, x = cur - to, c = vel + k * x, f = Math.exp(-k * dt);
      cur = to + (x + c * dt) * f; vel = (vel - k * c * dt) * f;
      if (Math.abs(cur - to) < 2e-5 && Math.abs(vel) < 2e-4) { cur = to; vel = 0; }
    }

    const ease = 1 - Math.exp(-dt * 2.6);
    mx += (wantX - mx) * ease; my += (wantY - my) * ease;
    if (!grab) {
      yaw += vYaw * dt * 60; pitch = clamp(pitch + vPitch * dt * 60, -0.7, 0.7); const f = Math.exp(-dt * 6.5); vYaw *= f; vPitch *= f;
      const home = Math.exp(-dt * 2.2 * Math.min(1, Math.max(0, Math.abs(vel) - 0.05) * 3)); yaw *= home; pitch *= home;      // travelling on turns the view back
      if (cur < 5.7 || cur > 9.9) { yaw = pitch = vYaw = vPitch = 0; }
    }
    // The slow drift dies away at the end of the trip, and after half a minute without the visitor. Then nothing moves and nothing is drawn.
    const alive = cur < LENGTH - 0.45 && now - touched < 30000;
    drift += ((alive ? 1 : 0) - drift) * (1 - Math.exp(-dt * 1.4)); time += dt * drift;

    cv.style.setProperty("--veil", booted ? (veil * veil * (3 - 2 * veil)).toFixed(3) : 0);
    paint(cur); words(cur, veil, now, waiting); judge(now, gap);

    const resting = drift < 0.01 && !vel && cur === clamp(target, 0, LENGTH) && !loading && veil === 1 && intro === 1 && !jump && !travel && !grab && !fact === !factMix
      && Math.abs(wantX - mx) + Math.abs(wantY - my) < 0.002 && Math.abs(vYaw) + Math.abs(vPitch) < 1e-5 && WAY.every((w, i) => w.state === "ready" || Math.abs(i - here) > 1);
    if (resting && ++quietFrames > 45) { cancelAnimationFrame(raf); raf = 0; }
    else if (!resting) quietFrames = 0;
  }

  // ---------- hands ----------
  const live = () => root.classList.contains("live");
  const touch = () => { touched = performance.now(); if (live()) wake(); };
  // The page is as long as the window is high, times 14. When the height changes, stay at the same place of the trip.
  let high = 0, spot = 0;
  const keep = () => { const s = screen1(); if (live() && high && Math.abs(s - high) > 0.5) { high = s; travel = null; scrollTo(0, spot * s); } else { high = s; spot = scrolled(); } };
  addEventListener("scroll", () => { keep(); touch(); passed(); }, { passive: true });
  addEventListener("resize", () => { boxes = null; keep(); touch(); });
  addEventListener("wheel", letGo, { passive: true }); addEventListener("touchstart", letGo, { passive: true });
  addEventListener("pointermove", (e) => { if (!live() || e.pointerType === "touch") return; wantX = e.clientX / innerWidth * 2 - 1; wantY = e.clientY / innerHeight * 2 - 1; touch(); }, { passive: true });
  document.addEventListener("pointerleave", () => { wantX = wantY = 0; });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { last = performance.now(); pace.skip = 20; } });

  // Among the stars a sideways drag turns the view, and a tap on a star tells about it. Up and down still scrolls.
  let grab = null;
  const turnsNow = () => main.classList.contains("turns") && !jump;
  addEventListener("pointerdown", (e) => {
    if (!live()) return;
    letGo();
    if (!turnsNow() || e.button || !e.isPrimary || (e.target.closest("a, .cap, .top, .stops, dialog"))) return;
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, tag: e.target.closest(".tag"), touch: e.pointerType === "touch" };
    if (!grab.touch && !grab.tag) e.preventDefault();
    vYaw = vPitch = 0; main.classList.add("turning");
  });
  addEventListener("pointermove", (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    const dx = e.clientX - grab.x, dy = e.clientY - grab.y, k = grab.touch ? 0.0011 : 0.0009;
    grab.x = e.clientX; grab.y = e.clientY; grab.far += Math.abs(dx) + Math.abs(dy);
    if (grab.far < 6) return;
    vYaw = clamp(vYaw * 0.4 + dx * k * 0.6, -0.03, 0.03); vPitch = grab.touch ? 0 : clamp(vPitch * 0.4 + dy * k * 0.6, -0.02, 0.02);
    yaw += dx * k; if (!grab.touch) pitch = clamp(pitch + dy * k, -0.7, 0.7);
    if (yaw > Math.PI) yaw -= 2 * Math.PI; else if (yaw < -Math.PI) yaw += 2 * Math.PI;
    touch();
  }, { passive: true });
  const drop = (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    const g = grab; grab = null; main.classList.remove("turning");
    if (e.type === "pointercancel") { vYaw = vPitch = 0; return; }
    if (g.far > 8) return;
    vYaw = vPitch = 0;
    const L = g.tag ? tags.find((q) => q.el === g.tag).L : S.stars.pick(e.clientX, e.clientY, g.touch ? 34 : 24);
    showFact(L === fact ? null : L);
  };
  addEventListener("pointerup", drop); addEventListener("pointercancel", drop);

  // ---------- buttons and keys ----------
  const at = (a) => parseFloat($(a.getAttribute("href")).style.getPropertyValue("--at"));
  stops.forEach((a) => a.addEventListener("click", (e) => { if (!live() || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(at(a)); }));
  $(".skip").addEventListener("click", (e) => { if (!live()) return; e.preventDefault(); go(LENGTH); $("#milky-way").focus({ preventScroll: true }); });     // the next Tab then reaches the button at the end
  const credits = $(".credits");
  $("[data-credits]").addEventListener("click", () => credits.showModal());
  credits.addEventListener("click", (e) => { if (e.target === credits) credits.close(); });

  addEventListener("keydown", (e) => {
    if (credits.open || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.key === "Escape") { if (fact) showFact(null); else location.href = $(".home").href; return; }
    if (!live()) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const down = e.key === "ArrowDown", from = travel ? travel.to : scrolled(), list = down ? KEYS : [...KEYS].reverse();
      const to = list.find((k) => down ? k > from + 0.08 : k < from - 0.08);
      if (to !== undefined) { e.preventDefault(); if (!e.repeat) go(to); }
    } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && turnsNow()) { e.preventDefault(); vYaw += e.key === "ArrowLeft" ? 0.006 : -0.006; touch(); }
    else if (["PageDown", "PageUp", "Home", "End", " "].includes(e.key)) letGo();
  });

  // ---------- motion on and off ----------
  const btn = $("[data-motion]"), mq = matchMedia("(prefers-reduced-motion: reduce)");
  const label = () => { btn.textContent = root.classList.contains("halted") ? "Try motion again" : root.classList.contains("calm") ? "Play motion" : "Pause motion"; };
  function motion(on) {
    const was = live(), secs = $$("main > section");
    // stay at the same place of the trip when the layout changes
    const spot = jump ? scrolled() : cur, n = was ? (spot < 0.7 ? 0 : spot < 2.75 ? 1 : spot < 5.75 ? 2 : spot < 9.75 ? 3 : 4) : Math.max(0, secs.findIndex((s) => s.getBoundingClientRect().bottom > innerHeight * 0.4));
    root.classList.toggle("calm", !on);
    const run = on && !root.classList.contains("nogl");
    root.classList.toggle("live", run); label();
    if (was === run) return;
    letGo(); showFact(null); yaw = pitch = vYaw = vPitch = 0;
    if (!run) for (const c of caps) { c.key = ""; c.el.style.opacity = c.el.style.transform = ""; }
    secs[n].scrollIntoView({ behavior: "auto", block: "start" });
    if (run) { high = 0; start(); } else { cancelAnimationFrame(raf); raf = 0; }
  }
  btn.addEventListener("click", () => {
    if (root.classList.contains("halted")) {             // a new canvas, a new start
      root.classList.remove("halted", "nogl"); root.classList.remove("calm"); const c = cv.cloneNode(false); cv.replaceWith(c); cv = c; gl = null; watch(); forget(); broken = 0;
      motion(true); return;
    }
    const on = root.classList.contains("calm"); motion(on); try { localStorage.setItem("pg.motion", on ? "on" : "off"); } catch {} });
  mq.addEventListener("change", () => { let own = null; try { own = localStorage.getItem("pg.motion"); } catch {} if (!own) motion(!mq.matches); });

  // No graphics: the page of pictures takes over. If it had worked before, or might, the button offers another try.
  function quit() { root.classList.add("nogl"); if (window.WebGLRenderingContext) root.classList.add("halted"); if (poster) { poster.remove(); poster = null; } motion(true); label(); }
  function forget() { turn++; loading = null; for (const w of WAY) { try { w.scene.dispose(gl); } catch {} w.state = "none"; w.next = w.fails = 0; } }
  // The system can take the graphics chip away for a moment. Then everything is built again at the same place; if it does not come back, the pictures take over.
  function watch() {
    let timer = 0; const mine = cv;
    cv.addEventListener("webglcontextlost", (e) => {
      if (mine !== cv) return;
      e.preventDefault(); if (raf) cancelAnimationFrame(raf); raf = 0; forget(); cv.style.setProperty("--veil", 0);
      if (!live()) return;
      farText.textContent = saidFar = "Restoring the picture"; timer = setTimeout(quit, 6000);
    });
    cv.addEventListener("webglcontextrestored", () => { if (mine !== cv) return; clearTimeout(timer); if (live()) { veil = 0; jump = true; wake(); } });
  }
  watch();

  function start() {
    if (!begin()) return quit();
    root.classList.add("prime"); setTimeout(() => root.classList.remove("prime"), 1600);
    veil = 0; jump = true; cur = scrolled(); began = performance.now(); keep(); wake();
  }
  if (matchMedia("(pointer: coarse)").matches) $(".tap").textContent = "Tap";
  label();
  // Asking for the graphics chip can block the page for a moment, so the title is put on the screen first.
  if (live()) requestAnimationFrame(() => setTimeout(() => { if (live() && !gl) start(); }, 0)); else passed();
  // for tests: the state, a place on the way, and the true cost of one picture in milliseconds
  window.__outward = { cost(t, n = 30) { const px = new Uint8Array(4), read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); paint(t); read(); const a = performance.now(); for (let i = 0; i < n; i++) { paint(t); read(); } return +((performance.now() - a) / n).toFixed(2); },
    get state() { return { cur, target: scrolled(), scale, veil, intro, running: !!raf, loading: loading && loading.name, ready: WAY.map((w) => w.state), level: root.dataset.level, yaw }; }, jump(t) { scrollTo(0, t * screen1()); cur = t; vel = 0; intro = 1; wake(); } };
})();
