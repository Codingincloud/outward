/* One bright point of light, shared by the scenes: a small hot core and a faint, quickly fading halo.
   The trip hands such a point from scene to scene (Earth and Moon, then the Sun), so it must look the same everywhere. */
window.OutwardPoint = {
  make(gl) {
    const pr = gl.createProgram(), HEAD = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
    for (const [t, src] of [
      [gl.VERTEX_SHADER, "attribute vec2 a;uniform vec4 uAt;void main(){gl_Position=vec4(uAt.xy+a*uAt.zw,0.,1.);}"],
      [gl.FRAGMENT_SHADER, HEAD + `uniform vec4 uCol,uShape; uniform vec2 uMid;
void main(){ vec2 d=gl_FragCoord.xy-uMid; float r=dot(d,d), w=max(0.,1.-r*uShape.w);
  gl_FragColor=vec4(mix(uCol.rgb,vec3(1.),uCol.a*exp(-r*uShape.x*1.6))*exp(-r*uShape.x)+uCol.rgb*uShape.y/(1.+r*uShape.z)*w*w,1.); }`]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); gl.deleteShader(s);
    }
    gl.bindAttribLocation(pr, 0, "a"); gl.linkProgram(pr);
    return { pr, u: null, quad: null };
  },
  /** x, y in CSS pixels from the top left; core and reach in CSS pixels; amp, halo 0..1; white: how white the middle is. Adds to the picture. */
  draw(gl, P, W, H, scale, { x, y, core, reach, amp, halo, white = 0.6, rgb }) {
    if (amp <= 0.002) return;
    if (!P.u) { P.u = {}; for (const n of ["uAt", "uCol", "uShape", "uMid"]) P.u[n] = gl.getUniformLocation(P.pr, n);
      P.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, P.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); }
    const c = core * scale, R = Math.max(reach, core * 3.2) * scale, px = x * scale, py = H - y * scale;
    if (px < -R || py < -R || px > W + R || py > H + R) return;
    gl.useProgram(P.pr); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform4f(P.u.uAt, px / W * 2 - 1, py / H * 2 - 1, 2 * R / W, 2 * R / H); gl.uniform2f(P.u.uMid, px, py);
    gl.uniform4f(P.u.uCol, rgb[0] * amp, rgb[1] * amp, rgb[2] * amp, white); gl.uniform4f(P.u.uShape, 0.5 / (c * c), halo, 5 / (c * c * 9), 1 / (R * R));
    gl.bindBuffer(gl.ARRAY_BUFFER, P.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(0); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.disable(gl.BLEND);
  },
  drop(gl, P) { if (P) { gl.deleteProgram(P.pr); if (P.quad) gl.deleteBuffer(P.quad); } },
};
