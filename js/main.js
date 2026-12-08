/*
 * Boucle principale, contrôles, interface (HUD et menus).
 */
(function (A) {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const BEST_KEY = 'arene-polygone-record';

  let g = null;
  let screen = 'menu'; // menu | game | paused
  const input = { up: false, down: false, left: false, right: false, fire: false, dash: false, aim: null };
  let mouse = { nx: 0, ny: 0 };

  // e.code = position physique de la touche : ZQSD en AZERTY et WASD en QWERTY fonctionnent tous les deux
  const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

  const best = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || { score: 0, wave: 0 }; } catch (e) { return { score: 0, wave: 0 }; } };
  const saveBest = (b) => { try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch (e) { /* rien */ } };

  function show(id) {
    document.querySelectorAll('.overlay').forEach((o) => o.classList.toggle('hidden', o.id !== id));
  }

  function start() {
    g = A.newGame();
    screen = 'game';
    show(null);
    $('#hud').classList.remove('hidden');
    $('#upgradesTaken').innerHTML = '';
  }

  function pause(on) {
    if (!g || g.state === 'over') return;
    if (on && screen === 'game' && g.state === 'playing') { screen = 'paused'; show('pause'); }
    else if (!on && screen === 'paused') { screen = 'game'; show(null); }
  }

  // ---------- HUD ----------
  let lastState = null;
  function hud() {
    const p = g.player;
    $('#hpFill').style.width = `${(p.hp / p.maxHp) * 100}%`;
    $('#hpText').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    $('#wave').textContent = `Vague ${g.wave}`;
    $('#score').textContent = g.score.toLocaleString('fr-FR');
    $('#kills').textContent = g.kills;
    $('#dashFill').style.width = `${(1 - p.dashT / p.dashCd) * 100}%`;
    $('#dash').classList.toggle('ready', p.dashT <= 0);
    const left = g.enemies.length + g.spawnQueue.length;
    $('#left').textContent = left ? `${left} ennemi${left > 1 ? 's' : ''}` : '';
    const boss = g.enemies.find((e) => e.type === 'boss');
    $('#bossBar').classList.toggle('hidden', !boss);
    if (boss) $('#bossFill').style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`;
    const msg = g.messages[g.messages.length - 1];
    const m = $('#message');
    m.textContent = msg ? msg.text : '';
    m.style.opacity = msg ? Math.min(1, msg.t) : 0;

    if (g.state !== lastState) {
      lastState = g.state;
      if (g.state === 'upgrade') showUpgrades();
      if (g.state === 'over') setTimeout(gameOver, 900);
    }
  }

  function showUpgrades() {
    const box = $('#choices');
    box.innerHTML = '';
    g.choices.forEach((u, i) => {
      const lv = g.player.taken[u.id] || 0;
      const b = document.createElement('button');
      b.className = 'choice';
      b.innerHTML = `<span class="key">${i + 1}</span><span class="icon">${u.icon}</span><b>${u.name}</b><span>${u.desc}</span>${u.max ? `<small>${lv} / ${u.max}</small>` : lv ? `<small>niveau ${lv}</small>` : ''}`;
      b.addEventListener('click', () => pick(i));
      box.append(b);
    });
    $('#upTitle').textContent = `Vague ${g.wave} terminée !`;
    show('upgrade');
  }
  function pick(i) {
    if (!g || g.state !== 'upgrade') return;
    const u = g.choices[i];
    A.choose(g, i);
    const t = $('#upgradesTaken');
    const id = `up-${u.id}`;
    let el = document.getElementById(id);
    if (!el) { el = document.createElement('span'); el.id = id; el.title = u.name; t.append(el); }
    el.textContent = `${u.icon}${g.player.taken[u.id] > 1 ? '×' + g.player.taken[u.id] : ''}`;
    show(null);
  }

  function gameOver() {
    const b = best();
    const record = g.score > b.score;
    if (record) saveBest({ score: g.score, wave: g.wave });
    $('#overStats').innerHTML = `
      <div><span>Score</span><b>${g.score.toLocaleString('fr-FR')}</b></div>
      <div><span>Vague atteinte</span><b>${g.wave}</b></div>
      <div><span>Ennemis vaincus</span><b>${g.kills}</b></div>
      <div><span>Record</span><b>${Math.max(b.score, g.score).toLocaleString('fr-FR')}</b></div>`;
    $('#newRecord').classList.toggle('hidden', !record);
    show('over');
  }

  function renderMenuBest() {
    const b = best();
    $('#bestMenu').textContent = b.score ? `Record : ${b.score.toLocaleString('fr-FR')} points (vague ${b.wave})` : 'Pas encore de record';
  }

  // ---------- boucle ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (g) {
      if (screen === 'game') {
        input.aim = A.aimAt(mouse.nx, mouse.ny);
        A.update(g, dt, input);
        input.dash = false;
      }
      A.render(g);
      hud();
    } else {
      A.render(demo);
      demo.t += dt;
    }
    requestAnimationFrame(frame);
  }

  // Scène de fond du menu : l'arène avec quelques ennemis qui bougent sur place
  const demo = { t: 0, shake: 0, state: 'over', player: { x: 0, z: 0, vx: 0, vz: 0, aim: 0, orbs: 0, inv: 0, hitFlash: 0, dashing: 0 }, enemies: [], bullets: [], orbsE: [], particles: [], pickups: [] };
  (function fillDemo() {
    const types = ['slime', 'runner', 'tank', 'shooter', 'splitter', 'slime', 'runner'];
    types.forEach((type, i) => {
      const a = (i / types.length) * Math.PI * 2;
      const d = A.ENEMIES[type];
      demo.enemies.push({ type, x: Math.cos(a) * 9, z: Math.sin(a) * 7, r: d.r, hp: 1, maxHp: 1, t: i, flash: 0, spawn: 0, charge: 0 });
    });
  })();

  // ---------- démarrage ----------
  document.addEventListener('DOMContentLoaded', () => {
    try {
      A.initRender($('#canvas'));
    } catch (e) {
      $('#menu').innerHTML = `<div class="panel"><h1>Arène Polygone</h1><p>${e.message}</p><p>Essaie avec un navigateur récent (Chrome, Firefox, Edge).</p></div>`;
      return;
    }
    renderMenuBest();
    show('menu');

    $('#play').addEventListener('click', start);
    $('#again').addEventListener('click', start);
    $('#toMenu').addEventListener('click', () => { g = null; screen = 'menu'; $('#hud').classList.add('hidden'); renderMenuBest(); show('menu'); });
    $('#resume').addEventListener('click', () => pause(false));
    $('#quit').addEventListener('click', () => { g = null; screen = 'menu'; $('#hud').classList.add('hidden'); renderMenuBest(); show('menu'); });

    window.addEventListener('keydown', (e) => {
      if (KEYS[e.code]) { input[KEYS[e.code]] = true; e.preventDefault(); }
      if (e.code === 'Space') { if (!e.repeat) input.dash = true; e.preventDefault(); }
      if (e.code === 'Escape' || e.code === 'KeyP') pause(screen !== 'paused');
      if (g && g.state === 'upgrade' && ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].includes(e.code)) pick(+e.code.slice(-1) - 1);
      if (e.code === 'Enter' && (screen === 'menu' || (g && g.state === 'over'))) start();
    });
    window.addEventListener('keyup', (e) => { if (KEYS[e.code]) input[KEYS[e.code]] = false; });
    const canvas = $('#canvas');
    window.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      mouse = { nx: ((e.clientX - r.left) / r.width) * 2 - 1, ny: -(((e.clientY - r.top) / r.height) * 2 - 1) };
    });
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) input.fire = true; });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { Object.keys(KEYS).forEach((k) => { input[KEYS[k]] = false; }); input.fire = false; pause(true); });

    requestAnimationFrame(frame);
  });

  // Accès pour les tests et le débogage dans la console
  A.debug = () => g;
})(window.A);
