// 3D-planen. Ersätter marken, rutorna och figurerna i render.js när WebGL finns.
// Mätare, siffror och text ritas fortfarande av render.js på en genomskinlig canvas ovanpå.
// Världen: 1 enhet = en rutas bredd, X = x - 3.25, Z = y - 3.5, plattornas ovansida ligger på Y = 0.
if (window.THREE) try {
  const T = THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a = 1, b = 0) => b + Math.random() * (a - b), small = innerWidth < 900;
  const gl = new T.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  let quality = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
  const scene = new T.Scene(); scene.background = new T.Color('#0d1613'); scene.fog = new T.Fog('#0d1613', 16, 32);
  const cam = new T.PerspectiveCamera(30, 1, .1, 80), home = V(), focus = V();
  const wx = x => x - 3.25, wz = y => y - 3.5;

  // ---------- Ljus ----------
  scene.add(new T.HemisphereLight('#a9c4d4', '#4a4430', 1.6));
  const sun = new T.DirectionalLight('#ffe6bd', 2.7); sun.position.set(-6, 11, 5); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 2, far: 26 }); sun.shadow.bias = -.0015; sun.shadow.normalBias = .03; scene.add(sun);
  const moon = new T.DirectionalLight('#6fa4d8', .9); moon.position.set(6, 5, -9); scene.add(moon);
  const flashes = Array.from({ length: 3 }, () => { const l = new T.PointLight('#fff', 0, 7, 1.6); l.userData.p = 0; scene.add(l); return l; }); // fast antal, annars byggs alla shaders om
  const flash = (p, col, power) => { const l = flashes.sort((a, b) => a.intensity - b.intensity)[0]; l.position.copy(p); l.color.set(col); l.intensity = power; };

  // ---------- Texturer, målade: utsnitt ur spelplansbilden ----------
  const crop = (x, y, w, h, rep) => { const c = document.createElement('canvas'); c.width = c.height = 512; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4;
    const go = () => { const i = IMG.plan; c.getContext('2d').drawImage(i, x * i.naturalWidth, y * i.naturalHeight, w * i.naturalWidth, h * i.naturalHeight, 0, 0, 512, 512); t.needsUpdate = true; }; IMG.plan.complete && IMG.plan.naturalWidth ? go() : IMG.plan.addEventListener('load', go); return t; };
  const grass = crop(.3, .5, .28, .42, 7), stoneTex = (() => { // huggen sten: brus i flera lager
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#b9b6a6'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const s = rnd(1) ** 3 * 22 + 1, v = rnd(1) < .5; g.fillStyle = v ? `rgba(70,74,62,${rnd(.16)})` : `rgba(235,230,205,${rnd(.14)})`; g.beginPath(); g.ellipse(rnd(256), rnd(256), s, s * rnd(1, .4), rnd(3), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(50,52,44,.4)'; for (let i = 0; i < 9; i++) { let x = rnd(256), y = rnd(256); g.lineWidth = rnd(1.6, .5); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo(x += rnd(24, -24), y += rnd(24, -24)); g.stroke(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t; })();
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const std = (o) => new T.MeshStandardMaterial({ roughness: .9, metalness: 0, ...o });
  const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };

  // ---------- Skogsgläntan ----------
  const ground = add(new T.PlaneGeometry(70, 70), std({ map: grass, color: '#b4bfae' }), 0, -.62, 0); ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
  const rock = std({ map: stoneTex, color: '#7d8577', flatShading: true }), dark = std({ map: stoneTex, color: '#5f665a' });
  const slab = new T.Shape(), B = [4.15, 4.02], cut = .5; slab.moveTo(-B[0] + cut, -B[1]); slab.lineTo(B[0] - cut, -B[1]); slab.lineTo(B[0], -B[1] + cut); slab.lineTo(B[0], B[1] - 1.15); slab.lineTo(B[0] - cut, B[1] - .65); slab.lineTo(-B[0] + cut, B[1] - .65); slab.lineTo(-B[0], B[1] - 1.15); slab.lineTo(-B[0], -B[1] + cut);
  const slabGeo = new T.ExtrudeGeometry(slab, { depth: .42, bevelSize: .1, bevelThickness: .1, bevelSegments: 2 }); slabGeo.rotateX(Math.PI / 2); stoneTex.repeat.set(1, 1); add(slabGeo, dark, 0, -.2, -.28);
  const wood = std({ color: '#5a4029' }), bark = std({ color: '#3a2f24', flatShading: true }), needle = std({ color: '#1f3a2b', flatShading: true });
  const plank = add(new T.BoxGeometry(8.1, .3, .98), wood, 0, -.24, wz(BENCH_Y)); [-3.4, 3.4].forEach(x => add(new T.CylinderGeometry(.3, .36, .4, 9), bark, x, -.5, wz(BENCH_Y)));
  const seed = (() => { let s = 7; return (a, b) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); }; })();
  const boulder = (x, z, r) => { const g = new T.IcosahedronGeometry(r, 1), p = g.attributes.position; const jit = {}; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(); const q = jit[k] ??= seed(.8, 1.18); p.setXYZ(i, p.getX(i) * q, p.getY(i) * q * .75, p.getZ(i) * q); } g.computeVertexNormals(); add(g, rock, x, -.55, z).rotation.y = seed(0, 6); };
  const shroom = (x, z, s) => { const g = new T.Group(); g.position.set(x, -.62, z); g.scale.setScalar(s); g.rotation.z = seed(-.2, .2); scene.add(g); add(new T.CylinderGeometry(.05, .08, .3, 7), std({ color: '#e3d8bd' }), 0, .15, 0, g); add(new T.SphereGeometry(.2, 12, 7, 0, 7, 0, 1.6), std({ color: '#b3241f', roughness: .5 }), 0, .25, 0, g); for (let i = 0; i < 5; i++) { const a = i * 1.26, m = add(new T.SphereGeometry(.03, 5, 4), std({ color: '#f5ecd8' }), Math.cos(a) * .13, .39, Math.sin(a) * .13, g); m.castShadow = false; } };
  const tree = (x, z, s) => { const g = new T.Group(); g.position.set(x, -.62, z); g.scale.setScalar(s); scene.add(g); add(new T.CylinderGeometry(.13, .3, 2.4, 7), bark, 0, 1.2, 0, g); for (let i = 0; i < 5; i++) { const m = add(new T.ConeGeometry(1.15 - i * .2, 1, 9), needle, seed(-.05, .05), 1.1 + i * .6, seed(-.05, .05), g); m.rotation.y = seed(0, 3); } };
  const lamps = []; const lantern = (x, z) => { const g = new T.Group(); g.position.set(x, -.62, z); scene.add(g); const iron = std({ color: '#2a2723', metalness: .6, roughness: .5 }); add(new T.CylinderGeometry(.2, .24, .1, 6), iron, 0, .05, 0, g); add(new T.ConeGeometry(.27, .22, 6), iron, 0, .68, 0, g); for (let i = 0; i < 6; i++) add(new T.CylinderGeometry(.015, .015, .48, 4), iron, Math.cos(i * 1.047) * .18, .33, Math.sin(i * 1.047) * .18, g);
    const f = new T.Mesh(new T.SphereGeometry(.1, 8, 8), new T.MeshBasicMaterial({ color: '#ffd27a' })); f.position.y = .3; g.add(f); const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: '#ff9a3c', blending: T.AdditiveBlending, depthWrite: false, opacity: .8 })); s.scale.setScalar(2); s.position.y = .35; g.add(s); const l = new T.PointLight('#ff9d45', 9, 6, 1.7); l.position.y = .9; g.add(l); lamps.push([l, s]); };
  const runeTex = ch => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const t = new T.CanvasTexture(c), g = c.getContext('2d'); const go = () => { g.clearRect(0, 0, 64, 128); g.fillStyle = '#fff'; g.font = "34px 'Noto Sans Runic','Segoe UI Historic',sans-serif"; g.textAlign = 'center'; [...ch].forEach((q, i) => g.fillText(q, 32, 36 + i * 38)); t.needsUpdate = true; }; go(); document.fonts?.load("34px 'Noto Sans Runic'", ch).then(go, () => 0); return t; };
  const menhir = (x, z, r, ch) => { const s = new T.Shape(); s.moveTo(-.42, 0); s.lineTo(.42, 0); s.quadraticCurveTo(.5, 1.1, .16, 1.5); s.quadraticCurveTo(-.1, 1.65, -.3, 1.35); s.quadraticCurveTo(-.5, .9, -.42, 0); const g = add(new T.ExtrudeGeometry(s, { depth: .2, bevelSize: .05, bevelThickness: .05, bevelSegments: 2 }), rock, x, -.65, z); g.rotation.set(-.1, r, 0); const p = new T.Mesh(new T.PlaneGeometry(.5, 1), new T.MeshBasicMaterial({ map: runeTex(ch), color: '#ff7a5c', transparent: true, depthWrite: false, blending: T.AdditiveBlending })); p.position.set(0, .7, .27); g.add(p); };
  [[-5.2, -3.6, .7], [-5.9, -2.6, .5], [5.3, -3.9, .8], [6, -2.9, .45], [-5.5, 2.7, .75], [-5, 3.6, .4], [5.4, 2.4, .65], [5.9, 3.3, .8], [-2.6, -5.4, .5], [1.9, -5.6, .6], [-6.8, .4, .6], [6.9, .2, .7], [-4.9, 5.4, .6], [5, 5.6, .5]].forEach(a => boulder(...a));
  [[-5, -2.9], [-5.3, -2.5], [5, -2.6], [-4.8, 2.1], [-5.2, 1.8], [5, 3.2], [4.8, 1.8], [-1.6, -5], [2.8, -5.1], [-6, 3.6], [6.1, 1.5], [3.6, -5.5]].forEach(([x, z]) => shroom(x, z, seed(.7, 1.35)));
  for (let i = 0; i < 26; i++) { const a = Math.PI * (.93 + i / 25 * 1.14), r = seed(8.2, 10.5); tree(Math.cos(a) * r * 1.05, Math.sin(a) * r * .82, seed(1, 1.7)); }
  lantern(-4.75, -1.1); lantern(4.75, -.6); lantern(-4.5, 3.05); lantern(4.55, 3.1); menhir(-3.7, -5.3, .35, 'ᛏᚱᛚ'); menhir(3.9, -5.4, -.3, 'ᚦᛁᛜ');

  // ---------- Rutorna ----------
  const prof = [[0, 0], [.47, 0], [.53, -.05], [.54, -.24]].map(p => new T.Vector2(...p)).reverse(), hexGeo = new T.LatheGeometry(prof, 6);
  { const p = hexGeo.attributes.position, uv = hexGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * .55 + .5, p.getZ(i) * .55 + .5); }
  const tiles = new T.InstancedMesh(hexGeo, std({ map: stoneTex, flatShading: true }), 56); tiles.castShadow = tiles.receiveShadow = true; tiles.frustumCulled = false; scene.add(tiles);
  const tile = Array.from({ length: 56 }, (_, i) => { const c = i % 7, r = i / 7 | 0, [x, y] = cellXY(c, r); return { c, r, x: wx(x), z: wz(y), h: 0, v: 0, col: new T.Color(), rot: seed(0, 6) | 0, tone: seed(.88, 1.08) }; });
  const seatGeo = new T.CylinderGeometry(.36, .39, .1, 20), seats = Array.from({ length: 9 }, (_, b) => add(seatGeo, std({ color: '#8a6a45' }), wx(benchXY(b)[0]), -.05, wz(BENCH_Y)));
  const push = (x, z, rad, pow) => { if (calm) return; for (const t of tile) { const d = Math.hypot(t.x - x, t.z - z); if (d < rad + .7) t.v -= pow * (1 - d / (rad + 1)); } };
  const tmp = new T.Object3D(), OWN = new T.Color('#aeb79b'), THEIRS = new T.Color('#77817f'), GOLD = new T.Color('#f0b23f');

  // ---------- Figurer: bilden blåses upp till en rund form ----------
  const models = {};
  function model(id) {
    const im = IMG[id]; if (models[id] || !im.naturalWidth) return models[id];
    const N = small ? 44 : 60, ar = im.naturalWidth / im.naturalHeight, W = Math.max(8, Math.round(ar > 1 ? N : N * ar)), H = Math.max(8, Math.round(ar > 1 ? N / ar : N));
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H); const px = g.getImageData(0, 0, W, H).data;
    const at = (a, x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : a[y * W + x], A = Float32Array.from({ length: W * H }, (_, i) => px[i * 4 + 3] / 255); let D = A.map(a => a > .4 ? 99 : 0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) D[y * W + x] = Math.min(D[y * W + x], at(D, x - 1, y) + 1, at(D, x, y - 1) + 1, at(D, x - 1, y - 1) + 1.4, at(D, x + 1, y - 1) + 1.4);
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) D[y * W + x] = Math.min(D[y * W + x], at(D, x + 1, y) + 1, at(D, x, y + 1) + 1, at(D, x + 1, y + 1) + 1.4, at(D, x - 1, y + 1) + 1.4);
    const R = N * .15; let Z = D.map((d, i) => { const q = 1 - Math.min(1, d / R), l = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 765; return Math.sqrt(1 - q * q) * (.88 + l * .24); });
    for (let k = 0; k < 2; k++) Z = Z.map((z, i) => { const x = i % W, y = i / W | 0; return (z * 4 + at(Z, x - 1, y) + at(Z, x + 1, y) + at(Z, x, y - 1) + at(Z, x, y + 1)) / 8; });
    const wide = Math.min(ar, 1.35), high = wide / ar, pos = [], uv = [], idx = [];
    for (const s of [1, -1]) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { pos.push(((x + .5) / W - .5) * wide, (1 - (y + .5) / H) * high, s * Z[y * W + x] * .15); uv.push((x + .5) / W, 1 - (y + .5) / H); }
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const a = y * W + x; if (A[a] + A[a + 1] + A[a + W] + A[a + W + 1] < .2) continue; const b = a + W * H; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1, b, b + 1, b + W, b + 1, b + W + 1, b + W); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const map = new T.Texture(im); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
    return models[id] = { geo, map, wide, high };
  }
  const baseGeo = new T.CylinderGeometry(.35, .4, .09, 28), rimGeo = new T.TorusGeometry(.375, .028, 8, 36); rimGeo.rotateX(Math.PI / 2);
  const baseMat = std({ color: '#2b2a25', roughness: .6 }), rims = {}; const rim = c => rims[c] ??= std({ color: c, emissive: c, emissiveIntensity: .45, roughness: .35, metalness: .3 });
  const LEAN = -.42, figs = new Map();
  function fig(u) {
    let f = figs.get(u); const m = model(u.id); if (!m) return null; if (f && f.id === u.id) return f;
    const root = new T.Group(), lean = new T.Group(), turn = new T.Group(); root.add(lean); lean.add(turn); scene.add(root);
    const mat = new T.MeshStandardMaterial({ map: m.map, emissiveMap: m.map, emissive: '#fff', emissiveIntensity: .5, roughness: .72, alphaTest: .4, alphaToCoverage: true }), body = new T.Mesh(m.geo, mat); body.castShadow = true; body.receiveShadow = true; turn.add(body);
    const base = new T.Mesh(baseGeo, baseMat), r = new T.Mesh(rimGeo, rim('#777777')); base.position.y = .045; r.position.y = .085; base.castShadow = base.receiveShadow = true; root.add(base, r);
    f = { id: u.id, root, lean, turn, body, mat, r, m, yaw: null, seen: 0, drop: 0, tilt: 0 }; figs.set(u, f); return f;
  }
  const drop = (u, f) => { scene.remove(f.root); f.mat.dispose(); f.aura?.material.dispose(); figs.delete(u); };
  const near = (a, b, q) => a + (b - a) * q;

  // ---------- Partiklar ----------
  const MAX = 900, P = [], pg = new T.BufferGeometry(), pa = new Float32Array(MAX * 3), pc = new Float32Array(MAX * 4), ps = new Float32Array(MAX);
  pg.setAttribute('position', new T.BufferAttribute(pa, 3)); pg.setAttribute('tint', new T.BufferAttribute(pc, 4)); pg.setAttribute('size', new T.BufferAttribute(ps, 1));
  const pm = new T.ShaderMaterial({ uniforms: { map: { value: glowTex }, k: { value: 600 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute vec4 tint;attribute float size;varying vec4 c;uniform float k;void main(){c=tint;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=size*k/-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform sampler2D map;varying vec4 c;void main(){gl_FragColor=vec4(c.rgb,c.a*texture2D(map,gl_PointCoord).a);}' });
  const cloud = new T.Points(pg, pm); cloud.frustumCulled = false; scene.add(cloud);
  const pcol = {}, colOf = c => pcol[c] ??= new T.Color(c);
  function spray(p, col, n, o = {}) { if (calm) n = Math.ceil(n / 4); const s = o.speed ?? 2, c = colOf(col); while (n-- && P.length < MAX) { const a = rnd(6.28), e = rnd(1); P.push({ x: p.x + rnd(.15, -.15), y: p.y + rnd(.15, -.15), z: p.z + rnd(.15, -.15), vx: Math.cos(a) * s * e, vy: (o.up ?? 2) * rnd(1, .2), vz: Math.sin(a) * s * e, g: o.g ?? 5, l: rnd(1, .5) * (o.life ?? .8), t: 0, c, s: (o.size ?? .22) * rnd(1, .4) }); } }
  const flies = Array.from({ length: calm ? 0 : small ? 18 : 40 }, () => ({ a: rnd(6.28), r: rnd(7, 3.5), h: rnd(1.8, .1), s: rnd(.25, .05), f: rnd(9) }));

  // ---------- Tillfälliga föremål: allt med livslängd ----------
  const live = []; const spawn = (obj, life, tick, free = true) => { scene.add(obj); live.push({ obj, life, t: 0, tick, free }); return obj; };
  const clearObj = o => o.traverse(x => { if (x.userData.keep) return; x.geometry?.dispose(); x.material?.dispose(); });
  const glowMat = (col, op = 1, o = {}) => new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, ...o });
  const glowSprite = (col, s, op = 1) => { const q = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: col, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: op })); q.scale.setScalar(s); q.userData.keep = false; return q; };
  let shake = 0; const quake = v => { if (!calm) shake = Math.min(.3, shake + v); };
  function ring(x, z, rad, col) { const m = new T.Mesh(new T.RingGeometry(.92, 1, 48), glowMat(col, .8)); m.rotation.x = -Math.PI / 2; m.position.set(x, .1, z); spawn(m, .55, q => { m.scale.setScalar(rad * (.2 + .8 * (1 - (1 - q) ** 3))); m.material.opacity = 1 - q; }); }
  function dome(x, z, rad, col) { const m = new T.Mesh(new T.SphereGeometry(1, 28, 12, 0, 7, 0, Math.PI / 2), glowMat(col, .3)); m.position.set(x, 0, z); spawn(m, .5, q => { m.scale.set(rad * (.3 + .7 * q ** .5), rad * (.3 + .5 * q ** .5), rad * (.3 + .7 * q ** .5)); m.material.opacity = .32 * (1 - q); }); }
  function pillar(x, z, r, col) { const m = new T.Mesh(new T.CylinderGeometry(r, r * 1.15, 4, 20, 1, true), glowMat(col, .5)); m.position.set(x, 2, z); spawn(m, .6, q => { m.scale.set(1 - q * .7, 1, 1 - q * .7); m.material.opacity = .5 * (1 - q); }); }
  function spikes(x, z, rad, col, n) { const g = new T.Group(); g.position.set(x, 0, z); const mat = new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .35, roughness: .15, transparent: true, opacity: .9, flatShading: true }); for (let i = 0; i < n; i++) { const a = rnd(6.28), d = Math.sqrt(rnd(1)) * rad, h = rnd(.95, .35), m = new T.Mesh(new T.ConeGeometry(h * .17, h, 5), mat); m.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d); m.rotation.set(Math.sin(a) * .4, 0, -Math.cos(a) * .4); m.castShadow = true; g.add(m); } spawn(g, 1.1, q => { g.scale.y = q < .12 ? q / .12 : 1; g.position.y = q > .7 ? -(q - .7) * 3 : 0; mat.opacity = q > .7 ? .9 * (1 - (q - .7) / .3) : .9; }); }
  function chunks(x, z, n, col) { if (calm) return; for (let i = 0; i < n; i++) { const a = rnd(6.28), s = rnd(3, 1), up = rnd(5, 2.5), m = new T.Mesh(new T.DodecahedronGeometry(rnd(.13, .05)), std({ color: col, flatShading: true })); m.castShadow = true; const spin = rnd(9); spawn(m, .9, (q, dt, t) => { m.position.set(x + Math.cos(a) * s * t, Math.max(.05, .2 + up * t - 7 * t * t), z + Math.sin(a) * s * t); m.rotation.set(t * spin, t * spin, 0); m.scale.setScalar(q > .7 ? (1 - q) / .3 : 1); }); } }
  function lightning(x, z) { const pts = [V(x + rnd(1, -1), 9, z - 2)]; for (let i = 1; i < 11; i++) { const q = i / 11; pts.push(V(near(pts[0].x, x, q) + rnd(.5, -.5) * (1 - q * .6), 9 * (1 - q), near(pts[0].z, z, q) + rnd(.5, -.5) * (1 - q * .6))); } pts.push(V(x, 0, z));
    const g = new T.Group(), m = glowMat('#dff1ff'), m2 = glowMat('#5fb2ff', .5); pts.slice(1).forEach((b, i) => { const a = pts[i], L = a.distanceTo(b); for (const [r, mt] of [[.035, m], [.12, m2]]) { const c = new T.Mesh(new T.CylinderGeometry(r, r, L, 5), mt); c.position.copy(a).lerp(b, .5); c.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); g.add(c); } });
    spawn(g, .32, q => { m.opacity = (1 - q) * (Math.random() < .25 ? .3 : 1); m2.opacity = m.opacity * .5; }); flash(V(x, 1.4, z), '#a8d6ff', 60); quake(.07); spray(V(x, .3, z), '#cfe8ff', 22, { speed: 3.5, up: 4 }); push(x, z, 1, 2.2); }
  const LOOK = { // hur varje sorts förmåga ser ut i rummet
    ice: (x, z, R) => { spikes(x, z, R, '#bfe6ff', 6 + R * 8 | 0); flash(V(x, 1, z), '#9fdcff', 24); }, quake: (x, z, R) => { chunks(x, z, 9, '#8a7558'); push(x, z, R + 1, 4); quake(.13); }, iron: (x, z) => { pillar(x, z, .4, '#e9dfc4'); },
    wave: (x, z, R) => { dome(x, z, R, '#4fb6ee'); spray(V(x, .2, z), '#8fdcff', 26, { speed: R * 2.4, up: 4.5, g: 9 }); push(x, z, R, 2); }, mist: (x, z, R) => { dome(x, z, R, '#bfeede'); spray(V(x, .5, z), '#c9f2e2', 20, { speed: R, up: .8, g: 0, size: .5, life: 1.2 }); },
    spirit: (x, z, R) => { spray(V(x, .2, z), '#7df0a6', 18 + R * 8, { speed: R, up: 2.4, g: -1, life: 1.3, size: .3 }); flash(V(x, .8, z), '#6df0a0', 18); }, dark: (x, z, R) => { pillar(x, z, .6, '#6df0a0'); dome(x, z, R, '#2fae6a'); flash(V(x, 2, z), '#6df0a0', 60); quake(.16); push(x, z, 6, 3); },
    slash: (x, z, R) => { const m = new T.Mesh(new T.TorusGeometry(R * .6, .05, 5, 30, 4.2), glowMat('#fff0c8')); m.position.set(x, .5, z); m.rotation.x = Math.PI / 2 + .3; spawn(m, .28, q => { m.rotation.z = -q * 7; m.material.opacity = 1 - q; }); }, rage: (x, z) => { pillar(x, z, .35, '#ff5038'); flash(V(x, .8, z), '#ff5038', 22); },
    rune: (x, z, R) => { pillar(x, z, .5, '#ff8a5c'); dome(x, z, R, '#ff9a6b'); } };
  GL.event = e => {
    const P3 = u => { const [x, y, h] = posOf(u); return V(wx(x), .55 + h, wz(y)); };
    if (e.t === 'melee') { const a = P3(e.u), b = P3(e.to); spray(a.lerp(b, .72), '#ffe2a0', 4, { speed: 1.8, up: 1.6, life: .35, size: .15 }); }
    else if (e.t === 'cast') { const p = P3(e.u), c = COSTS[UNITS[e.u.id].c] || '#fff'; ring(p.x, p.z, .75, c); spray(V(p.x, .1, p.z), c, 12, { speed: .6, up: 2.5, g: 0 }); flash(p, c, 10); }
    else if (e.t === 'bolt') { const a = P3(e.from), col = FX[e.kind], arrow = e.kind === 'arrow', g = new T.Group(); let prev = a.clone();
      if (arrow) { const s = new T.Mesh(new T.CylinderGeometry(.014, .014, .42, 5), new T.MeshBasicMaterial({ color: '#f5e6c0' })), h = new T.Mesh(new T.ConeGeometry(.045, .12, 5), s.material); h.position.y = .25; g.add(s, h, glowSprite(col, .3, .5)); } else { const k = new T.Mesh(new T.IcosahedronGeometry(.1, 1), new T.MeshBasicMaterial({ color: '#fff' })); g.add(k, glowSprite(col, .95), glowSprite(col, .5)); }
      spawn(g, e.d / (GL.speed || 1), (q, dt) => { const b = P3(e.to), p = a.clone().lerp(b, q); p.y += Math.sin(q * Math.PI) * (arrow ? .35 : .7); g.position.copy(p); const d = p.clone().sub(prev); if (d.lengthSq() > 1e-6) g.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); prev = p; if (!arrow) spray(p, col, 2, { speed: .4, up: .3, g: 1, life: .5, size: .28 }); }); if (!arrow) flash(a, col, 8); }
    else if (e.t === 'fx') { const [x, y] = posOf(e.u), X = wx(x), Z = wz(y); if (e.kind === 'bolt') return lightning(X, Z); const R = .35 + e.rad * .85; if (e.kind !== 'slash') ring(X, Z, R, FX[e.kind]); LOOK[e.kind]?.(X, Z, R); }
    else if (e.t === 'line') { const a = P3(e.u), dir = V(e.dx, 0, e.dy), col = FX[e.kind], g = new T.Group(); const core = new T.Mesh(new T.CylinderGeometry(.07, .07, 8, 8), glowMat('#fff')), halo = new T.Mesh(new T.CylinderGeometry(.24, .3, 8, 14, 1, true), glowMat(col, .55)); g.add(core, halo); g.quaternion.setFromUnitVectors(V(0, 1, 0), dir); spawn(g, .5, q => { const L = Math.min(1, q * 5); g.scale.set(1 - q, L, 1 - q); g.position.copy(a).addScaledVector(dir, 4 * L); core.material.opacity = 1 - q; halo.material.opacity = .55 * (1 - q); });
      for (let i = 1; i < 8; i++) { const p = a.clone().addScaledVector(dir, i); if (Math.abs(p.x) > 4.3 || Math.abs(p.z) > 4.1) break; spray(p, col, 7, { speed: .9, up: 2.2 }); push(p.x, p.z, .4, 1.4); } flash(a.clone().addScaledVector(dir, 2), col, 40); quake(.08); }
    else if (e.t === 'death') { const f = figs.get(e.u), p = P3(e.u); spray(p, '#dfe6d2', 20, { speed: 1.2, up: 2.2, g: 0, life: 1.1, size: .3 }); if (f) { figs.delete(e.u); const side = e.u.side ? 1 : -1; live.push({ obj: f.root, life: .75, t: 0, free: false, tick: q => { f.lean.rotation.z = side * -1.5 * Math.min(1, q * 1.8) ** 2; f.root.position.y = q > .55 ? -(q - .55) * 1.6 : 0; f.mat.emissiveIntensity = .5 * (1 - q); }, end: () => { f.mat.dispose(); f.aura?.material.dispose(); } }); push(p.x, p.z, .5, 1.2); } }
    else if (e.t === 'shield') { const p = P3(e.u), m = new T.Mesh(new T.IcosahedronGeometry(.62, 1), glowMat('#e9e0c0', .5, { wireframe: true })); m.position.copy(p); spawn(m, .8, (q, dt) => { const b = P3(e.u); m.position.copy(b); m.rotation.y += dt * 2; m.scale.setScalar(.8 + Math.sin(Math.min(1, q * 3) * 1.57) * .3); m.material.opacity = .45 * (1 - q); }); }
    else if (e.t === 'jump') { const p = P3(e.u); spray(V(p.x, .05, p.z), '#b8b09a', 10, { speed: 1.5, up: .7 }); }
  };

  // ---------- Kamera ----------
  const p3 = V(), ray = new T.Raycaster(), plane = new T.Plane(V(0, 1, 0), 0), ndc = new T.Vector2(); let aimed = 0, zoom = 0, lx = 0, lz = 0;
  const px = v => { p3.copy(v).project(cam); return [(p3.x + 1) / 2 * View.w, (1 - p3.y) / 2 * View.h]; };
  GL.proj = (x, y, h = 0) => { const X = wx(x), Z = wz(y), a = px(V(X, h, Z)), d = V(X, h, Z).applyMatrix4(cam.matrixWorldInverse).z; return [a[0], a[1], View.h / (2 * Math.tan(cam.fov * Math.PI / 360) * -d) / View.s]; };
  GL.unproj = (x, y) => { ndc.set(x / View.w * 2 - 1, 1 - y / View.h * 2); ray.setFromCamera(ndc, cam); const hit = ray.ray.intersectPlane(plane, p3); return hit ? [hit.x + 3.25, hit.z + 3.5] : [-9, -9]; };
  GL.resize = () => { // gå så nära det går med plats för planen, bänken och panelerna
    const { w, h } = View; if (!w) return; gl.setPixelRatio(quality); gl.setSize(w, h, false); cam.aspect = w / h; cam.clearViewOffset();
    const big = innerWidth >= 900, L = big ? 200 : 4, top = big ? 34 : h < 420 ? 66 : 122, bot = big ? 8 : 58, tall = (h - top - bot) / (w - 2 * L), pitch = Math.min(1.13, Math.max(.84, .62 + tall * .36)); aimed = pitch;
    const pts = [[-3.9, 0, -4], [3.9, 0, -4], [-3.4, 1.15, -3.5], [3.4, 1.15, -3.5], [-4.05, 0, 4.4], [4.05, 0, 4.4]].map(a => V(...a)), dir = V(0, Math.sin(pitch), Math.cos(pitch)); let lo = 6, hi = 60, box;
    for (let i = 0; i < 22; i++) { const d = (lo + hi) / 2; cam.position.copy(dir).multiplyScalar(d); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const q = pts.map(px), xs = q.map(a => a[0]), ys = q.map(a => a[1]); box = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; if (box[1] - box[0] > w - 2 * L || box[3] - box[2] > h - top - bot) lo = d; else hi = d; }
    home.copy(dir).multiplyScalar(hi); cam.setViewOffset(w, h, 0, (box[2] + box[3]) / 2 - (top + h - bot) / 2, w, h); cam.updateProjectionMatrix();
    scene.fog.near = hi + 3; scene.fog.far = hi + 15; View.s = h / (2 * Math.tan(cam.fov * Math.PI / 360) * hi); View.sq = Math.sin(pitch); pm.uniforms.k.value = h * quality / (2 * Math.tan(cam.fov * Math.PI / 360));
  };

  // ---------- En bildruta ----------
  let clock = 0, slow = 0, frames = 0;
  GL.draw = (dt, list, st) => {
    clock += dt; GL.speed = UI.speed; const ease = 1 - Math.exp(-dt * 10);
    // långsam enhet: sänk upplösningen, sedan skuggorna
    if (dt > 0 && !document.hidden) { slow = near(slow, dt, .03); if (++frames > 120 && slow > .042) { frames = 0; if (quality > 1) { quality = Math.max(1, quality * .7); GL.resize(); } else if (sun.castShadow) sun.castShadow = false; } }
    zoom = near(zoom, GL.zoom || 0, 1 - Math.exp(-dt * 2)); const look = calm ? [0, 0] : GL.look || [0, 0]; lx = near(lx, look[0], ease * .3); lz = near(lz, look[1], ease * .3); shake *= Math.exp(-dt * 7);
    cam.position.copy(home).multiplyScalar(1 - zoom * .025); cam.position.x += lx * (small ? .2 : .7) + rnd(1, -1) * shake; cam.position.y += -lz * .4 + rnd(1, -1) * shake; focus.set(lx * .3, 0, 0); cam.lookAt(focus); cam.updateMatrixWorld();
    for (const t of tile) { t.v += (-t.h * 130 - t.v * 11) * Math.min(dt, .033); t.h += t.v * Math.min(dt, .033); const own = t.r > 3, over = st.over && st.over.gr === t.r && st.over.c === t.c && own && !st.fight;
      tmp.position.set(t.x, t.h + (over ? .08 : 0), t.z); tmp.rotation.set(0, t.rot * Math.PI / 3, 0); tmp.updateMatrix(); tiles.setMatrixAt(t.r * 7 + t.c, tmp.matrix); const c = t.col.copy(own ? OWN : THEIRS).multiplyScalar(t.tone); if (own && st.drag && !st.fight) c.lerp(GOLD, .22 + Math.sin(clock * 4) * .05); if (over) c.copy(GOLD).multiplyScalar(1.5); tiles.setColorAt(t.r * 7 + t.c, c); }
    tiles.instanceMatrix.needsUpdate = tiles.instanceColor.needsUpdate = true; seats.forEach((s, b) => s.material.color.set(st.over?.b === b ? '#f0b23f' : '#8a6a45'));
    const boxes = [], now = new Set();
    for (const e of list) {
      const { u, x, y, o } = e, f = fig(u), [sx, sy, k] = GL.proj(x, y), S = View.s * k; if (!f) { boxes.push([e, { x: sx, y: sy, w: S * .6, h: S, S, hop: 0 }]); continue; } now.add(u);
      const v = o.v || {}, size = 1.17 * (SCALE[u.id] || 1) * [1, 1.1, 1.25][u.star - 1], X = wx(x), Z = wz(y), cell = y < 6.6 && !o.lift ? tile.find(t => Math.abs(t.x - X) < .3 && Math.abs(t.z - Z) < .3) : null;
      let dx = o.flip ? -1 : 1, dz = o.flip ? .9 : -.9; if (o.aim) { const ax = o.aim[0] - x; dz = o.aim[1] - y; dx = Math.abs(ax) > .2 ? ax : dx * .3; }
      const phi = Math.max(-.6, Math.min(.6, Math.atan2(-dz, Math.abs(dx)) * .42)), yaw = dx >= 0 ? phi : Math.PI - phi; f.yaw = f.yaw == null ? yaw : near(f.yaw, yaw, ease);
      const id = (u.uid || X * 3 + Z) * 1.7, br = calm ? 0 : Math.sin(clock * 2.3 + id), L = v.lunge || 0, lift = o.lift ? .55 : 0; f.drop = near(f.drop, lift, ease); f.tilt = near(f.tilt, o.stun ? .16 : 0, ease); const cast = Math.sin((v.cast || 0) * Math.PI);
      f.root.position.set(X + L * (v.dx || 0) * .3, f.drop + (o.hop || 0) + cast * .28 + (cell ? cell.h : 0), Z + L * (v.dy || 0) * .3);
      f.lean.position.y = .09; f.lean.rotation.set(LEAN + L * .18 * Math.sign(v.dy || 1), 0, (calm ? 0 : Math.sin(clock * 9 + id) * ((o.hop || 0) > 0 ? .07 : 0)) + f.tilt - L * (v.dx || 0) * .28 + (o.lift && !calm ? Math.sin(clock * 5) * .08 : 0));
      f.turn.rotation.y = f.yaw + (calm ? 0 : Math.sin(clock * 1.1 + id) * .05); f.turn.scale.set(size * (1 - br * .008), size * (1 + br * .014 + cast * .06), size * 1.1);
      f.mat.emissive.set(v.hit > 0 ? '#ffffff' : o.stun ? '#a9d8ff' : '#ffffff'); f.mat.emissiveIntensity = v.hit > 0 ? 1.5 : o.stun ? .7 : .5 + cast * .7; f.mat.color.set(o.stun ? '#8fb4d4' : '#ffffff');
      f.r.material = rim(o.foe ? '#d5434c' : o.sel ? '#ffffff' : COSTS[UNITS[u.id].c] || '#777777');
      if (u.star > 1 && !f.aura) { f.aura = glowSprite(u.star > 2 ? '#ffc24a' : '#cfe0ea', u.star > 2 ? 2 : 1.3, u.star > 2 ? .5 : .22); f.aura.position.set(0, .45, -.25); f.root.add(f.aura); f.star = u.star; } else if (f.aura && f.star !== u.star) { f.root.remove(f.aura); f.aura.material.dispose(); f.aura = null; }
      if (u.star > 2 && !calm && Math.random() < dt * 5) spray(f.root.position, '#ffd873', 1, { speed: .5, up: 1.3, g: 0, life: 1.2, size: .16 });
      const hpx = -(px(V(X, size * f.m.high * Math.cos(LEAN) + .09, Z + size * f.m.high * Math.sin(LEAN)))[1] - sy), w = size * f.m.wide * S; boxes.push([e, { x: px(f.root.position)[0], y: sy, w, h: hpx, S, hop: (f.root.position.y) * S * Math.cos(aimed) }]);
    }
    for (const [u, f] of figs) if (!now.has(u)) drop(u, f);
    for (let i = live.length - 1; i >= 0; i--) { const l = live[i]; l.t += dt; const q = Math.min(1, l.t / l.life); l.tick?.(q, dt, l.t); if (q >= 1) { scene.remove(l.obj); if (l.free) clearObj(l.obj); l.end?.(); live.splice(i, 1); } }
    flashes.forEach(l => { l.intensity *= Math.exp(-dt * 7); }); lamps.forEach(([l, s], i) => { const q = calm ? 1 : .88 + Math.sin(clock * 9 + i * 4) * .06 + Math.sin(clock * 23 + i) * .05; l.intensity = 9 * q; s.scale.setScalar(2 * q); });
    let n = 0; const put = (x, y, z, c, a, s) => { pa.set([x, y, z], n * 3); pc.set([c.r, c.g, c.b, a], n * 4); ps[n++] = s; };
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; if ((p.t += dt) >= p.l) { P.splice(i, 1); continue; } p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .03 && p.g > 0) { p.y = .03; p.vy *= -.4; } if (n < MAX - 50) put(p.x, p.y, p.z, p.c, 1 - p.t / p.l, p.s); }
    for (const f of flies) put(Math.cos(f.a + clock * f.s) * f.r, f.h + Math.sin(clock * .8 + f.f) * .25, Math.sin(f.a + clock * f.s) * f.r * .9, colOf('#e6e27a'), .35 + .35 * Math.sin(clock * 2.2 + f.f), .13);
    pg.setDrawRange(0, n); pg.attributes.position.needsUpdate = pg.attributes.tint.needsUpdate = pg.attributes.size.needsUpdate = true;
    gl.render(scene, cam); return boxes;
  };
  $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); GL.on = false; $('gl').hidden = true; layout(); });
  GL.info = gl.info; GL.on = true; layout(); GL.resize();
} catch (e) { console.warn('3D är inte tillgängligt, använder 2D', e); GL.on = false; $('gl').hidden = true; } else $('gl').hidden = true;
