/* Jawbreak. The surfer stays at x = 0 and the water streams past.
   x: down the line (forward), y: up, z: toward the beach. The wave wall is on -z.
   u: position on the wave face, 0 = trough, 1 = lip, below 0 = flat water in front. */
{
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('lead').textContent = 'This game needs WebGL, which this browser has turned off. Try another browser or device.'; $('go').hidden = true; throw e; }
let ratio = Math.min(devicePixelRatio || 1, 2);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
const SUN = V(0.86, 0.2, 0.42).normalize();

/* ---------- state ---------- */
const S = {
  mode: 'menu', t: 0, dist: 0, L: 16, u: 0.45, vu: 0, h: 0, vh: 0, air: false, spin: 0, spun: 0,
  lead: 22, speed: 24, lives: 3, score: 0, combo: 0, comboT: 0, set: 1, setT: 0, safe: 0, spawnT: 3,
  stomps: 0, barrel: 0, shake: 0, hurt: 0, slow: 1, deadT: 0, lean: 0, best: 0, meg: false, cause: ''
};
try { S.best = +localStorage.getItem('jawbreak-best') || 0; } catch (e) {}

/* ---------- wave shape ---------- */
const curlAt = x => 1 - smooth(6, 36, x + S.lead);
const sizeAt = x => mix(1, 0.3, smooth(45, 230, x));
const bendAt = x => x > 0 ? 0.0011 * x * x : 0;
const angleAt = c => mix(1.22, 1.72, c);
function surf(x, u, out) {
  const L = S.L * sizeAt(x), A = angleAt(curlAt(x));
  if (u <= 0) { out.p.set(x, 0, -u * S.L + bendAt(x)); out.n.set(0, 1, 0); out.t.set(0, 0, -1); return out; }
  const R = L / A, a = A * u, s = Math.sin(a), c = Math.cos(a);
  out.p.set(x, R * (1 - c), -R * s + bendAt(x)); out.n.set(0, c, s); out.t.set(0, s, -c);
  return out;
}
const spot = () => ({ p: V(), n: V(), t: V() });

const NX = 120, FLAT = 20, FACE = 24, LIP = 24, FALL = 7, NU = FLAT + FACE + LIP + FALL;
const xs = [...Array(NX)].map((_, i) => -18 + 300 * Math.pow(i / (NX - 1), 1.9));
const verts = NX * NU, pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), dat = new Float32Array(verts * 3);
const tips = [...Array(NX)].map(() => ({ p: V(), c: 0, land: 0 }));
const waveGeo = new THREE.BufferGeometry();
{
  const idx = [];
  for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NU - 1; j++) {
    const a = i * NU + j, b = a + NU; idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  waveGeo.setIndex(idx);
  for (const [n, a] of [['position', pos], ['normal', nor], ['data', dat]])
    waveGeo.setAttribute(n, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
}
function shapeWave() {
  for (let i = 0; i < NX; i++) {
    const x = xs[i], c = curlAt(x), k = sizeAt(x), L = S.L * k, A = angleAt(c), z0 = bendAt(x), R = L / A;
    let o = i * NU * 3, y = 0, z = 0;
    const put = (py, pz, u, foam) => { pos[o] = x; pos[o + 1] = py; pos[o + 2] = pz + z0; dat[o] = u; dat[o + 1] = foam; dat[o + 2] = c; o += 3; };
    const fo = o; o += FLAT * 3;
    for (let j = 0; j < FACE; j++) { const u = j / (FACE - 1), a = A * u; y = R * (1 - Math.cos(a)); z = -R * Math.sin(a); put(y, z, u, 0); }
    const len = L * mix(0.62, 1.15, c * c) / LIP;
    for (let j = 1; j <= LIP; j++) {
      const w = j / LIP, a = mix(mix(A, -0.35, smooth(0, 0.6, w)), mix(A, 4.45, w), smooth(0, 1, c));
      y += Math.sin(a) * len; z -= Math.cos(a) * len;
      put(y, z, 1 + w * 0.7, smooth(0.72, 1, w) * smooth(0.12, 0.5, c));
    }
    tips[i].p.set(x, y, z + z0); tips[i].c = c;
    const drop = Math.max(0, y) * smooth(0.72, 0.97, c);
    for (let j = 1; j <= FALL; j++) { const w = j / FALL; put(y - drop * w, z + w * w * 1.2 * c, 1.7 + w * 0.3, smooth(0.1, 0.5, c)); }
    const land = tips[i].land = smooth(0.8, 0.97, c), zl = z + 1.2;
    o = fo;
    for (let j = 0; j < FLAT; j++) {
      const f = 1 - j / FLAT, pz = 2.2 * S.L * f + 500 * Math.pow(f, 5);
      const d = pz - zl, foam = land * (d > 0 ? Math.exp(-d * 0.05) : Math.exp(-d * d * 0.12));
      put(-0.0 + Math.sin(pz * 0.13 + (x + S.dist) * 0.07 + S.t) * 0.25 * smooth(8, 30, pz) + foam * 0.7, pz, -pz / S.L, foam);
    }
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NU; j++) {
    const o = (i * NU + j) * 3, a = (Math.max(i - 1, 0) * NU + j) * 3, b = (Math.min(i + 1, NX - 1) * NU + j) * 3;
    const c = (i * NU + Math.max(j - 1, 0)) * 3, d = (i * NU + Math.min(j + 1, NU - 1)) * 3;
    const ax = pos[b] - pos[a], ay = pos[b + 1] - pos[a + 1], az = pos[b + 2] - pos[a + 2];
    const bx = pos[d] - pos[c], by = pos[d + 1] - pos[c + 1], bz = pos[d + 2] - pos[c + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1;
    nor[o] = nx / l; nor[o + 1] = ny / l; nor[o + 2] = nz / l;
  }
  for (const n of ['position', 'normal', 'data']) waveGeo.attributes[n].needsUpdate = true;
}

/* ---------- water and sky ---------- */
const SKY = `
vec3 sky(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(vec3(1.,.70,.42),vec3(.96,.45,.36),smoothstep(0.,.16,h));
  c=mix(c,vec3(.36,.36,.55),smoothstep(.12,.5,h)); c=mix(c,vec3(.10,.20,.38),smoothstep(.4,1.,h));
  float s=max(dot(d,uSun),0.);
  return c+vec3(1.,.72,.35)*(pow(s,9.)*.38+pow(s,90.)*.5);
}`;
const NOISE = `
float hash(vec2 p){p=mod(p,512.);p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.3)*.28+noise(p*4.3+3.1)*.17;}`;
const MAXSH = 8;
const U = { uSun: { value: SUN }, uT: { value: 0 }, uDist: { value: 0 }, uL: { value: 16 }, uSh: { value: [...Array(MAXSH)].map(() => new THREE.Vector4(0, -999, 0, 1)) } };
const water = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: `attribute vec3 data;varying vec3 vP,vN,vD;
  void main(){vP=position;vN=normal;vD=data;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader: `precision highp float;
  uniform vec3 uSun;uniform float uT,uDist,uL;uniform vec4 uSh[${MAXSH}];varying vec3 vP,vN,vD;${NOISE}${SKY}
  void main(){
    float u=vD.x,s=u*uL,far=length(vP-cameraPosition),wall=smoothstep(.02,.35,u);
    vec2 q=vec2(vP.x+uDist, mix(vP.z,-s,step(0.,u)));
    // flow must move at one rate everywhere, or the texture shears apart over time
    float flow=uT*5.,ss=max(s,0.),run=u<0.?vP.z*.5:-(.14*ss+1.08*(1.-exp(-ss/3.)));
    vec2 a=vec2(q.x*.55-ss*.12,run+uT*.9);
    float e=.12,n0=fbm(a),nx=fbm(a+vec2(e,0.)),ny=fbm(a+vec2(0.,e));
    float det=1./(1.+far*.045);
    vec3 N=normalize(vN);vec3 T=normalize(cross(N,vec3(1.,0.,0.)));
    vec3 E=normalize(cameraPosition-vP);
    if(dot(N,E)<0.){N=-N;}
    N=normalize(N+(vec3(1.,0.,0.)*(n0-nx)*mix(2.6,4.,wall)+T*(n0-ny)*mix(1.8,3.,wall))*det);
    float up=clamp(u,0.,1.7);
    vec3 col=mix(vec3(.008,.13,.17),vec3(.01,.33,.37),smoothstep(-.1,.7,up));
    col=mix(col,vec3(.10,.72,.62),smoothstep(.55,1.45,up)*(.55+.45*n0));
    // sunlight glowing through the thin top of the wave
    float through=pow(max(dot(-E,uSun),0.),3.);
    col+=vec3(.55,.62,.25)*through*smoothstep(.5,1.4,up)*.75;
    col*=.72+.5*n0;
    float fr=pow(1.-max(dot(N,E),0.),4.);
    vec3 R=reflect(-E,N);R.y=abs(R.y);
    col=mix(col,sky(R),clamp(.05+fr*.62,0.,.75)*(1.-.45*smoothstep(.9,1.3,up)));
    col+=vec3(1.,.8,.5)*pow(max(dot(R,uSun),0.),60.)*.6*det;
    // foam lace dragged up the face
    float w=fbm(vec2(q.x*.33+n0*.9,(q.y+flow)*.21));
    float lace=smoothstep(.045,.0,abs(w-.5))*smoothstep(.35,.7,fbm(q*.12+vec2(4.,flow*.1)))*mix(.35,.75,wall)*det;
    float f=vD.y*1.5+n0*.8-.62;
    float foam=clamp(max(lace,smoothstep(.1,.55,f)*step(.01,vD.y)),0.,1.);
    // sharks under the surface
    for(int i=0;i<${MAXSH};i++){
      vec3 d=vP-uSh[i].xyz;float r=abs(uSh[i].w);d.x*=.62;
      float l=length(d)/r+(n0-.5)*.35;
      col=mix(col,vec3(.0,.025,.035),(1.-smoothstep(.55,1.05,l))*.88);
      if(uSh[i].w<0.)foam=max(foam*smoothstep(.6,1.1,l),smoothstep(.2,0.,abs(l-1.15))*(.45+.55*sin(uT*14.)*sin(uT*14.)));
    }
    float st=fbm(vec2(q.x*4.,s*.28+uT*2.4)),cl=fbm(vec2(q.x*.5+3.,s*.4+uT*2.2));
    float torn=smoothstep(.36,.60,st*.7+cl*.3);
    vec3 fc=mix(vec3(.40,.66,.68),vec3(1.,.97,.90),step(1.,u)>.5?torn:.35+.65*n0);
    if(u>1.68&&cl*.5+st*.5<(u-1.68)*1.15+.12)discard;
    col=mix(col,fc*(.78+.3*max(dot(N,uSun),0.)),foam);
    vec3 dir=-E;dir.y=.015;
    col=mix(col,sky(normalize(dir)),1.-exp(-pow(far/190.,1.8)));
    gl_FragColor=vec4(col,1.);
  }`
});
const waveMesh = new THREE.Mesh(waveGeo, water); waveMesh.frustumCulled = false; scene.add(waveMesh);
{
  const g = new THREE.BufferGeometry(), r = 2600;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-r, -1.5, r, r, -1.5, r, r, -1.5, -r, -r, -1.5, -r], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('data', new THREE.Float32BufferAttribute([-9, 0, 0, -9, 0, 0, -9, 0, 0, -9, 0, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const m = new THREE.Mesh(g, water); m.frustumCulled = false; scene.add(m);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 20), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `precision highp float;uniform vec3 uSun;uniform float uT;varying vec3 d;${NOISE}${SKY}
    void main(){vec3 n=normalize(d);vec3 c=sky(n);
      vec2 p=n.xz/(n.y+.12);float k=fbm(p*vec2(.7,2.2)+uT*.01);
      float m=smoothstep(.5,.78,k)*smoothstep(.02,.14,n.y)*(1.-smoothstep(.4,.8,n.y));
      c=mix(c,mix(vec3(.55,.30,.42),vec3(1.,.82,.62),smoothstep(.5,.95,k+.35*max(dot(n,uSun),0.))),m*.8);
      c=mix(c,vec3(1.,.95,.78),smoothstep(.99885,.9991,dot(n,uSun)));
      gl_FragColor=vec4(c,1.);}`
  }));
  dome.renderOrder = -1; scene.add(dome);
  // volcanic island on the horizon
  const isle = new THREE.Group();
  for (const [x, z, h, w, c] of [[1500, 330, 210, 430, 0xc46f68], [1450, 600, 120, 330, 0xb7646a], [1420, 90, 80, 260, 0xd07f6c]]) {
    const pts = [[1, 0], [.72, .12], [.45, .38], [.24, .74], [.12, 1], [0, .93]].map(([a, b]) => new THREE.Vector2(a * w, b * h));
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 22), new THREE.MeshBasicMaterial({ color: c, side: 2 })); m.position.set(x, -3, z); isle.add(m);
  }
  scene.add(isle);
}
scene.add(new THREE.HemisphereLight(0xffe2c4, 0x1b7f86, 0.85));
{ const a = new THREE.DirectionalLight(0xffc98a, 0.9); a.position.copy(SUN); scene.add(a);
  const b = new THREE.DirectionalLight(0xcdeeff, 0.5); b.position.set(-1, 0.8, 0.5); scene.add(b); }

/* ---------- shark ---------- */
const lathe = (pts, a, b) => new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r, x)), 18, a, b).rotateZ(-Math.PI / 2);
function hide(g, dx = 0) { // slate back, pale belly
  const p = g.attributes.position, c = [], top = new THREE.Color(0x3d5360), low = new THREE.Color(0xeef1ea), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { k.copy(low).lerp(top, smooth(-0.22, 0.05, p.getY(i) + Math.sin((p.getX(i) + dx) * 5) * 0.05)); c.push(k.r, k.g, k.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
const skin = new THREE.MeshPhongMaterial({ vertexColors: true, side: 2, shininess: 40, specular: 0x1c2628 });
const finM = new THREE.MeshPhongMaterial({ color: 0x334853, side: 2, shininess: 40, specular: 0x445555 });
const gumM = new THREE.MeshPhongMaterial({ color: 0xc4283a, side: 2, emissive: 0x3a0508 });
const toothM = new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0x666659 });
const inkM = new THREE.MeshPhongMaterial({ color: 0x080b0d, shininess: 120, specular: 0xffffff });
const snout = [[0, .84], [.5, .74], [1, .54], [1.4, .28], [1.62, .02]], chin = [[0, .82], [.45, .68], [.85, .42], [1.12, .03]];
const fin = pts => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 2) s.quadraticCurveTo(...pts[i], ...pts[i + 1]); return new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 }).translate(0, 0, -.035); };
const G = {
  body: hide(lathe([[-2.7, .13], [-2, .32], [-1.1, .66], [-.2, .92], [.6, .95], [1.4, .84]])),
  top: hide(lathe(snout, Math.PI, Math.PI)), low: hide(lathe(chin, 0, Math.PI).translate(0, -.03, 0)),
  dorsal: fin([[.7, 0], [.15, .95], [-.55, 1.35], [-.35, .6], [-.5, 0], [0, -.1], [.7, 0]]),
  pec: fin([[.45, 0], [.1, 1.1], [-.9, 1.7], [-.5, .7], [-.4, 0], [0, -.1], [.45, 0]]),
  tail: fin([[.25, 0], [-.3, .8], [-1.05, 1.5], [-.75, .5], [-.55, .05], [-.6, -.3], [-.85, -.95], [-.2, -.6], [.25, 0]]),
  tooth: new THREE.ConeGeometry(.075, .26, 5), eye: new THREE.SphereGeometry(.1, 10, 8), gill: new THREE.BoxGeometry(.045, .5, .03)
};
const palate = pts => { const s = new THREE.Shape(); s.moveTo(0, 0); pts.forEach(([x, r]) => s.lineTo(x, r * .97)); [...pts].reverse().forEach(([x, r]) => s.lineTo(x, -r * .97)); return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2); };
G.palTop = palate(snout); G.palLow = palate(chin);
const radius = (pts, x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return mix(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return 0; };
function makeShark() {
  const g = new THREE.Group(), add = (geo, m, p = g) => { const o = new THREE.Mesh(geo, m); p.add(o); return o; };
  add(G.body, skin);
  const jaw = (geo, pal, pts, sgn) => {
    const j = new THREE.Group(); j.position.x = 1.38; g.add(j); add(geo, skin, j); add(pal, gumM, j);
    for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {
      const x = pts[pts.length - 1][0] * (.12 + i * .1), t = add(G.tooth, toothM, j);
      t.position.set(x, sgn * -.1, side * radius(pts, x) * .88); if (sgn > 0) t.rotation.x = Math.PI; t.scale.setScalar(1.25 - i * .05);
    }
    return j;
  };
  g.top = jaw(G.top, G.palTop, snout, 1); g.low = jaw(G.low, G.palLow, chin, -1);
  const throat = add(new THREE.CircleGeometry(.8, 18), gumM); throat.rotation.y = Math.PI / 2; throat.position.x = 1.36;
  for (const s of [-1, 1]) {
    add(G.eye, inkM, g.top).position.set(.62, .34, s * .6);
    for (let i = 0; i < 4; i++) { const k = add(G.gill, inkM); k.position.set(1.12 - i * .16, .02, s * (.885 + i * .015)); k.rotation.z = .2; }
    const p = add(G.pec, finM); p.position.set(.5, -.35, s * .7); p.rotation.x = s * 1.95;
  }
  add(G.dorsal, finM).position.set(0, .85, 0);
  g.tail = new THREE.Group(); g.tail.position.x = -2.6; add(G.tail, finM, g.tail); g.add(g.tail);
  g.visible = false; scene.add(g); return g;
}
const sharkPool = [...Array(MAXSH)].map(makeShark);

/* ---------- surfer ---------- */
const surfer = new THREE.Group(); scene.add(surfer);
const boardM = new THREE.MeshPhongMaterial({ color: 0xffd166, shininess: 90, specular: 0x887755 }), stripeM = new THREE.MeshPhongMaterial({ color: 0xe02f24 });
function outline(lives) { // half-width each side, with shark bites taken out
  const a = [], b = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, w = .3 * Math.pow(Math.sin(Math.PI * Math.pow(mix(.05, 1, t), .85)), .62);
    const bite = (c, r) => { const d = (t - c) / r; return d * d < 1 ? .34 * Math.sqrt(1 - d * d) + .02 * Math.sin(i * 2.4) : 0; };
    a.push([t * 2.5 - 1.25, w - (lives < 3 ? bite(.2, .12) : 0)]); b.push([t * 2.5 - 1.25, -w + (lives < 2 ? bite(.72, .13) : 0)]);
  }
  return [...a, ...b.reverse()];
}
const boardGeos = [1, 1, 2, 3].map(l => {
  const s = new THREE.Shape(outline(l).map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + (x > .3 ? (x - .3) ** 2 * .22 : 0)); }
  g.computeVertexNormals(); return g;
});
const plank = new THREE.Mesh(boardGeos[3], boardM); surfer.add(plank);
const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.5, .012, .05), stripeM); stripe.position.set(-.3, .078, 0); surfer.add(stripe);
const M = c => new THREE.MeshPhongMaterial({ color: c, shininess: 25 });
const suit = M(0x14282f), flesh = M(0xc98a5e), shorts = M(0xe02f24), hairM = M(0xf0d9a0);
const limbs = {};
const cyl = new THREE.CylinderGeometry(1, .82, 1, 10).rotateX(Math.PI / 2), ball = new THREE.SphereGeometry(1, 12, 10);
for (const [n, r, m] of [['shinB', .075, flesh], ['shinF', .075, flesh], ['thighB', .11, shorts], ['thighF', .11, shorts], ['torso', .17, suit], ['armB', .06, suit], ['armF', .06, suit], ['foreB', .05, flesh], ['foreF', .05, flesh]]) {
  const o = new THREE.Mesh(cyl, m), k = new THREE.Mesh(ball, m); o.r = k.r = r; o.cap = k; surfer.add(o, k); limbs[n] = o;
}
const head = new THREE.Mesh(ball, flesh); head.scale.set(.125, .15, .125); surfer.add(head);
const hair = new THREE.Mesh(ball, hairM); hair.scale.set(.15, .135, .145); surfer.add(hair);
const pony = new THREE.Mesh(new THREE.ConeGeometry(.07, .34, 7), hairM); surfer.add(pony);
function limb(n, a, b) { const o = limbs[n]; o.position.copy(a).add(b).multiplyScalar(.5); o.lookAt2 = b; o.quaternion.setFromUnitVectors(Zp, tmpA.copy(a).sub(b).normalize()); o.scale.set(o.r, o.r, a.distanceTo(b)); o.cap.position.copy(b); o.cap.scale.setScalar(o.r); }
const Zp = V(0, 0, 1), tmpA = V(), tmpB = V(), tmpC = V(), mat = new THREE.Matrix4();
function pose(crouch, lean, arms, t) {
  const hip = V(-.1, .88 - crouch * .36, -lean * .12 + .1), neck = V(.16 + crouch * .12, hip.y + .52 - crouch * .1, hip.z - .1 - lean * .22);
  const fb = V(-.5, .1, .02), ff = V(.42, .1, -.02), sway = Math.sin(t * 5) * .04;
  const knee = (f, dz) => tmpC.copy(f).lerp(hip, .5).add(tmpB.set(f.x * .35, .06 + crouch * .06, dz)).clone();
  const kb = knee(fb, -.16), kf = knee(ff, -.2);
  limb('shinB', fb, kb); limb('shinF', ff, kf); limb('thighB', kb, hip); limb('thighF', kf, hip); limb('torso', hip, neck);
  const eb = V(neck.x - .32, neck.y - .06 + arms * .22 + sway, neck.z + .2 + lean * .1), ef = V(neck.x + .3, neck.y - .1 + arms * .24 - sway, neck.z - .24 + lean * .1);
  limb('armB', neck, eb); limb('armF', neck, ef);
  limb('foreB', eb, V(eb.x - .24, eb.y + .1 + arms * .15, eb.z + .2)); limb('foreF', ef, V(ef.x + .25, ef.y + .04 + arms * .2, ef.z - .2));
  head.position.set(neck.x + .07, neck.y + .24, neck.z - .02); hair.position.set(neck.x + .035, neck.y + .285, neck.z);
  pony.position.set(neck.x - .16, neck.y + .25, neck.z + .02); pony.rotation.z = 1.75 + sway * 3;
}
// spare board pickup
const spare = new THREE.Group(); { const m = new THREE.Mesh(boardGeos[3], M(0xff3b2f)); m.scale.setScalar(1.15); const r = new THREE.Mesh(new THREE.TorusGeometry(1.5, .07, 8, 40), new THREE.MeshBasicMaterial({ color: 0xfff2c4 })); spare.add(m, r); spare.visible = false; scene.add(spare); }

function orient(o, p, fwd, up) {
  const X = tmpA.copy(fwd).normalize(), Z = tmpB.crossVectors(X, up).normalize(), Y = tmpC.crossVectors(Z, X);
  mat.makeBasis(X, Y, Z); o.quaternion.setFromRotationMatrix(mat); o.position.copy(p);
}

/* ---------- spray particles ---------- */
const NP = 1800, pp = new Float32Array(NP * 3), pc = new Float32Array(NP * 4), ps = new Float32Array(NP), pv = new Float32Array(NP * 3), pl = new Float32Array(NP), pm = new Float32Array(NP), pg = new Float32Array(NP);
let pn = 0;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pc, 4)); pGeo.setAttribute('size', new THREE.BufferAttribute(ps, 1));
const pMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { k: { value: 600 } },
  vertexShader: 'attribute vec4 color;attribute float size;uniform float k;varying vec4 c;void main(){c=color;vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(size*k/max(-m.z,.1),k*.35);c.a*=smoothstep(1.,4.,-m.z);}',
  fragmentShader: 'precision mediump float;varying vec4 c;void main(){float d=length(gl_PointCoord-.5);float a=c.a*smoothstep(.5,.12,d);if(a<.01)discard;gl_FragColor=vec4(c.rgb,a);}'
});
const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; scene.add(points);
function puff(x, y, z, vx, vy, vz, size, life, col = [1, .97, .91], g = 9) {
  const i = pn = (pn + 1) % NP; pp.set([x, y, z], i * 3); pv.set([vx, vy, vz], i * 3); pc.set([...col, 1], i * 4); ps[i] = size; pl[i] = pm[i] = life; pg[i] = g;
}
function burst(p, n, dir, force, col, size = .5) {
  for (let i = 0; i < n; i++) { const a = rand(0, 6.28), r = rand(0, 1) * force * .6, f = rand(.3, 1) * force; puff(p.x + rand(-.8, .8), p.y + rand(-.4, .4), p.z + rand(-.8, .8), dir.x * f + Math.cos(a) * r, dir.y * f + rand(0, .5) * force, dir.z * f + Math.sin(a) * r, size * rand(.5, 1.6), rand(.4, 1.1), col); }
}
function stepParticles(dt) {
  for (let i = 0; i < NP; i++) {
    if (pl[i] <= 0) { ps[i] = 0; continue; }
    pl[i] -= dt; const o = i * 3; pv[o + 1] -= pg[i] * dt;
    pp[o] += (pv[o] - S.speed) * dt; pp[o + 1] += pv[o + 1] * dt; pp[o + 2] += pv[o + 2] * dt;
    pc[i * 4 + 3] = clamp(pl[i] / pm[i], 0, 1) * .75;
  }
  for (const n of ['position', 'color', 'size']) pGeo.attributes[n].needsUpdate = true;
}

/* ---------- sound ---------- */
let ac, master, roar, muted = false, beatT = 0;
try { muted = localStorage.getItem('jawbreak-muted') === '1'; } catch (e) {}
function audio() {
  if (ac) { ac.resume().catch(() => {}); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : .7; master.connect(ac.destination);
    const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    audio.noise = b;
    const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
    const g = ac.createGain(); g.gain.value = .3; s.connect(f).connect(g).connect(master); s.start(); roar = { f, g };
  } catch (e) { ac = null; }
}
function hiss(freq, len, vol, type = 'bandpass') {
  if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = audio.noise; f.type = type;
  f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * .3, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + len);
}
function tone(a, b, len, vol, type = 'sine', at = 0) {
  if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(master); o.start(t); o.stop(t + len + .02);
}
const sfx = {
  splash: () => hiss(1400, .7, .6), jump: () => { hiss(2400, .3, .3); tone(240, 520, .18, .12, 'triangle'); },
  bite: () => { tone(150, 35, .4, .9, 'sawtooth'); hiss(700, .35, 1); tone(900, 200, .08, .4, 'square', .05); },
  score: () => [523, 659, 784].forEach((f, i) => tone(f, f, .16, .16, 'triangle', i * .06)),
  meg: () => { tone(70, 28, 1.6, .9, 'sawtooth'); hiss(200, 1.6, .9, 'lowpass'); }, beat: v => { tone(62, 40, .16, v); tone(56, 36, .18, v * .8, 'sine', .17); }
};

/* ---------- HUD ---------- */
const toast = (msg, bad) => { const t = $('toast'); t.textContent = msg; t.className = ''; void t.offsetWidth; t.className = 'on' + (bad ? ' bad' : ''); };
const drawBoard = () => { plank.geometry = boardGeos[clamp(S.lives, 0, 3)]; $('boardpath').setAttribute('d', 'M' + outline(S.lives).map(([x, y]) => `${(100 + x * 74).toFixed(1)} ${(28 + y * 74).toFixed(1)}`).join('L') + 'Z'); $('board').setAttribute('aria-label', `Board condition: ${S.lives} of 3`); };
const feet = () => Math.round(S.L * .8 * 3.28 / 5) * 5;
const waveText = () => { $('waveinfo').textContent = `Set ${S.set}, ${feet()} ft`; };
const marks = [...Array(MAXSH)].map(() => { const b = document.createElement('b'); b.textContent = '!'; b.hidden = true; $('marks').append(b); return b; });
const mult = () => (S.lead < 11 ? 5 : S.lead < 16 ? 3 : S.lead < 22 ? 2 : 1) + S.combo;
function award(n, msg) { S.combo = Math.min(S.combo + 1, 9); S.comboT = 5; const p = n * mult(); S.score += p; toast(`${msg} +${p.toLocaleString()}`); sfx.score(); }

/* ---------- sharks ---------- */
const sharks = [];
function spawn(kind, o = {}) {
  const mesh = sharkPool.find(m => !m.visible); if (!mesh) return;
  const s = { kind, mesh, x: 115, u: clamp(S.u + rand(-.35, .35), .05, .9), h: -.75, vh: 0, size: rand(1, 1.25), t: 0, bite: 0, open: 0, done: false, near: 99, at: spot(), ph: rand(0, 6), warn: false, ...o };
  if (kind === 'leaper') { s.h = -3; s.u = clamp(S.u + rand(-.12, .12), .1, .85); }
  if (kind === 'chaser') { s.x = -17; s.u = S.u; s.size = 1.1; }
  if (kind === 'meg') { s.size = 3.1; s.h = -9; s.x = 125; s.u = o.high ? .88 : .1; }
  mesh.visible = true; mesh.scale.setScalar(s.size); sharks.push(s); return s;
}
function hurt(s, cause) {
  if (S.mode !== 'play' || S.safe > 0) return;
  S.lives--; S.safe = 2; S.hurt = 1; S.shake = 1; S.combo = 0; S.cause = cause; drawBoard(); sfx.bite(); sfx.splash();
  burst(surfer.position, 45, V(0, 1, 0), 7, [.75, .03, .05], .45); burst(surfer.position, 40, V(0, 1, 0), 9);
  if (S.lives <= 0) die(); else toast(cause === 'foam' ? 'Foam ball got you' : pick(['Chomp', 'Board bitten', 'That was your fin']), true);
}
function die() {
  S.mode = 'dead'; S.deadT = 0; surfer.visible = false; burst(surfer.position, 90, V(0, 1, 0), 10, [.8, .02, .04], .7);
  const best = S.score > S.best; if (best) { S.best = Math.floor(S.score); try { localStorage.setItem('jawbreak-best', S.best); } catch (e) {} } S.newBest = best;
}
function stepSharks(dt) {
  const L = S.L, me = S.u * L;
  for (let i = sharks.length - 1; i >= 0; i--) {
    const s = sharks[i]; s.t += dt; let dir = -1, vh = 0; const oldH = s.h;
    if (s.kind === 'cruiser') {
      s.x -= (S.speed * .62 + 3) * dt;
      if (s.x > 15 && s.x < 60) s.u += clamp((S.u - s.u) * 3, -1, 1) * Math.min(.6, .24 + S.set * .06) * dt;
      s.warn = s.x < 45 && s.x > 5;
      const k = smooth(13, 4, s.x) * smooth(-5, 0, s.x); s.h = mix(-.75, .75, k); s.open = smooth(22, 9, s.x) * smooth(-4, -1, s.x);
    } else if (s.kind === 'leaper' || s.kind === 'meg') {
      const big = s.kind === 'meg', v = S.speed * .8, T = big ? 1.1 : .75; s.x -= v * dt; const left = s.x / v; s.warn = s.x < (big ? 120 : 75) && left > T;
      const k = clamp((T - left) / (T * 2), 0, 1); s.h = mix(big ? -9 : -3, big ? 3.5 : 1.7, Math.sin(k * Math.PI));
      s.open = smooth(0, .25, k) * smooth(1, .7, k);
      if (k > 0 && !s.broke) { s.broke = 1; const q = surf(s.x, s.u, s.at); burst(q.p, big ? 160 : 55, q.n, big ? 20 : 11, undefined, big ? 1.8 : .8); sfx.splash(); if (big) { sfx.meg(); S.shake = 1.2; } }
    } else { // chaser
      dir = 1;
      if (s.t < 1.3) s.x = mix(-17, -5.6, smooth(0, 1.3, s.t));
      else if (s.t < 3.4) { s.x = -5.6; s.warn = s.t > 2.3; }
      else if (s.t < 4.1) { if (!s.lock) { s.lock = 1; hiss(500, .5, .5); } const k = (s.t - 3.4) / .7; s.x = mix(-5.6, -.6, Math.sin(k * Math.PI)); s.h = mix(-.75, .5, Math.sin(k * Math.PI)); }
      else s.x -= 11 * dt;
      if (s.t < 3.35) s.u += clamp((S.u - s.u) * 4, -.8, .8) * dt;
      s.open = smooth(2.3, 3.4, s.t) * smooth(4.3, 3.9, s.t);
    }
    vh = clamp((s.h - oldH) / Math.max(dt, .001), -14, 14);
    const lateral = Math.abs(s.u * L - me), R = s.kind === 'meg' ? 5.6 : 1.75 * s.size, len = s.kind === 'meg' ? 5 : s.kind === 'chaser' ? 2.6 : 2.5;
    if (Math.abs(s.x) < len + 1.5) s.near = Math.min(s.near, lateral);
    if (S.mode === 'play' && !s.done && Math.abs(s.x) < len && lateral < R && (s.kind !== 'chaser' || s.lock) && s.h > -1.4) {
      if (S.air && S.h > s.h + .75 && s.kind !== 'meg') {
        if (S.vh < 0 && S.h < s.h + 2) { s.done = true; s.stomped = 1; S.vh = 10.5; S.stomps++; burst(s.at.p, 40, s.at.n, 9); sfx.splash(); award(400, 'Shark stomp'); }
      } else if (S.h < s.h + 1.6 * s.size && S.safe <= 0) { s.done = true; hurt(s, s.kind); }
    }
    if (s.stomped) { s.sink = (s.sink || 0) + dt; s.h -= s.sink * 9; }
    if (!s.done && S.mode === 'play' && (s.kind === 'chaser' ? s.t > 4.15 : s.x < -4)) { s.done = true; if (s.kind === 'meg') award(1500, 'Escaped the megalodon'); else if (s.near < 4.2) award(100, s.near < 2.6 ? 'By a toenail' : 'Close call'); }
    surf(s.x, s.u, s.at); const m = s.mesh, a = s.at, p = a.p.clone().addScaledVector(a.n, s.h * (s.kind === 'meg' ? 1 : s.size));
    const pitch = clamp(vh * .13, -1.1, 1.1), roll = Math.sin(s.t * 3 + s.ph) * .12;
    orient(m, p, V(dir, 0, 0).addScaledVector(a.n, pitch), a.n.clone().addScaledVector(a.t, roll));
    m.tail.rotation.y = Math.sin(s.t * 11 + s.ph) * .45; const snap = s.open > .6 ? Math.sin(s.t * 16) * .1 : 0;
    m.top.rotation.z = s.open * .45 + snap; m.low.rotation.z = -s.open * .72 - snap;
    if (s.kind !== 'meg' && s.h > -1 && Math.random() < .7) puff(p.x + a.n.x + rand(-1, 1), p.y + a.n.y * .7, p.z + a.n.z * .7, S.speed * .4, 1.5 + a.n.y * 2, a.n.z * 2, .45, .5);
    if (s.x < -24 || s.t > 14 || (s.kind === 'chaser' && s.t > 5.6)) { m.visible = false; sharks.splice(i, 1); }
  }
  U.uSh.value.forEach((v, i) => {
    const s = sharks[i], b = marks[i]; let show = false;
    if (s && !s.stomped) {
      const lurk = s.kind === 'leaper' || s.kind === 'meg'; v.set(s.at.p.x, s.at.p.y, s.at.p.z, (s.kind === 'meg' ? 6 : 2.1 * s.size) * (lurk && s.warn ? -1 : 1));
      if (s.warn && S.mode === 'play') { const q = tmpA.copy(s.at.p).addScaledVector(s.at.n, s.kind === 'meg' ? 5 : 2.4).project(camera); if (q.z < 1) { show = true; const k = s.kind === 'meg' ? 1.7 : 1; b.style.transform = `translate(${clamp((q.x + 1) / 2 * innerWidth, 30, innerWidth - 30)}px,${clamp((1 - q.y) / 2 * innerHeight, 90, innerHeight - 60)}px) scale(${k * (1 + .12 * Math.sin(S.t * 16))})`; } }
    } else v.set(0, -999, 0, 1);
    b.hidden = !show;
  });
}
function director(dt) {
  S.setT += dt; S.spawnT -= dt;
  if (S.setT > 34 && !S.meg) { S.meg = true; S.spawnT = 7; const high = S.set % 2 === 0; spawn('meg', { high }); toast(high ? 'Megalodon up high. Drop!' : 'Megalodon below. Climb!', true); sfx.meg(); }
  if (S.setT > 43) { S.setT = 0; S.meg = false; S.set++; toast(`Set ${S.set}. The waves are getting bigger`); }
  if (S.spawnT <= 0) {
    const k = S.set, kind = k === 1 && S.setT < 12 ? 'cruiser' : pick(['cruiser', 'cruiser', 'leaper', 'leaper', 'chaser']);
    if (kind !== 'chaser' || !sharks.some(s => s.kind === 'chaser')) spawn(kind);
    if (k > 1 && Math.random() < .16 * k) spawn('cruiser', { x: 128, u: rand(.05, .9) });
    S.spawnT = Math.max(.85, rand(2.8, 3.8) - k * .32);
    if (!spare.visible && S.lives < 3 && Math.random() < .22) { spare.visible = true; spare.x = 120; spare.u = rand(.15, .85); }
  }
}

/* ---------- controls ---------- */
const keys = {}, stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 };
const MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
let wantJump = 0;
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (MAP[e.code]) { keys[MAP[e.code]] = 1; e.preventDefault(); }
  if (e.code === 'Space' || e.code === 'Enter') {
    if (e.target.tagName === 'BUTTON' && S.mode !== 'play') return;
    e.preventDefault(); if (e.repeat) return;
    if (S.mode === 'play') wantJump = .15; else if (S.mode === 'menu') start(); else if (S.mode === 'pause') pause();
  }
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) pause();
  if (e.code === 'KeyM' && !e.repeat) mute();
});
addEventListener('keyup', e => { if (MAP[e.code]) keys[MAP[e.code]] = 0; });
const view = $('view');
view.addEventListener('pointerdown', e => { if (stick.id === null) { Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); view.setPointerCapture(e.pointerId); } else wantJump = .15; });
view.addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; const r = 55; let x = e.clientX - stick.x, y = e.clientY - stick.y; if (Math.abs(x) > r) stick.x = e.clientX - Math.sign(x) * r; if (Math.abs(y) > r) stick.y = e.clientY - Math.sign(y) * r; stick.dx = clamp(x / r, -1, 1); stick.dy = clamp(y / r, -1, 1); });
for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, e => { if (e.pointerId === stick.id) Object.assign(stick, { id: null, dx: 0, dy: 0 }); });
$('jump').addEventListener('pointerdown', e => { e.preventDefault(); wantJump = .15; });
$('go').addEventListener('click', () => S.mode === 'pause' ? pause() : start());
$('pause').addEventListener('click', e => { e.currentTarget.blur(); pause(); });
$('mute').addEventListener('click', e => { e.currentTarget.blur(); mute(); });
function mute(flip = true) { if (flip) muted = !muted; if (master) master.gain.value = muted ? 0 : .7; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; try { localStorage.setItem('jawbreak-muted', muted ? '1' : '0'); } catch (e) {} }
mute(false);
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
function show(playing) { $('menu').hidden = playing; $('hud').hidden = !playing; $('pause').hidden = !playing; $('jump').hidden = !(playing && touch); if (playing) document.activeElement?.blur(); }
function start() {
  audio(); for (const s of sharks) s.mesh.visible = false; sharks.length = 0; spare.visible = false; surfer.visible = true;
  Object.assign(S, { mode: 'play', L: 16, u: .5, vu: 0, h: 0, vh: 0, air: false, spin: 0, spun: 0, lead: 24, lives: 3, score: 0, combo: 0, set: 1, setT: 0, safe: 1, spawnT: 1.2, stomps: 0, barrel: 0, hurt: 0, slow: 1, meg: false });
  for (const k in keys) keys[k] = 0; drawBoard(); waveText(); show(true); toast('Ride');
}
function pause() {
  if (S.mode === 'play') { S.mode = 'pause'; $('title').textContent = 'Paused'; $('title').className = 'dead'; $('lead').textContent = 'The sharks will wait.'; $('stats').hidden = true; $('go').textContent = 'Keep surfing'; show(false); if (ac) ac.suspend().catch(() => {}); $('go').focus(); }
  else if (S.mode === 'pause') { S.mode = 'play'; show(true); audio(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'play') pause(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
const ENDS = { cruiser: ['Eaten', 'A great white met you head on.'], leaper: ['Swallowed', 'It came straight out of the wall.'], chaser: ['Chewed up', 'It had been behind you the whole time.'], meg: ['One bite', 'The megalodon barely noticed you.'], foam: ['Washed out', 'The foam ball swallowed you, and the sharks did the rest.'] };
function gameOver() {
  S.mode = 'menu'; const [a, b] = ENDS[S.cause] || ENDS.cruiser; $('title').textContent = a; $('title').className = 'dead'; $('lead').textContent = b;
  $('stats').innerHTML = [[S.newBest ? 'New best' : 'Score', Math.floor(S.score).toLocaleString()], ['Best', S.best.toLocaleString()], ['Set reached', S.set], ['Sharks stomped', S.stomps], ['Barrel time', S.barrel.toFixed(1) + 's']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('stats').hidden = false; $('go').textContent = 'Paddle back out'; show(false); $('go').focus();
}

/* ---------- frame ---------- */
const here = spot(), camP = V(0, 5, 8), camL = V(8, 3, 0), camU = V(0, 1, 0);
function step(dt) {
  S.t += dt; const play = S.mode === 'play', demo = S.mode === 'menu';
  let sx = clamp((keys.r ? 1 : 0) - (keys.l ? 1 : 0) + stick.dx, -1, 1), sy = clamp((keys.u ? 1 : 0) - (keys.d ? 1 : 0) - stick.dy, -1, 1);
  if (!play) { sx = demo ? -clamp((.5 + Math.sin(S.t * .6) * .3 - S.u) * 4, -1, 1) : 0; sy = 0; }
  const climb = -sx, tl = 16 + Math.min(S.set - 1, 5) * 1.7; S.L += (tl - S.L) * dt * .4;
  S.speed += (24 + Math.min(S.set, 8) * 1.4 + sy * 5 - climb * 2 - S.speed) * dt * 2.5; S.dist += S.speed * dt;
  if (demo) S.lead += (17 + Math.sin(S.t * .25) * 3 - S.lead) * dt;
  else if (play) S.lead = Math.min(37, S.lead + (sy * 8 - 1 - S.set * .15 - S.vu * 3) * dt);
  // steering
  S.vu += (climb * (S.air ? .45 : .85) - S.vu) * dt * (S.air ? 2.5 : 7); S.u += S.vu * dt; S.lean += (sx - S.lean) * dt * 9;
  if (S.u < -.22) { S.u = -.22; S.vu = Math.max(0, S.vu); }
  const open = curlAt(0) < .62;
  if (S.u > .97) { if (!S.air && open && S.vu > .4) { S.air = true; S.vh = 15; S.spun = 0; S.lip = 1; S.vu = -.3; sfx.jump(); burst(surfer.position, 35, here.n, 9); } S.u = .97; S.vu = Math.min(S.vu, 0); }
  wantJump -= dt;
  if (wantJump > 0 && !S.air && play) { wantJump = 0; S.air = true; S.vh = 10.5; S.spun = 0; S.lip = 0; sfx.jump(); }
  if (S.air) {
    S.h += S.vh * dt; S.vh -= 23 * dt; const r = (S.lip ? sx || 1 : 0) * 8 * dt; S.spin += r; S.spun += Math.abs(r);
    if (S.h <= 0) { S.h = 0; S.air = false; burst(here.p, 22, here.n, 6); hiss(1100, .3, .35); if (play && S.lip) { const d = Math.max(180, Math.round(S.spun / Math.PI) * 180); award(d, `${d} air`); } }
  } else { const w = Math.round(S.spin / Math.PI / 2) * Math.PI * 2; S.spin += (w - S.spin) * Math.min(1, dt * 12); }
  surf(0, S.u, here);
  if (play) {
    S.score += S.speed * dt * mult() * .5; S.safe -= dt; if (S.lead < 22) S.barrel += dt;
    if ((S.comboT -= dt) < 0) S.combo = 0;
    if (S.lead < 5) { S.safe = 0; hurt(null, 'foam'); S.lead = 20; }
    director(dt);
  }
  // surfer
  const up = here.n.clone().multiplyScalar(.82).add(V(0, .18, 0)), fwd = V(1, 0, 0).addScaledVector(here.t, S.vu * .75);
  if (S.air) fwd.addScaledVector(here.n, clamp(S.vh * .035, -.4, .4));
  up.addScaledVector(here.t, -S.lean * .45);
  orient(surfer, here.p.clone().addScaledVector(here.n, S.h + .08).add(V(0, S.h * .25, 0)), fwd, up); surfer.rotateY(S.spin); surfer.scale.setScalar(1.5);
  surfer.visible = S.mode !== 'dead' && !(S.safe > 0 && play && S.lives < 3 && Math.sin(S.t * 40) > .3);
  pose(S.air ? .75 : .35 + Math.abs(S.lean) * .4 + (sy > 0 ? .25 : 0) + (S.lead < 16 ? .25 : 0), S.lean, S.air ? 1 : .35 + Math.abs(S.lean) * .4, S.t);
  stepSharks(dt);
  if (spare.visible) {
    spare.x -= S.speed * .8 * dt; const q = surf(spare.x, spare.u, spot()); orient(spare, q.p.clone().addScaledVector(q.n, 1.3), V(1, 0, 0), q.n); spare.children[0].rotation.y = S.t * 3; spare.children[1].rotation.y = Math.PI / 2;
    if (Math.abs(spare.x) < 1.8 && Math.abs(spare.u - S.u) * S.L < 2.2 && play) { spare.visible = false; S.lives = Math.min(3, S.lives + 1); drawBoard(); award(150, 'Fresh board'); } else if (spare.x < -12) spare.visible = false;
  }
  // spray
  if (!S.air && S.mode !== 'dead') for (let i = 0; i < 3; i++) { const k = .6 + Math.abs(S.lean) * 2.2, s = -Math.sign(S.lean || 1) * .3; puff(here.p.x - 1.1 + rand(-.5, .3), here.p.y + .1, here.p.z, S.speed * rand(.45, .8), here.n.y * k * 2.2 + here.t.y * s * k * 6 + rand(0, 1.5), here.n.z * k * 2.2 + here.t.z * s * k * 6 + rand(-.6, .6), rand(.12, .34) * (1 + Math.abs(S.lean)), rand(.3, .65)); }
  for (let i = 0; i < 9; i++) { const t = pick(tips); if (t.p.x > 70) continue;
    if (t.land > .4 && Math.random() < .5) puff(t.p.x, rand(0, 1.5), t.p.z + rand(-1, 3), S.speed * .8, rand(3, 9), rand(-2, 5), rand(.8, 2.4), rand(.5, 1.1), undefined, 12);
    else if (t.c > .1 && t.c < .95) puff(t.p.x + rand(-1, 1), t.p.y, t.p.z, S.speed * .7 + rand(-3, 2), rand(-1, 3), rand(-7, 1), rand(.3, 1.3), rand(.5, 1.3), undefined, 5); }
  stepParticles(dt); shapeWave();
  // camera rides behind, tucked inside the barrel
  const k = 1 - Math.exp(-dt * 7), tube = curlAt(-8), tall = innerWidth < innerHeight ? 1.25 : 1;
  const base = surf(-8.2, clamp(S.u, -.1, .9), spot()), cp = base.p.addScaledVector(base.n, mix(3.6, 2.9, tube) * tall).add(V(-1.2 * tall, .9, mix(2.4, .6, tube))); cp.y = Math.max(cp.y, 2.2);
  camP.lerp(cp, k); camL.lerp(here.p.clone().addScaledVector(here.n, 1.3 + S.h * .4).add(V(9, .5, 0)), k); camU.lerp(V(0, 1, 0).addScaledVector(here.n, .35), k);
  camera.position.copy(camP); S.shake = Math.max(0, S.shake - dt * 1.6);
  if (!calm) { const a = S.shake * .45 + smooth(12, 5, S.lead) * .07; camera.position.add(V(0, rand(-a, a), rand(-a, a))); }
  camera.up.copy(camU).normalize(); camera.lookAt(camL);
  const fov = (innerWidth < innerHeight ? 84 : 68) + (calm ? 0 : (S.speed - 25) * .7); if (Math.abs(fov - camera.fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  U.uT.value = S.t; U.uDist.value = S.dist % 100000; U.uL.value = S.L;
  // sound follows danger
  if (ac && roar) {
    roar.f.frequency.value = mix(240, 900, curlAt(0)); roar.g.gain.value = mix(.25, .6, curlAt(0));
    const d = play ? Math.min(99, ...sharks.filter(s => !s.done).map(s => s.kind === 'chaser' ? 12 : Math.abs(s.x))) : 99;
    if ((beatT -= dt) < 0 && d < 80) { sfx.beat(mix(.7, .2, d / 80)); beatT = mix(.42, 1.1, d / 80); }
  }
}
let last = 0, hudT = 0, slowFrames = 0;
function frame(now) {
  requestAnimationFrame(frame); let real = (now - last) / 1000; last = now; if (real > .25) real = .016;
  if (real > .03) { if (++slowFrames > 50 && ratio > .8) { ratio = Math.max(.8, ratio * .75); slowFrames = 0; resize(); } } else slowFrames = Math.max(0, slowFrames - 1);
  if (S.mode === 'pause') return;
  let dt = Math.min(real, .1); if (S.mode === 'dead') { S.deadT += dt; dt *= .3; if (S.deadT > 1.7) gameOver(); }
  while (dt > 0) { step(Math.min(dt, .034)); dt -= .034; }
  S.hurt = Math.max(0, S.hurt - real * 1.4); $('hurt').style.opacity = S.mode === 'dead' ? .8 : S.hurt; $('spray').style.opacity = S.mode === 'play' ? smooth(12, 5, S.lead) * .95 : 0;
  if (S.mode === 'play' && (hudT -= real) < 0) { hudT = .07; $('score').textContent = Math.floor(S.score).toLocaleString(); $('mult').textContent = 'x' + mult(); $('you').style.left = clamp((S.lead - 2) / 35 * 100, 0, 100) + '%'; waveText(); }
  renderer.render(scene, camera);
}
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); pMat.uniforms.k.value = innerHeight * ratio * .7; }
addEventListener('resize', resize); resize(); drawBoard();
for (let i = 0; i < 40; i++) step(.03);
spawn('cruiser', { x: 60, u: .3 });
window.jawbreak = { S, step, spawn, sharks, render: () => renderer.render(scene, camera) };
requestAnimationFrame(t => { last = t; frame(t); });
}
