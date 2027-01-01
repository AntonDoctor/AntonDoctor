// Stridsmotorn. Samma kod kör spelarens strid (ritas av render.js) och botarnas (utan bild).
const COLS = 7, ROWS = 8, DT = .05;
const cube = (c, r) => { const q = c - (r - (r & 1)) / 2; return [q, r, -q - r]; };
const hexDist = (c1, r1, c2, r2) => { const a = cube(c1, r1), b = cube(c2, r2); return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])); };
const NB = [[[1, 0], [-1, 0], [0, -1], [-1, -1], [0, 1], [-1, 1]], [[1, 0], [-1, 0], [1, -1], [0, -1], [1, 1], [0, 1]]];
const neighbours = (c, r) => NB[r & 1].map(([x, y]) => [c + x, r + y]).filter(([x, y]) => x >= 0 && x < COLS && y >= 0 && y < ROWS);
const hexXY = (c, r) => [c + (r & 1) * .5, r * .866];

function countTraits(units) { // unika varelser räknas en gång
  const n = {};
  for (const id of new Set(units.map(u => u.id))) for (const t of UNITS[id].t) n[t] = (n[t] || 0) + 1;
  return Object.entries(n).map(([id, count]) => {
    const T = TRAITS[id]; let step = -1; T.steps.forEach((s, i) => { if (count >= s) step = i; });
    return { id, count, step };
  }).sort((a, b) => b.step - a.step || b.count - a.count || a.id.localeCompare(b.id));
}

class Fight {
  // lag: { units: [{id, star, items, c, r}], runes: [] }, r 0 = längst fram
  constructor(home, away, live) {
    this.live = live; this.time = 0; this.queue = []; this.events = []; this.thunder = [0, 0]; this.thunderAt = 3; this.over = false; this.units = []; this.grid = {};
    [home, away].forEach((team, side) => team.units.forEach(x => this.units.push(this.make(x, side))));
    for (const u of this.units) this.occupy(u, u.c, u.r);
    [home, away].forEach((team, side) => {
      const mine = this.units.filter(u => u.side === side); if (!mine.length) return;
      for (const r of team.runes || []) RUNES[r].fight?.(this, mine);
      for (const t of countTraits(team.units)) if (t.step >= 0) TRAITS[t.id].apply(this, mine, TRAITS[t.id].v[t.step]);
    });
    for (const u of this.units) { u.adMul = u.ad / u.baseAd * STAR_AD[0]; if (u.leap) this.queue.push({ t: .25, f: () => this.leapBack(u) }); }
  }
  make(x, side) {
    const d = UNITS[x.id], i = x.star - 1, s = { adp: 0, as: 0, ap: 0, ar: 0, mr: 0, hp: 0, crit: 0, vamp: 0, mana: 0 }, flags = [];
    for (const it of x.items || []) { const o = itemOf(it); for (const k in o.s) s[k] += o.s[k]; if (o.f) flags.push(o.f); }
    const hp = d.hp * STAR_HP[i] * (x.power || 1) + s.hp, baseAd = d.ad * STAR_AD[i] * (x.power || 1);
    return { id: x.id, uid: x.uid, star: x.star, items: x.items || [], side, d, has: t => d.t.includes(t),
      c: side ? COLS - 1 - x.c : x.c, r: side ? 3 - x.r : 4 + x.r, maxhp: hp, hp, baseAd, ad: baseAd * (1 + s.adp), ap: 1 + s.ap,
      as: d.as, asBonus: s.as, ar: d.ar + s.ar, mr: d.mr + s.mr, range: d.r, mana: d.m[0] + s.mana, maxmana: d.m[1], crit: .2 + s.crit, critDmg: 1.4, vamp: s.vamp, amp: 1,
      regen: flags.includes('mead') ? .02 : 0, manaRegen: 0, flags, shields: [], buffs: [], stunned: 0, cd: .3 + Math.random() * .3, moving: 0, hits: 0, dealt: 0, taken: 0, healed: 0, target: null, dead: false };
  }
  occupy(u, c, r) { if (this.grid[u.c + ',' + u.r] === u) delete this.grid[u.c + ',' + u.r]; u.pc = u.c; u.pr = u.r; u.c = c; u.r = r; this.grid[c + ',' + r] = u; }
  ev(e) { if (this.live) this.events.push(e); }
  fx(kind, u, rad = 1) { this.ev({ t: 'fx', kind, c: u.c, r: u.r, u, rad }); }
  dist(a, b) { return hexDist(a.c, a.r, b.c, b.r); }
  allies(u) { return this.units.filter(x => !x.dead && x.side === u.side); }
  foes(u) { return this.units.filter(x => !x.dead && x.side !== u.side); }
  pick(a) { return pickOf(a); }
  buffSum(u, k) { let s = 0; for (const b of u.buffs) if (b.k === k) s += b.v; return s; }
  buff(u, k, v, t, tag) { if (tag) { const o = u.buffs.find(b => b.tag === tag); if (o) { o.t = t; o.v = Math.abs(v) > Math.abs(o.v) ? v : o.v; return; } } u.buffs.push({ k, v, t, tag }); }
  shield(u, v, t) { u.shields.push({ v, t }); this.ev({ t: 'shield', u }); }
  stun(u, t) { if (!u.dead) u.stunned = Math.max(u.stunned, t); }
  heal(u, v, src) { if (u.dead) return; if (u.buffs.some(b => b.k === 'burn')) v /= 2; const h = Math.min(v, u.maxhp - u.hp); u.hp += h; if (src) src.healed += h; if (h > 25) this.ev({ t: 'num', u, v: h, k: 'heal' }); }
  bolt(u, t, kind, f) { const d = .08 + .055 * this.dist(u, t); this.ev({ t: 'bolt', from: u, to: t, kind, d }); this.queue.push({ t: this.time + d, src: u, f: () => { if (!t.dead) f(); } }); }
  area(at, rad, f, kind) { const src = at; this.fx(kind, at, rad); const side = this.casting.side; for (const e of this.units) if (!e.dead && e.side !== side && this.dist(src, e) <= rad) f(e); }
  line(u, t, f, kind) {
    const [x1, y1] = hexXY(u.c, u.r), [x2, y2] = hexXY(t.c, t.r), L = Math.hypot(x2 - x1, y2 - y1) || 1, dx = (x2 - x1) / L, dy = (y2 - y1) / L;
    this.ev({ t: 'line', u, dx, dy, kind });
    for (const e of this.foes(u)) { const [x, y] = hexXY(e.c, e.r), a = (x - x1) * dx + (y - y1) * dy, b = Math.abs((x - x1) * dy - (y - y1) * dx); if (e === t || (a > 0 && b < .55)) f(e); }
  }
  dmg(src, t, v, type, spell) {
    if (t.dead) return 0;
    const crit = (!spell || src.has('skugga') && src.leap) && Math.random() < src.crit;
    if (crit) v *= src.critDmg;
    v *= src.amp + this.buffSum(src, 'amp');
    if (src.flags.includes('giant') && t.maxhp > 1500) v *= 1.3;
    if (this.time > 28) v *= 1 + (this.time - 28) * .15;
    v *= 1 + this.buffSum(t, 'vuln');
    v *= 100 / (100 + Math.max(0, type === 'ad' ? t.ar : t.mr));
    return this.hurt(src, t, v, type, crit, spell);
  }
  hurt(src, t, v, type, crit, spell) {
    let left = v;
    for (const s of t.shields) { const k = Math.min(s.v, left); s.v -= k; left -= k; }
    t.hp -= left; t.taken += v; src.dealt += v;
    if (t.maxmana && !spell) t.mana += Math.min(12, 2 + v / t.maxhp * 60); else if (t.maxmana) t.mana += Math.min(12, v / t.maxhp * 50);
    const vamp = src.vamp; if (vamp && src !== t) this.heal(src, v * vamp, src);
    if (v > 12) this.ev({ t: 'num', u: t, v, k: type, crit });
    if (t.hp < t.maxhp / 2 && t.hp > 0 && t.flags.includes('oath') && !t.oathed) { t.oathed = true; this.shield(t, t.maxhp * .35, 5); }
    if (t.hp <= 0) this.kill(t);
    return v;
  }
  kill(t) {
    if (t.revive) { t.hp = t.maxhp * t.revive; t.revive = 0; t.buffs = []; t.stunned = .8; this.fx('spirit', t); return; }
    t.dead = true; t.hp = 0; delete this.grid[t.c + ',' + t.r]; this.ev({ t: 'death', u: t });
    for (const a of this.allies(t)) if (a.wrath) a.amp += a.wrath;
  }
  free(c, r) { return !this.grid[c + ',' + r]; }
  jump(u, e) { const spot = neighbours(e.c, e.r).filter(([c, r]) => this.free(c, r)); if (spot.length && this.dist(u, e) > 1) { const [c, r] = pickOf(spot); this.occupy(u, c, r); u.moving = .25; u.moveT = .25; u.hop = true; this.ev({ t: 'jump', u }); } }
  leapBack(u) {
    if (u.dead) return;
    const foes = this.foes(u); if (!foes.length) return;
    const back = foes.sort((a, b) => u.side ? b.r - a.r : a.r - b.r)[0]; this.jump(u, back); u.target = back;
  }
  step() {
    if (this.over) return;
    this.time += DT;
    for (const q of this.queue.filter(q => q.t <= this.time)) { this.queue.splice(this.queue.indexOf(q), 1); this.casting = q.src || this.casting; q.f(); }
    if (this.time >= this.thunderAt) { this.thunderAt += 3; this.thunder.forEach((n, side) => { if (!n) return; const src = this.units.find(u => u.side === side && u.has('olymp')); const foes = shuffle(this.units.filter(u => !u.dead && u.side !== side)).slice(0, n); foes.forEach(e => { this.fx('bolt', e); this.hurt(src, e, (90 + this.time * 14) * 100 / (100 + e.mr), 'ap', false, 1); }); }); }
    for (const u of this.units) if (!u.dead) this.act(u);
    const a = this.units.some(u => !u.dead && !u.side), b = this.units.some(u => !u.dead && u.side);
    if (!a || !b || this.time > 45) { this.over = true; this.winner = a && b ? -1 : a ? 0 : b ? 1 : -1; this.survivors = this.units.filter(u => !u.dead && u.side === this.winner); }
  }
  act(u) {
    for (const b of u.buffs) b.t -= DT; for (const s of u.shields) s.t -= DT;
    u.buffs = u.buffs.filter(b => b.t > 0); u.shields = u.shields.filter(s => s.t > 0 && s.v > 0);
    u.shield = u.shields.reduce((a, s) => a + s.v, 0);
    const burn = u.buffs.find(b => b.k === 'burn');
    if (burn) { u.hp -= u.maxhp * .02 * DT; burn.src.dealt += u.maxhp * .02 * DT; if (u.hp <= 0) { this.kill(u); if (u.dead) return; } }
    if (u.regen && u.hp < u.maxhp) { const h = Math.min(u.maxhp - u.hp, u.maxhp * u.regen * DT * (burn ? .5 : 1)); u.hp += h; u.healed += h; }
    if (u.maxmana) u.mana += u.manaRegen * DT;
    if (u.flags.includes('frost')) for (const e of this.foes(u)) if (this.dist(u, e) <= 2) this.buff(e, 'as', -.25, .2, 'frost');
    if (u.moving > 0) { u.moving -= DT; return; } u.hop = false;
    if (u.stunned > 0) { u.stunned -= DT; return; }
    u.cd -= DT;
    if (!u.target || u.target.dead || this.dist(u, u.target) > u.range) { let best = null, bd = 99; for (const e of this.foes(u)) { const d = this.dist(u, e) + Math.random() * .1; if (d < bd) { bd = d; best = e; } } u.target = best; }
    const t = u.target; if (!t) return;
    if (this.dist(u, t) > u.range) { this.walk(u); return; }
    if (u.maxmana && u.mana >= u.maxmana) { u.mana = 0; this.casting = u; this.ev({ t: 'cast', u }); u.d.cast(this, u, u.star - 1, t); u.cd = Math.max(u.cd, .35); return; }
    if (u.cd <= 0) this.attack(u, t);
  }
  attack(u, t) {
    const speed = Math.min(3, Math.max(.2, u.as * (1 + u.asBonus + this.buffSum(u, 'as')))); u.cd = 1 / speed; u.hits++;
    const hit = (e, k) => {
      this.dmg(u, e, u.ad * k, 'ad'); if (e.dead) return;
      if (u.chill) this.buff(e, 'as', -u.chill, 2, 'chill');
      if (u.flags.includes('burn')) { const o = e.buffs.find(b => b.k === 'burn'); if (o) o.t = 4; else e.buffs.push({ k: 'burn', v: 0, t: 4, src: u }); }
      if (e.flags.includes('thorn')) this.dmg(e, u, 40, 'ap', 1);
    };
    if (u.range > 1) this.bolt(u, t, 'arrow', () => hit(t, 1)); else { this.ev({ t: 'melee', u, to: t }); hit(t, 1); }
    if (u.flags.includes('split')) { const o = this.foes(u).filter(e => e !== t && this.dist(u, e) <= u.range + 1)[0]; if (o) this.bolt(u, o, 'arrow', () => hit(o, .5)); }
    if (u.flags.includes('ramp')) u.asBonus += .05;
    if (u.flags.includes('zap') && u.hits % 3 === 0 && !t.dead) { this.fx('bolt', t); this.dmg(u, t, 130 * u.ap, 'ap', 1); }
    if (u.maxmana) u.mana += 10 + (u.flags.includes('thread') ? 6 : 0);
  }
  walk(u) { // bredden först till närmaste ruta där någon fiende är inom räckhåll
    const foes = this.foes(u), seen = { [u.c + ',' + u.r]: 1 }; let edge = [[u.c, u.r, null]];
    while (edge.length) {
      const next = [];
      for (const [c, r, first] of edge) for (const [x, y] of shuffle(neighbours(c, r))) {
        const k = x + ',' + y; if (seen[k] || !this.free(x, y)) continue; seen[k] = 1; const f = first || [x, y];
        if (foes.some(e => hexDist(x, y, e.c, e.r) <= u.range)) { this.occupy(u, ...f); u.moving = u.moveT = .38; return; }
        next.push([x, y, f]);
      }
      edge = next;
    }
  }
  run() { while (!this.over) this.step(); return this; }
}
