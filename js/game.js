/*
 * Logique du jeu : joueur, ennemis, projectiles, vagues, améliorations.
 * Le rendu est dans render.js, les contrôles et menus dans main.js.
 */
window.A = window.A || {};
(function (A) {
  'use strict';

  A.ARENA = 22;           // rayon de l'arène
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

  // ---------- obstacles fixes (piliers et rochers) ----------
  A.OBSTACLES = [
    { x: 8, z: 5, r: 1.4, kind: 'pillar' }, { x: -9, z: -6, r: 1.4, kind: 'pillar' },
    { x: -6, z: 10, r: 1.8, kind: 'rock' }, { x: 11, z: -9, r: 1.6, kind: 'rock' },
    { x: 0, z: -13, r: 1.2, kind: 'pillar' }, { x: -15, z: 3, r: 1.5, kind: 'rock' },
    { x: 15, z: 12, r: 1.3, kind: 'rock' },
  ];

  // ---------- types d'ennemis ----------
  A.ENEMIES = {
    slime: { name: 'Gelée', hp: 20, speed: 2.6, r: 0.75, dmg: 10, score: 10, color: '#7bd389' },
    runner: { name: 'Fléchette', hp: 12, speed: 5.4, r: 0.55, dmg: 8, score: 12, color: '#ff6b6b', from: 2 },
    shooter: { name: 'Tourelle', hp: 26, speed: 2.2, r: 0.7, dmg: 10, score: 20, color: '#ffa94d', from: 3, range: 9 },
    tank: { name: 'Bloc', hp: 90, speed: 1.6, r: 1.25, dmg: 22, score: 30, color: '#9775fa', from: 4 },
    splitter: { name: 'Prisme', hp: 32, speed: 2.4, r: 0.85, dmg: 12, score: 18, color: '#3bc9db', from: 6 },
    mini: { name: 'Éclat', hp: 8, speed: 4.2, r: 0.45, dmg: 6, score: 4, color: '#99e9f2' },
    boss: { name: 'Colosse', hp: 650, speed: 1.9, r: 2.4, dmg: 30, score: 400, color: '#ffd43b' },
  };

  // ---------- améliorations proposées entre les vagues ----------
  A.UPGRADES = [
    { id: 'dmg', name: 'Balles lourdes', icon: '💥', desc: '+25 % de dégâts', apply: (p) => { p.damage *= 1.25; } },
    { id: 'rate', name: 'Gâchette rapide', icon: '⚡', desc: '+20 % de cadence de tir', apply: (p) => { p.fireDelay *= 0.8; } },
    { id: 'multi', name: 'Tir multiple', icon: '🔱', desc: '+1 projectile par tir', max: 5, apply: (p) => { p.multishot++; } },
    { id: 'pierce', name: 'Perforation', icon: '🗡️', desc: 'Les balles traversent 1 ennemi de plus', max: 4, apply: (p) => { p.pierce++; } },
    { id: 'speed', name: 'Bottes légères', icon: '👟', desc: '+12 % de vitesse de déplacement', max: 5, apply: (p) => { p.speed *= 1.12; } },
    { id: 'hp', name: 'Cœur robuste', icon: '❤️', desc: '+25 PV max et soin complet', apply: (p) => { p.maxHp += 25; p.hp = p.maxHp; } },
    { id: 'regen', name: 'Régénération', icon: '🌿', desc: '+1 PV par seconde', max: 5, apply: (p) => { p.regen += 1; } },
    { id: 'crit', name: 'Œil de lynx', icon: '🎯', desc: '+10 % de chance de coup critique (×2)', max: 6, apply: (p) => { p.crit += 0.1; } },
    { id: 'dash', name: 'Réflexes', icon: '💨', desc: '−25 % de recharge de l’esquive', max: 4, apply: (p) => { p.dashCd *= 0.75; } },
    { id: 'bspeed', name: 'Canon rayé', icon: '🚀', desc: '+25 % de vitesse et de portée des balles', max: 4, apply: (p) => { p.bulletSpeed *= 1.25; } },
    { id: 'orbit', name: 'Satellites', icon: '🪐', desc: '+1 orbe qui tourne autour de toi et blesse les ennemis', max: 4, apply: (p) => { p.orbs++; } },
    { id: 'vamp', name: 'Vampirisme', icon: '🩸', desc: 'Chaque ennemi vaincu rend 1 PV', max: 3, apply: (p) => { p.vamp += 1; } },
  ];

  A.newGame = () => {
    const g = {
      t: 0, wave: 0, score: 0, kills: 0, shake: 0,
      state: 'playing', // playing | upgrade | over
      player: {
        x: 0, z: 0, vx: 0, vz: 0, r: 0.6, aim: 0,
        hp: 100, maxHp: 100, regen: 0, speed: 7.5,
        damage: 10, fireDelay: 0.28, fireT: 0, multishot: 1, pierce: 0, crit: 0.05, bulletSpeed: 20,
        dashCd: 2, dashT: 0, dashing: 0, inv: 0, orbs: 0, vamp: 0,
        taken: {}, hitFlash: 0,
      },
      enemies: [], bullets: [], orbsE: [], particles: [], pickups: [], spawnQueue: [], spawnT: 0,
      choices: [], messages: [],
    };
    A.startWave(g);
    return g;
  };

  // ---------- vagues ----------
  A.startWave = (g) => {
    g.wave++;
    const w = g.wave;
    const queue = [];
    if (w % 5 === 0) {
      queue.push('boss');
      for (let i = 0; i < w; i++) queue.push(Math.random() < 0.5 ? 'slime' : 'runner');
    } else {
      let budget = 6 + w * 3;
      const pool = Object.entries(A.ENEMIES).filter(([k, d]) => k !== 'boss' && k !== 'mini' && (d.from || 1) <= w);
      const cost = { slime: 1, runner: 1, shooter: 2, tank: 3, splitter: 2 };
      while (budget > 0) {
        const [k] = pool[Math.floor(Math.random() * pool.length)];
        queue.push(k);
        budget -= cost[k];
      }
    }
    g.spawnQueue = queue;
    g.spawnT = 0.6;
    g.messages.push({ text: w % 5 === 0 ? `Vague ${w} — Boss !` : `Vague ${w}`, t: 2.2 });
  };

  function spawn(g, type, x, z) {
    const d = A.ENEMIES[type];
    const scale = 1 + 0.13 * (g.wave - 1);
    if (x == null) {
      const a = rand(0, Math.PI * 2);
      x = Math.cos(a) * (A.ARENA - 1.5);
      z = Math.sin(a) * (A.ARENA - 1.5);
    }
    const hp = d.hp * (type === 'boss' ? g.wave / 5 : scale);
    g.enemies.push({
      type, x, z, hp, maxHp: hp, r: d.r, speed: d.speed * (1 + 0.02 * g.wave), dmg: d.dmg * (1 + 0.06 * (g.wave - 1)),
      t: rand(0, 10), shootT: rand(1, 2.5), flash: 0, spawn: 0.5, vx: 0, vz: 0, charge: 0,
    });
  }

  // ---------- particules ----------
  function burst(g, x, y, z, color, n = 10, power = 6) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), up = rand(2, 7);
      g.particles.push({ x, y, z, vx: Math.cos(a) * rand(1, power), vy: up, vz: Math.sin(a) * rand(1, power), life: rand(0.4, 0.9), max: 0.9, s: rand(0.12, 0.28), color, rot: rand(0, 6) });
    }
  }

  // ---------- tir ----------
  function shoot(g) {
    const p = g.player;
    const n = p.multishot;
    const spread = 0.13;
    for (let i = 0; i < n; i++) {
      const a = p.aim + (i - (n - 1) / 2) * spread;
      const crit = Math.random() < p.crit;
      g.bullets.push({
        x: p.x + Math.cos(a) * 0.9, z: p.z + Math.sin(a) * 0.9,
        vx: Math.cos(a) * p.bulletSpeed, vz: Math.sin(a) * p.bulletSpeed,
        dmg: p.damage * (crit ? 2 : 1), crit, pierce: p.pierce, life: 0.9 * (p.bulletSpeed / 20), hit: new Set(),
      });
    }
  }

  function hurtPlayer(g, dmg) {
    const p = g.player;
    if (p.inv > 0 || p.dashing > 0 || g.state !== 'playing') return;
    p.hp -= dmg;
    p.inv = 0.6;
    p.hitFlash = 0.2;
    g.shake = 0.35;
    burst(g, p.x, 1, p.z, [1, 0.35, 0.35], 8, 4);
    if (p.hp <= 0) {
      p.hp = 0;
      g.state = 'over';
      burst(g, p.x, 1, p.z, [0.35, 0.6, 1], 40, 9);
    }
  }

  function killEnemy(g, e) {
    const d = A.ENEMIES[e.type];
    g.score += d.score;
    g.kills++;
    g.player.hp = Math.min(g.player.maxHp, g.player.hp + g.player.vamp);
    burst(g, e.x, 0.8, e.z, A.hex(d.color), e.type === 'boss' ? 60 : 14, e.type === 'boss' ? 12 : 6);
    if (e.type === 'boss') g.shake = 0.8;
    if (e.type === 'splitter') for (let i = 0; i < 3; i++) spawn(g, 'mini', e.x + rand(-1, 1), e.z + rand(-1, 1));
    if (Math.random() < (e.type === 'boss' ? 1 : 0.06)) g.pickups.push({ x: e.x, z: e.z, t: 0, heal: e.type === 'boss' ? 60 : 20 });
  }

  // Repousse un cercle hors des obstacles et le garde dans l'arène
  function collide(o) {
    for (const ob of A.OBSTACLES) {
      const dx = o.x - ob.x, dz = o.z - ob.z, d = Math.hypot(dx, dz), m = ob.r + o.r;
      if (d < m && d > 0) { o.x = ob.x + (dx / d) * m; o.z = ob.z + (dz / d) * m; }
    }
    const d = Math.hypot(o.x, o.z), lim = A.ARENA - o.r;
    if (d > lim) { o.x *= lim / d; o.z *= lim / d; }
  }

  // ---------- mise à jour ----------
  A.update = (g, dt, input) => {
    g.t += dt;
    g.shake = Math.max(0, g.shake - dt);
    g.messages.forEach((m) => { m.t -= dt; });
    g.messages = g.messages.filter((m) => m.t > 0);
    updateParticles(g, dt);
    if (g.state !== 'playing') return;

    const p = g.player;
    // déplacement (relatif à l'écran : la caméra regarde vers −z)
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let mz = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const ml = Math.hypot(mx, mz);
    if (ml) { mx /= ml; mz /= ml; }
    p.dashT = Math.max(0, p.dashT - dt);
    if (input.dash && p.dashT <= 0 && ml) {
      p.dashing = 0.18;
      p.dashT = p.dashCd;
      p.vx = mx * 26; p.vz = mz * 26;
      burst(g, p.x, 0.3, p.z, [0.8, 0.9, 1], 8, 3);
    }
    if (p.dashing > 0) {
      p.dashing -= dt;
    } else {
      p.vx = mx * p.speed; p.vz = mz * p.speed;
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    collide(p);
    if (input.aim) p.aim = Math.atan2(input.aim[2] - p.z, input.aim[0] - p.x);
    p.inv = Math.max(0, p.inv - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);

    p.fireT -= dt;
    if (input.fire && p.fireT <= 0) { shoot(g); p.fireT = p.fireDelay; }

    // apparition des ennemis
    if (g.spawnQueue.length) {
      g.spawnT -= dt;
      if (g.spawnT <= 0) {
        spawn(g, g.spawnQueue.shift());
        g.spawnT = Math.max(0.18, 0.7 - g.wave * 0.03);
      }
    }

    // ennemis
    for (const e of g.enemies) {
      const d = A.ENEMIES[e.type];
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      if (e.spawn > 0) { e.spawn -= dt; continue; }
      const dx = p.x - e.x, dz = p.z - e.z, dl = Math.hypot(dx, dz) || 1;
      let sp = e.speed;
      let dirx = dx / dl, dirz = dz / dl;
      if (e.type === 'shooter') {
        if (dl < d.range - 1) { dirx = -dirx; dirz = -dirz; } else if (dl < d.range + 1) sp = 0;
        e.shootT -= dt;
        if (e.shootT <= 0 && dl < d.range + 6) {
          e.shootT = 2.2;
          g.orbsE.push({ x: e.x, z: e.z, vx: (dx / dl) * 8, vz: (dz / dl) * 8, life: 3, dmg: e.dmg });
        }
      }
      if (e.type === 'boss') {
        e.shootT -= dt;
        if (e.shootT <= 0) {
          e.shootT = 2.6;
          const n = 14 + Math.floor(g.wave / 5) * 2;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + e.t;
            g.orbsE.push({ x: e.x, z: e.z, vx: Math.cos(a) * 7, vz: Math.sin(a) * 7, life: 4, dmg: e.dmg * 0.5 });
          }
        }
        // charge de temps en temps
        e.charge -= dt;
        if (e.charge < -5) e.charge = 0.8;
        if (e.charge > 0) sp *= 3.2;
      }
      e.vx = dirx * sp; e.vz = dirz * sp;
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (dl < e.r + p.r) hurtPlayer(g, e.dmg);
    }
    // séparation entre ennemis
    for (let i = 0; i < g.enemies.length; i++) {
      const a = g.enemies[i];
      for (let j = i + 1; j < g.enemies.length; j++) {
        const b = g.enemies[j];
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r;
        if (d < m && d > 0) {
          const push = (m - d) / 2, nx = dx / d, nz = dz / d;
          a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        }
      }
      collide(a);
    }

    // satellites
    for (let i = 0; i < p.orbs; i++) {
      const a = g.t * 3 + (i / p.orbs) * Math.PI * 2;
      const o = { x: p.x + Math.cos(a) * 2.4, z: p.z + Math.sin(a) * 2.4 };
      for (const e of g.enemies) {
        if (e.spawn <= 0 && dist2(o, e) < (e.r + 0.45) ** 2) {
          e.hp -= p.damage * 2.5 * dt;
          e.flash = 0.05;
        }
      }
    }

    // balles du joueur
    for (const b of g.bullets) {
      b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
      for (const ob of A.OBSTACLES) if (dist2(b, ob) < ob.r * ob.r) { b.life = 0; burst(g, b.x, 0.9, b.z, [0.9, 0.9, 0.8], 3, 2); }
      for (const e of g.enemies) {
        if (b.life <= 0 || e.spawn > 0 || b.hit.has(e)) continue;
        if (dist2(b, e) < (e.r + 0.25) ** 2) {
          e.hp -= b.dmg;
          e.flash = 0.1;
          b.hit.add(e);
          burst(g, b.x, 0.9, b.z, b.crit ? [1, 0.85, 0.2] : [1, 1, 1], b.crit ? 6 : 3, 3);
          if (b.pierce-- <= 0) b.life = 0;
        }
      }
    }
    g.bullets = g.bullets.filter((b) => b.life > 0);

    // projectiles ennemis
    for (const o of g.orbsE) {
      o.x += o.vx * dt; o.z += o.vz * dt; o.life -= dt;
      if (Math.hypot(o.x, o.z) > A.ARENA) o.life = 0;
      if (o.life > 0 && dist2(o, p) < (p.r + 0.35) ** 2) { hurtPlayer(g, o.dmg); o.life = 0; }
    }
    g.orbsE = g.orbsE.filter((o) => o.life > 0);

    // morts
    for (const e of g.enemies) if (e.hp <= 0) killEnemy(g, e);
    g.enemies = g.enemies.filter((e) => e.hp > 0);

    // soins au sol (attirés quand on est proche)
    for (const k of g.pickups) {
      k.t += dt;
      const d = Math.sqrt(dist2(k, p));
      if (d < 4) { k.x += ((p.x - k.x) / d) * 9 * dt; k.z += ((p.z - k.z) / d) * 9 * dt; }
      if (d < 0.9) { p.hp = Math.min(p.maxHp, p.hp + k.heal); k.done = true; burst(g, p.x, 1, p.z, [1, 0.4, 0.55], 10, 3); }
    }
    g.pickups = g.pickups.filter((k) => !k.done && k.t < 20);

    // fin de vague → choix d'amélioration
    if (!g.spawnQueue.length && !g.enemies.length && g.state === 'playing') {
      g.score += 50 * g.wave;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.15);
      g.choices = pickUpgrades(p);
      g.state = 'upgrade';
    }
  };

  function updateParticles(g, dt) {
    for (const q of g.particles) {
      q.vy -= 18 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < 0.1) { q.y = 0.1; q.vy *= -0.4; q.vx *= 0.7; q.vz *= 0.7; }
      q.life -= dt;
      q.rot += dt * 6;
    }
    g.particles = g.particles.filter((q) => q.life > 0);
    if (g.particles.length > 500) g.particles.splice(0, g.particles.length - 500);
  }

  function pickUpgrades(p) {
    const ok = A.UPGRADES.filter((u) => !u.max || (p.taken[u.id] || 0) < u.max);
    const out = [];
    while (out.length < 3 && ok.length) out.push(ok.splice(Math.floor(Math.random() * ok.length), 1)[0]);
    return out;
  }

  A.choose = (g, i) => {
    const u = g.choices[i];
    if (!u || g.state !== 'upgrade') return;
    u.apply(g.player);
    g.player.taken[u.id] = (g.player.taken[u.id] || 0) + 1;
    g.choices = [];
    g.state = 'playing';
    A.startWave(g);
  };

  A.hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
})(window.A);
