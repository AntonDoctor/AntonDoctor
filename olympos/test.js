// node test.js [antal] – spelar hela partier med bara botar och skriver ut balansen
const fs = require('fs'), vm = require('vm'), N = +process.argv[2] || 20;
const src = ['data.js', 'sim.js', 'game.js'].map(f => fs.readFileSync(__dirname + '/' + f, 'utf8')).join('\n');
vm.runInThisContext(src + `
;(() => {
  const st = {}, tr = {}, it = {}, ru = {}, rounds = [], times = []; let draws = 0;
  const check = () => { // kopior i omlopp ska alltid vara konstanta
    for (const id of BUYABLE) { let n = G.pool[id]; for (const p of Rules.alive()) { for (const u of Rules.all(p)) if (u.id === id) n += 3 ** (u.star - 1); n += p.shop.filter(x => x === id).length; }
      if (n !== POOL[UNITS[id].c]) throw Error('poolen läcker: ' + id + ' ' + n + ' rond ' + G.round); }
    for (const p of Rules.alive()) { if (p.board.length > Rules.slots(p)) throw Error('för många på planen'); if (p.gold < 0) throw Error('minusguld'); if (new Set(p.board.map(u => u.r + ',' + u.c)).size < p.board.length) throw Error('dubbel ruta'); if (p.bench.length !== 9) throw Error('bänk ' + p.bench.length); }
  };
  for (let g = 0; g < ${N}; g++) {
    Rules.newGame();
    while (!G.done && G.round < 80) {
      Rules.startRound(); const me = G.players[0]; if (me.hp > 0) { if (G.choice?.kind === 'rune') Rules.takeRune(me, pickOf(G.choice.o)); if (G.choice?.kind === 'gift') me.items.push(pickOf(G.choice.o)); Bot.turn(me); } check();
      const f = Rules.startFights(); f.forEach(m => m.f.run()); f.forEach(m => { times.push(m.f.time); if (m.f.winner < 0) draws++; });
      const before = Rules.alive(); const snap = before.map(p => [p, p.board.map(u => ({ ...u })), [...p.runes]]); Rules.settle(f);
      for (const [p, b, r] of snap) if (p.place) { for (const u of b) { const s = st[u.id] ??= [0, 0]; s[0] += p.place; s[1]++; for (const i of u.items) if (ITEMS[i]) { const q = it[i] ??= [0, 0]; q[0] += p.place; q[1]++; } } for (const t of countTraits(b)) if (t.step >= 0) { const s = tr[t.id + (t.step + 1)] ??= [0, 0]; s[0] += p.place; s[1]++; } for (const x of r) { const s = ru[x] ??= [0, 0]; s[0] += p.place; s[1]++; } }
    }
    if (G.players.map(p => p.place).sort().join('') !== '12345678') throw Error('placeringar: ' + G.players.map(p => p.place)); rounds.push(G.round);
  }
  const show = (n, o) => console.log(n, Object.entries(o).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([k, [s, c]]) => k + ' ' + (s / c).toFixed(2) + ' (' + c + ')').join(', '), '\\n');
  show('Varelser (snittplacering):', st); show('Egenskaper:', tr); show('Föremål:', it); show('Runor:', ru);
  times.sort((a, b) => a - b); console.log('Ronder', Math.min(...rounds), '-', Math.max(...rounds), 'snitt', rounds.reduce((a, b) => a + b) / rounds.length, '| stridstid median', times[times.length >> 1].toFixed(1), '90 %', times[Math.floor(times.length * .9)].toFixed(1), '| oavgjorda', draws, 'av', times.length);
})()`);
