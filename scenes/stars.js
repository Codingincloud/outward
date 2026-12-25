/* The real nearby stars. It opens on Orion as we know it, with our Sun as one bright point in front of it; then the camera slides
   sideways and back. The Sun keeps its place on the screen and everything else swings out from it: because the stars of Orion
   lie at very different distances, the figure comes apart. Thin lines from the Sun show where each star really is.
   Every star is a real one from HYG v4.4 (CC BY-SA 4.0, see data/STARS-LICENCE.txt): place, distance, colour.
   Units are parsecs, axes are equatorial J2000 with the Sun at 0,0,0. */
(() => {
  "use strict";
  const LY = 3.26156, RAD = Math.PI / 180, NOW = new Date(), YEAR = NOW.getFullYear() + (NOW.getMonth() + .5) / 12;
  const base = document.currentScript ? new URL(".", document.currentScript.src).href : "";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const dir = (ra, dec) => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mix3 = (a, b, c, x, y, z) => [a[0] * x + b[0] * y + c[0] * z, a[1] * x + b[1] * y + c[1] * z, a[2] * x + b[2] * y + c[2] * z];

  // name, right ascension in hours, declination, distance in parsecs, magnitude from Earth: catalogue values, unchanged
  const NAMED = [
    ["Betelgeuse", 5.919529, 7.407063, 152.6718, 0.45], ["Rigel", 5.242298, -8.20164, 264.5503, 0.18],
    ["Bellatrix", 5.418851, 6.349702, 77.3994, 1.64], ["Alnilam", 5.603559, -1.20192, 606.0606, 1.69],
    ["Saiph", 5.795941, -9.669605, 198.4127, 2.07], ["Alnitak", 5.679313, -1.942572, 225.7336, 1.74],
    ["Mintaka", 5.533445, -0.299092, 212.3142, 2.25], ["Meissa", 5.585633, 9.934158, 336.7003, 3.39],
    ["Sirius", 6.752481, -16.716116, 2.6371, -1.44], ["Aldebaran", 4.598677, 16.509301, 20.4332, 0.87],
  ].map(([name, ra, dec, pc, mag]) => ({ name, pc, mag, pos: dir(ra * 15, dec).map((v) => v * pc) }));
  const NEBULA = dir(83.82, -5.39).map((v) => v * 412);
  const BY = {}; NAMED.forEach((s) => { BY[s.name] = s; });
  const LINES = ["Meissa Betelgeuse", "Meissa Bellatrix", "Betelgeuse Bellatrix", "Betelgeuse Alnitak", "Bellatrix Mintaka", "Alnitak Alnilam", "Alnilam Mintaka", "Alnitak Saiph", "Mintaka Rigel", "Rigel Saiph"]
    .map((l) => l.split(" ").map((n) => BY[n]));

  // ---- the camera. T counts screens of scroll, as on the page: 5.3 at p = 0, 10 at p = 0.88.
  const screenOf = (p) => 5.3 + p / .88 * 4.7;
  const out = dir(83.5, 0), east = [-Math.sin(83.5 * RAD), Math.cos(83.5 * RAD), 0], north = [0, 0, 1];
  // Parsecs from the Sun. While the words say "Orion as we see it" this is under a tenth of a light year, so the sky is the one we know.
  const far = (T) => .0008 * Math.exp(2 * (Math.min(T, 7) - 5.6)) + 52 * Math.pow(Math.max(0, T - 6.8), 2.5);

  function camera(p, o) {
    const T = screenOf(p), d = far(T), w = o.w || 1, h = o.h || 1, yaw = o.yaw || 0, pitch = o.pitch || 0, tall = clamp((1.15 - w / h) / .5, 0, 1), mix = (a, b, t) => a + (b - a) * t;
    // the way to the Sun turns from "straight at Orion" to "well to its right": the camera swings out to the other side
    const side = smooth(6.75, 8.75, T), th = mix(9.5, mix(53, 26, tall), side) * RAD, up = mix(1, mix(17, 42, tall), side) * RAD;      // on a tall screen it also climbs, so the lines spread upwards
    const toSun = mix3(out, east, north, Math.cos(up) * Math.cos(th), -Math.cos(up) * Math.sin(th), -Math.sin(up));
    let pos = toSun.map((v) => -v * d);
    const half = (15.5 + 7.5 * smooth(6.7, 8.6, T) + (9 + 6 * smooth(6.6, 8.4, T)) * tall) * RAD, fy = 1 / Math.tan(half), fx = fy * h / w;
    // where the Sun stands on the screen, -1..1; at the end it moves to where the galaxy scene has it
    let sx = mix(mix(.47, .62, smooth(6.8, 8.3, T)), mix(.70, .52, side), tall), sy = mix(mix(-.02, -.22, smooth(6.8, 8.3, T)), mix(.10, -.10, side), tall);
    const g = smooth(8.95, 9.85, T), e = o.goal || { x: w * .52, y: h * .49 };
    sx = mix(sx, e.x / w * 2 - 1, g); sy = mix(sy, 1 - e.y / h * 2, g);
    // look at the Sun, then turn so that it stands there
    let r = norm(cross(toSun, north)), u = cross(r, toSun), f = toSun;
    const a0 = Math.atan(sx / fx), b0 = Math.atan(sy / fy * Math.cos(a0));
    { const F = mix3(f, r, u, Math.cos(a0), -Math.sin(a0), 0), R = mix3(r, f, u, Math.cos(a0), Math.sin(a0), 0);
      f = mix3(F, u, u, Math.cos(b0), -Math.sin(b0), 0); u = mix3(u, F, F, Math.cos(b0), Math.sin(b0), 0); r = R; }
    // Turning the view also leans the camera a little, so near stars follow the hand faster than far ones.
    // The lean grows with the journey: at the start the camera is at home and the sky is exactly ours.
    const lean = Math.min(d, 400), mx = o.mx || 0, my = o.my || 0;
    const lx = -Math.sin(yaw) * .4 + mx * .05, ly = Math.sin(pitch) * .4 - my * .05;
    pos = pos.map((v, i) => v + (r[i] * lx + u[i] * ly) * lean);
    const a = -yaw + mx * .012, b = pitch - my * .012;        // drag right: the stars go right with the hand
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const f1 = mix3(f, r, u, ca, sa, 0); r = mix3(r, f, u, ca, -sa, 0);
    f = mix3(f1, u, u, cb, sb, 0); u = mix3(u, f1, f1, cb, -sb, 0);
    return { pos, r, u, f, d, T, fx, fy, ox: 0, oy: 0 };
  }
  function project(c, P, w, h) {
    const v = [P[0] - c.pos[0], P[1] - c.pos[1], P[2] - c.pos[2]], z = dot(v, c.f);
    return { z, x: (dot(v, c.r) / z * c.fx + c.ox + 1) * .5 * w, y: (1 - dot(v, c.u) / z * c.fy - c.oy) * .5 * h };
  }

  // ---- the packed catalogue (layout in stars-pack.py)
  function decode(buf) {
    const D = new DataView(buf), n = D.getUint32(4, true);
    if (D.getUint32(0, false) !== 0x48594734 || buf.byteLength !== 8 + n * 8) throw new Error("star file is not complete");
    const at = (col, i) => D.getUint16(8 + (col * n + i) * 2, true), by = new Uint8Array(buf, 8 + n * 6);
    const pos = new Float32Array(n * 3), mag = new Float32Array(n), bv = new Float32Array(n), pc = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let x = at(0, i) / 65535 * 2 - 1, y = at(1, i) / 65535 * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); }
      const r = Math.pow(2, at(2, i) / 65535 * 16 - 1), l = r / Math.hypot(x, y, z);
      pos[i * 3] = x * l; pos[i * 3 + 1] = y * l; pos[i * 3 + 2] = z * l;
      pc[i] = r; mag[i] = by[i] * .05 - 1.5; bv[i] = by[n + i] / 255 * 2.6 - .4;
    }
    return { n, pos, mag, bv, pc };
  }
  // B-V to temperature (Ballesteros 2012), temperature to the colour of a glowing body, linear light, brightest channel 1
  function tint(bv) {
    const T = 4600 * (1 / (.92 * bv + 1.7) + 1 / (.92 * bv + .62)), t = clamp(T, 2000, 30000) / 100;
    let r = 255, g, b = 255;
    if (t > 66) { r = 329.7 * Math.pow(t - 60, -.1332); g = 288.12 * Math.pow(t - 60, -.0755); }
    else { g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
    return [r, g, b].map((v) => Math.pow(clamp(v / 255, 0, 1), 2.5));
  }

  const HP = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
  const STAR_V = `
attribute vec3 aPos; attribute float aAbs; attribute vec3 aCol;
uniform vec3 uCam,uR,uU,uF; uniform vec4 uLens; uniform float uGain,uPx,uCap,uShow; uniform vec4 uQuiet[4]; uniform vec4 uHush;
varying vec3 vCol; varying vec3 vS;
float calm(vec2 s,vec4 q,float k){ vec2 d=max(abs(s-q.xy)-q.zw,0.); return 1.-k*(1.-smoothstep(0.,.24,length(d))); }
void main(){
  vec3 v=aPos-uCam; float z=dot(v,uF), d2=dot(v,v);
  vec2 s=vec2(dot(v,uR)*uLens.x,dot(v,uU)*uLens.y);
  float e=uGain*pow(10.,-.4*aAbs)*100./max(d2,.01);        // light received: real power, real distance
  float b=pow(e,1.2);                                     // a steep range: most stars are only just there, a few are truly bright
  vec2 at=s/max(z,.01)+uLens.zw;
  float hush=calm(at,uQuiet[0],uHush.x)*calm(at,uQuiet[1],uHush.y)*calm(at,uQuiet[2],uHush.z)*calm(at,uQuiet[3],uHush.w);   // fewer stars behind words
  float amp=min(b,1.), over=log2(1.+max(b-1.,0.));
  float core=(.46+.20*amp+.20*min(over,5.))*uPx;                 // brighter stars look a little larger, as on film
  float halo=min(.022*over,.10);
  float size=min(core*(over>0.?6.+min(over,3.)*3.:6.),uCap);
  vCol=aCol*amp*hush*hush*uShow; vS=vec3(size/core,halo,smoothstep(1.,4.,over)*.85);
  if(z<.0005||b<.0028){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return; }
  gl_Position=vec4(s+uLens.zw*z,0.,z);
  gl_PointSize=size+1.;
}`;
  const STAR_F = HP + `
varying vec3 vCol; varying vec3 vS;
void main(){
  vec2 q=(gl_PointCoord-.5)*2.; float r2=dot(q,q); if(r2>1.) discard;
  float x2=r2*vS.x*vS.x*.25, k=exp(-x2*.5);                // x: distance in core widths
  float h=vS.y/(1.+x2*.45)*(1.-r2)*(1.-r2);
  vec3 c=mix(vCol,vec3(max(vCol.r,max(vCol.g,vCol.b))),k*vS.z)*k+vCol*h;
  gl_FragColor=vec4(sqrt(c),1.);
}`;
  // The band of the Milky Way far behind: its place on the sky is true, its clouds are invented. One picture made once, turned into view.
  const BAND_V = "attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}";
  const BAND_F = HP + `
uniform vec3 uR,uU,uF; uniform vec4 uLens; uniform float uShow; uniform sampler2D uT; varying vec2 v;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 d=normalize(uF+uR*((v.x-uLens.z)/uLens.x)+uU*((v.y-uLens.w)/uLens.y));
  vec3 g=vec3(dot(d,vec3(-.0548756,-.8734371,-.4838350)),dot(d,vec3(.4941094,-.4448296,.7469822)),dot(d,vec3(-.8676661,-.1980764,.4559838)));
  float b=asin(clamp(g.z,-1.,1.))*57.29578; if(abs(b)>29.5){ gl_FragColor=vec4(0.); return; }
  float t=texture2D(uT,vec2(atan(-g.y,-g.x)/6.2831853+.5,b/60.+.5)).r;
  vec3 c=mix(vec3(.66,.76,1.),vec3(1.,.95,.90),t)*t*uShow;
  gl_FragColor=vec4(max(c+(hash(gl_FragCoord.xy)-.5)/190.*min(1.,t*20.),0.),1.);
}`;
  const LINE_V = "attribute vec4 a;varying vec2 v;void main(){v=a.zw;gl_Position=vec4(a.xy,0.,1.);}";
  const LINE_F = HP + "varying vec2 v;void main(){float k=clamp(1.-abs(v.x),0.,1.);gl_FragColor=vec4(mix(vec3(.60,.70,.86),vec3(1.,.86,.66),step(v.y,0.))*abs(v.y)*k,1.);}";

  let stars = null, lines = null, band = null, spot = null, sky = null, tri = null, buf = null, lbuf = null, count = 0, made = [], cam = null, gone = false, box = { w: 1, h: 1 };
  const quad = new Float32Array(120 * 6 * 4);

  function build(gl, vs, fs, names) {
    const pr = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(pr, o); return o; });
    names.forEach((n, i) => gl.bindAttribLocation(pr, i, n));
    gl.linkProgram(pr);
    return { pr, sh };
  }
  async function linked(gl, P, par) {
    if (par) while (!gl.isContextLost() && !gl.getProgramParameter(P.pr, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 30));
    if (!gl.getProgramParameter(P.pr, gl.LINK_STATUS)) throw new Error("stars: " + P.sh.map((s) => gl.getShaderInfoLog(s)).join(" "));
    P.u = {}; for (let i = gl.getProgramParameter(P.pr, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(P.pr, i).name; P.u[n] = gl.getUniformLocation(P.pr, n); }
    P.sh.forEach((s) => gl.deleteShader(s));
  }
  const get = async (f) => { const r = await fetch(base + f); if (!r.ok) throw new Error(f + " " + r.status); return decode(await r.arrayBuffer()); };

  // How bright the picture is along the way: a longer exposure while the stars get far.
  const exposure = (T) => Math.pow(10, .55 * smooth(7.6, 9.2, T));

  // ---- lines. Each is {a, b: ends in parsecs, ka, kb: brightness at the ends, warm, gapA, gapB: air at the ends in pixels}
  const SEVEN = NAMED.slice(0, 8), STEP = 250 / LY, GHOST = 52;
  const onSky = (s) => s.pos.map((v) => v / s.pc * GHOST);
  function drawLines(gl, c, w, h, scale) {
    const T = c.T, figure = .42 * smooth(5.95, 6.3, T) * (1 - smooth(7.0, 7.75, T)), rays = smooth(7.05, 7.9, T) * (1 - smooth(8.95, 9.4, T));
    const list = [], beads = [];
    if (figure > .003) for (const [A, B] of LINES) list.push({ a: A.pos, b: B.pos, ka: figure, kb: figure, lean: true, gapA: 11, gapB: 11 });
    if (rays > .003) {
      for (const S of SEVEN) {                              // from the Sun to the star
        list.push({ a: [0, 0, 0], b: S.pos, ka: .16 * rays, kb: .62 * rays, warm: true, gapA: 9, gapB: 9 });
        for (let q = STEP; q < S.pc - 8; q += STEP) beads.push({ p: S.pos.map((v) => v / S.pc * q), k: (.35 + .4 * q / S.pc) * rays });
      }
      for (const [A, B] of LINES) list.push({ a: onSky(A), b: onSky(B), ka: .46 * rays, kb: .46 * rays, gapA: 0, gapB: 0 });   // the figure as we see it, small, where the lines pass through it
    }
    let n = 0; const px = Math.max(1, scale), W = w * scale, H = h * scale;
    const V = (x, y, dx, dy, side, wd, k) => { quad[n++] = (x - dy * side * wd) * 2 / W; quad[n++] = (y + dx * side * wd) * 2 / H; quad[n++] = side; quad[n++] = k; };
    const strip = (ax, ay, bx, by, dx, dy, wd, la, lb) => { V(ax, ay, dx, dy, -1, wd, la); V(ax, ay, dx, dy, 1, wd, la); V(bx, by, dx, dy, -1, wd, lb); V(bx, by, dx, dy, -1, wd, lb); V(ax, ay, dx, dy, 1, wd, la); V(bx, by, dx, dy, 1, wd, lb); };
    for (const Q of list) {
      const ends = [Q.a, Q.b].map((s) => { const v = s.map((q, i) => q - c.pos[i]); return { x: dot(v, c.r), y: dot(v, c.u), z: dot(v, c.f), l: Math.hypot(...v) }; });
      const [a, b] = ends, near = Math.min(2, c.d * .3);
      if (a.z < near && b.z < near) continue;
      for (const [q, o] of [[a, b], [b, a]]) if (q.z < near) { const t = (near - q.z) / (o.z - q.z); q.x += (o.x - q.x) * t; q.y += (o.y - q.y) * t; q.z = near; }
      const s = ends.map((q) => [(q.x / q.z * c.fx + c.ox) * .5 * W, (q.y / q.z * c.fy + c.oy) * .5 * H]);
      let dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1]; const L = Math.hypot(dx, dy);
      if (L < 1) continue;
      dx /= L; dy /= L;
      const g0 = Math.min(Q.gapA * px, L * .28), g1 = Math.min(Q.gapB * px, L * .28), thin = Q.gapB ? smooth(6 * px, 40 * px, L) : 1;
      const lean = Q.lean ? clamp(Math.pow(b.l / a.l, .55), .45, 1.5) : 1, sign = Q.warm ? -1 : 1;      // the nearer end is a little brighter, so the line shows which way it leans
      strip(s[0][0] + dx * g0, s[0][1] + dy * g0, s[1][0] - dx * g1, s[1][1] - dy * g1, dx, dy, 1.15 * px, sign * Q.ka * thin * lean, sign * Q.kb * thin / lean);
    }
    for (const B of beads) {
      const v = B.p.map((q, i) => q - c.pos[i]), z = dot(v, c.f); if (z < 1) continue;
      const x = dot(v, c.r) / z * c.fx * .5 * W, y = dot(v, c.u) / z * c.fy * .5 * H, e = 1.7 * px;
      strip(x - e, y, x + e, y, 1, 0, 2.6 * px, -B.k, -B.k);
    }
    if (!n) return;
    gl.useProgram(lines.pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, lbuf); gl.bufferData(gl.ARRAY_BUFFER, quad.subarray(0, n), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, n / 4);
    gl.disableVertexAttribArray(0);
  }

  // Clouds of the Milky Way: galactic longitude across (the far side of the sky in the middle), latitude up.
  const BW = 768, BH = 144, rest = () => new Promise((r) => requestAnimationFrame(() => r()));
  async function clouds() {
    const out = new Uint8Array(BW * BH), h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const noise = (x, y, n) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = ((i % n) + n) % n, b = (a + 1) % n; return (h(a, j) * (1 - f) + h(b, j) * f) * (1 - g) + (h(a, j + 1) * (1 - f) + h(b, j + 1) * f) * g; };
    const fbm = (x, y, n, k) => { let s = 0, a = .5; for (let i = 0; i < k; i++) { s += a * noise(x, y, n); x *= 2; y = y * 2 + 9.7; n *= 2; a *= .55; } return s; };
    let began = performance.now();
    for (let j = 0; j < BH; j++) {
      for (let i = 0; i < BW; i++) {
        if (!(i % 64) && performance.now() - began > 4) { await rest(); began = performance.now(); }      // a little in each frame, so nothing on screen stutters
        const l = (i + .5) / BW * 360 - 180, b = ((j + .5) / BH - .5) * 60, x = (i + .5) / BW, m = Math.exp(-((Math.abs(Math.abs(l) - 180) / 75) ** 2));     // l here is counted from the far side; m: near the centre of the galaxy
        const big = fbm(x * 14, b * .09 + 3, 14, 5), fine = fbm(x * 46, b * .30 + 40, 46, 5), wide = 5.0 + 5 * big + 3 * m, mid = (fbm(x * 9, 7, 9, 3) - .45) * 5;
        const body = Math.exp(-(((b - mid) / wide) ** 2)), dark = clamp((fbm(x * 30, b * .22 + 80, 30, 6) - .47) * 6, 0, 1) * Math.exp(-(((b - mid) / (wide * .6)) ** 2));
        out[j * BW + i] = 255 * clamp(body * (.12 + .75 * big + 1.1 * (fine - .42)) * (.62 + .38 * m) * (1 - .72 * dark), 0, 1);
      }
    }
    return out;
  }

  // ---- words for the labels
  const round = (v) => v < 100 ? Math.round(v) : v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100;
  const SIDE = { Betelgeuse: -1, Saiph: -1, Alnitak: -1, Meissa: -1, Alnilam: -1 };
  const facts = NAMED.map((s) => {
    const ly = s.pc * LY, exact = ly < 100, y = YEAR - ly, about = exact ? Math.floor(y) : y > 1000 ? Math.round(y / 10) * 10 : Math.round(y / 100) * 100;
    const year = about > 0 ? about : about - 1;
    const far = (exact ? "" : "About ") + round(ly).toLocaleString("en") + " light years from Earth";
    const left = "The light we see from Earth left " + (exact ? "in " + year : year >= 1000 ? "around " + year : year >= 500 ? "around the year " + year : "about " + round(ly).toLocaleString("en") + " years ago");
    return { name: s.name, ly: round(ly), year, exact, far, left };
  });
  const labels = facts.map((f) => ({ ...f, x: 0, y: 0, on: 0, word: 0, side: SIDE[f.name] || 1, prefer: SIDE[f.name] || 1 }));
  const sun = { name: "The Sun", ly: 0, year: NOW.getFullYear(), exact: true, far: "This is where we are", left: "It is an ordinary star. From far away it is too faint to see", x: 0, y: 0, on: 0, word: 0, side: 1, ring: 0 };
  labels.push(sun);

  function place(c, w, h, calm) {
    const T = c.T, show = smooth(5.98, 6.25, T) * (1 - smooth(8.95, 9.3, T)), taken = [], home = project(c, [0, 0, 0], w, h);
    // how bright a star is from here, in magnitudes: a name without a star to see would only float
    const seen = (s) => { const v = s.pos.map((q, i) => q - c.pos[i]), m = s.mag + 5 * Math.log10(Math.hypot(...v) / s.pc) - 2.5 * Math.log10(exposure(T)); return 1 - smooth(4.4, 5.0, m); };
    const free = (x0, y, wide, key) => x0 > 6 && x0 + wide < w - 6 && !taken.some((t) => !(key && t[3]) && x0 < t[0] + t[2] && x0 + wide > t[0] && Math.abs(y - t[1]) < 16);
    const all = labels.map((L, i) => {
      const q = project(c, L === sun ? [0, 0, 0] : NAMED[i].pos, w, h);
      L.x = q.x; L.y = q.y;
      L.on = q.z > 0 && q.x > 4 && q.x < w - 4 && q.y > 12 && q.y < h - 12 ? show : 0;
      if (L === sun) L.ring = smooth(7.2, 7.8, T);
      else L.on *= seen(NAMED[i]) * (i > 7 ? smooth(46, 70, Math.hypot(q.x - home.x, q.y - home.y)) * (1 - smooth(7.5, 7.8, T)) : 1);      // later only the stars with a line keep their names
      if (L.on) taken.push([q.x - 5, q.y, 10, 1]);              // words also stay off the other stars
      return L;
    });
    // the three stars in the words come first, and only another name can push theirs away
    const KEY = ["Betelgeuse", "Alnilam", "Bellatrix"];
    for (const L of all.filter((q) => KEY.includes(q.name)).concat(all.filter((q) => !KEY.includes(q.name)))) {
      const key = KEY.includes(L.name), wide = L.name.length * 8 + 6, at = (s) => s > 0 ? L.x + 9 : L.x - 9 - wide;
      let want = L.on, side = L === sun ? 1 : T > 7.4 ? -1 : L.prefer;       // seen from the side, the lines come from the right, so names stand on the left
      if (want && !free(at(side), L.y, wide, key)) { if (free(at(-side), L.y, wide, key)) side = -side; else want = 0; }
      if (side !== L.side) { if (L.word < .05 || calm) L.side = side; else want = 0; }   // fade out, change side, fade in
      if (want) taken.push([at(L.side), L.y, wide]);
      L.word = calm ? want : L.word + (want - L.word) * .14;
    }
  }

  const scene = {
    files: ["data/stars.bin", "data/stars-more.bin"].map((f) => base + f),
    ready: false,
    labels,                    // after each draw: {name, ly, year, far, left, x, y (CSS pixels), on (0..1, the dot),
                               //   word (0..1, the name: 0 where it would cover something), side (1 right, -1 left)}
    ly: 0,                     // how far the camera is from the Sun, light years
    async load(gl, level) {
      gone = false;
      const par = gl.getExtension("KHR_parallel_shader_compile");
      const P = build(gl, STAR_V, STAR_F, ["aPos", "aAbs", "aCol"]), Q = build(gl, LINE_V, LINE_F, ["a"]), M = build(gl, BAND_V, BAND_F, ["a"]);
      made = [P, Q, M]; spot = OutwardPoint.make(gl);
      const sets = await Promise.all([get("data/stars.bin")].concat(level === "light" ? [] : [get("data/stars-more.bin").catch(() => null)]));
      const mist = await clouds();
      await linked(gl, P, par); await linked(gl, Q, par); await linked(gl, M, par);
      if (gone) return;
      const all = sets.filter(Boolean), n = all.reduce((s, a) => s + a.n, 0), raw = new ArrayBuffer(n * 20), F = new Float32Array(raw), B = new Uint8Array(raw), table = [];
      for (let i = 0; i < 256; i++) table.push(tint(i / 255 * 2.6 - .4).map((v) => Math.round(v * 255)));
      let k = 0;
      for (const a of all) for (let i = 0; i < a.n; i++, k++) {
        F[k * 5] = a.pos[i * 3]; F[k * 5 + 1] = a.pos[i * 3 + 1]; F[k * 5 + 2] = a.pos[i * 3 + 2];
        F[k * 5 + 3] = a.mag[i] - 5 * Math.log10(a.pc[i] / 10);                       // true brightness: magnitude at 10 parsecs
        B.set(table[Math.round((a.bv[i] + .4) / 2.6 * 255)], k * 20 + 16);
      }
      buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, raw, gl.STATIC_DRAW);
      lbuf = gl.createBuffer(); tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null);
      sky = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sky); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, BW, BH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, mist);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindTexture(gl.TEXTURE_2D, null);
      stars = P; lines = Q; band = M; count = n; scene.count = n; scene.ready = true;
    },
    // Beyond the common contract: over = paint on top of what is there; goal = where the Sun must end (CSS pixels);
    // quiet = up to four boxes [left, top, right, bottom, how much] in CSS pixels where words stand: stars are dimmer there.
    draw(gl, o) {
      const { w, h, scale } = o, p = clamp(o.p, 0, 1), c = cam = scene.look(o), T = c.T, W = Math.round(w * scale), H = Math.round(h * scale);
      box = { w, h }; scene.ly = c.d * LY;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND);
      if (!o.over) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      if (!scene.ready) return;
      const show = smooth(5.3, 5.62, T) * (1 - smooth(9.55, 10.0, T));
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
      const haze = .26 * smooth(5.5, 6.2, T) * (1 - .5 * smooth(7.2, 8, T)) * (1 - smooth(8.9, 9.5, T));
      if (haze > .002) {
        const u = band.u; gl.useProgram(band.pr); gl.uniform3fv(u.uR, c.r); gl.uniform3fv(u.uU, c.u); gl.uniform3fv(u.uF, c.f); gl.uniform4f(u.uLens, c.fx, c.fy, c.ox, c.oy); gl.uniform1f(u.uShow, haze); gl.uniform1i(u.uT, 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sky); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(0); gl.bindTexture(gl.TEXTURE_2D, null);
      }
      drawLines(gl, c, w, h, scale);
      gl.useProgram(stars.pr);
      const u = stars.u, px = Math.max(scale, .8) * (w < 700 ? .92 : clamp(h / 900, .95, 1.35));
      const Q = new Float32Array(16), K = [0, 0, 0, 0];
      (o.quiet || []).slice(0, 4).forEach(([x0, y0, x1, y1, k], i) => { Q.set([(x0 + x1) / w - 1, 1 - (y0 + y1) / h, (x1 - x0) / w, (y1 - y0) / h], i * 4); K[i] = k; });
      gl.uniform3fv(u.uCam, c.pos); gl.uniform3fv(u.uR, c.r); gl.uniform3fv(u.uU, c.u); gl.uniform3fv(u.uF, c.f);
      gl.uniform4f(u.uLens, c.fx, c.fy, c.ox, c.oy); gl.uniform4fv(u["uQuiet[0]"], Q); gl.uniform4fv(u.uHush, K);
      gl.uniform1f(u.uGain, 26 * exposure(T)); gl.uniform1f(u.uShow, show * show); gl.uniform1f(u.uPx, px); gl.uniform1f(u.uCap, Math.min(64 * px, 120));
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 12); gl.vertexAttribPointer(2, 3, gl.UNSIGNED_BYTE, true, 20, 16);
      gl.drawArrays(gl.POINTS, 0, count);
      for (let i = 0; i < 3; i++) gl.disableVertexAttribArray(i);
      gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.disable(gl.BLEND);
      // the Orion Nebula, a small smudge in the sword, 1,340 light years away
      const neb = project(c, NEBULA, w, h), nk = 412 / Math.hypot(...NEBULA.map((v, i) => v - c.pos[i]));
      if (neb.z > 0) OutwardPoint.draw(gl, spot, W, H, scale, { x: neb.x, y: neb.y, core: 3.2 * nk, reach: 17 * nk, amp: .20 * smooth(5.6, 6.2, T) * (1 - smooth(9, 9.5, T)), halo: .35, white: 0, rgb: [1, .74, .80] });
      // the Sun: from close by the brightest point of all, then one star among many
      const home = project(c, [0, 0, 0], w, h), near = 1 - smooth(6.9, 7.9, T);
      if (home.z > 0) OutwardPoint.draw(gl, spot, W, H, scale, { x: home.x, y: home.y, core: .95 + 1.85 * near, reach: 12 + 78 * near, amp: smooth(5.5, 5.7, T) * (1 - smooth(9.75, 10, T)) * (.8 + .2 * near), halo: .06 + .20 * near, white: .9, rgb: [1, .92, .76] });
      place(c, w, h, o.calm);
    },
    /** The camera for this moment. A slow drift keeps the picture alive; it is far too small to change the sky at the start. */
    look(o) { const t = o.calm ? 0 : o.time || 0; return camera(clamp(o.p, 0, 1), { ...o, mx: (o.mx || 0) + Math.sin(t * .11) * .35, my: (o.my || 0) + Math.cos(t * .083) * .3 }); },
    /** Where the Sun stands on the screen, CSS pixels: the place where the scene before must end. */
    sunAt(o) { return project(scene.look(o), [0, 0, 0], o.w, o.h); },
    /** The labelled star under a point (CSS pixels), or null. `reach` is how near a tap must be. */
    pick(x, y, reach = 30) {
      let best = null, d = reach;
      for (const L of labels) { const q = Math.hypot(L.x - x, L.y - y); if (L.on > .3 && q < d) { d = q; best = L; } }
      return best;
    },
    dispose(gl) {
      gone = true; scene.ready = false;
      for (const P of made) gl.deleteProgram(P.pr);
      for (const x of [buf, lbuf, tri]) if (x) gl.deleteBuffer(x);
      if (sky) gl.deleteTexture(sky);
      OutwardPoint.drop(gl, spot); made = []; stars = lines = band = buf = lbuf = tri = sky = spot = null;
    },
    test: { decode, camera, project, far, NAMED, LINES },      // for stars-check.mjs
  };
  (window.OutwardScenes = window.OutwardScenes || {}).stars = scene;
})();
