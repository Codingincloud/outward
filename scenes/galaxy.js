/* Outward, last stop: the Milky Way from above and outside.
   Everything is drawn in code, no picture is loaded. The shape comes from published measurements:
   - spiral arms: Reid et al. 2019, ApJ 885, 131, table 2 (radio distances to young massive stars). Every arm is a chain of
     logarithmic spirals. Only the part of each arm between the angles in the table is measured; the rest is continued at a
     similar slope and is a guess, as it is in every map of the far side.
   - Sun 8.15 kpc from the centre (same paper). Bar at 30 degrees to the Sun line, half length 5 kpc (Wegg et al. 2015).
   Units are kiloparsecs. Centre at 0,0,0; the Sun at 0,8.15,0; z points to galactic north; +x is the way the Sun moves. */
(() => {
  "use strict";
  const SUN = 8.15, HALF = 18, TAU = Math.PI * 2, RAD = Math.PI / 180;

  // ---------- the arms ----------
  // [angle in degrees, radius in kpc] from outside to inside; between points ln(radius) changes evenly, which is a log spiral.
  // k: share of old stars, y: share of young stars. "m" marks the measured stretch.
  const ARMS = [
    { k: 0.8, y: 0.8, pts: [[-560, 17.4], [-376, 12.63], [-342, 12.24], [-289, 10.5], /* guess across the far side */ [0, 4.47], [18, 4.46], [54, 3.57]] },   // Outer, Norma
    { k: 1.1, y: 1, pts: [[-400, 17.2], [-310, 15], [-192, 12.4], [0, 5.43], [23, 4.91], [104, 3.63], [150, 3.3]] },                                   // Scutum-Centaurus
    { k: 0.75, y: 1, pts: [[-255, 17.2], [-180, 13.2], [2, 6.8], [24, 6.04], [97, 5.9], [223, 3.8]] },                                                  // Sagittarius-Carina
    { k: 1.1, y: 1, pts: [[-185, 17.2], [-23, 10.83], [40, 8.87], [115, 7.26], [306, 3.8]] },                                                          // Perseus
    { k: 0.35, y: 0.75, pts: [[-26, 9.35], [-8, 8.79], [34, 7.57], [58, 6.95]], w: 0.8 },                                                              // the Local arm, where we are
  ];
  function armRadius(arm, b) {
    const p = arm.pts, n = p.length;
    if (b < p[0][0] || b > p[n - 1][0]) return 0;
    let i = 1; while (b > p[i][0]) i++;
    const t = (b - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
    return Math.exp(Math.log(p[i - 1][1]) * (1 - t) + Math.log(p[i][1]) * t);
  }
  const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  // A small map, angle across and radius up: old stars, young stars, dust lane, thin crest.
  const AW = 1024, AH = 256;
  async function armMap() {
    const out = new Uint8Array(AW * AH * 4), acc = new Float32Array(AW * AH * 4);
    for (let x = 0; x < AW; x++) { if (tired()) await wait(); for (const arm of ARMS) for (let turn = -2; turn <= 1; turn++) {
      const b = (x + 0.5) / AW * 360 + turn * 360, r0 = armRadius(arm, b);
      if (!r0) continue;
      const a = arm.pts, ends = ss(a[0][0], a[0][0] + 45 * (arm.w ? 0.4 : 1), b) * (1 - ss(a[a.length - 1][0] - 40 * (arm.w ? 0.5 : 1), a[a.length - 1][0], b));
      const w = (0.34 + 0.036 * (r0 - SUN)) * (arm.w || 1);     // arms get wider outwards, as measured
      const waver = 0.82 + 0.18 * Math.sin(b * RAD * 2.3 + arm.pts[0][0]) * Math.sin(b * RAD * 5.1 + 1);
      for (let y = 0; y < AH; y++) {
        const r = (y + 0.5) / AH * HALF, d = (r - r0) * 0.98, i = (y * AW + x) * 4;
        if (d > w * 6 || d < -w * 6) continue;
        acc[i] += arm.k * ends * waver * Math.exp(-d * d / (2 * (w * 2.1) ** 2));
        acc[i + 1] += arm.y * ends * waver * Math.exp(-((d - 0.1) ** 2) / (2 * (w * 1.15) ** 2));
        const e = d + w * 1.15;                                  // dust lies along the inner edge
        acc[i + 2] += (0.65 + 0.35 * arm.y) * ends * Math.exp(-e * e / (2 * (w * 0.62) ** 2));
        acc[i + 3] += arm.y * ends * waver * Math.exp(-d * d / (2 * (w * 0.55) ** 2));
      }
    } }
    for (let i = 0; i < acc.length; i++) out[i] = Math.min(255, acc[i] * 170);
    return { bytes: out, at(x, y, c) { const r = Math.hypot(x, y); if (r >= HALF) return 0; let t = Math.atan2(x, y) / TAU; t -= Math.floor(t); return acc[(Math.min(AH - 1, r / HALF * AH | 0) * AW + Math.min(AW - 1, t * AW | 0)) * 4 + c]; } };
  }

  // ---------- painting the disc, once ----------
  const PREC = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
  const QUAD = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
  const PAINT = PREC + `
uniform float uSide; uniform sampler2D uArm;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
const mat2 M2=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=M2*p*2.03+7.1; a*=.52; } return s; }
// noise that closes on itself after n steps in x, so it can be wound round the galaxy
float wnoise(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float x0=mod(i.x,n),x1=mod(i.x+1.,n);
  return mix(mix(hash(vec2(x0,i.y)),hash(vec2(x1,i.y)),f.x),mix(hash(vec2(x0,i.y+1.)),hash(vec2(x1,i.y+1.)),f.x),f.y); }
float wound(vec2 p,float n){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*wnoise(p,n); p=p*2.+vec2(0.,17.3); n*=2.; a*=.55; } return s; }
void main(){
  vec2 P=(gl_FragCoord.xy/uSide*2.-1.)*${HALF}.;
  float R0=length(P);
  vec2 w1=vec2(noise(P*.36+3.1)+.16*noise(P*1.1+1.7),noise(P*.36+vec2(9.7,1.3))+.16*noise(P*1.1+vec2(4.2,7.7)))-.58, w2=vec2(fbm(P*2.6+5.),fbm(P*2.6+vec2(2.2,8.1)))-.5;
  vec2 Q=P+(w1*.75+w2*.20)*smoothstep(1.,6.,R0);
  float R=max(length(Q),.05), th=atan(Q.x,Q.y)/${TAU.toFixed(6)}, lr=log(R);
  vec4 A=texture2D(uArm,vec2(th,R/${HALF}.))*1.5;
  // streaks that follow the arms, and feathers that leave them at a steeper angle
  float turn=lr/(.205*${TAU.toFixed(6)}), turn2=lr/(.52*${TAU.toFixed(6)});
  float streak=wound(vec2((th+turn)*20.,lr*22.),20.);
  float feather=wound(vec2((th+turn2)*44.,lr*7.+40.),44.);
  float cloud=fbm(P*1.9+w2*1.6), fine=fbm(P*6.5+w2*3.);
  float rim=1.-smoothstep(11.5,17.3,R0+(streak-.5)*5.+(cloud-.5)*3.);
  float disc=smoothstep(2.4,5.2,R);
  // light of old stars: smooth and warm
  float old=.62*exp(-R0/4.1)*(.44+.80*A.r*disc)*(.78+.44*mix(.5,streak,disc));
  // the bar, seen flat; its thick part is added later, in three dimensions
  vec2 B=vec2(dot(P,vec2(.5,.8660)),dot(P,vec2(.8660,-.5)));
  float bar=exp(-pow(pow(abs(B.x)/4.7,3.2)+pow(abs(B.y)/(.78+.05*abs(B.x)),2.),.62)*1.9);
  float hollow=exp(-pow(R0/4.3,4.))*(1.-bar);                       // few stars between the bar and the arms
  old*=1.-.80*hollow;
  old+=.40*bar*(.80+.35*streak);
  // light of young stars: blue, only in the arms, broken into clumps
  // no arm is an even rail: long stretches are brighter or fainter, and spurs branch off outwards
  float wax=smoothstep(.25,.75,noise(P*.33+21.))*.85+.45, wane=smoothstep(.28,.72,noise(P*.41+47.))*1.05+.35;
  float spur=pow(smoothstep(.44,.80,feather*.7+cloud*.3),1.5)*(.25+A.r);
  float clump=smoothstep(.36,.78,streak*.55+cloud*.45), knots=pow(smoothstep(.42,.86,fine*.6+cloud*.45),2.);
  float young=1.25*exp(-R0/9.5)*disc*(wax*(A.g*(.20+.46*clump)+A.a*knots*1.1)+.42*spur*(1.-.5*A.g)+.16*streak*cloud);
  // dust: long lanes on the inner edge of the arms, thin feathers across them
  float thread=1.-abs(2.*streak-.95), quill=1.-abs(2.*feather-.95);
  thread=pow(clamp(thread,0.,1.),4.)*smoothstep(.30,.70,cloud); quill=pow(clamp(quill,0.,1.),5.)*smoothstep(.32,.72,fine*.5+cloud*.5);
  float lane=A.b*(.16+1.15*smoothstep(.28,.72,cloud*.52+fine*.48));
  float dust=lane*1.15*wane+thread*(.2+.6*A.r)*.75+quill*(.25+.9*A.r)*1.15+(fine-.47)*1.7*(A.b*wane+.22);
  dust*=smoothstep(2.0,5.0,R)*exp(-max(R0-5.,0.)/7.5);
  // two dust lanes along the front edges of the bar, and a broken ring where the bar ends (the 3-kpc arms)
  float s=sign(B.x), edge=B.y*s-(.30+.42*sin(min(abs(B.x),4.2)*.75)+w2.x*.35);
  dust+=.85*exp(-edge*edge/(.012+.035*cloud))*smoothstep(.2,1.6,abs(B.x))*(1.-smoothstep(2.9,4.6,abs(B.x)))*smoothstep(.30,.66,fine*.6+cloud*.4);
  float ring=R-3.55; dust+=.45*exp(-ring*ring/.30)*smoothstep(.42,.70,cloud)*smoothstep(.7,1.6,abs(B.y));
  dust=max(dust,0.);
  vec3 T=.07+.93*exp(-dust*vec3(1.,1.24,1.55));
  // single stars and clusters too small to see as shapes: a fine, uneven grain
  float g=hash(gl_FragCoord.xy+.5), g2=hash(floor(gl_FragCoord.xy*.5)+91.7);
  float grain=.82+.36*g+1.1*pow(g,40.)+.25*pow(g2,30.);
  vec3 warm=mix(vec3(1.,.90,.77),vec3(1.,.80,.56),exp(-R0/3.4));
  vec3 c=(warm*old+vec3(.60,.77,1.)*young*.68)*T*grain*rim;
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),dot(T,vec3(.333)));
}`;
  // clusters and pink clouds, stamped on top; what lies behind dust is dimmed by the dust (that is what the blend does)
  const STAMP_VS = `attribute vec4 a; attribute vec3 b; uniform float uSide; varying vec3 c;
void main(){ gl_Position=vec4(a.xy/${HALF}.,0.,1.); gl_PointSize=max(1.,a.z*uSide/2048.); c=b*a.w*min(1.,a.z*uSide/2048.); }`;
  const STAMP_FS = PREC + "varying vec3 c; void main(){ vec2 d=gl_PointCoord*2.-1.; float k=max(0.,1.-dot(d,d)); gl_FragColor=vec4(c*k*k,0.); }";

  // ---------- each frame ----------
  const VIEW = PREC + `
uniform vec2 uRes, uLens, uShift; uniform vec3 uCam, uF, uR, uU; uniform float uGain, uSeed, uPix, uHere; uniform sampler2D uDisc;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 s=(gl_FragCoord.xy/uRes*2.-1.-uShift)*uLens;
  vec3 d=uF+uR*s.x+uU*s.y;
  float hit=-uCam.z/min(d.z,-.0004); vec2 P=uCam.xy+d.xy*hit;
  float on=step(d.z,-.0005)*(1.-smoothstep(17.,17.9,max(abs(P.x),abs(P.y))));
  // Close by, the painting would be magnified: there it is read softly, as glowing gas, and the real points below bring the detail.
  float big=log2(max(${(2 * HALF / 2048).toFixed(5)}/(max(hit,.01)*uPix),1.)), near=smoothstep(1.5,3.1,big);
  vec4 t=texture2D(uDisc,P/${2 * HALF}.+.5,big*near+near*1.2);
  // The dust lies in a layer of its own above the stars, so it slides over them as the view changes.
  vec2 Q=uCam.xy+d.xy*((.13-uCam.z)/min(d.z,-.0004)); float raise=on*step(.14,uCam.z);
  float up=texture2D(uDisc,Q/${2 * HALF}.+.5,big*near+near*.6).a;
  vec3 c=t.rgb*t.rgb*on; float T=mix(1.,t.a,on);
  float dust=mix(T,pow(T,.35)*pow(max(up,.02),.65),raise);
  c*=min(dust/max(T,.10),3.); T=dust;
  if(near>.01&&on>0.){                                      // fine wisps the painting is too coarse for
    vec2 w=P*3.1+vec2(noise(P*1.7),noise(P*1.7+9.))*1.6; float f=noise(w)*.42+noise(w*2.3+3.)*.27+noise(w*5.1+7.)*.19+noise(w*11.3+1.)*.12;
    c*=mix(vec3(1.),(.25+3.6*f*f*f+.55*f)*vec3(.92,1.,1.14),near); }
  // the thick middle: how near the ray passes to the centre, in a space squeezed along the bar
  mat3 M=mat3(.5/2.15,.866/.80,0., .866/2.15,-.5/.80,0., 0.,0.,1./.70);
  vec3 o=M*uCam, e=M*d; float k=-dot(o,e)/dot(e,e); vec3 n=o+e*k; float q=length(n);
  float glow=.80*exp(-q*1.95)+.075*exp(-q*.72)+.7*exp(-q*7.);
  float front=smoothstep(-.9,.9,(hit-k)*length(e)*1.);         // the half of it in front of the disc is not dimmed
  vec3 tint=mix(vec3(1.,.77,.50),vec3(1.,.88,.70),exp(-q*1.6));
  c+=tint*glow*mix(mix(1.,T*T,.92),1.,front*.55);
  vec2 here=P-vec2(0.,${SUN}); c*=1.-uHere*on*exp(-dot(here,here)/3.4);            // at the end it is a little darker around our place
  c=1.-exp(-c*uGain);
  c=mix(c,c*c*(3.-2.*c),.35);
  c+=(hash(gl_FragCoord.xy+uSeed)-.5)/150.;
  gl_FragColor=vec4(c,1.);
}`;
  const STAR_VS = `attribute vec4 a; attribute vec3 b; uniform vec2 uLens, uShift; uniform vec3 uCam, uF, uR, uU; uniform float uPx, uGain, uFar; varying vec3 c; varying float s;
void main(){ vec3 v=a.xyz-uCam*(1.-uFar); float z=dot(v,uF);
  gl_Position=vec4(dot(v,uR)/uLens.x+uShift.x*z,dot(v,uU)/uLens.y+uShift.y*z,0.,z);
  float f=mix(a.w*22./(z*z+2.),a.w,uFar), size=clamp(sqrt(f)*2.4,1.15,3.4)*uPx;
  if(z<.05) gl_Position=vec4(9.,9.,0.,1.);
  gl_PointSize=size; s=size; c=b*min(1.,f)*uGain; }`;
  const STAR_FS = PREC + "varying vec3 c; varying float s; void main(){ vec2 d=gl_PointCoord*2.-1.; float k=max(0.,1.-dot(d,d)); gl_FragColor=vec4(c*(s<1.8?1.:k*(.6+.8*k)),0.); }";

  function random(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const wait = () => new Promise((r) => requestAnimationFrame(() => { began = performance.now(); r(); }));
  let began = 0;
  const tired = () => performance.now() - began > 6;     // hand the frame back often, so nothing on screen stutters

  // ---------- where the single stars go ----------
  async function scatter(map, many) {
    const rnd = random(815), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());
    const stars = [], stamps = [];
    const place = (channel, scale, floor) => {            // a point in the disc, more often where the arms are
      for (let i = 0; i < 400; i++) {
        const r = Math.sqrt(rnd()) * 16.5, t = rnd() * TAU, x = r * Math.sin(t), y = r * Math.cos(t);
        if (r > 3.2 && rnd() < (map.at(x, y, channel) + floor) * Math.exp(-(r - 3.2) / scale) * (1 - ss(12.5, 16.5, r))) return [x, y, r];
      }
      return [0, 9, 9];
    };
    // groups of young stars, stretched along the arm by the turning disc
    const groups = many >> 3; let home = null, left = 0;
    for (let g = 0; g < groups; g++) {
      if (tired()) await wait();
      if (left-- <= 0) { home = place(3, 9, 0.02); left = 1 + rnd() * rnd() * 16 | 0; }            // groups come in families
      const along = gauss() * 0.42, out = gauss() * 0.13, x = home[0] - home[1] / home[2] * along + home[0] / home[2] * out, y = home[1] + home[0] / home[2] * along + home[1] / home[2] * out, r = Math.hypot(x, y);
      const size = 0.05 + 0.16 * rnd() * rnd(), n = 4 + rnd() * 22 | 0, l = 0.25 + rnd() * rnd() * 0.9;
      const tx = -y / r, ty = x / r, pink = rnd() < 0.035;
      if (pink) {
        stamps.push(x, y, 9 + 5 * rnd(), 0.11, 1, 0.40, 0.48);
        for (let i = 0; i < 9; i++) stamps.push(x + gauss() * 0.04, y + gauss() * 0.04, 1.6 + 2.6 * rnd() * rnd(), 0.09 + 0.15 * rnd(), 1, 0.50, 0.56);
      }
      else if (rnd() < 0.5) stamps.push(x, y, 4 + 15 * size / 0.2, 0.05 + 0.09 * rnd(), 0.62, 0.78, 1);
      for (let i = 0; i < n; i++) {
        const u = gauss() * size * 2.4, v = gauss() * size, px = x + tx * u - x / r * (v - u * 0.2), py = y + ty * u - y / r * (v - u * 0.2);
        const m = l * (0.12 + 0.9 * rnd() ** 5), h = rnd();
        if (i % 3 === 0) stars.push(px, py, gauss() * 0.05, m, 0.66 + 0.25 * h, 0.80 + 0.12 * h, 1);
        stamps.push(px, py, 1.5 + 1.8 * m, 0.05 + 0.34 * m, 0.72, 0.84, 1);
      }
    }
    // everyone else
    const rest = many - Math.min(many, stars.length / 7 | 0) + (many >> 1);
    for (let i = 0; i < rest; i++) {
      if (tired()) await wait();
      const [x, y] = place(0, 5, 0.22), m = 0.05 + 0.5 * rnd() ** 7, h = rnd();
      stars.push(x, y, gauss() * 0.22, m, 1, 0.80 + 0.16 * h, 0.58 + 0.40 * h);
    }
    // small nearby stars, seen only at the start, before the disc has shrunk to a picture
    // they lie at many heights, so they slide past each other
    for (let i = 0; i < many * 1.4; i++) {
      if (tired()) await wait();
      const r = 6.5 * Math.sqrt(rnd()), t = rnd() * TAU, x = r * Math.cos(t), y = SUN - 0.6 + r * Math.sin(t), h = rnd();
      if (rnd() > 0.25 + map.at(x, y, 3) + 0.4 * map.at(x, y, 0)) continue;
      const hot = rnd() < 0.55; stars.push(x, y, gauss() * (hot ? 0.10 : 0.26), 0.022 + 1.1 * rnd() ** 12, hot ? 0.58 + 0.3 * h : 1, hot ? 0.76 + 0.16 * h : 0.74 + 0.18 * h, hot ? 1 : 0.42 + 0.45 * h);
    }
    // about 160 old globular clusters surround the centre
    for (let i = 0; i < 160; i++) {
      const r = 0.8 + 3.2 * Math.exp(gauss() * 0.85), z = rnd() * 2 - 1, t = rnd() * TAU, q = Math.sqrt(1 - z * z);
      if (r < 40) stars.push(r * q * Math.cos(t), r * q * Math.sin(t), r * z, 0.35 + 0.8 * rnd() ** 2, 1, 0.88, 0.70);
    }
    // the two small galaxies beside ours, at their real places: Large and Small Magellanic Clouds
    for (const [x, y, z, s, n] of [[-40.9, 0.6, -26.9, 1.7, 0.03], [-37.6, -16, -43.6, 1.1, 0.012]])
      for (let i = 0; i < many * n; i++) { const k = rnd() < 0.4 ? 0.45 : 1; stars.push(x + gauss() * s * k * 1.3, y + gauss() * s * k, z + gauss() * s * k * 0.7, 0.35 + 1.1 * rnd() ** 4, 0.86, 0.91, 1); }
    // the faint dots far behind; out here they are other galaxies
    const far = [];
    for (let i = 0; i < 1500; i++) {
      const z = rnd() * 2 - 1, t = rnd() * TAU, q = Math.sqrt(1 - z * z), h = rnd();
      far.push(q * Math.cos(t), q * Math.sin(t), z, 0.05 + 0.5 * rnd() ** 6, 0.86 + 0.14 * h, 0.88, 1 - 0.2 * h);
    }
    return { near: new Float32Array(stars), stamps: new Float32Array(stamps), far: new Float32Array(far) };
  }

  let G = null;                                            // everything on the graphics chip
  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
    gl.bindAttribLocation(p, 0, "a"); gl.bindAttribLocation(p, 1, "b"); gl.linkProgram(p);
    return p;
  }
  function uniforms(gl, p) { const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return u; }
  function points(gl, buffer) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); }
  function plain(gl) { gl.disableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); }

  // ---------- the way out ----------
  const lerp = (a, b, t) => a + (b - a) * t;
  function camera(o, last) {
    const p = Math.min(1, Math.max(0, o.p)), wide = o.w / o.h, tall = ss(1.15, 0.7, wide);
    // Every step multiplies the distance, so the pull outwards feels the same all the way. It eases a little while the disc fills the frame.
    const x = last ? (p < 0.74 ? p : 0.74 + 0.07 * (1 - Math.exp((0.74 - p) / 0.07))) : p;
    const run = x - 0.055 * ss(0, 1, x) * Math.sin(TAU * (x - 0.2)) , fit = lerp(1, 1.3, tall);
    const dist = 2.0 * Math.exp(3.532 * run) * lerp(1, fit, ss(0, 0.7, x));
    const go = ss(0.02, 0.72, x), sway = o.calm ? 0 : Math.sin((o.time || 0) * 0.07) * 0.012;
    const az = lerp(-0.42, 0.34, x) + sway + (o.mx || 0) * 0.035 + (o.yaw || 0);
    const el = Math.min(1.45, Math.max(0.08, lerp(0.44, 0.74, ss(0, 0.85, x)) - (o.my || 0) * 0.025 + (o.pitch || 0)));
    const look = [0, SUN * (1 - go), 0];
    const F = [-Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), -Math.sin(el)];
    let R = [-Math.cos(az), Math.sin(az), 0], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
    const roll = lerp(0.05, lerp(0.36, 0.5, tall), ss(0, 0.8, x)), c = Math.cos(roll), s = Math.sin(roll);
    const R2 = R.map((v, i) => v * c + U[i] * s), U2 = U.map((v, i) => U[i] * c - R[i] * s);
    const lens = 0.40;                                      // half the height of the picture at distance one
    return { cam: look.map((v, i) => v - F[i] * dist), F, R: R2, U: U2, dist, lens: wide > 1 ? [lens * wide, lens] : [lens * Math.max(wide, 0.62) , lens * Math.max(wide, 0.62) / wide], shift: [lerp(0, 0.17, ss(0, 0.7, x)) * (1 - tall), lerp(0.02, lerp(0.11, 0.24, tall), ss(0, 0.7, x))] };
  }
  function project(k, P, o) {
    const v = P.map((q, i) => q - k.cam[i]), dot = (a) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2], z = dot(k.F);
    return { x: ((dot(k.R) / z / k.lens[0] + k.shift[0]) * 0.5 + 0.5) * o.w, y: (0.5 - (dot(k.U) / z / k.lens[1] + k.shift[1]) * 0.5) * o.h, z };
  }

  const scene = {
    files: [], ready: false,
    last: false,                                            // set true when nothing follows: the picture then settles instead of fading out
    sun: { x: 0, y: 0, show: 0 },                           // place of the Sun in CSS pixels, and how visible the mark should be, 0 to 1

    ly: 0,                                                  // how far the camera is from the Sun, light years

    async load(gl, level, isPhone) {
      scene.ready = false;
      const g = { stop: false }; G = g;
      const small = level === "light" || isPhone, side = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), level === "light" ? 1024 : 2048);
      const par = gl.getExtension("KHR_parallel_shader_compile");
      g.list = { paint: program(gl, QUAD, PAINT), stamp: program(gl, STAMP_VS, STAMP_FS), view: program(gl, QUAD, VIEW), star: program(gl, STAR_VS, STAR_FS) };
      await wait();
      const map = await armMap();
      const dots = await scatter(map, small ? 14000 : 36000); await wait();
      const all = Object.values(g.list);
      while (par && !g.stop && !gl.isContextLost() && !all.every((p) => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR))) await wait();
      if (g.stop || gl.isContextLost()) return;
      for (const k in g.list) {
        if (!gl.getProgramParameter(g.list[k], gl.LINK_STATUS)) throw new Error("Galaxy, " + k + ": " + gl.getProgramInfoLog(g.list[k]) + gl.getAttachedShaders(g.list[k]).map((s) => gl.getShaderInfoLog(s)).join(" "));
        g["u" + k] = uniforms(gl, g.list[k]);
      }
      const upload = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
      g.quad = upload(new Float32Array([-1, -1, 3, -1, -1, 3])); g.near = upload(dots.near); g.far = upload(dots.far); g.stamps = upload(dots.stamps);
      g.nNear = dots.near.length / 7; g.nFar = dots.far.length / 7; const nStamps = dots.stamps.length / 7;
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      const texture = (w, h, data, min, wrap) => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, null); return t;
      };
      g.arm = texture(AW, AH, map.bytes, gl.LINEAR, gl.REPEAT);
      g.disc = texture(side, side, null, gl.LINEAR, gl.CLAMP_TO_EDGE);
      g.fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.disc, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      // One tile a frame, so the scene on screen keeps moving while this one is painted.
      const step = 256;
      for (let y = 0; y < side; y += step) for (let x = 0; x < side; x += step) {
        await wait();
        if (g.stop || gl.isContextLost()) return;
        gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb); gl.viewport(0, 0, side, side);
        gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true);
        gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, step, step);
        gl.useProgram(g.list.paint); gl.uniform1f(g.upaint.uSide, side); gl.uniform1i(g.upaint.uArm, 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.arm);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        plain(gl); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.flush();
      }
      await wait(); if (g.stop || gl.isContextLost()) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb); gl.viewport(0, 0, side, side); gl.disable(gl.SCISSOR_TEST);
      gl.useProgram(g.list.stamp); gl.uniform1f(g.ustamp.uSide, side); points(gl, g.stamps);
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.DST_ALPHA, gl.ONE); gl.colorMask(true, true, true, false);
      gl.drawArrays(gl.POINTS, 0, nStamps);
      plain(gl); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      await wait(); if (g.stop || gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D, g.disc); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
      if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, small ? 2 : 4);
      gl.bindTexture(gl.TEXTURE_2D, null);
      // the painting tools are no longer needed
      gl.deleteFramebuffer(g.fb); gl.deleteTexture(g.arm); gl.deleteBuffer(g.stamps); gl.deleteProgram(g.list.paint); gl.deleteProgram(g.list.stamp);
      scene.ready = true;
    },

    draw(gl, o) {
      const g = G; if (!g || !scene.ready) return;
      const k = camera(o, scene.last), p = o.p, W = Math.round(o.w * o.scale), H = Math.round(o.h * o.scale);
      const light = ss(0, 0.20, p) * (scene.last ? 1 : 1 - ss(0.88, 0.995, p));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true);
      const aim = (u) => { gl.uniform2fv(u.uLens, k.lens); gl.uniform2fv(u.uShift, k.shift); gl.uniform3fv(u.uCam, k.cam); gl.uniform3fv(u.uF, k.F); gl.uniform3fv(u.uR, k.R); gl.uniform3fv(u.uU, k.U); };
      const v = g.uview; gl.useProgram(g.list.view); aim(v);
      gl.uniform2f(v.uRes, W, H); gl.uniform1f(v.uGain, lerp(3.0, 6.2, ss(0.35, 0.78, p)) * light); gl.uniform1f(v.uHere, 0.55 * ss(0.62, 0.86, p)); gl.uniform1f(v.uPix, 2 * k.lens[1] / H); gl.uniform1f(v.uSeed, o.calm ? 0 : (o.time || 0) % 1 * 61); gl.uniform1i(v.uDisc, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.disc);
      gl.bindBuffer(gl.ARRAY_BUFFER, g.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const s = g.ustar; gl.useProgram(g.list.star); aim(s);
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1f(s.uPx, Math.max(0.8, o.scale));
      gl.uniform1f(s.uFar, 1); gl.uniform1f(s.uGain, 0.85); points(gl, g.far); gl.drawArrays(gl.POINTS, 0, g.nFar);
      if (light > 0.002) { gl.uniform1f(s.uFar, 0); gl.uniform1f(s.uGain, light); points(gl, g.near); gl.drawArrays(gl.POINTS, 0, g.nNear); }
      plain(gl);
      scene.ly = Math.hypot(k.cam[0], k.cam[1] - SUN, k.cam[2]) * 3261.56;
      const at = project(k, [0, SUN, 0], o);
      scene.sun.x = at.x; scene.sun.y = at.y; scene.sun.show = ss(0.46, 0.60, p) * (scene.last ? 1 : 1 - ss(0.84, 0.92, p));
    },

    /** Where the Sun stands on the screen, CSS pixels: the place where the star scene must end. */
    sunAt(o) { return project(camera(o, scene.last), [0, SUN, 0], o); },

    dispose(gl) {
      const g = G; G = null; scene.ready = false; if (!g) return;
      g.stop = true;
      for (const k in g.list) gl.deleteProgram(g.list[k]);
      for (const b of [g.quad, g.near, g.far, g.stamps]) if (b) gl.deleteBuffer(b);
      for (const t of [g.disc, g.arm]) if (t) gl.deleteTexture(t);
      if (g.fb) gl.deleteFramebuffer(g.fb);
    },
  };
  (window.OutwardScenes = window.OutwardScenes || {}).galaxy = scene;
})();
