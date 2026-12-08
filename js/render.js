/*
 * Dessin de la scène avec le moteur E (décor, joueur, ennemis, effets).
 */
window.A = window.A || {};
(function (A, E) {
  'use strict';
  const C = (h) => E.hex(h);
  let R = null;
  const MESH = {};
  let decor = [];

  A.initRender = (canvas) => {
    R = new E.Renderer(canvas);
    R.env({ light: [-0.5, -1, -0.35], sky: [1, 0.97, 0.9], ground: [0.55, 0.5, 0.6], fog: [0.73, 0.86, 0.97], near: 32, far: 75 });
    MESH.box = R.mesh(E.Geo.box());
    MESH.cyl = R.mesh(E.Geo.cylinder(8));
    MESH.hex = R.mesh(E.Geo.cylinder(6));
    MESH.cone = R.mesh(E.Geo.cylinder(6, 0, 0.5));
    MESH.cone4 = R.mesh(E.Geo.cylinder(4, 0, 0.5));
    MESH.ico = R.mesh(E.Geo.ico());
    MESH.rock = [1, 2, 3].map((s) => R.mesh(E.Geo.ico(0.45, s * 97)));
    MESH.ground = R.mesh(E.Geo.disk(40, 0.22));
    MESH.hills = R.mesh(E.Geo.disk(36, 0.035, 11));
    MESH.flat = R.mesh(E.Geo.disk(18));

    // Décor fixe : bordure de rochers et forêt autour de l'arène (généré une fois)
    let s = 42;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    decor = [];
    const n = 46;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.05;
      const rr = A.ARENA + 0.7 + rnd() * 0.4;
      decor.push({ k: 'rock', m: Math.floor(rnd() * 3), x: Math.cos(a) * rr, z: Math.sin(a) * rr, s: 0.7 + rnd() * 0.6, ry: rnd() * 6, c: rnd() < 0.5 ? '#c9ccd1' : '#b4b9c0' });
    }
    for (let i = 0; i < 110; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = A.ARENA + 3 + rnd() * 16;
      const kind = rnd();
      decor.push({ k: kind < 0.75 ? 'tree' : 'bush', x: Math.cos(a) * rr, z: Math.sin(a) * rr, s: 0.8 + rnd() * 0.9, ry: rnd() * 6, c: ['#5fa35a', '#78b85b', '#4f9a6c', '#9bc95c'][Math.floor(rnd() * 4)] });
    }
  };

  const shadow = (x, z, r) => R.draw(MESH.flat, { x, y: 0.1, z, sx: r, sy: 1, sz: r, color: [0.15, 0.2, 0.15], alpha: 0.25 });

  function drawDecor() {
    // Sol extérieur vallonné (plus bas que l'arène pour éviter le scintillement) puis arène presque plate
    R.draw(MESH.hills, { x: 0, y: -0.9, z: 0, sx: 70, sy: 18, sz: 70, color: C('#86c06a') });
    R.draw(MESH.ground, { x: 0, y: 0, z: 0, sx: A.ARENA + 0.6, sy: 1, sz: A.ARENA + 0.6, color: C('#b6dd7d') });
    R.draw(MESH.flat, { x: 0, y: 0.06, z: 0, s: 5, sy: 1, color: C('#c7e69a') });
    for (const d of decor) {
      if (d.k === 'rock') R.draw(MESH.rock[d.m], { x: d.x, y: 0.2, z: d.z, ry: d.ry, s: d.s, sy: d.s * 0.7, color: C(d.c) });
      else if (d.k === 'tree') {
        R.draw(MESH.hex, { x: d.x, z: d.z, sx: 0.5 * d.s, sy: 1.4 * d.s, sz: 0.5 * d.s, color: C('#8d6e57') });
        R.draw(MESH.cone, { x: d.x, y: 1.1 * d.s, z: d.z, ry: d.ry, sx: 2.6 * d.s, sy: 2.4 * d.s, sz: 2.6 * d.s, color: C(d.c) });
        R.draw(MESH.cone, { x: d.x, y: 2.3 * d.s, z: d.z, ry: d.ry + 0.5, sx: 1.9 * d.s, sy: 1.9 * d.s, sz: 1.9 * d.s, color: C(d.c) });
      } else R.draw(MESH.rock[0], { x: d.x, y: 0.3, z: d.z, ry: d.ry, s: d.s * 0.9, sy: d.s * 0.6, color: C(d.c) });
    }
    for (const o of A.OBSTACLES) {
      if (o.kind === 'pillar') {
        R.draw(MESH.hex, { x: o.x, z: o.z, sx: o.r * 2, sy: 3.6, sz: o.r * 2, color: C('#efd9b0') });
        R.draw(MESH.box, { x: o.x, y: 3.75, z: o.z, sx: o.r * 2.3, sy: 0.35, sz: o.r * 2.3, color: C('#e2c391') });
      } else {
        R.draw(MESH.rock[1], { x: o.x, y: 0.5, z: o.z, ry: o.x, sx: o.r * 1.1, sy: o.r * 0.95, sz: o.r * 1.1, color: C('#a5aab3') });
      }
    }
  }

  function drawPlayer(g) {
    const p = g.player;
    if (g.state === 'over') return;
    const blink = p.inv > 0 && Math.floor(g.t * 20) % 2 === 0;
    const hit = p.hitFlash > 0 ? 1 : 0;
    const bob = Math.abs(Math.sin(g.t * 10)) * (Math.hypot(p.vx, p.vz) > 0.1 ? 0.12 : 0.03);
    shadow(p.x, p.z, 0.75);
    const alpha = blink ? 0.45 : 1;
    const ry = -p.aim;
    R.draw(MESH.cyl, { x: p.x, y: bob, z: p.z, ry, sx: 1, sy: 1.15, sz: 1, color: C(p.dashing > 0 ? '#a5d8ff' : '#4dabf7'), emissive: hit, alpha });
    R.draw(MESH.ico, { x: p.x, y: 1.5 + bob, z: p.z, ry, s: 0.42, color: C('#ffe3c4'), emissive: hit, alpha });
    R.draw(MESH.box, { x: p.x + Math.cos(p.aim) * 0.65, y: 0.85 + bob, z: p.z + Math.sin(p.aim) * 0.65, ry, sx: 0.9, sy: 0.22, sz: 0.25, color: C('#495057'), alpha });
    // satellites
    for (let i = 0; i < p.orbs; i++) {
      const a = g.t * 3 + (i / p.orbs) * Math.PI * 2;
      R.draw(MESH.ico, { x: p.x + Math.cos(a) * 2.4, y: 0.9, z: p.z + Math.sin(a) * 2.4, ry: g.t * 4, s: 0.38, color: C('#66d9e8'), emissive: 0.7 });
    }
  }

  function drawEnemy(g, e) {
    const d = A.ENEMIES[e.type];
    const col = C(d.color);
    const em = e.flash > 0 ? 1 : 0;
    const k = e.spawn > 0 ? 1 - e.spawn / 0.5 : 1;
    const face = -Math.atan2(g.player.z - e.z, g.player.x - e.x);
    shadow(e.x, e.z, e.r * 1.1 * k);
    switch (e.type) {
      case 'slime': {
        const sq = Math.sin(e.t * 8) * 0.15;
        R.draw(MESH.box, { x: e.x, y: (0.65 + sq * 0.3) * k, z: e.z, ry: face, sx: 1.3 * k * (1 - sq * 0.5), sy: 1.2 * k * (1 + sq), sz: 1.3 * k * (1 - sq * 0.5), color: col, emissive: em });
        break;
      }
      case 'runner':
        R.draw(MESH.cone4, { x: e.x, y: 0.6, z: e.z, ry: face, rz: -Math.PI / 2, sx: 1.1 * k, sy: 1.6 * k, sz: 1.1 * k, color: col, emissive: em });
        break;
      case 'shooter':
        R.draw(MESH.hex, { x: e.x, z: e.z, ry: face, sx: 1.3 * k, sy: 1.2 * k, sz: 1.3 * k, color: col, emissive: em });
        R.draw(MESH.box, { x: e.x + Math.cos(-face) * 0.6, y: 1, z: e.z + Math.sin(-face) * 0.6, ry: face, sx: 0.9 * k, sy: 0.3, sz: 0.3, color: C('#5c3d2e') });
        R.draw(MESH.cone, { x: e.x, y: 1.2 * k, z: e.z, ry: face, s: 0.9 * k, color: C('#ffd8a8'), emissive: em });
        break;
      case 'tank':
        R.draw(MESH.ico, { x: e.x, y: e.r * k, z: e.z, ry: e.t * 0.6, s: e.r * k, color: col, emissive: em });
        R.draw(MESH.box, { x: e.x, y: e.r * 2 + 0.6, z: e.z, sx: 1.6 * (e.hp / e.maxHp), sy: 0.12, sz: 0.12, color: C('#51cf66'), emissive: 1 });
        break;
      case 'splitter':
      case 'mini':
        R.draw(MESH.ico, { x: e.x, y: e.r * 1.2 * k, z: e.z, ry: e.t * 2, rx: e.t * 1.3, s: e.r * k, color: col, emissive: em });
        break;
      case 'boss': {
        const pulse = 1 + Math.sin(e.t * 3) * 0.04;
        R.draw(MESH.ico, { x: e.x, y: e.r * k, z: e.z, ry: e.t * 0.4, s: e.r * k * pulse, color: col, emissive: em || (e.charge > 0 ? 0.6 : 0) });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + e.t;
          R.draw(MESH.cone, { x: e.x + Math.cos(a) * e.r * 0.8, y: e.r * 1.75 * k, z: e.z + Math.sin(a) * e.r * 0.8, s: 0.7 * k, sy: 1.1 * k, color: C('#f08c00') });
        }
        break;
      }
      default:
        R.draw(MESH.box, { x: e.x, y: 0.6, z: e.z, s: e.r * 2, color: col });
    }
  }

  A.render = (g) => {
    const p = g.player;
    const sh = g.shake > 0 ? g.shake * 0.6 : 0;
    const ox = (Math.random() - 0.5) * sh, oz = (Math.random() - 0.5) * sh;
    const cam = { fov: 0.85, eye: [p.x * 0.9 + ox, 17, p.z * 0.9 + 12 + oz], target: [p.x * 0.9, 0, p.z * 0.9 - 0.5] };
    R.begin(cam);
    drawDecor();

    for (const k of g.pickups) {
      shadow(k.x, k.z, 0.5);
      R.draw(MESH.ico, { x: k.x, y: 0.7 + Math.sin(k.t * 4) * 0.15, z: k.z, ry: k.t * 2, s: 0.4, color: C('#ff6b9d'), emissive: 0.5 });
    }
    for (const e of g.enemies) drawEnemy(g, e);
    drawPlayer(g);
    for (const b of g.bullets) R.draw(MESH.ico, { x: b.x, y: 0.9, z: b.z, ry: g.t * 10, s: b.crit ? 0.3 : 0.2, color: C(b.crit ? '#ffd43b' : '#fff3bf'), emissive: 1 });
    for (const o of g.orbsE) R.draw(MESH.ico, { x: o.x, y: 0.9, z: o.z, ry: g.t * 6, s: 0.32, color: C('#e64980'), emissive: 0.8 });
    for (const q of g.particles) R.draw(MESH.box, { x: q.x, y: q.y, z: q.z, ry: q.rot, rx: q.rot, s: q.s * Math.min(1, q.life * 2), color: q.color, emissive: 0.3 });
  };

  // Point visé au sol à partir de la position de la souris (coordonnées écran normalisées)
  A.aimAt = (nx, ny) => (R && R.cam ? R.groundPoint(nx, ny, 0.9) : null);
})(window.A, window.E);
