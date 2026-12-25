/* Saturn from behind: the Sun is hidden by the planet and shines through the rings.
   One shader works out the ball, the rings, both shadows and the thin lit air. No models, no loops.
   At the end planet, Earth and Sun draw together into one point, which the star scene takes over.
   Lengths are in Saturn's equatorial radii (60,268 km); y is Saturn's north pole; the Sun stands 20 degrees south of the rings. */
(() => {
  "use strict";
  const base = new URL(".", document.currentScript.src).href;
  const files = ["saturn-data/rings.png", "saturn-data/bands.png", "saturn-data/stars.bin"];

  const VS = "attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}";
  const FS = `
uniform vec3 uCam, uR, uU, uF;     // camera place, right, up, forward
uniform vec4 uLens;                // half width, half height (tangents), centre shift x, y
uniform vec3 uK;                   // size of one pixel (tangent), brightness, how much of the Sun is clear of the planet
uniform vec3 uE;                   // the bright spot where the Sun touches the edge (strength, 1 / width squared); faint outer rings
uniform sampler2D uRing, uBand;
varying vec2 v;
const vec3 S = vec3(0.,-.34202,-.93969);      // towards the Sun
const vec3 Q = vec3(1.,1.10861,1.);           // makes the flattened planet a unit ball
const vec3 WARM = vec3(1.,.86,.66);

float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }

// how thick the rings are at radius r (x) and how much fine dust they hold (y); w = width of a pixel there
vec2 ring(float r,float w){
  float x=(r-1.22)/1.14, s=clamp(w*.8,.0004,.4);
  float in1=clamp(x/s+.5,0.,1.)*clamp((1.-x)/s+.5,0.,1.);            // the two edges are as soft as one pixel
  if(in1<=0.) return vec2(0.);
  vec2 q=RINGTEX(uRing,vec2(x,.5),log2(max(1.,w*2950.))).rg;
  return vec2(4.*q.x*q.x,q.y)*in1; }

// sunlight left after the rings, for a place on the ball or in its air
float sunThroughRings(vec3 q,float w){
  float t=q.y*2.92380;
  if(t<=0.) return 1.;
  return exp(-ring(length(q.xz+S.xz*t),w*3.).x*2.9238); }

void main(){
  vec3 rd=normalize(uF+uR*(v.x*uLens.x-uLens.z)+uU*(v.y*uLens.y-uLens.w));
  float pix=uK.x, toSun=dot(rd,S);

  // ---- the ball, in the space where it is round
  vec3 o=uCam*Q, d=rd*Q; float il=1./length(d); d*=il;
  float tm=-dot(o,d); vec3 near=o+d*tm; float b=length(near), ts=tm*il;   // closest place to the centre
  float pw=pix*max(ts,.2);                                              // a pixel's width there
  float body=tm>0.?1.-smoothstep(-.6,.6,(b-1.)/pw):0.;
  vec3 c=vec3(0.); float through=1.;

  // ---- the rings
  float rt=-uCam.y/rd.y; vec3 rq=uCam+rd*rt; float rr=length(rq.xz);
  vec3 rc=vec3(0.); float rT=1.;
  if(rt>0.&&rr>1.05&&rr<9.){
    float mu=max(abs(rd.y),.012), al=dot(rd.xz,rq.xz)/rr/mu, w=rt*pix*sqrt(1.+al*al);
    vec2 k=ring(rr,w);
    rT=exp(-k.x/mu);
    // light scattered once on its way through the layer
    float dm=mu-.34202;
    float pass=abs(dm)<.006?k.x*2.92380*exp(-k.x*2.92380):.34202/dm*(rT-exp(-k.x*2.92380));
    float fw=1.-toSun;                                   // 0 when looking straight at the Sun
    float small=.0007/(fw*fw+.0007)+.05;                 // fine grains throw light forward
    float veil=exp(-pow((rr-3.95)*(rr<3.95?1.6:.55),2.))+.8*exp(-pow((rr-2.83)/.045,2.));   // the faint E and G rings
    float inner=1.-smoothstep(1.5,1.56,rr), gap=smoothstep(1.945,1.955,rr)*(1.-smoothstep(2.02,2.03,rr));
    vec3 ice=mix(vec3(1.,.86,.66),vec3(1.,.92,.79),smoothstep(1.9,2.1,rr));
    ice=mix(ice,vec3(.97,.88,.76),inner);
    float two=rq.x*rq.z/(rr*rr);                          // the A ring is a little brighter on two sides: its grains line up in long clumps
    rc=ice*pass*(.52+2.6*small)*(1.+.55*small*(inner+gap))*(1.+.30*two*smoothstep(2.02,2.05,rr));
    rc+=vec3(1.,.86,.70)*smoothstep(1.08,1.235,rr)*(1.-smoothstep(1.235,1.25,rr))*.10*small/max(mu,.1)*.34;   // the faint innermost ring
    rc+=ice*vec3(1.,.80,.58)*(1.-rT)*.045*smoothstep(1.,2.4,k.x);      // the thick ring still lets a little through
    rc+=vec3(1.,.95,.88)*k.y*(.30+1.5*small)*min(1.,.1/mu+.55);
    rc+=vec3(.55,.72,1.)*veil*.0013*(small+.10)/max(mu,.08)*uE.z;
    // the planet's shadow
    vec3 sq=rq*Q, sd=S*Q; sd*=1./length(sd);
    float m=dot(sq,sd), e=length(sq-sd*m)-1.;
    float sw=.0025+w*.7, lit=m>0.?1.:smoothstep(-sw,sw,e);
    float dusk=m>0.?1.:clamp(e/.03,0.,1.);
    rc*=lit*mix(vec3(1.,.58,.30),vec3(1.),dusk);
    rc+=ice*(1.-rT)*.0011*(1.-lit);
  }
  float front=rt>0.&&rt<ts?1.:0.;

  // ---- the lit air at the edge, and clouds
  vec3 en=normalize(near)/1.; vec3 eq=en/Q;                     // place on the edge
  vec3 nn=normalize(eq*Q*Q); float su=dot(nn,S);
  float high=max(b-1.,0.);
  float H=.0036+pw*.45;
  if(tm>0.&&high<.14){
    float ex=exp(6.5*min(su,0.))*(1.+1.6*smoothstep(-.02,.25,su));
    float shade=sunThroughRings(eq*(1.+min(high,.01)),max(.004,pw));
    float thin=exp(-high/H), deep=body>0.?exp(-max(1.-b,0.)/(H*.55+.0005)):1.;
    vec3 air=mix(vec3(1.,.93,.82),vec3(1.,.74,.42),exp(-high/(H*.55)));
    vec3 so=rd-S; float touch=uE.x*exp(-dot(so,so)*uE.y);         // where the Sun goes down
    c+=vec3(1.,.93,.80)*touch*(thin*deep*7.+exp(-high/.012)*.55*(1.-body));
    float keep=.0036/H;                                         // a thinner line when it is far away stays as bright in total
    c+=air*ex*shade*thin*deep*2.3*mix(1.,keep,.45);
    c+=vec3(1.,.80,.56)*ex*mix(.35,1.,shade)*(exp(-high/.020)*.050+exp(-high/.055)*.012)*(1.-high/.14)*(1.-high/.14)*(1.-body);
  }
  if(body>0.){
    float th=tm-sqrt(max(1.-b*b,0.)); vec3 q=o+d*th; vec3 p=q/Q, n=normalize(q*Q);
    vec3 bands=texture2D(uBand,vec2(asin(clamp(q.y,-1.,1.))/3.14159+.5,.5)).rgb; bands*=bands;
    float sun=dot(n,S), face=max(-dot(n,rd),0.);
    // sunlit clouds, only seen before the Sun goes behind
    float day=smoothstep(-.05,.16,sun)*(.04+max(sun,0.));
    vec3 cloud=vec3(0.);
    if(sun>-.06) cloud=bands*WARM*day*sunThroughRings(p,max(pw/max(face,.06),.002))*2.7;
    // night: light sent down by the rings; strong in the south, where their bright face shows, weak in the north
    float lat=abs(n.y), side=abs(n.x)/max(sqrt(1.-lat*lat),.05);
    float see=smoothstep(.0,.30,lat)*(1.-smoothstep(.42,.93,lat));
    float glow=see*(.16+.84*smoothstep(.05,1.,side))*(n.y<0.?.200:.060);
    cloud+=bands*vec3(1.,.80,.55)*(glow+.0030)*(.35+.65*face);
    c+=cloud*body;
    through*=1.-body;
  }
  // ---- put the rings in front of the ball or behind it
  if(front>.5){ c=c*rT+rc; through*=rT; }
  else { c+=rc*(1.-body); through*=mix(rT,1.,body); }
  // ---- the Sun itself: a point, ten times farther than we are used to
  if(uK.z>0.&&toSun>.96){
    vec3 so=rd-S; float a2=dot(so,so), a=a2/(.00081*.00081), clear=smoothstep(-1.,2.,(b-1.)/pw)*(rT*.98+.02);
    float win=max(0.,1.-a2/.075); win*=win; win*=win;
    c+=vec3(1.,.93,.80)*uK.z*60.*exp(-a/7.)*clear;                                    // the disc, far too bright for the picture
    c+=(vec3(1.,.86,.62)*1.3/(1.+a/70.)+vec3(1.,.74,.42)*.040/(1.+a/6500.))*uK.z*win*mix(.45,1.,clear);        // light scattered in the lens, smooth on all sides
  }
  c=1.-exp(-c*uK.y);
  c=pow(c,vec3(.56,.565,.575));
  c+=(hash(gl_FragCoord.xy)-.5)/200.*min(1.,.3+c.g*8.);
  gl_FragColor=vec4(c,mix(1.,through,min(1.,uK.y))); }`;

  const SV = `
attribute vec3 a; attribute vec2 b;
uniform vec3 uR, uU, uF; uniform vec4 uLens; uniform vec2 uP;   // point scale, brightness
varying vec4 c;
void main(){
  float z=dot(a,uF), m=b.x*255./28.-2., t=b.y*2.8333-.5;
  if(z<.05){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; c=vec4(0.); return; }
  gl_Position=vec4((dot(a,uR)/z+uLens.z)/uLens.x,(dot(a,uU)/z+uLens.w)/uLens.y,0.,1.);
  float f=pow(10.,-.2*(m-3.));
  gl_PointSize=uP.x*clamp(1.5+1.5*f,1.9,4.6);
  vec3 k=mix(vec3(.74,.84,1.),vec3(1.,.96,.90),smoothstep(-.1,.6,t)); k=mix(k,vec3(1.,.76,.52),smoothstep(.7,1.7,t));
  c=vec4(k,min(.95,.62*f)*uP.y); }`;
  const SF = "varying vec4 c;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);gl_FragColor=vec4(c.rgb*c.a*exp(-r*2.6)*step(r,1.),1.);}";
  const HEAD = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";

  // ---- the camera's path; p is 0..1 through the scene
  const A = [0, 0.34202, 0.93969], UP = [0, 0.93969, -0.34202];           // away from the Sun; across it
  const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const norm = (a) => { const l = Math.hypot(...a); return a.map((q) => q / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mixv = (a, b, s, t) => a.map((q, i) => q * s + b[i] * t);

  // Turn the camera so that direction d appears at place (x, y) of the picture (-1..1), without rolling it.
  function steer(c, d, x, y) {
    const a = norm([x * c.lens[0] - c.lens[2], y * c.lens[1] - c.lens[3], 1]), b = [dot3(d, c.R), dot3(d, c.U), dot3(d, c.F)];      // where it should be, where it is
    const v = cross(a, b), w = 1 / (1 + dot3(a, b)), rot = (q) => { const k = cross(v, q), m = cross(v, k); return q.map((z, i) => z + k[i] + m[i] * w); };
    const axis = (q) => { const r = rot(q); return [0, 1, 2].map((i) => c.R[i] * r[0] + c.U[i] * r[1] + c.F[i] * r[2]); };
    const R = axis([1, 0, 0]), U = axis([0, 1, 0]), F = axis([0, 0, 1]); c.R = R; c.U = U; c.F = F; return c;
  }
  const seenAt = (c, d) => { const z = dot3(c.F, d); return [(dot3(c.R, d) / z + c.lens[2]) / c.lens[0], (dot3(c.U, d) / z + c.lens[3]) / c.lens[1]]; };
  const HOLD = 0.248;                                      // here the Sun touches the planet; until then it hardly moves on the screen
  const TO_SUN = [0, -0.34202, -0.93969];
  function view(s) {
    const c = path(s), p = c.p;
    if (p < 0.31) {
      const q = seenAt(path({ ...s, p: HOLD }), TO_SUN), now = seenAt(c, TO_SUN), k = ease(0.16, 0.31, p), come = 1 - ease(-0.02, 0.10, p), rest = 1 - ease(0, HOLD, p);
      const x = q[0] + come * (1.25 + 0.6 * c.tall) + rest * 0.10, y = q[1] + come * 1.15 - rest * 0.08;
      steer(c, TO_SUN, x + (now[0] - x) * k, y + (now[1] - y) * k);
    }
    return c;
  }
  function path(s) {
    const p = Math.min(1, Math.max(0, s.p)), asp = s.w / s.h, tall = ease(1.15, 0.6, asp), far = Math.max(0, (p - 0.52) / 0.48);
    const drift = s.calm ? 0 : Math.sin(s.time * 0.11) * 0.022;
    const dist = 2.15 * Math.exp(2.08 * p + 2.52 * far * far * far + 839 * Math.max(0, p - 0.70) ** 3.4) * (1 + 0.32 * tall);
    const across = -0.30 - 0.16 * p + drift + (s.mx || 0) * 0.10, over = 0.34 + 1.75 * Math.pow(1 - ease(0, 0.50, p), 1.6) + (s.my || 0) * 0.07;
    const cam = [0, 1, 2].map((i) => A[i] * dist + UP[i] * over + (i ? 0 : across));
    let F = norm(cam.map((q) => -q)), R = norm(cross(F, [0, 1, 0])), U = cross(R, F);
    // it starts looking past the planet and turns to it as it leaves
    const open = 1 - ease(-0.06, 0.37, p), pan = -(1.02 - 0.12 * tall) * open - (s.yaw || 0), tip = 0.62 * open + (s.pitch || 0);
    let F2 = mixv(F, R, Math.cos(pan), Math.sin(pan)); R = cross(F2, U); F = mixv(F2, U, Math.cos(tip), Math.sin(tip)); U = cross(R, F);
    const roll = -0.20 + 0.05 * p, R2 = mixv(R, U, Math.cos(roll), Math.sin(roll)); U = mixv(U, R, Math.cos(roll), -Math.sin(roll)); R = R2;
    const hy = Math.max(0.364, 0.285 / asp), hx = hy * asp;
    const lens = [hx, hy, hx * 0.17 * (1 - tall), hy * (0.15 + 0.13 * tall)];
    if (s.goal) { const g = ease(0.69, 0.845, p); lens[2] += ((s.goal.x / s.w * 2 - 1) * hx - lens[2]) * g; lens[3] += ((1 - s.goal.y / s.h * 2) * hy - lens[3]) * g; }    // it ends where the star scene has the Sun
    return { cam, R, U, F, lens, pix: 2 * hy / s.h, over, dist, p, tall };
  }

  // How close the line from the camera to the Sun passes to the planet: above 1 the Sun is clear, below 1 it has gone behind.
  function sunPass(cam) {
    const o = [cam[0], cam[1] * 1.10861, cam[2]], d = norm([0, A[1] * -1.10861, -A[2]]), t = -(o[0] * d[0] + o[1] * d[1] + o[2] * d[2]);
    return t < 0 ? 9 : Math.hypot(...o.map((q, i) => q + d[i] * t));
  }

  const EARTH = [-0.09979, -0.37442, -0.92184];                            // towards the Earth, near its widest distance from the Sun, along the Earth's own orbit
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let P = null, SP = null, BP = null, spot = null, small = null, par = null, ring, band, quad, stars, count = 0, U = {}, SU = {}, gone = false;
  const Scene = {
    files: files.map((f) => "scenes/" + f), ready: false,
    km: 1.41e9, earth: { x: 0, y: 0, show: 0 },             // distance from the Earth; place of the Earth in CSS pixels, and how visible a mark should be
    async load(gl, level) {
      gone = false; Scene.ready = false;
      par = gl.getExtension("KHR_parallel_shader_compile");
      const lod = gl.getExtension("EXT_shader_texture_lod");
      const make = (vs, fs, names) => {
        const pr = gl.createProgram();
        const list = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); return s; });
        names.forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr); pr.parts = list; return pr;
      };
      P = make(VS, (lod ? "#extension GL_EXT_shader_texture_lod : enable\n#define RINGTEX texture2DLodEXT\n" : "#define RINGTEX(s,u,l) texture2D(s,u)\n") + HEAD + FS, ["a"]);
      SP = make(SV, HEAD + SF, ["a", "b"]);
      BP = make("attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}", "precision mediump float;uniform sampler2D t;varying vec2 v;void main(){vec2 q=abs(v-.5)*2.;float k=1.-smoothstep(.9,1.,max(q.x,q.y));vec4 c=texture2D(t,v);gl_FragColor=vec4(c.rgb*k,mix(1.,c.a,k));}", ["a"]);
      spot = OutwardPoint.make(gl);
      const get = async (f) => { const r = await fetch(base + f); if (!r.ok) throw new Error(f + " " + r.status); return r; };
      const pic = async (f) => { const i = new Image(); i.src = URL.createObjectURL(await (await get(f)).blob()); await i.decode(); URL.revokeObjectURL(i.src); return i; };
      const [ri, ba, st] = await Promise.all([pic(files[0]), pic(files[1]), get(files[2]).then((r) => r.arrayBuffer())]);
      for (const pr of [P, SP, BP, spot.pr]) while (par && !gl.isContextLost() && !gl.getProgramParameter(pr, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 30));
      if (gone) return;
      for (const pr of [P, SP, BP]) if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error("Saturn: " + pr.parts.map((s) => gl.getShaderInfoLog(s)).join(" "));
      const tex = (im) => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL); return t;
      };
      ring = tex(ri); band = tex(ba);
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      count = st.byteLength >> 3; stars = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, stars); gl.bufferData(gl.ARRAY_BUFFER, st, gl.STATIC_DRAW);
      // Small Saturn is painted here four times larger and then scaled down, so its rings never turn into steps.
      small = { t: gl.createTexture(), f: gl.createFramebuffer(), n: 512 };
      gl.bindTexture(gl.TEXTURE_2D, small.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, small.n, small.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small.t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
      U = {}; for (const k of ["uCam", "uR", "uU", "uF", "uLens", "uK", "uE", "uRing", "uBand"]) U[k] = gl.getUniformLocation(P, k);
      SU = {}; for (const k of ["uR", "uU", "uF", "uLens", "uP"]) SU[k] = gl.getUniformLocation(SP, k);
      Scene.ready = true;
    },
    // Beyond the common contract: over = paint on top of what is there; sky = brightness of its own stars; goal = where the last point must stand (CSS pixels);
    // point = how much of the first point (the Earth) this scene draws, while the Moon scene still draws the rest.
    draw(gl, s) {
      if (!Scene.ready) return;
      const c = view(s), p = c.p, scale = s.scale || 1, W = Math.round(s.w * scale), H = Math.round(s.h * scale), sky = s.sky === undefined ? 1 : s.sky;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND);
      if (!s.over) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      const o = c.cam.map((q, i) => q * [1, 1.10861, 1][i]);
      if (sky > 0.004) {
        gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(SP); gl.bindBuffer(gl.ARRAY_BUFFER, stars);
        gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(0, 3, gl.SHORT, true, 8, 0); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 8, 6);
        gl.uniform3fv(SU.uR, c.R); gl.uniform3fv(SU.uU, c.U); gl.uniform3fv(SU.uF, c.F); gl.uniform4fv(SU.uLens, c.lens); gl.uniform2f(SU.uP, Math.max(1, scale), sky);
        gl.drawArrays(gl.POINTS, 0, count);
        gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(0);
      }
      // The Earth: a point beside the Sun, behind the rings. It is where the Moon scene left it, then at its true place; at the end it falls into the Sun's own point.
      const e = Scene.earth, place = Scene.earthAt(s, c); e.x = place.x; e.y = place.y;
      OutwardPoint.draw(gl, spot, W, H, scale, { x: e.x, y: e.y, core: 1.75 - 0.75 * ease(0.3, 0.5, p), reach: 34 - 22 * ease(0.3, 0.5, p), amp: (s.point === undefined ? 1 : s.point) * (1 - 0.15 * ease(0.3, 0.5, p)), halo: 0.17 - 0.07 * ease(0.3, 0.5, p), rgb: [0.74, 0.86, 1] });

      const pass = sunPass(c.cam), clear = ease(0.998, 1.012, pass), half = 2.9 / c.dist / c.lens[1] * s.h / 2;      // half the width of the rings on the screen, CSS pixels
      const paint = (lens, pix, w, h) => {
        gl.viewport(0, 0, w, h); gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, band); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ring);
        gl.uniform1i(U.uRing, 0); gl.uniform1i(U.uBand, 1);
        gl.uniform3fv(U.uCam, c.cam); gl.uniform3fv(U.uR, c.R); gl.uniform3fv(U.uU, c.U); gl.uniform3fv(U.uF, c.F); gl.uniform4fv(U.uLens, lens);
        gl.uniform3f(U.uK, pix, 1.55 * (1 - 0.42 * ease(0.45, 0.8, p)), clear);
        gl.uniform3f(U.uE, ease(1.06, 1.0, pass) * ease(0.80, 0.995, pass), 60 + 500 * ease(1, 0.82, pass), 1 - ease(16, 28, c.dist));
        gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      };
      if (half > 0.35) {
        if (half * 2 * scale * 1.5 > small.n) { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); paint(c.lens, c.pix / scale, W, H); }
        else {
          const m = [c.lens[2] / c.lens[0], c.lens[3] / c.lens[1]], b = Math.max(6, half * 1.12), kx = b * 2 / s.w, ky = b * 2 / s.h;            // the square that holds it
          gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, small.f);
          paint([c.lens[0] * kx, c.lens[1] * ky, c.lens[2] - m[0] * c.lens[0], c.lens[3] - m[1] * c.lens[1]], c.pix * b * 2 / small.n, small.n, small.n);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, small.t); gl.generateMipmap(gl.TEXTURE_2D);
          const x0 = ((m[0] + 1) / 2 * s.w - b) * scale, y0 = ((m[1] + 1) / 2 * s.h - b) * scale;
          gl.viewport(Math.round(x0), Math.round(y0), Math.round(b * 2 * scale), Math.round(b * 2 * scale)); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.SRC_ALPHA);
          gl.useProgram(BP); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(0); gl.bindTexture(gl.TEXTURE_2D, null);
        }
      }
      gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.viewport(0, 0, W, H);
      // the mark waits until the Earth has come out from behind the rings: the closest pass of the line towards it
      const l = norm(EARTH.map((q, i) => q * [1, 1.10861, 1][i])), t = -dot3(o, l);
      e.show = p > 0.4 ? ease(2.2, 2.7, Math.hypot(...o.map((q, i) => q + l[i] * t))) * (1 - ease(0.84, 0.875, p)) : 0;
      Scene.km = 1.41e9 + c.dist * 60268;
    },
    /** Where the first point (the Earth) stands, CSS pixels. The Moon scene ends there. */
    earthAt(s, c = view(s)) {
      const put = (v, d) => { const at = seenAt(v, d); return { x: (at[0] + 1) * 0.5 * s.w, y: (1 - at[1]) * 0.5 * s.h }; };
      const p = c.p, near = ease(0.835, 0.905, p), e = put(c, near ? norm(EARTH.map((q, i) => q + (TO_SUN[i] - q) * near)) : EARTH);
      if (p > 0.12) return e;
      const g = put(view({ ...s, p: 0.11, goal: null }), EARTH), k = ease(0.03, 0.115, p); return { x: g.x + (e.x - g.x) * k, y: g.y + (e.y - g.y) * k };
    },
    dispose(gl) {
      gone = true; Scene.ready = false;
      for (const t of [ring, band]) if (t) gl.deleteTexture(t);
      for (const b of [quad, stars]) if (b) gl.deleteBuffer(b);
      for (const pr of [P, SP, BP]) if (pr) { pr.parts.forEach((x) => gl.deleteShader(x)); gl.deleteProgram(pr); }
      OutwardPoint.drop(gl, spot); if (small) { gl.deleteTexture(small.t); gl.deleteFramebuffer(small.f); }
      ring = band = quad = stars = P = SP = BP = spot = small = null;
    },
    view
  };
  (window.OutwardScenes = window.OutwardScenes || {}).saturn = Scene;
})();
