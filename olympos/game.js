// Spelregler och botar. G innehåller bara vanlig data så att den kan sparas som JSON.
let G = null;
const HUMAN = 0;
const Rules = {
  newGame() {
    G = { v: 1, round: 0, uid: 1, pool: {}, players: [], log: [], placeNext: 8, addXp: Rules.addXp };
    for (const id of BUYABLE) G.pool[id] = POOL[UNITS[id].c];
    const names = shuffle([...BOT_NAMES]);
    for (let i = 0; i < 8; i++) G.players.push({ i, name: i ? names[i] : 'Du', hp: 100, gold: 4, level: 2, xp: 0, board: [], bench: Array(9).fill(null), items: [], shop: [], locked: false,
      runes: [], streak: 0, maxInterest: 5, extraSlots: 0, free: 0, freeRoll: false, place: 0, last: -1, face: BUYABLE[(i * 5 + 3 + Math.floor(Math.random() * 24)) % 24], greed: .6 + Math.random() * .8 });
    return G;
  },
  load(o) { G = o; G.addXp = Rules.addXp; return G; },
  info(n = G.round) { // n = 0 är 1-1
    if (n < 3) return { stage: 1, r: n + 1, creep: true };
    const k = n - 3, stage = 2 + Math.floor(k / 6), r = k % 6 + 1;
    return { stage, r, creep: r === 6, rune: r === 1 && stage <= 4, gift: r === 4 };
  },
  slots: p => p.level + p.extraSlots,
  alive: () => G.players.filter(p => p.hp > 0),
  interest: p => Math.min(p.maxInterest, Math.floor(p.gold / 10)),
  streakGold: p => { const s = Math.abs(p.streak); return s >= 5 ? 3 : s === 4 ? 2 : s >= 2 ? 1 : 0; },
  base: n => n < 1 ? 0 : n < 3 ? 3 : 5,

  // Butiken
  roll(p) {
    for (const id of p.shop) if (id) G.pool[id]++;
    p.shop = Array.from({ length: 5 }, () => {
      const o = ODDS[p.level]; let x = Math.random() * 100, c = 0; while (x >= o[c] && c < 4) x -= o[c++];
      for (let k = 0; k < 5; k++) { // ta grannkostnad om högen är slut
        const ids = BUYABLE.filter(id => UNITS[id].c === (c + 5 - k) % 5 + 1), sum = ids.reduce((a, id) => a + G.pool[id], 0);
        if (!sum) continue; let y = Math.random() * sum; for (const id of ids) if ((y -= G.pool[id]) < 0) { G.pool[id]--; return id; }
      }
      return null;
    });
  },
  reroll(p) { if (p.free > 0) p.free--; else if (p.gold >= 2) p.gold -= 2; else return false; p.locked = false; Rules.roll(p); return true; },
  addXp(p, n) { if (p.level >= MAX_LEVEL) return; p.xp += n; while (p.level < MAX_LEVEL && p.xp >= XP_NEED[p.level]) { p.xp -= XP_NEED[p.level]; p.level++; } if (p.level >= MAX_LEVEL) p.xp = 0; },
  buyXp(p) { if (p.gold < 4 || p.level >= MAX_LEVEL) return false; p.gold -= 4; Rules.addXp(p, 4); return true; },
  all: p => [...p.board, ...p.bench.filter(Boolean)],
  find: (p, uid) => Rules.all(p).find(u => u.uid === uid),
  copies: (p, id, star = 1) => Rules.all(p).filter(u => u.id === id && u.star === star).length,
  buy(p, k) {
    const id = p.shop[k]; if (!id || p.gold < UNITS[id].c) return null;
    const slot = p.bench.indexOf(null), merges = Rules.copies(p, id) >= 2;
    if (slot < 0 && !merges) return null;
    p.gold -= UNITS[id].c; p.shop[k] = null;
    const u = { uid: G.uid++, id, star: 1, items: [] };
    if (slot >= 0) p.bench[slot] = u; else p.bench.push(u);
    const up = Rules.merge(p, u); while (p.bench.length > 9) p.bench.pop();
    return up || u;
  },
  merge(p, u) { // tre lika blir en starkare; returnerar den uppgraderade
    if (u.star > 2) return null;
    const same = Rules.all(p).filter(x => x.id === u.id && x.star === u.star); if (same.length < 3) return null;
    const keep = same[0], eat = same.slice(1, 3); keep.star++;
    for (const e of eat) { Rules.remove(p, e); for (const it of e.items) if (!Rules.equip(keep, it)) p.items.push(it); }
    return Rules.merge(p, keep) || keep;
  },
  remove(p, u) { const b = p.bench.indexOf(u); if (b >= 0) p.bench[b] = null; p.board = p.board.filter(x => x !== u); },
  value: u => { const c = UNITS[u.id].c; return c * 3 ** (u.star - 1) - (u.star > 1 && c > 1 ? 1 : 0); },
  sell(p, u) { Rules.remove(p, u); p.gold += Rules.value(u); G.pool[u.id] += 3 ** (u.star - 1); p.items.push(...u.items); },
  equip(u, it) {
    if (COMPONENTS[it]) { const k = u.items.findIndex(x => COMPONENTS[x]); if (k >= 0) { u.items[k] = combine(u.items[k], it); return true; } }
    if (u.items.length >= 3) return false; u.items.push(it); return true;
  },
  // Flytta till ruta {r,c} eller bänkplats {b}. Byter plats om någon står där.
  move(p, u, to) {
    const from = p.bench.indexOf(u), onBoard = from < 0;
    if (to.b != null) {
      const o = p.bench[to.b]; if (o === u) return false;
      if (onBoard) { if (o) { o.r = u.r; o.c = u.c; p.board[p.board.indexOf(u)] = o; } else p.board = p.board.filter(x => x !== u); delete u.r; delete u.c; } else p.bench[from] = o;
      p.bench[to.b] = u; return true;
    }
    const o = p.board.find(x => x.r === to.r && x.c === to.c); if (o === u) return false;
    if (!onBoard) {
      if (!o && p.board.length >= Rules.slots(p)) return 'full';
      if (o) { p.board = p.board.filter(x => x !== o); delete o.r; delete o.c; } p.bench[from] = o || null; p.board.push(u);
    } else if (o) { o.r = u.r; o.c = u.c; }
    u.r = to.r; u.c = to.c; return true;
  },
  spot(p, id) { // lediga rutor, bäst först för den här varelsens räckvidd
    const row = UNITS[id].r > 1 ? [3, 2, 1, 0] : UNITS[id].t.includes('skugga') ? [1, 0, 2, 3] : [0, 1, 2, 3];
    for (const r of row) for (const c of [3, 2, 4, 1, 5, 0, 6]) if (!p.board.some(u => u.r === r && u.c === c)) return { r, c };
  },
  fill(p) { // fyll tomma platser från bänken
    for (const u of p.bench.filter(Boolean).sort((a, b) => Rules.power(b) - Rules.power(a))) if (p.board.length < Rules.slots(p)) Rules.move(p, u, Rules.spot(p, u.id));
  },
  power: u => (UNITS[u.id].c * .75 + 1.2) * [1, 2.1, 4.6][u.star - 1] + u.items.length * .8,

  startRound() {
    const inf = Rules.info(), n = G.round;
    for (const p of Rules.alive()) {
      if (n) { p.income = { base: Rules.base(n), interest: Rules.interest(p), streak: Rules.streakGold(p) }; p.gold += p.income.base + p.income.interest + p.income.streak; Rules.addXp(p, (n > 1 ? 2 : 0) + (p.bonusXp || 0)); }
      if (p.freeRoll) p.free = 1;
      if (!p.locked || !p.shop.some(Boolean)) Rules.roll(p); p.locked = false;
      if (p.i !== HUMAN) { if (inf.rune) Rules.takeRune(p, pickOf(Rules.runeChoices(p))); if (inf.gift) p.items.push(pickOf(Object.keys(COMPONENTS))); Bot.turn(p); }
    }
    G.choice = G.players[HUMAN].hp <= 0 ? null : inf.rune ? { kind: 'rune', o: Rules.runeChoices(G.players[HUMAN]) } : inf.gift ? { kind: 'gift', o: shuffle(Object.keys(COMPONENTS)).slice(0, 4) } : null;
  },
  runeChoices: p => shuffle(Object.keys(RUNES).filter(r => !p.runes.includes(r) && !(r === 'lakedom' && p.hp > 85))).slice(0, 3),
  takeRune(p, r) { p.runes.push(r); RUNES[r].once?.(p); },
  creeps() {
    const { stage, r } = Rules.info(), mk = (id, star, r, c, power = 1) => ({ id, star, r, c, items: [], power });
    if (stage === 1) return [[mk('vildsvin', 1, 0, 2), mk('vildsvin', 1, 0, 4)], [mk('vildsvin', 1, 0, 1), mk('vildsvin', 1, 0, 3), mk('vildsvin', 1, 0, 5)], [mk('kentaur', 1, 0, 2), mk('kentaur', 1, 0, 4), mk('vildsvin', 1, 1, 3)]][r - 1];
    if (stage === 2) return [1, 2, 3, 4, 5].map(c => mk('kentaur', 1, c % 2, c));
    if (stage === 3) return [mk('hydra', 1, 1, 3), mk('kentaur', 1, 0, 1, 1.2), mk('kentaur', 1, 0, 5, 1.2)];
    return [mk('hydra', Math.min(3, stage - 2), 1, 3, 1 + Math.max(0, stage - 5) * .5), mk('kentaur', 2, 0, 1, 1.3), mk('kentaur', 2, 0, 3, 1.3), mk('kentaur', 2, 0, 5, 1.3)];
  },
  drops: () => { const { stage } = Rules.info(); return { items: Array.from({ length: stage === 1 ? 1 : 3 }, () => pickOf(Object.keys(COMPONENTS))), gold: stage === 1 ? 1 : stage + 1 }; },
  team: p => ({ units: p.board, runes: p.runes }),
  pairs() { // vem möter vem; udda spelare möter en skugga av någon annan
    const a = Rules.alive(); let best = null;
    for (let k = 0; k < 12; k++) { shuffle(a); let bad = 0; for (let i = 0; i + 1 < a.length; i += 2) bad += (a[i].last === a[i + 1].i) + (a[i + 1].last === a[i].i); if (!best || bad < best.bad) best = { bad, a: [...a] }; if (!bad) break; }
    const out = []; for (let i = 0; i < best.a.length; i += 2) { const x = best.a[i], y = best.a[i + 1]; if (y) out.push(x.i === HUMAN ? [x, y] : y.i === HUMAN ? [y, x] : [x, y]); else out.push([x, pickOf(best.a.filter(p => p !== x)), true]); }
    return out;
  },
  damage(winUnits) { return STAGE_DMG[Math.min(7, Rules.info().stage)] + winUnits.reduce((a, u) => a + 1 + (u.star > 2 ? 1 : 0), 0); },
  startFights() {
    const inf = Rules.info(); for (const p of Rules.alive()) Rules.fill(p);
    const out = [];
    if (inf.creep) for (const p of Rules.alive()) { const live = p.i === HUMAN; out.push({ a: p, creep: true, f: new Fight(Rules.team(p), { units: Rules.creeps() }, live) }); }
    else for (const [a, b, ghost] of Rules.pairs()) { a.last = b.i; if (!ghost) b.last = a.i; out.push({ a, b, ghost, f: new Fight(Rules.team(a), Rules.team(b), a.i === HUMAN) }); }
    for (const m of out) if (!m.f.live) m.f.run();
    return out;
  },
  settle(fights) { // dela ut skada, serier och byte
    const hurt = (p, won, units) => {
      if (won) { p.streak = Math.max(1, p.streak + 1); p.gold += 1; } else { p.streak = Math.min(-1, p.streak - 1); const d = Rules.damage(units); p.hp -= d; p.lastDmg = d; }
      p.won = won;
    };
    for (const m of fights) {
      const w = m.f.winner, units = w < 0 ? m.f.units.filter(u => !u.dead) : m.f.survivors;
      if (m.creep) { if (w !== 0) m.a.hp -= m.a.lastDmg = Math.min(8, Rules.damage(units)); m.a.won = w === 0; const d = Rules.drops(); m.a.items.push(...d.items); m.a.gold += d.gold; m.drop = d; continue; }
      hurt(m.a, w === 0, units); if (!m.ghost) hurt(m.b, w === 1, units);
    }
    const out = G.players.filter(p => p.hp <= 0 && !p.place).sort((a, b) => a.hp - b.hp);
    for (const p of out) { p.place = G.placeNext--; p.hp = 0; for (const u of Rules.all(p)) G.pool[u.id] += 3 ** (u.star - 1); for (const id of p.shop) if (id) G.pool[id]++; p.shop = []; }
    const left = Rules.alive(); if (left.length === 1) { left[0].place = 1; G.done = true; }
    if (!left.length) { G.players.find(p => p.place === G.placeNext + 1).place = 1; G.done = true; }
    G.round++;
  }
};

const Bot = {
  curve: n => n < 3 ? 2 + (n > 1) : Math.min(9, [4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8][n - 3] || 9),
  want(p, id) {
    const own = Rules.copies(p, id) + 3 * Rules.copies(p, id, 2), d = UNITS[id];
    const share = d.t.reduce((a, t) => a + p.board.filter(u => u.id !== id && UNITS[u.id].t.includes(t)).length, 0);
    return own * 2.2 + share * .8 + d.c * .45 + (p.board.length + p.bench.filter(Boolean).length < Rules.slots(p) + 1 ? 2.5 : 0);
  },
  shop(p) {
    for (const k of [0, 1, 2, 3, 4].sort((a, b) => (p.shop[b] ? Bot.want(p, p.shop[b]) : 0) - (p.shop[a] ? Bot.want(p, p.shop[a]) : 0))) {
      const id = p.shop[k]; if (!id || Bot.want(p, id) < 3.2) continue;
      if (!p.bench.includes(null)) { const w = p.bench.filter(Boolean).sort((a, b) => Rules.power(a) + Rules.copies(p, a.id, a.star) * 2 - Rules.power(b) - Rules.copies(p, b.id, b.star) * 2)[0]; if (w) Rules.sell(p, w); }
      Rules.buy(p, k);
    }
  },
  turn(p) {
    const { stage } = Rules.info(), n = G.round;
    const keep = p.hp < 30 ? 0 : stage < 2 ? 0 : stage === 2 ? 10 * p.greed : p.hp < 55 ? 15 * p.greed : 40 * Math.min(1.2, p.greed);
    Bot.shop(p); Bot.board(p);
    while (p.level < Bot.curve(n) && p.gold >= 4 + (stage > 2 ? 4 : 0)) Rules.buyXp(p);
    for (let k = 0; k < 25 && p.gold >= keep + 2; k++) { if (!Rules.reroll(p)) break; Bot.shop(p); Bot.board(p); }
    Bot.board(p); Bot.gear(p); if (p.runes.length) p.board.forEach(() => 0);
  },
  board(p) { // girigt val: starkast plus det som ger flest samarbeten
    const all = Rules.all(p), pick = [];
    while (pick.length < Rules.slots(p) && pick.length < all.length) {
      let best, bs = -1;
      for (const u of all) { if (pick.includes(u)) continue; const dup = pick.some(x => x.id === u.id);
        const syn = countTraits([...pick, u]).reduce((a, t) => a + (t.step + 1) * 2.2 + Math.min(t.count, 4) * .25, 0), s = Rules.power(u) + (dup ? 0 : syn) - (dup ? 1 : 0) + u.items.length; if (s > bs) { bs = s; best = u; } }
      pick.push(best);
    }
    p.board = []; p.bench = Array(9).fill(null);
    for (const u of pick) { Object.assign(u, { r: undefined, c: undefined }); const s = Rules.spot(p, u.id); if (Math.random() < .3) { const c = Math.floor(Math.random() * 7); if (!p.board.some(x => x.r === s.r && x.c === c)) s.c = c; } Object.assign(u, s); p.board.push(u); }
    all.filter(u => !pick.includes(u)).forEach((u, i) => { delete u.r; delete u.c; if (i < 9) p.bench[i] = u; else { p.bench[8] && Rules.sell(p, p.bench[8]); p.bench[8] = u; } });
  },
  gear(p) {
    const fit = (u, it) => { const d = UNITS[u.id], keys = it.split('+').join(' '), front = d.r === 1 && !d.t.includes('skugga'), mage = d.t.includes('mystiker'); let s = Rules.power(u) * .6;
      if (/skold|hjarta/.test(keys)) s += front ? 3 : 0; if (/stav/.test(keys)) s += mage ? 3 : 0; if (/svard|bage/.test(keys)) s += !front && !mage ? 3 : 0; return s + (u.items.some(x => COMPONENTS[x]) ? 2 : 0); };
    for (const it of [...p.items]) { const u = p.board.filter(u => u.items.length < 3 || COMPONENTS[it] && u.items.some(x => COMPONENTS[x])).sort((a, b) => fit(b, it) - fit(a, it))[0]; if (u && Rules.equip(u, it)) p.items.splice(p.items.indexOf(it), 1); }
  }
};
