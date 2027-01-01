// Knappar, paneler, drag och spelets gång
const me = () => G.players[HUMAN];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const RUNE = { olymp: 'Ζ', hades: 'Θ', hav: 'Ψ', smedja: 'Χ', odjur: 'Γ', hjalte: 'Η', vaktare: 'Φ', kampe: 'Λ', skugga: 'Σ', mystiker: 'Μ', jagare: 'Τ' }; // grekiska bokstäver som märken
const KEY = 'olympos-v1', PREP = 35;
const UI = { phase: 'title', time: 0, fight: null, fights: null, view: HUMAN, sel: null, item: null, paused: false, speed: 1, acc: 0, recap: null, hist: [] };
const pic = id => `<img src="img/${id}.webp" alt="" draggable="false">`;
const face = id => `<span class="face" style="background-color:${COSTS[UNITS[id].c]}">${pic(id)}</span>`;

const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} } };
const pack = () => ({ G, hist: UI.hist, time: UI.time });
let saved = null; // senaste läget i förberedelsefasen
function save() { if (UI.phase !== 'prep') return; saved = JSON.parse(JSON.stringify(pack())); store.set(saved); }

// ---------- Paneler ----------
function draw() {
  if (!G) return; const p = me(), inf = Rules.info(UI.phase === 'result' ? G.round - 1 : G.round), v = G.players[UI.view];
  $('roundNo').textContent = `${inf.stage}-${inf.r}`;
  $('pips').innerHTML = Array.from({ length: inf.stage === 1 ? 3 : 6 }, (_, i) => `<i class="${UI.hist.find(h => h[0] === inf.stage + '-' + (i + 1))?.[1] ?? ''} ${i + 1 === inf.r ? 'now' : ''} ${i === (inf.stage === 1 ? i : 5) ? 'creep' : ''}"></i>`).join('');
  const tr = countTraits(v.board);
  $('traits').innerHTML = tr.map(t => { const T = TRAITS[t.id], top = T.steps.length - 1, tier = t.step < 0 ? '' : t.step === top ? 's2' : t.step === 0 ? 's0' : 's1'; return `<button class="trait ${t.step >= 0 ? 'on' : ''} ${tier}" data-t="${t.id}" aria-label="${T.n} ${t.count}"><span class="ru">${RUNE[t.id]}</span><span class="nm">${T.n}</span><small>${t.count}/${T.steps[t.step + 1] || T.steps[top]}</small></button>`; }).join('');
  const foe = UI.foe;
  $('players').innerHTML = [...G.players].sort((a, b) => b.hp - a.hp || a.place - b.place).map(q => `<button class="pl ${q.i === HUMAN ? 'me' : ''} ${q.hp <= 0 ? 'dead' : ''} ${UI.view === q.i ? 'view' : ''}" data-p="${q.i}" aria-label="${esc(q.name)}, ${q.hp} hälsa">${face(q.face)}<span><span class="${foe === q.i ? 'foe' : ''}">${esc(q.name)}</span><span class="hp"><i class="${q.hp < 30 ? 'low' : ''}" style="width:${q.hp}%"></i></span></span><b>${q.hp > 0 ? q.hp : q.place + ':a'}</b></button>`).join('');
  $('items').innerHTML = p.items.map((it, i) => `<button class="item ${ITEMS[it] ? 'full' : ''} ${UI.item === i ? 'sel' : ''}" data-i="${i}" aria-label="${itemOf(it).n}">${itemSVG(it)}</button>`).join('');
  $('lvlNo').textContent = `Nivå ${p.level}`; const need = XP_NEED[p.level]; $('xpTxt').textContent = need ? `${p.xp}/${need}` : 'högst'; $('xpFill').style.width = need ? p.xp / need * 100 + '%' : '100%';
  $('xp').disabled = p.gold < 4 || !need || p.hp <= 0; $('reroll').disabled = p.gold < 2 && !p.free || p.hp <= 0; $('rrCost').innerHTML = (p.free ? 'gratis' : '2 guld') + ' <kbd>D</kbd>';
  $('cards').innerHTML = Array.from({ length: 5 }, (_, i) => { const id = p.shop[i]; if (!id) return '<button class="card sold" disabled aria-label="Köpt"></button>'; const d = UNITS[id], own = Rules.copies(p, id), up = own >= 2;
    return `<button class="card ${up ? 'up' : own || Rules.copies(p, id, 2) ? 'own' : ''} ${p.gold < d.c ? 'poor' : ''}" style="--c:${COSTS[d.c]}" data-k="${i}" aria-label="Köp ${d.n} för ${d.c} guld"><span class="tr">${d.t.map(t => `<div><i>${RUNE[t]}</i><span>${TRAITS[t].n}</span></div>`).join('')}</span>${pic(id)}<span class="nm"><span>${d.n}</span><b>${d.c}</b></span></button>`; }).join('');
  $('gold').textContent = p.gold; $('gold').setAttribute('aria-label', p.gold + ' guld'); const s = p.streak;
  $('inc').textContent = `+${Rules.base(G.round + 1) + Rules.interest(p) + Rules.streakGold(p)} nästa rond${Math.abs(s) > 1 ? `, ${Math.abs(s)} ${s > 0 ? 'vinster' : 'förluster'} i rad` : ''}`;
  $('lock').setAttribute('aria-pressed', p.locked); $('lock').textContent = p.locked ? 'Låst' : 'Lås';
  $('odds').innerHTML = ODDS[p.level].map((o, i) => o ? `<span style="color:color-mix(in srgb,${COSTS[i + 1]} 65%,#fff)">${o}%</span>` : '').join('');
  $('go').hidden = UI.phase !== 'prep'; $('go').textContent = p.board.length < Rules.slots(p) && p.bench.some(Boolean) ? `Till strid (${p.board.length}/${Rules.slots(p)})` : 'Till strid';
  const off = UI.view !== HUMAN; if (off) $('phaseTxt').textContent = `Du tittar på ${v.name}`; else $('phaseTxt').textContent = { prep: inf.creep ? 'Vilda djur närmar sig' : 'Köp och ställ upp', fight: UI.foeName || 'Strid', result: 'Striden är slut' }[UI.phase] || '';
}
function drawDamage() {
  const f = UI.fight || UI.recap; if (!f || $('damage').hidden) { if (!$('damage').hidden) $('damage').textContent = 'Ingen strid än.'; return; }
  const us = f.units.filter(u => u.side === 0).sort((a, b) => b.dealt - a.dealt).slice(0, 9), max = Math.max(1, us[0]?.dealt);
  $('damage').innerHTML = us.map(u => `<div class="dm">${face(u.id)}<span class="hp" style="width:${u.dealt / max * 100}%"></span><b>${Math.round(u.dealt)}</b></div>`).join('');
}
function banner(txt, sub = '', ms = 1700) { const b = $('banner'); b.innerHTML = `${esc(txt)}${sub ? `<small>${esc(sub)}</small>` : ''}`; b.classList.add('on'); clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.remove('on'), ms); }

// ---------- Informationsruta ----------
function tip(html, x, y) { const t = $('tip'); t.innerHTML = html; t.hidden = false; const r = t.getBoundingClientRect(); t.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x + 18)) + 'px'; t.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, y - r.height / 2)) + 'px'; }
const hideTip = () => { $('tip').hidden = true; };
const itemRow = it => `<div class="it"><span class="ic">${itemSVG(it)}</span><span><b>${itemOf(it).n}</b><br>${statText(it)}${itemOf(it).d ? '. ' + itemOf(it).d : ''}</span></div>`;
function unitTip(u, x, y, own) {
  const d = UNITS[u.id], i = u.star - 1, live = u.maxhp, hp = live ? u.maxhp : d.hp * STAR_HP[i] + u.items.reduce((a, it) => a + (itemOf(it).s.hp || 0), 0), ad = live ? u.ad : d.ad * STAR_AD[i] * (1 + u.items.reduce((a, it) => a + (itemOf(it).s.adp || 0), 0));
  const row = (n, v) => `<span>${n}<b>${v}</b></span>`;
  tip(`<h3>${d.n} ${'★'.repeat(u.star)}</h3><span style="color:var(--mist)">${d.t.map(t => TRAITS[t].n).join(', ') || 'Vilt djur'}</span>
  <div class="st">${row('Hälsa', live ? Math.round(u.hp) + '/' + Math.round(hp) : Math.round(hp))}${row('Attack', Math.round(ad))}${row('Rustning', Math.round(live ? u.ar : d.ar))}${row('Fart', (d.as * (1 + (live ? u.asBonus : 0))).toFixed(2).replace('.', ','))}${row('Magiskydd', Math.round(live ? u.mr : d.mr))}${row('Räckvidd', live ? u.range : d.r)}</div>
  ${d.a ? `<p><b>${d.a}</b> (${d.m[1]} mana)<br>${d.d(d.v)}</p>` : ''}${u.items.map(itemRow).join('')}${own ? `<button data-sell="${u.uid}">Sälj för ${Rules.value(u)} guld</button>` : ''}`, x, y);
}
function traitTip(t, x, y) {
  const T = TRAITS[t], v = G.players[UI.view], n = countTraits(v.board).find(q => q.id === t), have = new Set(v.board.map(u => u.id));
  tip(`<h3>${T.n}</h3><p>${T.d}</p><p>${T.steps.map((s, i) => `<span class="step ${n?.step === i ? 'on' : ''}">${s}: ${T.s(T.v[i])}</span>`).join('')}</p><div class="lst">${BUYABLE.filter(id => UNITS[id].t.includes(t)).map(id => `<span class="mini face ${have.has(id) ? 'has' : ''}" title="${UNITS[id].n}" style="background:${COSTS[UNITS[id].c]}">${pic(id)}</span>`).join('')}</div>`, x, y);
}
function itemTip(it, x, y) {
  tip(`<h3>${itemOf(it).n}</h3><p>${statText(it)}${itemOf(it).d ? '. ' + itemOf(it).d : ''}</p>${COMPONENTS[it] ? `<p><b>Smid ihop med</b></p>${Object.keys(COMPONENTS).map(o => { const r = combine(it, o); return `<div class="it"><span class="ic">${itemSVG(r)}</span><span><b>${ITEMS[r].n}</b><br>${COMPONENTS[o].n}</span></div>`; }).join('')}` : ''}<p>Dra till en varelse, eller tryck här och sedan på varelsen.</p>`, x, y);
}

// ---------- Handlingar ----------
function after() { save(); draw(); }
function buy(k) { const had = me().gold, u = Rules.buy(me(), k); if (!u) { Sound.no(); return banner(had < UNITS[me().shop[k]]?.c ? 'Inte nog med guld' : 'Bänken är full', '', 900); } u.star > 1 ? merged(u) : Sound.buy(); after(); }
function merged(u) { Sound.up(); banner(`${UNITS[u.id].n} ${'★'.repeat(u.star)}`, 'Tre blev en', 1300); }
function sell(u) { if (UI.phase === 'fight' && me().board.includes(u)) return Sound.no(); Rules.sell(me(), u); Sound.coin(); UI.sel = null; hideTip(); after(); }
function equip(i, u) { const p = me(); if (UI.phase === 'fight' && p.board.includes(u)) { banner('Vänta till efter striden', '', 900); return; } if (Rules.equip(u, p.items[i])) { p.items.splice(i, 1); Sound.up(); } else { Sound.no(); banner('Den bär redan tre föremål', '', 900); } UI.item = null; hideTip(); after(); }
const reroll = () => { if (Rules.reroll(me())) { Sound.roll(); after(); } else Sound.no(); };
const learn = () => { const l = me().level; if (Rules.buyXp(me())) { me().level > l ? (Sound.up(), banner(`Nivå ${me().level}`, 'Plats för en varelse till', 1200)) : Sound.buy(); after(); } else Sound.no(); };

// ---------- Spelets gång ----------
function openModal(html) { $('sheet').innerHTML = html; $('modal').hidden = false; $('sheet').focus(); hideTip(); }
function choice() {
  const c = G.choice; if (!c) return;
  openModal(c.kind === 'rune' ? `<h2>Välj en gudagåva</h2><p>Den gäller resten av partiet.</p><div class="pick">${c.o.map(r => `<button data-c="${r}"><b>${RUNES[r].n}</b>${RUNES[r].d}</button>`).join('')}</div>`
    : `<h2>Hefaistos ger dig en gåva</h2><p>Välj en del att smida med.</p><div class="pick">${c.o.map(r => `<button data-c="${r}"><span class="ic">${itemSVG(r)}</span><b>${COMPONENTS[r].n}</b>${statText(r)}</button>`).join('')}</div>`);
}
function choose(c) { const p = me(); if (!G.choice) return; G.choice.kind === 'rune' ? Rules.takeRune(p, c) : p.items.push(c); G.choice = null; $('modal').hidden = true; Sound.up(); after(); }
function prep(fresh = true) {
  if (fresh) Rules.startRound(); UI.phase = 'prep'; UI.fight = null; GL.zoom = 0; UI.foe = null; UI.foeName = ''; if (fresh) UI.time = PREP; View.vis.clear(); View.nums = []; View.bolts = [];
  $('title').classList.add('off'); save(); draw(); drawDamage();
  if (G.choice) choice(); else if (fresh) { const i = me().income; if (i && G.round > 2) banner(`Rond ${Rules.info().stage}-${Rules.info().r}`, `+${i.base + i.interest + i.streak} guld`, 1100); }
}
function battle() {
  if (UI.phase !== 'prep' || G.choice) return; endDrag(); UI.view = HUMAN; UI.sel = null; hideTip();
  UI.fights = Rules.startFights(); const m = UI.fights.find(m => m.a.i === HUMAN); UI.match = m; UI.fight = m.f; UI.recap = m.f; UI.phase = 'fight'; UI.acc = 0; GL.zoom = 1;
  UI.foe = m.creep ? null : m.b.i; UI.foeName = m.creep ? 'Vilda djur' : `Mot ${m.b.name}`; banner(UI.foeName, m.ghost ? 'En skugga av laget' : '', 1100); draw();
}
function finish() {
  const m = UI.match, w = m.f.winner, hp = me().hp, inf = Rules.info(); Rules.settle(UI.fights); UI.phase = 'result'; UI.time = 2.4;
  UI.hist.push([`${inf.stage}-${inf.r}`, w === 0 ? 'w' : 'l']); const lost = hp - me().hp;
  banner(w === 0 ? 'Seger' : w < 0 ? 'Oavgjort' : 'Förlust', m.drop ? `+${m.drop.gold} guld och ${m.drop.items.map(i => COMPONENTS[i].n.toLowerCase()).join(', ')}` : lost ? `−${lost} hälsa` : '', 2200); w === 0 ? Sound.win() : Sound.lose(); draw(); drawDamage();
}
function gameOver() {
  UI.phase = 'over'; store.set(null); saved = null; const p = me(), team = UI.recap.units.filter(u => u.side === 0);
  openModal(`<h2>${p.place === 1 ? 'Du vann Olympos' : `Plats ${p.place} av 8`}</h2><p>${p.place === 1 ? 'Gudarna reser sig och applåderar.' : p.place <= 4 ? 'Bland de fyra främsta. Det kan bli en sång av det här.' : 'Gudarna skrattar, men bara lite. Försök igen.'} Ditt sista lag:</p><div class="squad">${team.map(u => `<span style="--c:${COSTS[UNITS[u.id].c]}">${pic(u.id)}<em>${'★'.repeat(u.star)}</em></span>`).join('')}</div><div class="row"><button class="go" data-new>Nytt spel</button></div>`);
}
function newGame() { Rules.newGame(); Object.assign(UI, { hist: [], view: HUMAN, sel: null, item: null, recap: null }); $('modal').hidden = true; prep(); }
const HELP = `<h2>Så spelar du</h2><div class="how">
<div><h3>Köp och ställ upp</h3><p>Köp varelser i raden längst ner. De hamnar på bänken. Dra dem till din halva av planen. Din nivå avgör hur många som får plats.</p></div>
<div><h3>Tre blir en</h3><p>Tre likadana blir en starkare med två stjärnor. Tre sådana ger tre stjärnor.</p></div>
<div><h3>Samarbeten</h3><p>Varje varelse har ett släkte och ett kall. Flera olika av samma sort ger laget bonus. Listan till vänster visar läget.</p></div>
<div><h3>Strid</h3><p>Varelserna slåss själva. Full mana utlöser förmågan. Förlorar du tappar du hälsa, och vid noll är du ute.</p></div>
<div><h3>Guld</h3><p>Var tionde guld du sparar ger ett extra varje rond, upp till fem. Vinster eller förluster i rad ger också mer.</p></div>
<div><h3>Föremål</h3><p>Dra en del till en varelse. Två delar på samma varelse smids ihop till ett färdigt föremål.</p></div>
</div><p>Tangenter: D byter ut raden, F köper erfarenhet, E säljer den valda varelsen, mellanslag startar striden.</p><div class="row"><button class="go" data-close>Jag förstår</button></div>`;

// ---------- Drag och tryck ----------
let ptr = null;
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function hit(x, y) { const L = View.hits || []; for (let i = L.length - 1; i >= 0; i--) { const [e, b] = L[i]; if (Math.abs(x - b.x) < Math.min(b.w / 2, b.S * .45) && y < b.y + b.S * .2 && y > b.y - b.h) return e.u; } return null; }
function endDrag() { ptr = null; View.drag = null; $('ghost').hidden = true; document.body.classList.remove('dragging'); }
cv.addEventListener('pointerdown', e => { const [x, y] = at(e), u = hit(x, y); hideTip(); if (!u) { UI.sel = null; UI.item = null; draw(); return; }
  const own = UI.view === HUMAN && Rules.find(me(), u.uid) === u; if (UI.item != null && own) return equip(UI.item, u);
  ptr = { u, x: e.clientX, y: e.clientY, own: own && !(UI.phase === 'fight' && me().board.includes(u)), mine: own }; });
$('items').addEventListener('pointerdown', e => { const b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); ptr = { i: +b.dataset.i, x: e.clientX, y: e.clientY, own: true }; } });
addEventListener('pointermove', e => {
  if (!ptr) return; if (!ptr.on) { if (!ptr.own || Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) < 7) return; ptr.on = true; hideTip(); if (ptr.u) document.body.classList.add('dragging'), $('sell').textContent = `Släpp här för att sälja för ${Rules.value(ptr.u)} guld`; else { $('ghost').innerHTML = `<span class="item">${itemSVG(me().items[ptr.i])}</span>`; $('ghost').hidden = false; } }
  const [x, y] = at(e); if (ptr.u) View.drag = { u: ptr.u, x, y, over: pick(x, y) }; else { $('ghost').style.left = e.clientX + 'px'; $('ghost').style.top = e.clientY + 'px'; }
});
addEventListener('pointerup', e => {
  const p = ptr; if (!p) return; const [x, y] = at(e); endDrag();
  if (!p.on) { if (p.u) { UI.sel = p.mine ? p.u : null; unitTip(p.u, e.clientX, e.clientY, p.own); } else { UI.item = UI.item === p.i ? null : p.i; draw(); if (UI.item != null) itemTip(me().items[p.i], e.clientX, e.clientY); } return; }
  if (p.i != null) { const u = hit(x, y); if (u && UI.view === HUMAN && Rules.find(me(), u.uid) === u) equip(p.i, u); return; }
  if (e.clientY > $('shop').getBoundingClientRect().top) return sell(p.u);
  const o = pick(x, y); if (!o || o.r < 0) return; if (o.r != null && UI.phase === 'fight') return Sound.no();
  const r = Rules.move(me(), p.u, o); if (r === 'full') { Sound.no(); banner('Planen är full', 'Höj din nivå för fler platser', 1100); } else if (r) Sound.tone(220, 0, .08, 'triangle', .12); after();
});
addEventListener('pointercancel', endDrag);
document.addEventListener('click', e => {
  Sound.start(); const b = e.target.closest('button'); if (!b) { if (!e.target.closest('#tip,#cv,#items')) hideTip(); return; } const d = b.dataset;
  if (d.k) { hideTip(); return buy(+d.k); } if (d.t) return traitTip(d.t, e.clientX, e.clientY); if (d.c) return choose(d.c); if (d.sell) { const u = Rules.find(me(), +d.sell); return u && sell(u); }
  if (d.p) { const q = +d.p; if (UI.phase === 'fight') return; UI.view = UI.view === q || !G.players[q].board.length ? HUMAN : q; hideTip(); return draw(); }
  if ('new' in d) return newGame(); if ('close' in d) { $('modal').hidden = true; if (UI.phase === 'prep' && G?.choice) choice(); return; }
  ({ new: newGame, resume: () => load(store.get()), how: () => openModal(HELP), help: () => openModal(HELP), xp: learn, reroll, go: battle,
    lock: () => { me().locked = !me().locked; after(); }, pause: () => { UI.paused = !UI.paused; b.textContent = UI.paused ? 'Fortsätt' : 'Pausa'; }, speed: () => { UI.speed = UI.speed % 3 + 1; b.textContent = UI.speed + '×'; },
    sound: () => { Sound.set(!Sound.on); b.textContent = Sound.on ? 'Ljud på' : 'Ljud av'; },
    tabP: () => tab(0), tabD: () => tab(1) })[b.id]?.();
});
// Föremål går också att välja med tangentbordet (tryck hanteras av pointerup)
$('items').addEventListener('keydown', e => { const b = e.target.closest('[data-i]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); UI.item = +b.dataset.i; const r = b.getBoundingClientRect(); draw(); itemTip(me().items[UI.item], r.right, r.top); } });
const tab = d => { $('players').hidden = !!d; $('damage').hidden = !d; $('tabP').classList.toggle('on', !d); $('tabD').classList.toggle('on', !!d); drawDamage(); };
addEventListener('keydown', e => {
  if (e.key === 'Escape') { hideTip(); UI.item = null; if ($('modal').querySelector('[data-close]')) $('modal').hidden = true, G?.choice && choice(); return; }
  if (!G || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !$('modal').hidden || !['prep', 'fight', 'result'].includes(UI.phase) || me().hp <= 0) return; const k = e.key.toLowerCase();
  if (k === 'd') reroll(); else if (k === 'f') learn(); else if (k === 'e' && UI.sel && Rules.find(me(), UI.sel.uid)) sell(UI.sel); else if (k === ' ' && !e.target.closest('button')) { e.preventDefault(); battle(); }
});

// Korten lutar mot pekaren och titelbilden rör sig i djupled
if (!calm && matchMedia('(hover: hover)').matches) {
  const untilt = () => document.querySelectorAll('.card.tilt').forEach(c => { c.classList.remove('tilt'); c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
  $('cards').addEventListener('pointermove', e => { const c = e.target.closest('.card:not(.sold)'); if (!c?.classList.contains('tilt')) untilt(); if (!c) return; const r = c.getBoundingClientRect(); c.classList.add('tilt'); c.style.setProperty('--rx', ((e.clientX - r.left) / r.width - .5).toFixed(2)); c.style.setProperty('--ry', ((e.clientY - r.top) / r.height - .5).toFixed(2)); });
  $('cards').addEventListener('pointerleave', untilt);
  addEventListener('pointermove', e => { const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5; GL.look = [x, y]; if (UI.phase === 'title') { $('title').style.setProperty('--mx', x.toFixed(3)); $('title').style.setProperty('--my', y.toFixed(3)); } });
}

// ---------- Huvudslinga ----------
let prev = performance.now(), slow = 0;
function frame(now) {
  const dt = Math.min(.1, (now - prev) / 1000); prev = now;
  if (G && UI.phase !== 'title') {
    if (UI.phase === 'prep') { if (!UI.paused && $('modal').hidden) UI.time -= dt; if (UI.time <= 0) battle(); }
    else if (UI.phase === 'fight') { if (!UI.paused) { UI.acc += dt * UI.speed; while (UI.acc >= DT && !UI.fight.over) { UI.acc -= DT; UI.fight.step(); } consume(UI.fight); if ((slow += dt) > .4) { slow = 0; drawDamage(); } } if (UI.fight.over) finish(); }
    else if (UI.phase === 'result') { UI.time -= dt; if (UI.time <= 0) { if (me().hp <= 0 || G.done) gameOver(); else prep(); } }
    const t = UI.phase === 'prep' ? UI.time : UI.phase === 'fight' ? Math.max(0, 45 - UI.fight.time) : 0;
    $('barFill').style.transform = `scaleX(${UI.phase === 'prep' ? t / PREP : t / 45})`; $('secs').textContent = t ? Math.ceil(t) : '';
    const inf = Rules.info();
    render(UI.paused && UI.phase === 'fight' ? 0 : dt, { fight: UI.phase === 'prep' ? null : UI.fight, player: G.players[UI.view], sel: UI.sel, speed: UI.speed, preview: UI.phase === 'prep' && UI.view === HUMAN && inf.creep ? Rules.creeps() : null });
  }
  requestAnimationFrame(frame);
}
function load(s) { if (!s?.G || s.G.v !== 1) return newGame(); Rules.load(s.G); UI.hist = s.hist || []; UI.time = s.time || PREP; UI.view = HUMAN; prep(false); }
const hot = window.claude?.hot;
hot?.snapshot?.(() => saved);
function boot(d) { const s = store.get(); if (d?.G) return load(d); if (s?.G) { $('resume').hidden = false; $('new').classList.add('quiet'); $('new').style.background = 'none'; } }
hot?.ready ? hot.ready(boot) : boot(hot?.data);
requestAnimationFrame(frame);
