/* Outward, scene "moon". The far side of the Moon at half phase, then the camera backs away and the Earth comes out from behind it.
   In the end the two shrink into one blue-white point, which the next scene takes over.
   Shapes, sizes and the distance to the Earth are true (units: Moon radii). Relief and shadows are baked from NASA's height map. */
(() => {
  "use strict";
  const base = new URL("moon-data/", document.currentScript.src).href;
  const D = Math.PI / 180, EARTH = 221.25, EARTH_R = 3.667;            // 384,400 km and 6,371 km in Moon radii
  const vec = (lon, lat) => [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  // These three must match the offline bake: where the Sun stands, the centre of the map, how far the map reaches.
  const SUN = vec(-108, 0.5), MZ = vec(170, 3), REACH = 2 * Math.sin(56 * D);
  const MX = unit(cross([0, 0, 1], MZ)), MY = cross(MZ, MX);
  const toMap = (v) => [dot(v, MX), dot(v, MY), dot(v, MZ)];

  const HEAD = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
  const VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
  const FS = HEAD + `
uniform sampler2D uRelief, uColour, uEarth;
uniform vec3 uCam, uR, uU, uF, uSun, uHome;   // map frame; uHome points to the Earth
uniform vec4 uLens;                           // Moon centre on screen (device px), focal length, 1 / focal length
uniform vec4 uBall;                           // Earth centre on screen, radius, light
uniform float uLight, uSeed, uShine;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 s=(gl_FragCoord.xy-uLens.xy)*uLens.w;
  vec3 ray=uF+uR*s.x+uU*s.y; float inv=inversesqrt(1.+dot(s,s)); ray*=inv;
  vec3 q=uCam-ray*dot(uCam,ray);                       // where the ray passes closest to the Moon's centre
  float d2=dot(q,q), d=sqrt(d2);
  float px=uLens.z*inv/max(length(uCam),1.);           // pixels per Moon radius
  float inside=clamp((1.-d)*px+.5,0.,1.);
  vec3 col=vec3(0.);

  vec2 e=(gl_FragCoord.xy-uBall.xy)/uBall.z;           // the Earth: a small picture, already lit from the same side
  vec3 home=texture2D(uEarth,clamp(e/2.1+.5,0.,1.),-.7).rgb;
  float er=length(e), day=clamp(e.x*1.6+.35,0.,1.);
  home=mix(vec3(dot(home,vec3(.3,.59,.11))),home,.80)*(.55+.45*day);              // a calmer blue, a softer line between day and night
  home+=vec3(.42,.66,1.)*exp(-pow((er-1.)*max(9.,uBall.z*.55),2.))*smoothstep(-.05,.6,e.x)*.55;     // the thin bright air on the lit side
  home*=step(max(abs(e.x),abs(e.y)),1.045)*uBall.w*(1.-inside);

  // The Moon. Worked out everywhere so the texture level never jumps at the edge.
  vec3 n=d<1.?q-ray*sqrt(1.-d2):q/d;
  float k=1./(1.+n.z);
  vec2 uv=.5+n.xy*sqrt(2.*k)*(.5/${REACH.toFixed(6)});
  vec3 rel=texture2D(uRelief,uv).rgb;
  vec3 alb=texture2D(uColour,uv).rgb;
  if(inside>0.){
    vec2 g=(rel.xy-.50196)*.9;
    vec3 tx=vec3(1.-n.x*n.x*k,-n.x*n.y*k,-n.x), ty=vec3(-n.x*n.y*k,1.-n.y*n.y*k,-n.y);
    vec3 N=normalize(n-tx*g.x-ty*g.y);
    float up=(rel.z-.5)*12.;                             // degrees the Sun stands above the local skyline
    float sun=smoothstep(-.27,.27,up);                  // the Sun is half a degree wide, so shadow edges are too
    float m0=max(dot(N,uSun),0.), m=max(dot(N,-ray),.03);
    alb*=alb; float a=dot(alb,vec3(.3,.59,.11));
    vec3 ground=alb*(.45+.55*a)*1.55;
    vec3 c=ground*sun*(.95*m0/(m0+m+.02)+.60*m0)*uLight;  // dusty ground: flat towards the limb, no shine
    float h0=max(dot(normalize(N+n),uHome),0.);
    c+=ground*vec3(.50,.72,1.)*(.35*h0+.65*h0/(h0+m*1.6+.35))*(.45+1.1*a)*.30*uShine;   // earthshine, only where the Earth is up; it falls off slowly
    col=c*inside;
  }
  col=1.-exp(-col*1.32);
  col=pow(col,vec3(.4545)); col=mix(col,col*col*(3.-2.*col),.38);   // print contrast
  col+=home+(hash(gl_FragCoord.xy+uSeed)-.5)/200.;
  gl_FragColor=vec4(col,1.);
}`;
  const SVS = `
attribute vec2 a; attribute vec2 b;
uniform vec3 uR,uU,uF; uniform vec4 uLens,uBall; uniform vec4 uDisc; uniform float uDim, uSky;
varying vec3 vC; varying float vR;
void main(){
  vec3 v=vec3(sqrt(max(0.,1.-dot(a,a))),a);
  float z=dot(v,uF); vec2 s=uLens.xy+vec2(dot(v,uR),dot(v,uU))/z*uLens.z;
  float mag=b.x*10.2-2., ci=b.y*2.55-.4;
  float e=pow(2.512,3.2-mag);                                        // light received
  float hide=step(uDisc.z+.5,distance(s,uDisc.xy))*step(uBall.z,distance(s,uBall.xy));
  float size=clamp(1.3+.85*pow(e,.33),1.5,4.2)*uDim;
  gl_Position=vec4(s/vec2(uDisc.w,uBall.w)*2.-1.,0.,1.); if(z<.2) gl_Position=vec4(3.,3.,0.,1.);
  gl_PointSize=size+1.5; vR=(size+1.5)*.5;
  vec3 tint=mix(vec3(.72,.82,1.),vec3(1.,.80,.58),clamp((ci+.1)/1.7,0.,1.));
  vC=tint*clamp(.10+.62*pow(e,.40),0.,1.)*hide*uSky;
}`;
  const SFS = HEAD + `varying vec3 vC; varying float vR; void main(){ float r=length(gl_PointCoord-.5)*2.*vR; gl_FragColor=vec4(vC*exp(-r*r*1.5/max(.5,(vR-.75)*(vR-.75))),1.); }`;

  const files = { relief: base + "relief.jpg", colour: base + "colour.jpg", earth: base + "earth.jpg", stars: base + "stars.bin" };
  let moon, dots, spot, U, V, tri, pts, count = 0, tex = {}, turn = 0;            // turn: a load that was disposed of, or overtaken, stops

  function program(gl, vs, fs, names) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
    names.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    return p;
  }
  async function picture(url, size) {
    const r = await fetch(url); if (!r.ok) throw new Error("Moon scene: " + url + " " + r.status);
    const blob = await r.blob();
    const o = { colorSpaceConversion: "none", premultiplyAlpha: "none", imageOrientation: "flipY" };
    if (size) Object.assign(o, { resizeWidth: size, resizeHeight: size, resizeQuality: "high" });
    try { return { img: await createImageBitmap(blob, o), flip: false }; }
    catch { const img = new Image(); img.src = URL.createObjectURL(blob); await img.decode(); URL.revokeObjectURL(img.src); return { img, flip: true }; }
  }
  const breath = () => new Promise((r) => setTimeout(r, 24));
  function texture(gl, { img, flip }, sharp) {
    const t = gl.createTexture(), an = gl.getExtension("EXT_texture_filter_anisotropic");
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (an && sharp) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, sharp);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (img.close) img.close();
    return t;
  }

  // home: where the point that Earth and Moon end in must stand (CSS pixels), and how much of it this scene still draws. sky: brightness of the stars.
  function paint(gl, { W, H, w, h, p, time = 0, calm = false, yaw = 0, pitch = 0, mx = 0, my = 0, home = null, sky = 1 }) {
    const k = W / w, tall = ease(1.15, 0.7, w / h);
    p = Math.min(1, Math.max(0, p));
    // Distance grows by a steady share of itself, faster and faster: the Moon only ever shrinks, and near the end the Earth follows it into one point.
    const far = Math.exp(Math.log(3.75) + 5.2 * (0.2 * p + 0.8 * p ** 4) + 7.2 * (Math.max(0, p - 0.64) / 0.205) ** 2);
    const gone = ease(0.66, 0.86, p);
    scene.km = Math.min(384400 + 1737.4 * far, 1.4e9);                    // from the Earth, along the line through the Moon
    const f = (tall * 1.55 * Math.min(w * 1.45, h) + (1 - tall) * 2.25 * Math.min(h, w * 0.62)) * k;
    // The camera swings a little as it leaves, so the Earth comes out from behind the dark edge.
    const swing = 1 - (1 - Math.min(1, p / 0.62)) ** 3, idle = calm ? 0 : Math.sin(time * 0.11) * 0.25;
    const lon = 179 - swing * (16.5 - 8 * tall) * (1 - 0.6 * gone) + (idle + mx * 0.9) * (1 - gone) + yaw / D, lat = 1 + swing * (4 + 10 * tall) * (1 - 0.6 * gone) + my * 0.6 * (1 - gone) + pitch / D;
    const dir = vec(lon, Math.max(-60, Math.min(60, lat))), F = dir.map((x) => -x);
    const R = unit(cross(F, [0, 0, 1])), Up = cross(R, F), cam = dir.map((x) => x * far);
    let cx = W * (0.5 + (1 - tall) * (0.17 - 0.11 * (1 - ease(0.12, 0.42, p)) - 0.12 * ease(0.45, 1, p)) + 0.05 * tall) - mx * 6 * k, cy = H * (0.5 + 0.10 * tall) + my * 4 * k;
    if (home) { const g = ease(0.64, 0.85, p); cx += (home.x * k - cx) * g; cy += (H - home.y * k - cy) * g; }
    const toE = [EARTH - cam[0], -cam[1], -cam[2]], zE = dot(toE, F), ex = cx + dot(toE, R) / zE * f, ey = cy + dot(toE, Up) / zE * f, eR = f * EARTH_R / zE;
    const light = ease(0, 0.13, p);
    const disc = f / Math.sqrt(far * far - 1);

    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
    gl.useProgram(moon);
    gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    [["uRelief", tex.relief], ["uColour", tex.colour], ["uEarth", tex.earth]].forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U[n], i); });
    gl.uniform3fv(U.uCam, toMap(cam)); gl.uniform3fv(U.uR, toMap(R)); gl.uniform3fv(U.uU, toMap(Up)); gl.uniform3fv(U.uF, toMap(F));
    gl.uniform3fv(U.uSun, toMap(SUN)); gl.uniform3fv(U.uHome, toMap([1, 0, 0]));
    gl.uniform4f(U.uLens, cx, cy, f, 1 / f); gl.uniform4f(U.uBall, ex, ey, Math.max(eR, 0.5), light * ease(0.5, 1.3, eR / k));
    gl.uniform1f(U.uLight, light * ease(0.35, 1.1, disc / k)); gl.uniform1f(U.uShine, light * (1 - ease(0.52, 0.78, p))); gl.uniform1f(U.uSeed, calm ? 0 : (time * 7) % 61);
    // Only the two squares that hold something are painted; the rest of the sky stays black.
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
    for (const [x, y, r] of light > 0 ? [[ex, ey, eR * 1.05], [cx, cy, disc]] : []) {
      const x0 = Math.max(0, Math.floor(x - r - 2)), y0 = Math.max(0, Math.floor(y - r - 2)), x1 = Math.min(W, Math.ceil(x + r + 2)), y1 = Math.min(H, Math.ceil(y + r + 2));
      if (x1 > x0 && y1 > y0) { gl.scissor(x0, y0, x1 - x0, y1 - y0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    }
    gl.disable(gl.SCISSOR_TEST);

    gl.useProgram(dots);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, pts); gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 2, gl.SHORT, true, 6, 0); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 6, 4);
    gl.uniform3fv(V.uR, R); gl.uniform3fv(V.uU, Up); gl.uniform3fv(V.uF, F);
    gl.uniform4f(V.uLens, cx, cy, f, 1 / f); gl.uniform4f(V.uBall, ex, ey, eR, H); gl.uniform4f(V.uDisc, cx, cy, disc, W); gl.uniform1f(V.uDim, Math.max(1, k * 0.9)); gl.uniform1f(V.uSky, sky);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.disable(gl.BLEND); gl.disableVertexAttribArray(1); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    // Too small to be a ball: a point, as bright as before. First two points, side by side, then one.
    const left = home ? home.k : 1;
    OutwardPoint.draw(gl, spot, W, H, k, { x: ex / k, y: h - ey / k, core: 1.75, reach: 34, amp: ease(4.5, 1.2, eR / k) * light * left, halo: 0.17, rgb: [0.74, 0.86, 1] });
    OutwardPoint.draw(gl, spot, W, H, k, { x: cx / k, y: h - cy / k, core: 0.95, reach: 6, amp: 0.62 * ease(3, 0.8, disc / k) * ease(0.6, 2.5, Math.hypot(ex - cx, ey - cy) / k) * light * left, halo: 0, rgb: [1, 0.97, 0.92] });
    for (let i = 2; i >= 0; i--) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
  }

  const scene = {
    files: Object.values(files), ready: false, km: 384400,
    async load(gl, level, isPhone) {
      const mine = ++turn, alive = () => mine === turn;
      const light = level === "light", par = gl.getExtension("KHR_parallel_shader_compile");
      moon = program(gl, VS, FS, ["a"]); dots = program(gl, SVS, SFS, ["a", "b"]); spot = OutwardPoint.make(gl);
      const [relief, colour, earth, stars] = await Promise.all([
        picture(files.relief, light || isPhone ? 0 : 2048), picture(files.colour), picture(files.earth),
        fetch(files.stars).then((r) => { if (!r.ok) throw new Error("Moon scene: stars " + r.status); return r.arrayBuffer(); })]);
      if (!alive()) return;
      tex.relief = texture(gl, relief, light ? 0 : 4); await breath(); if (!alive()) return;
      tex.colour = texture(gl, colour, light ? 0 : 4); await breath(); if (!alive()) return;
      tex.earth = texture(gl, earth, 0);
      tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      pts = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pts); gl.bufferData(gl.ARRAY_BUFFER, stars, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null);
      count = Math.floor(stars.byteLength / 6); if (light) count = Math.floor(count / 2);      // brightest first
      if (par) while (alive() && !gl.isContextLost() && !(gl.getProgramParameter(moon, par.COMPLETION_STATUS_KHR) && gl.getProgramParameter(dots, par.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 40));
      if (!alive() || gl.isContextLost()) return;
      for (const p of [moon, dots, spot.pr]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Moon scene shader: " + gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join("\n"));
      const find = (p, l) => Object.fromEntries(l.map((n) => [n, gl.getUniformLocation(p, n)]));
      U = find(moon, ["uRelief", "uColour", "uEarth", "uCam", "uR", "uU", "uF", "uSun", "uHome", "uLens", "uBall", "uLight", "uSeed", "uShine"]);
      V = find(dots, ["uR", "uU", "uF", "uLens", "uBall", "uDisc", "uDim", "uSky"]);
      // One tiny hidden frame, so the graphics driver does its first-use work now and not while the visitor scrolls.
      const t = gl.createTexture(), fb = gl.createFramebuffer();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 8, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      scene.ready = true; paint(gl, { W: 8, H: 8, w: 8, h: 8, p: 0.3, calm: true });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t);
    },

    draw(gl, view) {
      if (!scene.ready) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      paint(gl, { ...view, W: gl.drawingBufferWidth, H: gl.drawingBufferHeight });
    },

    dispose(gl) {
      turn++; scene.ready = false;
      for (const t of Object.values(tex)) gl.deleteTexture(t);
      for (const b of [tri, pts]) if (b) gl.deleteBuffer(b);
      for (const p of [moon, dots]) if (p) gl.deleteProgram(p);
      OutwardPoint.drop(gl, spot); spot = null;
      tex = {}; tri = pts = moon = dots = null; count = 0;
    },
  };
  (window.OutwardScenes = window.OutwardScenes || {}).moon = scene;
})();
