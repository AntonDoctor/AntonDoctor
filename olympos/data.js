// Olympos – speldata. Allt som rör balans finns i den här filen.
// Förmågor: cast(S, u, i) där S är striden (sim.js), u kastaren och i stjärnnivån 0–2.

const COSTS = { 1: '#8f8d7d', 2: '#5c8f4b', 3: '#3c7ea8', 4: '#a04f95', 5: '#dd9c2c' };
const POOL = { 1: 22, 2: 20, 3: 17, 4: 10, 5: 9 };
const ODDS = { // chans i procent per nivå för kostnad 1–5
  1: [100, 0, 0, 0, 0], 2: [100, 0, 0, 0, 0], 3: [75, 25, 0, 0, 0], 4: [55, 30, 15, 0, 0],
  5: [45, 33, 20, 2, 0], 6: [30, 40, 25, 5, 0], 7: [19, 30, 36, 14, 1], 8: [15, 20, 33, 27, 5], 9: [10, 15, 25, 33, 17]
};
const XP_NEED = { 2: 6, 3: 6, 4: 10, 5: 20, 6: 36, 7: 48, 8: 72 };
const MAX_LEVEL = 9;
const STAR_HP = [1, 1.8, 3.24], STAR_AD = [1, 1.5, 2.25];
const STAGE_DMG = [0, 0, 3, 6, 9, 13, 18, 25];

const num = a => a.join('/');

// r = räckvidd, m = [startmana, maxmana]
const UNITS = {
  hoplit: { n: 'Hopliten', c: 1, t: ['hjalte', 'vaktare'], hp: 650, ad: 45, as: .6, ar: 40, mr: 40, r: 1, m: [30, 80],
    a: 'Falang', v: [260, 340, 460], d: v => `Får en sköld på ${num(v)} och läker närmaste vän för hälften.`,
    cast(S, u, i) { S.shield(u, this.v[i] * u.ap, 4); const f = S.allies(u).filter(x => x !== u).sort((a, b) => S.dist(u, a) - S.dist(u, b))[0]; if (f) S.heal(f, this.v[i] * u.ap / 2, u); } },
  guldhund: { n: 'Guldhunden', c: 1, t: ['smedja', 'skugga'], hp: 480, ad: 52, as: .75, ar: 20, mr: 20, r: 1, m: [0, 50],
    a: 'Gyllene bett', v: [200, 300, 450], d: v => `Biter målet för ${num(v)} fysisk skada.`,
    cast(S, u, i, t) { S.fx('slash', t); S.dmg(u, t, this.v[i] * u.adMul, 'ad', 1); } },
  orakel: { n: 'Oraklet', c: 1, t: ['hjalte', 'mystiker'], hp: 450, ad: 35, as: .65, ar: 15, mr: 15, r: 3, m: [0, 60],
    a: 'Delfisk rök', v: [150, 225, 340], d: v => `Rök som skadar målet och alla intill för ${num(v)} magisk skada.`,
    cast(S, u, i, t) { S.bolt(u, t, 'mist', () => S.area(t, 1, e => S.dmg(u, e, this.v[i] * u.ap, 'ap', 1), 'mist')); } },
  valnad: { n: 'Vålnaden', c: 1, t: ['hades', 'skugga'], hp: 470, ad: 50, as: .75, ar: 20, mr: 20, r: 1, m: [0, 55],
    a: 'Dödens grepp', v: [170, 255, 390], d: v => `Griper målet för ${num(v)} magisk skada och bedövar i 1 sekund.`,
    cast(S, u, i, t) { S.fx('spirit', t); S.dmg(u, t, this.v[i] * u.ap, 'ap', 1); S.stun(t, 1); } },
  hippokamp: { n: 'Hippokampen', c: 1, t: ['hav', 'kampe'], hp: 620, ad: 52, as: .65, ar: 30, mr: 30, r: 1, m: [0, 60],
    a: 'Brottsjö', v: [140, 210, 320], d: v => `Stampar fram en våg. Fiender intill tar ${num(v)} magisk skada och den läker själv 20 % av maxhälsan.`,
    cast(S, u, i) { S.area(u, 1, e => S.dmg(u, e, this.v[i] * u.ap, 'ap', 1), 'wave'); S.heal(u, u.maxhp * .2, u); } },
  stymfal: { n: 'Stymfaliska fågeln', c: 1, t: ['odjur', 'jagare'], hp: 450, ad: 48, as: .7, ar: 15, mr: 15, r: 4, m: [0, 60],
    a: 'Bronsfjäder', v: [190, 285, 430], d: v => `Skjuter en bronsfjäder för ${num(v)} fysisk skada som bedövar i 0,75 sekunder.`,
    cast(S, u, i, t) { S.bolt(u, t, 'feather', () => { S.dmg(u, t, this.v[i] * u.adMul, 'ad', 1); S.stun(t, .75); }); } },
  bronstjur: { n: 'Bronstjuren', c: 1, t: ['smedja', 'vaktare'], hp: 680, ad: 48, as: .55, ar: 45, mr: 30, r: 1, m: [20, 70],
    a: 'Glödgad brons', v: [30, 45, 70], d: v => `Får ${num(v)} rustning och magiskydd resten av striden och stångar målet för 150 % skada.`,
    cast(S, u, i, t) { u.ar += this.v[i]; u.mr += this.v[i]; S.fx('iron', u); S.dmg(u, t, u.ad * 1.5, 'ad', 1); } },

  siren: { n: 'Sirenen', c: 2, t: ['hav', 'mystiker'], hp: 550, ad: 40, as: .65, ar: 20, mr: 20, r: 3, m: [20, 80],
    a: 'Lockande sång', v: [180, 270, 410], d: v => `Sjunger för de 3 närmaste fienderna: ${num(v)} magisk skada och bedövning i 1 sekund.`,
    cast(S, u, i) { S.foes(u).sort((a, b) => S.dist(u, a) - S.dist(u, b)).slice(0, 3).forEach(e => S.bolt(u, e, 'note', () => { S.dmg(u, e, this.v[i] * u.ap, 'ap', 1); S.stun(e, 1); })); } },
  harpya: { n: 'Harpyan', c: 2, t: ['odjur', 'skugga'], hp: 600, ad: 58, as: .8, ar: 25, mr: 25, r: 1, m: [0, 50],
    a: 'Blodtörst', v: [40, 60, 100], d: v => `Får ${num(v)} % attackfart i 4 sekunder och läker 15 % av maxhälsan.`,
    cast(S, u, i) { S.buff(u, 'as', this.v[i] / 100, 4); S.heal(u, u.maxhp * .15, u); S.fx('rage', u); } },
  atalante: { n: 'Atalante', c: 2, t: ['hjalte', 'jagare'], hp: 520, ad: 55, as: .7, ar: 20, mr: 20, r: 4, m: [0, 70],
    a: 'Tre pilar', v: [150, 225, 340], d: v => `Tre pilar mot slumpade fiender, ${num(v)} fysisk skada var.`,
    cast(S, u, i) { for (let k = 0; k < 3; k++) { const e = S.pick(S.foes(u)); if (e) S.bolt(u, e, 'hero', () => S.dmg(u, e, this.v[i] * u.adMul, 'ad', 1)); } } },
  kyklop: { n: 'Kyklopen', c: 2, t: ['smedja', 'kampe'], hp: 800, ad: 65, as: .55, ar: 35, mr: 30, r: 1, m: [0, 70],
    a: 'Släggslag', v: [220, 330, 500], d: v => `Slår målet för ${num(v)} fysisk skada och bedövar i 1,25 sekunder.`,
    cast(S, u, i, t) { S.fx('quake', t); S.dmg(u, t, this.v[i] * u.adMul, 'ad', 1); S.stun(t, 1.25); } },
  kerberos: { n: 'Kerberos', c: 2, t: ['hades', 'vaktare'], hp: 780, ad: 52, as: .55, ar: 40, mr: 40, r: 1, m: [30, 80],
    a: 'Tre käftar', v: [110, 165, 260], d: v => `Fiender inom 2 rutor tar ${num(v)} magisk skada. Läker Kerberos för all skada den gör.`,
    cast(S, u, i) { let h = 0; S.area(u, 2, e => { h += S.dmg(u, e, this.v[i] * u.ap, 'ap', 1); }, 'spirit'); S.heal(u, h, u); } },
  pegasos: { n: 'Pegasos', c: 2, t: ['olymp', 'kampe'], hp: 720, ad: 62, as: .7, ar: 30, mr: 25, r: 1, m: [0, 60],
    a: 'Vingstorm', v: [90, 135, 210], d: v => `Slår med vingarna: ${num(v)} fysisk skada runt om och 30 % attackfart i 4 sekunder.`,
    cast(S, u, i) { S.area(u, 1, e => S.dmg(u, e, this.v[i] * u.adMul, 'ad', 1), 'wind'); S.buff(u, 'as', .3, 4); } },

  medusa: { n: 'Medusa', c: 3, t: ['odjur', 'mystiker'], hp: 650, ad: 45, as: .65, ar: 25, mr: 25, r: 3, m: [30, 90],
    a: 'Förstenande blick', v: [230, 345, 560], d: v => `Blicken träffar alla inom 2 rutor från målet: ${num(v)} magisk skada och 40 % långsammare attacker i 3 sekunder.`,
    cast(S, u, i, t) { S.area(t, 2, e => { S.dmg(u, e, this.v[i] * u.ap, 'ap', 1); S.buff(e, 'as', -.4, 3); }, 'stone'); } },
  triton: { n: 'Triton', c: 3, t: ['hav', 'jagare'], hp: 620, ad: 66, as: .75, ar: 25, mr: 25, r: 4, m: [0, 60],
    a: 'Treudd', v: [300, 450, 720], d: v => `Kastar treudden: ${num(v)} fysisk skada på målet och hälften på fiender intill.`,
    cast(S, u, i, t) { S.bolt(u, t, 'wave', () => S.area(t, 1, e => S.dmg(u, e, this.v[i] * u.adMul * (e === t ? 1 : .5), 'ad', 1), 'wave')); } },
  artemis: { n: 'Artemis', c: 3, t: ['olymp', 'jagare'], hp: 650, ad: 68, as: .75, ar: 30, mr: 30, r: 3, m: [0, 70],
    a: 'Jaktgudinnans pil', v: [350, 525, 840], d: v => `Silverpil mot den svagaste fienden: ${num(v)} fysisk skada. Dödar det får hon full mana.`,
    cast(S, u, i) { const e = S.foes(u).sort((a, b) => a.hp - b.hp)[0]; if (e) S.bolt(u, e, 'gold', () => { S.dmg(u, e, this.v[i] * u.adMul, 'ad', 1); if (e.dead) u.mana = u.maxmana; }); } },
  erinys: { n: 'Erinyen', c: 3, t: ['hades', 'jagare'], hp: 600, ad: 62, as: .8, ar: 20, mr: 25, r: 4, m: [0, 65],
    a: 'Hämndeskri', v: [190, 285, 460], d: v => `Skriker mot målet och alla bakom: ${num(v)} magisk skada, och målen tar 20 % mer skada i 4 sekunder.`,
    cast(S, u, i, t) { S.line(u, t, e => { S.dmg(u, e, this.v[i] * u.ap, 'ap', 1); S.buff(e, 'vuln', .2, 4); }, 'spirit'); } },
  talos: { n: 'Talos', c: 3, t: ['smedja', 'vaktare'], hp: 950, ad: 60, as: .5, ar: 55, mr: 55, r: 1, m: [40, 100],
    a: 'Kretas väktare', v: [300, 420, 650], d: v => `Alla vänner inom 2 rutor får en sköld på ${num(v)} i 5 sekunder.`,
    cast(S, u, i) { S.allies(u).filter(a => S.dist(u, a) <= 2).forEach(a => S.shield(a, this.v[i] * u.ap * (a === u ? 1 : .6), 5)); S.fx('forge', u, 2); } },

  herakles: { n: 'Herakles', c: 4, t: ['hjalte', 'kampe'], hp: 1150, ad: 85, as: .7, ar: 45, mr: 40, r: 1, m: [30, 100],
    a: 'Tolv stordåd', v: [300, 450, 1100], d: v => `Slår klubban så att en spricka går i en linje: ${num(v)} magisk skada, och läker 25 % av maxhälsan.`,
    cast(S, u, i, t) { S.line(u, t, e => S.dmg(u, e, this.v[i] * u.ap, 'ap', 1), 'hero'); S.heal(u, u.maxhp * .25, u); } },
  minotauros: { n: 'Minotauros', c: 4, t: ['odjur', 'vaktare'], hp: 1250, ad: 80, as: .55, ar: 60, mr: 60, r: 1, m: [60, 120],
    a: 'Labyrintens vrål', v: [200, 300, 900], d: v => `Bedövar alla inom 2 rutor i 2 sekunder och gör ${num(v)} magisk skada.`,
    cast(S, u, i) { S.area(u, 2, e => { S.dmg(u, e, this.v[i] * u.ap, 'ap', 1); S.stun(e, 2); }, 'quake'); } },
  skylla: { n: 'Skylla', c: 4, t: ['hav', 'vaktare'], hp: 1200, ad: 75, as: .55, ar: 55, mr: 55, r: 2, m: [50, 110],
    a: 'Sex gap', v: [260, 390, 1000], d: v => `Griper de 4 starkaste fienderna: ${num(v)} magisk skada och bedövning i 1,5 sekunder.`,
    cast(S, u, i) { S.foes(u).sort((a, b) => b.ad * b.as - a.ad * a.as).slice(0, 4).forEach(e => { S.fx('wave', e); S.dmg(u, e, this.v[i] * u.ap, 'ap', 1); S.stun(e, 1.5); }); } },
  hermes: { n: 'Hermes', c: 4, t: ['olymp', 'skugga'], hp: 850, ad: 85, as: .9, ar: 35, mr: 35, r: 1, m: [0, 60],
    a: 'Bevingade sandaler', v: [420, 630, 1600], d: v => `Far som vinden till den skadligaste fienden och slår till för ${num(v)} magisk skada.`,
    cast(S, u, i) { const e = S.foes(u).sort((a, b) => b.dealt - a.dealt)[0]; if (!e) return; S.jump(u, e); u.target = e; S.fx('spirit', e); S.dmg(u, e, this.v[i] * u.ap, 'ap', 1); } },

  zeus: { n: 'Zeus', c: 5, t: ['olymp', 'mystiker'], hp: 1000, ad: 70, as: .75, ar: 45, mr: 45, r: 4, m: [20, 90],
    a: 'Åskvigg', v: [550, 825, 3000], d: v => `Blixten genomborrar alla i en linje för ${num(v)} magisk skada.`,
    cast(S, u, i, t) { S.line(u, t, e => S.dmg(u, e, this.v[i] * u.ap, 'ap', 1), 'gold'); } },
  hades: { n: 'Hades', c: 5, t: ['hades', 'mystiker'], hp: 1050, ad: 65, as: .7, ar: 45, mr: 45, r: 3, m: [40, 110],
    a: 'Dödsrikets port', v: [320, 480, 2000], d: v => `Alla fiender tar ${num(v)} magisk skada. Läker alla vänner för 15 % av deras maxhälsa.`,
    cast(S, u, i) { S.fx('dark', u, 5); S.foes(u).forEach(e => S.dmg(u, e, this.v[i] * u.ap, 'ap', 1)); S.allies(u).forEach(a => S.heal(a, a.maxhp * .15, u)); } },

  // Vilda djur, går inte att köpa
  vildsvin: { n: 'Vildsvin', c: 0, t: [], hp: 260, ad: 22, as: .6, ar: 0, mr: 0, r: 1, m: [0, 0] },
  kentaur: { n: 'Kentaur', c: 0, t: [], hp: 560, ad: 50, as: .75, ar: 20, mr: 20, r: 1, m: [0, 0] },
  hydra: { n: 'Hydran', c: 0, t: [], hp: 3400, ad: 125, as: .7, ar: 50, mr: 50, r: 2, m: [0, 80],
    a: 'Giftkvast', v: [250, 400, 600], d: v => `Sprutar gift i en linje för ${num(v)} magisk skada.`,
    cast(S, u, i, t) { S.line(u, t, e => S.dmg(u, e, this.v[i] * u.ap, 'ap', 1), 'venom'); } }
};
const BUYABLE = Object.keys(UNITS).filter(k => UNITS[k].c);

// Egenskaper: steps = brytpunkter, v = värden per steg, apply körs vid stridens start
const TRAITS = {
  hjalte: { n: 'Hjälte', kind: 'Släkte', steps: [2, 4], v: [2.5, 6], d: 'Hjältar biter ihop och läker en del av sin maxhälsa varje sekund.', s: v => `${v} % per sekund`.replace('.', ','),
    apply(S, team, v) { team.filter(u => u.has('hjalte')).forEach(u => u.regen += v / 100); } },
  hav: { n: 'Hav', kind: 'Släkte', steps: [2, 4], v: [3, 8], d: 'Poseidons väsen fyller på mana hela tiden.', s: v => `${v} mana per sekund`,
    apply(S, team, v) { team.filter(u => u.has('hav')).forEach(u => u.manaRegen += v); } },
  smedja: { n: 'Smedja', kind: 'Släkte', steps: [2, 4], v: [20, 45], d: 'Hefaistos ger hela laget rustning och magiskydd. Smedjans egna får dubbelt.', s: v => `+${v} rustning och magiskydd`,
    apply(S, team, v) { team.forEach(u => { const k = u.has('smedja') ? 2 : 1; u.ar += v * k; u.mr += v * k; }); } },
  odjur: { n: 'Odjur', kind: 'Släkte', steps: [2, 4], v: [15, 35], d: 'Odjurens attacker skrämmer målet i 2 sekunder.', s: v => `${v} % långsammare attacker, +${v} % skada`,
    apply(S, team, v) { team.filter(u => u.has('odjur')).forEach(u => { u.chill = v / 100; u.amp += v / 100; }); } },
  olymp: { n: 'Olymp', kind: 'Släkte', steps: [2, 4], v: [1, 3], d: 'Var tredje sekund slår Zeus åska ner i slumpade fiender. Skadan växer under striden.', s: v => v === 1 ? '1 blixt' : `${v} blixtar`,
    apply(S, team, v) { S.thunder[team[0].side] = v; } },
  hades: { n: 'Hades', kind: 'Släkte', steps: [2, 4], v: [25, 60], d: 'Dödsrikets väsen reser sig en gång per strid.', s: v => `Återuppstår med ${v} % hälsa`,
    apply(S, team, v) { team.filter(u => u.has('hades')).forEach(u => u.revive = v / 100); } },
  vaktare: { n: 'Väktare', kind: 'Kall', steps: [2, 4, 6], v: [20, 40, 75], d: 'Väktare börjar striden med en sköld i 10 sekunder.', s: v => `${v} % av maxhälsan`,
    apply(S, team, v) { team.filter(u => u.has('vaktare')).forEach(u => S.shield(u, u.maxhp * v / 100, 10)); } },
  kampe: { n: 'Kämpe', kind: 'Kall', steps: [2, 4], v: [18, 40], d: 'Kämpar gör mer skada och läker för en del av den.', s: v => `+${v} % skada och ${v} % livsstöld`,
    apply(S, team, v) { team.filter(u => u.has('kampe')).forEach(u => { u.amp += v / 100; u.vamp += v / 100; }); } },
  skugga: { n: 'Skugga', kind: 'Kall', steps: [2, 4], v: [20, 50], d: 'Skuggor hoppar bakom fienden när striden börjar och träffar oftare kritiskt.', s: v => `+${v} % kritisk chans och kritisk skada`,
    apply(S, team, v) { team.filter(u => u.has('skugga')).forEach(u => { u.crit += v / 100; u.critDmg += v / 100; u.leap = true; }); } },
  mystiker: { n: 'Mystiker', kind: 'Kall', steps: [2, 4], v: [25, 65], d: 'Mystiker får starkare förmågor. Resten av laget får en tredjedel.', s: v => `+${v} % förmågekraft`,
    apply(S, team, v) { team.forEach(u => u.ap += (u.has('mystiker') ? v : v / 3) / 100); } },
  jagare: { n: 'Jägare', kind: 'Kall', steps: [2, 4], v: [22, 55], d: 'Jägare attackerar snabbare och når en ruta längre.', s: v => `+${v} % attackfart`,
    apply(S, team, v) { team.filter(u => u.has('jagare')).forEach(u => { u.asBonus += v / 100; u.range += 1; }); } }
};

// Föremål: fem delar som kan smidas ihop till femton färdiga
const COMPONENTS = {
  svard: { n: 'Svärd', s: { adp: .15 } }, bage: { n: 'Båge', s: { as: .15 } }, stav: { n: 'Spira', s: { ap: .15 } },
  skold: { n: 'Sköld', s: { ar: 20, mr: 20 } }, hjarta: { n: 'Ambrosia', s: { hp: 180 } }
};
const ITEMS = {
  'svard+svard': { n: 'Perseus skära', s: { adp: .55, crit: .15 }, d: 'Ren, rak skada.' },
  'bage+svard': { n: 'Lejonklon', s: { adp: .15, as: .15 }, d: 'Varje attack ger 5 % attackfart resten av striden.', f: 'ramp' },
  'stav+svard': { n: 'Ares blodskål', s: { adp: .2, ap: .2, vamp: .22 }, d: 'Läker bäraren för skadan den gör.' },
  'skold+svard': { n: 'Eden vid Styx', s: { adp: .25, ar: 20, mr: 20 }, d: 'Under halva hälsan: en sköld på 35 % av maxhälsan.', f: 'oath' },
  'hjarta+svard': { n: 'Titanbane', s: { adp: .2, hp: 180 }, d: 'Gör 30 % mer skada mot fiender med över 1 500 hälsa.', f: 'giant' },
  'bage+bage': { n: 'Artemis dubbelbåge', s: { as: .35 }, d: 'Attacker träffar också en andra fiende för 50 % skada.', f: 'split' },
  'bage+stav': { n: 'Moirornas tråd', s: { as: .15, ap: .15 }, d: 'Attacker ger 6 extra mana.', f: 'thread' },
  'bage+skold': { n: 'Zeus handske', s: { as: .2, ar: 20, mr: 20 }, d: 'Var tredje attack slår blixten i målet för 130 magisk skada.', f: 'zap' },
  'bage+hjarta': { n: 'Hydragift', s: { as: .2, hp: 180 }, d: 'Attacker bränner målet för 2 % av maxhälsan per sekund och halverar läkning.', f: 'burn' },
  'stav+stav': { n: 'Hekates fackla', s: { ap: .65 }, d: 'Mycket starkare förmåga.' },
  'skold+stav': { n: 'Medusas blick', s: { ap: .15, ar: 30, mr: 30 }, d: 'Fiender inom 2 rutor attackerar 25 % långsammare.', f: 'frost' },
  'hjarta+stav': { n: 'Ymnighetshornet', s: { ap: .2, hp: 180, mana: 30 }, d: 'Börjar med 30 mana och läker 2 % per sekund.', f: 'mead' },
  'skold+skold': { n: 'Aigis', s: { ar: 65, mr: 65 }, d: 'Den som slår bäraren tar 40 magisk skada.', f: 'thorn' },
  'hjarta+skold': { n: 'Nemeiska lejonhuden', s: { hp: 350, ar: 30, mr: 30 }, d: 'Tål nästan vad som helst.' },
  'hjarta+hjarta': { n: 'Gaias kraft', s: { hp: 800 }, d: 'Jorden själv bär upp bäraren.' }
};
const itemOf = id => COMPONENTS[id] || ITEMS[id];
const combine = (a, b) => COMPONENTS[a] && COMPONENTS[b] ? [a, b].sort().join('+') : null;
const STAT_TXT = { adp: v => `+${Math.round(v * 100)} % attackskada`, as: v => `+${Math.round(v * 100)} % attackfart`, ap: v => `+${Math.round(v * 100)} % förmågekraft`,
  ar: v => `+${v} rustning`, mr: v => `+${v} magiskydd`, hp: v => `+${v} hälsa`, crit: v => `+${Math.round(v * 100)} % kritisk chans`, vamp: v => `${Math.round(v * 100)} % livsstöld`, mana: v => `+${v} startmana` };
const statText = id => Object.entries(itemOf(id).s).map(([k, v]) => STAT_TXT[k](v)).join(', ');

// Gudagåvor: ett val av tre, tre gånger per spel. once = direkt, fight = varje strid
const RUNES = {
  kista: { n: 'Midas beröring', d: 'Få 15 guld direkt.', once: p => p.gold += 15 },
  ranta: { n: 'Krösus ränta', d: 'Räntan kan ge upp till 8 guld per rond i stället för 5.', once: p => p.maxInterest = 8 },
  laras: { n: 'Athenas visdom', d: 'Få 10 erfarenhet nu och 2 extra varje rond.', once: p => { p.bonusXp = (p.bonusXp || 0) + 2; G.addXp(p, 10); } },
  smide: { n: 'Natt i smedjan', d: 'Få tre slumpade föremålsdelar.', once: p => { for (let i = 0; i < 3; i++) p.items.push(pickOf(Object.keys(COMPONENTS))); } },
  lotter: { n: 'Tyches gunst', d: 'Första bytet av varelser är gratis varje rond.', once: p => { p.freeRoll = true; p.free = 1; } },
  plats: { n: 'Symposion', d: 'Du får plats med en varelse till på planen.', once: p => p.extraSlots++ },
  lakedom: { n: 'Asklepios ört', d: 'Få tillbaka 20 hälsa.', once: p => p.hp = Math.min(100, p.hp + 20) },
  styrka: { n: 'Herakles styrka', d: 'Ditt lag gör 12 % mer skada.', fight: (S, t) => t.forEach(u => u.amp += .12) },
  halsa: { n: 'Nektar', d: 'Ditt lag får 15 % mer hälsa.', fight: (S, t) => t.forEach(u => { u.maxhp *= 1.15; u.hp = u.maxhp; }) },
  fart: { n: 'Hermes sandaler', d: 'Ditt lag får 18 % attackfart.', fight: (S, t) => t.forEach(u => u.asBonus += .18) },
  vamp: { n: 'Lamias törst', d: 'Ditt lag får 12 % livsstöld.', fight: (S, t) => t.forEach(u => u.vamp += .12) },
  mana: { n: 'Musernas källa', d: 'Ditt lag börjar varje strid med 25 mana.', fight: (S, t) => t.forEach(u => u.mana += 25) },
  sista: { n: 'Akilles vrede', d: 'När en vän faller får resten av laget 10 % mer skada.', fight: (S, t) => t.forEach(u => u.wrath = .1) }
};
const BOT_NAMES = ['Kassandra', 'Odysseus', 'Penelope', 'Ikaros', 'Ariadne', 'Ajax', 'Medea', 'Iason', 'Helena', 'Nestor'];
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
