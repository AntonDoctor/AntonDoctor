// Ritar spelplanen på canvas. Läser G och den pågående striden, ändrar aldrig reglerna.
const $ = id => document.getElementById(id);
const cv = $('cv'), cx = cv.getContext('2d'), IMG = {};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
for (const k of [...Object.keys(UNITS), 'plan']) { const i = new Image(); i.src = `img/${k}.webp`; IMG[k] = i; }
const SCALE = { hoplit: .95, guldhund: .78, orakel: .95, valnad: .98, hippokamp: 1.02, stymfal: .95, bronstjur: .9, siren: 1, harpya: .98, atalante: .97, kyklop: 1.2, kerberos: 1, pegasos: 1.1, medusa: 1.02, triton: 1.08, artemis: 1.05, erinys: 1.05, talos: 1.2, herakles: 1.15, minotauros: 1.25, skylla: 1.25, hermes: 1.08, zeus: 1.2, hades: 1.2, vildsvin: .68, kentaur: 1, hydra: 1.5 };
const FX = { stone: '#d8d2bd', feather: '#f0b763', hero: '#ffcf70', wind: '#e8f4ff', forge: '#ff9a4a', venom: '#a4ec4f', mist: '#d9f0e6', slash: '#fff3d6', spirit: '#8ff0b4', wave: '#6cc6ee', iron: '#d6d0c4', note: '#8fd8ff', rage: '#ff6b57', quake: '#d3a873', gold: '#ffd873', dark: '#7ff0a8', bolt: '#fff6b8', arrow: '#f5e9c9' };
// Ikoner för föremålsdelarna, ritade i en ruta på 24x24
const GLYPH = { svard: 'M12 2l2.2 3v9h3v2.4h-3.8V21h-2.8v-4.6H6.8V14h3V5z', bage: 'M6 3c9 1 13 8 13 9s-4 8-13 9l-.6-2C12 17.500 15.500 13.500 15.500 12S12 6.500 5.400 5zM5 11.200h9v1.600H5z', stav: 'M12 2l4 4.500L12 11 8 6.500zM10.900 12h2.200v10h-2.200z', skold: 'M12 2l8 3v6c0 5.500-3.500 9-8 11-4.500-2-8-5.500-8-11V5z', hjarta: 'M8 2h8v2h-1.500v2.300c3.500 1.200 5 3.700 5 6.200 0 3.800-3 6.500-5 7.500h1V22h-7v-2h1c-2-1-5-3.700-5-7.500 0-2.500 1.500-5 5-6.200V4H8z' };
const GCOL = { svard: '#e9dcc0', bage: '#b7d977', stav: '#7cc4f0', skold: '#d8a560', hjarta: '#f08a5c' };
const P2D = Object.fromEntries(Object.entries(GLYPH).map(([k, d]) => [k, new Path2D(d)]));

const View = { w: 0, h: 0, s: 60, cx: 0, top: 0, sq: .6, parts: [], nums: [], bolts: [], shake: 0, t: 0, drag: null, hover: null, vis: new Map() };
const kOf = y => .84 + .026 * y, inv = v => { let y = v; for (let i = 0; i < 6; i++) y = v / (.84 + .013 * y); return y; };
function proj(x, y) { if (GL.on) return GL.proj(x, y); const k = kOf(y); return [View.cx + (x - 3.25) * View.s * k, View.top + (.84 * y + .013 * y * y) * View.s * View.sq, k]; }
const BENCH_Y = 7.35, benchXY = b => [3.25 + (b - 4) * .86, BENCH_Y];
const cellXY = (c, r) => hexXY(c, r);

function layout() {
  const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  cv.width = w * d; cv.height = h * d; View.d = d; View.w = w; View.h = h;
  const big = innerWidth >= 900, side = big ? 205 : 2, head = big ? 12 : h < 420 ? 48 : 104, foot = big ? 14 : 62;
  const H = h - head - foot; // total höjd i rutor: bänkens djup * sq + en figur
  const total = .84 * 7.75 + .013 * 60; View.s = Math.min((w - side * 2) / 8.05, H / (total * .5 + 1.5));
  View.sq = Math.min(1, Math.max(.5, (H / View.s - 1.5) / total)); const used = View.s * (total * View.sq + 1.5);
  View.cx = w / 2; View.top = head + (H - used) / 2 + View.s * 1.42;
}
const GL = { on: false }; // fylls i av render3d.js om WebGL finns
new ResizeObserver(() => { layout(); if (GL.on) GL.resize(); }).observe(cv);

function unproj(px, py) { if (GL.on) return GL.unproj(px, py); const y = inv((py - View.top) / View.s / View.sq); return [(px - View.cx) / View.s / kOf(y) + 3.25, y]; }
function pick(px, py) { // skärmpunkt till ruta eller bänkplats
  const [x, y] = unproj(px, py);
  if (y > 6.65) { const b = Math.round((x - 3.25) / .86 + 4); return b >= 0 && b < 9 && y < 8.3 ? { b } : null; }
  let best = null, bd = .62; for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) { const [a, b] = cellXY(c, r), q = Math.hypot(a - x, b - y); if (q < bd) { bd = q; best = { c, gr: r, r: r - 4 }; } }
  return best;
}
function hexPath(c, r, k = .94) { const [x, y] = cellXY(c, r); cx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6, p = proj(x + Math.cos(a) * .577 * k, y + Math.sin(a) * .577 * k); i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]); } cx.closePath(); }

function drawItem(g, id, x, y, s) { // ett färdigt föremål visar båda sina delar
  const parts = id.split('+'); g.save(); g.translate(x, y); g.fillStyle = '#160b0d'; g.fillRect(0, 0, s, s); g.strokeStyle = parts[1] ? '#e9b64e' : '#a5877a'; g.lineWidth = Math.max(1, s / 14); g.strokeRect(0, 0, s, s);
  parts.forEach((p, i) => { g.save(); const k = parts[1] ? .58 : .82; g.translate(parts[1] ? (i ? s * .4 : s * .03) : s * .09, parts[1] ? (i ? s * .4 : s * .03) : s * .09); g.scale(s * k / 24, s * k / 24); g.fillStyle = GCOL[p]; g.fill(P2D[p]); g.restore(); }); g.restore();
}
const itemSVG = id => { const p = id.split('+'); return `<svg viewBox="0 0 24 24" aria-hidden="true">${p.map((k, i) => `<path d="${GLYPH[k]}" fill="${GCOL[k]}" transform="${p[1] ? (i ? 'translate(9.500 9.500) scale(.58)' : 'translate(.5 .5) scale(.58)') : 'translate(2.400 2.400) scale(.8)'}"/>`).join('')}</svg>`; };

function spriteBox(id, star, k) { const im = IMG[id], h = View.s * k * 1.05 * (SCALE[id] || 1) * [1, 1.1, 1.25][star - 1], r = im.naturalWidth ? im.naturalWidth / im.naturalHeight : 1; const w = Math.min(h * r, h * 1.35); return [w, w / r]; }
function drawUnit(u, x, y, o = {}) { // x, y i rutor
  const [sx, sy, k] = proj(x, y), [w, h] = spriteBox(u.id, u.star, k), v = o.v || {}, S = View.s * k, col = COSTS[UNITS[u.id].c] || '#777';
  cx.save(); cx.globalAlpha = o.a ?? 1;
  cx.beginPath(); cx.ellipse(sx, sy + S * .06, S * .36, S * .36 * View.sq, 0, 0, 7); cx.fillStyle = 'rgba(5,10,7,.5)'; cx.fill();
  cx.lineWidth = Math.max(2, S * .035); cx.strokeStyle = o.foe ? '#d5434c' : o.sel ? '#fff' : col; cx.stroke();
  const bob = calm ? 0 : Math.sin(View.t * 2.2 + (u.uid || x * 9) * 1.7) * .012, lunge = v.lunge || 0, hop = (o.hop || 0) * S;
  const im = IMG[u.id]; cx.translate(sx + lunge * (v.dx || 0) * S * .22, sy + S * .1 - hop + lunge * (v.dy || 0) * S * .12 - (o.lift || 0) * S * .2); cx.save(); cx.scale(o.flip ? -1 : 1, 1 + bob);
  if (u.star === 3) { cx.shadowColor = '#ffd873'; cx.shadowBlur = S * .2; }
  if (v.hit > 0) cx.filter = 'brightness(1.7)'; else if (o.stun) cx.filter = 'saturate(.35) brightness(1.1)';
  if (im.complete && im.naturalWidth) cx.drawImage(im, -w / 2, -h, w, h); else { cx.fillStyle = col; cx.fillRect(-w / 4, -h * .8, w / 2, h * .8); }
  cx.restore(); cx.restore();
  return { x: sx, y: sy, w, h, S, hop };
}
function drawBars(u, b, foe) {
  const w = b.S * .74, x = b.x - w / 2, y = b.y - b.h - b.S * .16 - b.hop, hh = Math.max(4, b.S * .075), full = Math.max(u.maxhp, u.hp + (u.shield || 0));
  cx.fillStyle = '#160b0d'; cx.fillRect(x - 1, y - 1, w + 2, hh + (u.maxmana ? hh * .7 : 0) + 2);
  cx.fillStyle = foe ? '#d5434c' : '#7fb069'; cx.fillRect(x, y, w * u.hp / full, hh);
  if (u.shield > 0) { cx.fillStyle = '#eee8d6'; cx.fillRect(x + w * u.hp / full, y, w * u.shield / full, hh); }
  cx.fillStyle = 'rgba(22,11,13,.55)'; for (let q = 400; q < full; q += 400) cx.fillRect(x + w * q / full, y, 1, hh);
  if (u.maxmana) { cx.fillStyle = '#5fa3cc'; cx.fillRect(x, y + hh + 1, w * Math.min(1, u.mana / u.maxmana), hh * .6); }
  drawStars(u, b.x, y - hh * .9, b.S); drawGear(u, b.x, y + hh * 1.8, b.S);
}
function drawStars(u, x, y, S) { if (u.star < 2 && !u.c === undefined) return; const r = Math.max(3, S * .055); for (let i = 0; i < u.star; i++) { const X = x + (i - (u.star - 1) / 2) * r * 2.6; cx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * .45 : r; cx.lineTo(X + Math.cos(a) * q, y + Math.sin(a) * q); } cx.closePath(); cx.fillStyle = ['#b98a5a', '#dfe5e1', '#ffd05e'][u.star - 1]; cx.strokeStyle = '#160b0d'; cx.lineWidth = 2; cx.stroke(); cx.fill(); } }
function drawGear(u, x, y, S) { const n = u.items.length, s = Math.max(9, S * .18); u.items.forEach((it, i) => drawItem(cx, it, x + (i - n / 2) * (s + 2) + 1, y, s)); }

const visOf = u => { let v = View.vis.get(u); if (!v) View.vis.set(u, v = { lunge: 0, hit: 0, dx: 0, dy: 0 }); return v; };
const posOf = u => { // mjuk förflyttning mellan rutor
  const a = cellXY(u.c, u.r); if (!(u.moving > 0) || u.pc == null) return [...a, 0]; const b = cellXY(u.pc, u.pr), q = 1 - u.moving / u.moveT; return [b[0] + (a[0] - b[0]) * q, b[1] + (a[1] - b[1]) * q, u.hop ? Math.sin(q * Math.PI) * .9 : Math.abs(Math.sin(q * Math.PI)) * .06];
};
const mid = (u, up = .45) => { const [x, y] = posOf(u), p = proj(x, y); return [p[0], p[1] - View.s * p[2] * up]; };
function burst(x, y, col, n, pow) { if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = pow * (.3 + Math.random()); View.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7 - pow * .3, l: .5 + Math.random() * .3, t: 0, col, r: 1.5 + Math.random() * 3 }); } if (View.parts.length > 500) View.parts.splice(0, View.parts.length - 500); }
function consume(f) {
  for (const e of f.events) {
    if (e.t === 'num') { const [x, y] = mid(e.u, .8); if (View.nums.length < 60) View.nums.push({ x: x + (Math.random() - .5) * View.s * .5, y, v: Math.round(e.v), t: 0, col: e.k === 'heal' ? '#9be37a' : e.k === 'ap' ? '#9ad8ff' : e.crit ? '#ffb13d' : '#fff', big: e.crit || e.v > 300 }); if (e.k !== 'heal') visOf(e.u).hit = .09; }
    else if (e.t === 'melee') { const a = mid(e.u), b = mid(e.to), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, v = visOf(e.u); v.lunge = 1; v.dx = (b[0] - a[0]) / L; v.dy = (b[1] - a[1]) / L; if (GL.on) GL.event(e); Sound.hit(); }
    else if (GL.on && ['bolt', 'fx', 'line', 'death', 'shield', 'jump'].includes(e.t)) { GL.event(e); if (e.t === 'death') Sound.die(); if (e.t === 'bolt') { const v = visOf(e.from), a = posOf(e.from), b = posOf(e.to), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; v.lunge = .6; v.dx = -(b[0] - a[0]) / L; v.dy = -(b[1] - a[1]) / L; } }
    else if (e.t === 'bolt') { View.bolts.push({ a: mid(e.from), to: e.to, t: 0, d: e.d, col: FX[e.kind], big: e.kind !== 'arrow' }); if (e.kind === 'arrow') { const v = visOf(e.from); v.lunge = .5; v.dy = -.3; v.dx = 0; } }
    else if (e.t === 'fx') { const [x, y, k] = proj(...cellXY(e.c, e.r)), col = FX[e.kind]; if (e.kind === 'bolt') View.nums.push({ zap: 1, x, y, t: 0, seed: Math.random() }); else View.nums.push({ ring: 1, x, y, t: 0, col, rad: View.s * k * (.45 + e.rad * .85) }); burst(x, y - View.s * .35, col, 8 + e.rad * 7, View.s * (1 + e.rad * .5)); }
    else if (e.t === 'line') { const a = mid(e.u); View.nums.push({ beam: 1, x: a[0], y: a[1], dx: e.dx, dy: e.dy * View.sq, col: FX[e.kind], t: 0 }); }
    else if (e.t === 'cast') { const [x, y] = mid(e.u, 1.25); View.nums.push({ txt: e.u.d.a, x, y, t: 0 }); visOf(e.u).cast = 1; if (GL.on) GL.event(e); Sound.cast(); }
    else if (e.t === 'death') { const [x, y] = mid(e.u); burst(x, y, '#cfd6c8', 16, View.s * 1.2); View.nums.push({ gone: e.u, pos: posOf(e.u), t: 0 }); Sound.die(); }
    else if (e.t === 'shield') { const [x, y, k] = proj(...posOf(e.u)); View.nums.push({ ring: 1, x, y, t: 0, col: '#eee8d6', rad: View.s * k * .5 }); }
  }
  f.events.length = 0;
}

function drawGround(w, h, drag, over, f) { // 2D-reserven
  const bg = IMG.plan; cx.fillStyle = '#26332a'; cx.fillRect(0, 0, w, h);
  if (bg.naturalWidth) { const hz = View.top - View.s * .6, bh = Math.max(w * bg.naturalHeight / bg.naturalWidth, hz / .32, (h - hz) / .68), bw = bh * bg.naturalWidth / bg.naturalHeight; cx.drawImage(bg, (w - bw) / 2, hz - bh * .32, bw, bh); /* horisonten ligger ungefär 32 % ner i bilden */ cx.fillStyle = 'rgba(16,26,20,.3)'; cx.fillRect(0, 0, w, h); }
  for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) { const own = r > 3; hexPath(c, r); cx.fillStyle = drag && own && !f ? 'rgba(233,182,78,.16)' : own ? 'rgba(235,240,220,.07)' : 'rgba(10,16,12,.14)'; cx.fill(); cx.lineWidth = 1.2; cx.strokeStyle = own ? 'rgba(240,234,216,.38)' : 'rgba(240,234,216,.15)'; cx.stroke(); if (over && over.gr === r && over.c === c && own && !f) { cx.fillStyle = 'rgba(233,182,78,.5)'; cx.fill(); } }
  for (let b = 0; b < 9; b++) { const [x, y] = benchXY(b), p = proj(x, y), s = View.s * p[2]; cx.fillStyle = over?.b === b ? 'rgba(233,182,78,.5)' : 'rgba(13,20,16,.5)'; cx.beginPath(); cx.ellipse(p[0], p[1] + s * .05, s * .39, s * .36 * View.sq, 0, 0, 7); cx.fill(); cx.strokeStyle = 'rgba(240,234,216,.3)'; cx.stroke(); }
}
function render(dt, scene) { // scene: { fight, player, drag }
  View.t += dt; const { w, h, d } = View; if (!w) return; cx.setTransform(d, 0, 0, d, 0, 0);
  const drag = View.drag, over = drag?.over, f = scene.fight, P = scene.player;
  if (GL.on) cx.clearRect(0, 0, w, h); else drawGround(w, h, drag, over, f);
  const list = [];
  if (f) for (const u of f.units) { if (u.dead) continue; const [x, y, hop] = posOf(u), t = u.target; let flip = u.side === 1; if (t) { const tx = posOf(t)[0]; if (Math.abs(tx - x) > .2) flip = tx < x; } const v = visOf(u); v.lunge = Math.max(0, v.lunge - dt * 6); v.hit -= dt; v.cast = Math.max(0, (v.cast || 0) - dt * 2); list.push({ u, x, y, o: { flip, foe: u.side === 1, hop, v, stun: u.stunned > 0, aim: t && posOf(t) }, bars: 1 }); }
  else for (const u of P.board) if (u !== drag?.u) { const [x, y] = cellXY(u.c, u.r + 4); list.push({ u, x, y, o: { sel: scene.sel === u } }); }
  P.bench.forEach((u, b) => { if (u && u !== drag?.u) { const [x, y] = benchXY(b); list.push({ u, x, y, o: { sel: scene.sel === u } }); } });
  if (scene.preview) for (const u of scene.preview) { const [x, y] = cellXY(6 - u.c, 3 - u.r); list.push({ u, x, y, o: { flip: true, foe: true, a: .8 } }); }
  if (GL.on && drag?.u) { const [x, y] = unproj(drag.x, drag.y + View.s * .3); list.push({ u: drag.u, x, y, o: { lift: 1, sel: 1 } }); }
  list.sort((a, b) => a.y - b.y); const boxes = GL.on ? GL.draw(dt, list, { drag, over, fight: f }) : list.map(e => [e, drawUnit(e.u, e.x, e.y, e.o)]);
  View.hits = boxes;
  for (const [e, b] of boxes) { if (e.bars) { drawBars(e.u, b, e.o.foe); if (e.o.stun) { cx.fillStyle = '#ffe58a'; for (let i = 0; i < 3; i++) { const a = View.t * 5 + i * 2.1; cx.beginPath(); cx.arc(b.x + Math.cos(a) * b.S * .22, b.y - b.h * .95 + Math.sin(a) * b.S * .06, b.S * .035, 0, 7); cx.fill(); } } } else { drawStars(e.u, b.x, b.y - b.h - b.S * .02, b.S); drawGear(e.u, b.x, b.y - b.S * .08, b.S); } }
  View.bolts = View.bolts.filter(b => (b.t += dt * scene.speed) < b.d); for (const b of View.bolts) { const q = b.t / b.d, to = mid(b.to), x = b.a[0] + (to[0] - b.a[0]) * q, y = b.a[1] + (to[1] - b.a[1]) * q - Math.sin(q * Math.PI) * View.s * .2, px = x - (to[0] - b.a[0]) * .07, py = y - (to[1] - b.a[1]) * .07; cx.strokeStyle = b.col; cx.lineCap = 'round'; cx.lineWidth = b.big ? View.s * .09 : View.s * .04; cx.beginPath(); cx.moveTo(px, py); cx.lineTo(x, y); cx.stroke(); if (b.big) burst(x, y, b.col, 1, View.s * .3); }
  View.parts = View.parts.filter(p => (p.t += dt) < p.l); for (const p of View.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += View.s * 2 * dt; cx.globalAlpha = 1 - p.t / p.l; cx.fillStyle = p.col; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); } cx.globalAlpha = 1;
  View.nums = View.nums.filter(n => (n.t += dt) < (n.ring ? .45 : n.zap ? .3 : n.beam ? .4 : n.gone ? .5 : n.txt ? 1 : .8)); cx.textAlign = 'center';
  for (const n of View.nums) {
    if (n.ring) { const q = n.t / .45; cx.globalAlpha = 1 - q; cx.strokeStyle = n.col; cx.lineWidth = View.s * .08 * (1 - q) + 1; cx.beginPath(); cx.ellipse(n.x, n.y, n.rad * (.4 + q * .6), n.rad * (.4 + q * .6) * View.sq, 0, 0, 7); cx.stroke(); cx.globalAlpha *= .2; cx.fillStyle = n.col; cx.fill(); }
    else if (n.zap) { cx.globalAlpha = 1 - n.t / .3; cx.strokeStyle = '#fffbd8'; cx.lineWidth = 3; cx.shadowColor = '#8fd0ff'; cx.shadowBlur = 14; cx.beginPath(); cx.moveTo(n.x + 20, 0); for (let i = 1; i < 7; i++) cx.lineTo(n.x + Math.sin(n.seed * 99 + i * 5) * 16, n.y * i / 7); cx.lineTo(n.x, n.y); cx.stroke(); cx.shadowBlur = 0; }
    else if (n.beam) { const q = n.t / .4; cx.globalAlpha = 1 - q; cx.strokeStyle = n.col; cx.lineCap = 'round'; cx.lineWidth = View.s * .34 * (1 - q); const L = View.s * 8 * Math.min(1, q * 4); cx.beginPath(); cx.moveTo(n.x, n.y); cx.lineTo(n.x + n.dx * L, n.y + n.dy * L); cx.stroke(); cx.strokeStyle = '#fff'; cx.lineWidth *= .35; cx.stroke(); }
    else if (n.gone) drawUnit(n.gone, n.pos[0], n.pos[1], { a: .7 * (1 - n.t / .5), lift: -n.t, flip: n.gone.side === 1, foe: n.gone.side === 1 });
    else if (n.txt) { cx.globalAlpha = Math.min(1, 2 - n.t * 2); cx.font = `700 ${Math.max(14, View.s * .2)}px 'Alegreya Sans', sans-serif`; cx.lineWidth = 4; cx.strokeStyle = '#160b0d'; cx.strokeText(n.txt, n.x, n.y - n.t * 14); cx.fillStyle = '#ffe7a8'; cx.fillText(n.txt, n.x, n.y - n.t * 14); }
    else { cx.globalAlpha = Math.min(1, 2.4 - n.t * 3); const s = Math.max(12, View.s * (n.big ? .28 : .2)); cx.font = `800 ${s}px 'Alegreya Sans', sans-serif`; cx.lineWidth = 3.5; cx.strokeStyle = '#160b0d'; const y = n.y - n.t * View.s * .6; cx.strokeText(n.v, n.x, y); cx.fillStyle = n.col; cx.fillText(n.v, n.x, y); }
    cx.globalAlpha = 1;
  }
  if (drag?.u && !GL.on) { const y = inv((drag.y + View.s * .35 - View.top) / View.s / View.sq), x = (drag.x - View.cx) / View.s / kOf(y) + 3.25; drawUnit(drag.u, x, y, { a: .92, lift: 1, sel: 1 }); }
}

// Ljud: allt syntetiseras, inga filer
const Sound = {
  on: true, ac: null, last: 0,
  start() { if (this.ac || !this.on) return this.ac?.resume(); try { this.ac = new AudioContext(); this.out = this.ac.createGain(); this.out.gain.value = .5; this.out.connect(this.ac.destination); this.tune(); } catch { this.on = false; } },
  set(v) { this.on = v; if (v) this.start(); if (this.out) this.out.gain.value = v ? .5 : 0; },
  tone(f, t = 0, len = .25, type = 'triangle', vol = .2, to) { if (!this.ac || !this.on) return; const a = this.ac.currentTime + t, o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, a); if (to) o.frequency.exponentialRampToValueAtTime(to, a + len); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(vol, a + .008); g.gain.exponentialRampToValueAtTime(.001, a + len); o.connect(g).connect(this.out); o.start(a); o.stop(a + len + .02); },
  hit() { const n = performance.now(); if (n - this.last < 60) return; this.last = n; this.tone(130 + Math.random() * 60, 0, .09, 'square', .05, 60); },
  cast() { this.tone(420, 0, .3, 'sine', .07, 840); }, die() { this.tone(200, 0, .35, 'sawtooth', .05, 50); },
  buy() { this.tone(520, 0, .12); this.tone(780, .05, .15); }, coin() { this.tone(980, 0, .1, 'sine', .15); this.tone(1310, .06, .2, 'sine', .15); }, roll() { [300, 360, 420].forEach((f, i) => this.tone(f, i * .035, .08, 'triangle', .12)); },
  up() { [392, 466, 587, 784].forEach((f, i) => this.tone(f, i * .08, .4, 'triangle', .2)); }, no() { this.tone(150, 0, .15, 'square', .06); },
  win() { [392, 494, 587, 784].forEach((f, i) => this.tone(f, i * .12, .5)); }, lose() { [392, 349, 311, 262].forEach((f, i) => this.tone(f, i * .16, .5)); },
  tune() { // en stillsam lyra i frygisk skala, tretakt med slumpade toner
    const N = [330, 349, 392, 440, 494, 523, 659], seq = [0, 2, 4, 3, 2, 1, 0, 4, 6, 5, 4, 2, 3, 1, 0, 2, 1, 0]; let i = 0;
    setInterval(() => { if (!this.on || document.hidden) return; const k = i++ % 36; if (k % 3 === 0) this.tone(82.4, 0, .9, 'sine', .07); if (k < 18 || Math.random() < .35) this.tone(N[seq[k % 18]], 0, .7, 'triangle', .028); }, 330);
  }
};
