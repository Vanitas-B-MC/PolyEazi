/*
 * Mini moteur 3D en WebGL pur (aucune bibliothèque).
 * Rendu « low poly » : faces plates, lumière directionnelle + ciel, brouillard.
 */
window.E = window.E || {};
(function (E) {
  'use strict';

  // ===================== Maths (matrices 4×4 en colonnes, comme WebGL) =====================
  const M4 = {
    perspective(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2);
      const nf = 1 / (near - far);
      return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
    },
    lookAt(eye, target, up) {
      let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
      let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
      let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
      l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return new Float32Array([
        xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
        -(xx * eye[0] + xy * eye[1] + xz * eye[2]), -(yx * eye[0] + yy * eye[1] + yz * eye[2]), -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
      ]);
    },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
      return o;
    },
    // Translation × rotation Y × rotation X × rotation Z × échelle
    trs(out, x, y, z, ry, rx, rz, sx, sy, sz) {
      const cy = Math.cos(ry), sy_ = Math.sin(ry), cx = Math.cos(rx), sx_ = Math.sin(rx), cz = Math.cos(rz), sz_ = Math.sin(rz);
      // R = Ry * Rx * Rz
      const r00 = cy * cz + sy_ * sx_ * sz_, r01 = -cy * sz_ + sy_ * sx_ * cz, r02 = sy_ * cx;
      const r10 = cx * sz_, r11 = cx * cz, r12 = -sx_;
      const r20 = -sy_ * cz + cy * sx_ * sz_, r21 = sy_ * sz_ + cy * sx_ * cz, r22 = cy * cx;
      out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
      out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
      out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
      out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
      return out;
    },
  };
  E.M4 = M4;

  E.hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  // ===================== Géométries à faces plates =====================
  // tris : liste de sommets [x,y,z] par groupes de 3 ; on calcule la normale de chaque face
  // center : point intérieur ; chaque face est retournée si besoin pour regarder vers l'extérieur
  function build(tris, center = [0, 0, 0]) {
    const data = [];
    for (let i = 0; i < tris.length; i += 3) {
      let a = tris[i], b = tris[i + 1], c = tris[i + 2];
      {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const mx = (a[0] + b[0] + c[0]) / 3 - center[0], my = (a[1] + b[1] + c[1]) / 3 - center[1], mz = (a[2] + b[2] + c[2]) / 3 - center[2];
        if (nx * mx + ny * my + nz * mz < 0) { const tmp = b; b = c; c = tmp; }
      }
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (const p of [a, b, c]) data.push(p[0], p[1], p[2], nx, ny, nz);
    }
    return new Float32Array(data);
  }
  const quad = (t, a, b, c, d) => t.push(a, b, c, a, c, d);

  const G = {
    box() {
      const v = (x, y, z) => [x * 0.5, y * 0.5, z * 0.5];
      const t = [];
      quad(t, v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1));
      quad(t, v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1));
      quad(t, v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1));
      quad(t, v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1));
      quad(t, v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1));
      quad(t, v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1));
      return build(t);
    },
    // Cylindre / cône / prisme (hauteur 1, de y=0 à y=1)
    cylinder(n, rTop = 0.5, rBot = 0.5) {
      const t = [];
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        const b0 = [Math.cos(a0) * rBot, 0, Math.sin(a0) * rBot], b1 = [Math.cos(a1) * rBot, 0, Math.sin(a1) * rBot];
        const t0 = [Math.cos(a0) * rTop, 1, Math.sin(a0) * rTop], t1 = [Math.cos(a1) * rTop, 1, Math.sin(a1) * rTop];
        if (rTop > 0) { t.push(b0, t1, b1, b0, t0, t1); t.push([0, 1, 0], t1, t0); } else t.push(b0, [0, 1, 0], b1);
        t.push([0, 0, 0], b0, b1);
      }
      return build(t, [0, 0.4, 0]);
    },
    // Icosaèdre (rayon 1) ; jitter > 0 déforme les sommets pour faire des rochers
    ico(jitter = 0, seed = 1) {
      const p = (1 + Math.sqrt(5)) / 2;
      let v = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]];
      let s = seed;
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      v = v.map((q) => { const l = Math.hypot(...q); const k = (1 + (rnd() - 0.5) * jitter) / l; return q.map((c) => c * k); });
      const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      const t = [];
      for (const [a, b, c] of f) t.push(v[a], v[b], v[c]);
      return build(t);
    },
    // Disque plat (rayon 1) avec légères variations de hauteur pour l'aspect low poly
    disk(n, bumps = 0, seed = 7) {
      let s = seed;
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const rings = bumps ? 6 : 1;
      const pts = [];
      for (let r = 0; r <= rings; r++) {
        const row = [];
        const count = r === 0 ? 1 : n;
        for (let i = 0; i < count; i++) {
          const a = (i / n) * Math.PI * 2 + (r % 2) * (Math.PI / n);
          const rad = r / rings;
          row.push([Math.cos(a) * rad, r > 0 && r < rings ? (rnd() - 0.5) * bumps : 0, Math.sin(a) * rad]);
        }
        pts.push(row);
      }
      const t = [];
      for (let i = 0; i < n; i++) t.push(pts[0][0], pts[1][(i + 1) % n], pts[1][i]);
      for (let r = 1; r < rings; r++) {
        for (let i = 0; i < n; i++) {
          const a = pts[r][i], b = pts[r][(i + 1) % n];
          const c = pts[r + 1][i], d = pts[r + 1][(i + 1) % n];
          if (r % 2) t.push(a, b, d, a, d, c); else t.push(a, b, c, b, d, c);
        }
      }
      return build(t, [0, -5, 0]);
    },
  };
  E.Geo = G;

  // ===================== Rendu =====================
  const VS = `
attribute vec3 aPos; attribute vec3 aNormal;
uniform mat4 uModel; uniform mat4 uVP; uniform vec3 uInvScale2;
varying vec3 vN; varying vec3 vW;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  // Normale corrigée pour les échelles non uniformes (équivaut à l'inverse transposée)
  vN = (uModel * vec4(aNormal * uInvScale2, 0.0)).xyz;
  gl_Position = uVP * w;
}`;
  const FS = `
precision mediump float;
varying vec3 vN; varying vec3 vW;
uniform vec3 uColor; uniform vec3 uLight; uniform vec3 uFog; uniform vec3 uCam;
uniform vec3 uSky; uniform vec3 uGround;
uniform float uFogNear; uniform float uFogFar; uniform float uEmissive; uniform float uAlpha;
void main() {
  vec3 n = normalize(vN);
  float diff = max(dot(n, -uLight), 0.0);
  vec3 hemi = mix(uGround, uSky, n.y * 0.5 + 0.5);
  vec3 col = uColor * (hemi * 0.55 + diff * 0.7);
  col = mix(col, uColor * 1.25 + 0.1, uEmissive);
  float f = smoothstep(uFogNear, uFogFar, distance(vW, uCam));
  gl_FragColor = vec4(mix(col, uFog, f), uAlpha);
}`;

  E.Renderer = class {
    constructor(canvas) {
      const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
      if (!gl) throw new Error('WebGL n’est pas disponible sur ce navigateur.');
      this.gl = gl;
      this.canvas = canvas;
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      gl.useProgram(p);
      this.p = p;
      this.u = {};
      for (const n of ['uModel', 'uVP', 'uInvScale2', 'uColor', 'uLight', 'uFog', 'uCam', 'uSky', 'uGround', 'uFogNear', 'uFogFar', 'uEmissive', 'uAlpha']) this.u[n] = gl.getUniformLocation(p, n);
      this.aPos = gl.getAttribLocation(p, 'aPos');
      this.aNormal = gl.getAttribLocation(p, 'aNormal');
      gl.enableVertexAttribArray(this.aPos);
      gl.enableVertexAttribArray(this.aNormal);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.model = new Float32Array(16);
      this.current = null;
      this.env({});
    }

    mesh(data) {
      const gl = this.gl;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return { buf, count: data.length / 6 };
    }

    env({ light = [-0.4, -1, -0.5], sky = [0.9, 0.95, 1], ground = [0.45, 0.4, 0.35], fog = [0.75, 0.86, 0.95], near = 30, far = 70 }) {
      const l = Math.hypot(...light);
      this.light = light.map((c) => c / l);
      this.sky = sky; this.ground = ground; this.fog = fog; this.fogNear = near; this.fogFar = far;
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(this.canvas.clientWidth * dpr), h = Math.floor(this.canvas.clientHeight * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      this.gl.viewport(0, 0, w, h);
      this.aspect = w / h || 1;
    }

    begin(cam) {
      const gl = this.gl;
      this.resize();
      this.cam = cam;
      const proj = M4.perspective(cam.fov, this.aspect, 0.5, 200);
      const view = M4.lookAt(cam.eye, cam.target, [0, 1, 0]);
      this.vp = M4.mul(proj, view);
      gl.clearColor(this.fog[0], this.fog[1], this.fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(this.u.uVP, false, this.vp);
      gl.uniform3fv(this.u.uLight, this.light);
      gl.uniform3fv(this.u.uFog, this.fog);
      gl.uniform3fv(this.u.uSky, this.sky);
      gl.uniform3fv(this.u.uGround, this.ground);
      gl.uniform3fv(this.u.uCam, cam.eye);
      gl.uniform1f(this.u.uFogNear, this.fogNear);
      gl.uniform1f(this.u.uFogFar, this.fogFar);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      this.current = null;
    }

    // o : { x, y, z, ry, rx, rz, s | sx, sy, sz, color, emissive, alpha }
    draw(mesh, o) {
      const gl = this.gl;
      if (this.current !== mesh) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
        gl.vertexAttribPointer(this.aPos, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(this.aNormal, 3, gl.FLOAT, false, 24, 12);
        this.current = mesh;
      }
      const s = o.s ?? 1;
      const sx = o.sx ?? s, sy = o.sy ?? s, sz = o.sz ?? s;
      M4.trs(this.model, o.x || 0, o.y || 0, o.z || 0, o.ry || 0, o.rx || 0, o.rz || 0, sx, sy, sz);
      gl.uniformMatrix4fv(this.u.uModel, false, this.model);
      gl.uniform3f(this.u.uInvScale2, 1 / (sx * sx || 1), 1 / (sy * sy || 1), 1 / (sz * sz || 1));
      gl.uniform3fv(this.u.uColor, o.color);
      gl.uniform1f(this.u.uEmissive, o.emissive || 0);
      const a = o.alpha ?? 1;
      gl.uniform1f(this.u.uAlpha, a);
      if (a < 1) { gl.enable(gl.BLEND); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); }
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    // Rayon depuis la caméra vers un point de l'écran (coordonnées -1..1), intersecté avec le sol y = h
    groundPoint(nx, ny, h = 0) {
      const c = this.cam;
      let fx = c.target[0] - c.eye[0], fy = c.target[1] - c.eye[1], fz = c.target[2] - c.eye[2];
      let l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
      let rx = fy * 0 - fz * 1, ry = fz * 0 - fx * 0, rz = fx * 1 - fy * 0; // avant × haut
      l = Math.hypot(rx, ry, rz); rx /= l; ry /= l; rz /= l;
      const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
      const t = Math.tan(c.fov / 2);
      let dx = fx + nx * t * this.aspect * rx + ny * t * ux;
      let dy = fy + nx * t * this.aspect * ry + ny * t * uy;
      let dz = fz + nx * t * this.aspect * rz + ny * t * uz;
      if (Math.abs(dy) < 1e-5) return null;
      const k = (h - c.eye[1]) / dy;
      return k > 0 ? [c.eye[0] + dx * k, h, c.eye[2] + dz * k] : null;
    }
  };
})(window.E);
