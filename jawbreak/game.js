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
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); }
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
const verts = NX * NU, pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), dat = new Float32Array(verts * 4);
const tips = [...Array(NX)].map(() => ({ p: V(), c: 0, land: 0 }));
const track = new Float32Array(64).fill(.45), TRACK = .35; // past positions of the surfer, one per TRACK units of water
const waveGeo = new THREE.BufferGeometry();
{
  const idx = [];
  for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NU - 1; j++) {
    const a = i * NU + j, b = a + NU; idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  waveGeo.setIndex(idx);
  for (const [n, a, k] of [['position', pos, 3], ['normal', nor, 3], ['data', dat, 4]])
    waveGeo.setAttribute(n, new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
}
function shapeWave() {
  for (let i = 0; i < NX; i++) {
    const x = xs[i], c = curlAt(x), k = sizeAt(x), L = S.L * k, A = angleAt(c), z0 = bendAt(x), R = L / A;
    let o = i * NU * 3, y = 0, z = 0; const tr = clamp(-x / TRACK, 0, 62), ti = Math.floor(tr), wake = mix(track[ti], track[ti + 1], tr - ti);
    const put = (py, pz, u, foam) => { pos[o] = x; pos[o + 1] = py; pos[o + 2] = pz + z0; const e = o / 3 * 4; dat[e] = u; dat[e + 1] = foam; dat[e + 2] = c; dat[e + 3] = wake; o += 3; };
    const fo = o; o += FLAT * 3;
    for (let j = 0; j < FACE; j++) { const u = j / (FACE - 1), a = A * u; y = R * (1 - Math.cos(a)); z = -R * Math.sin(a); put(y, z, u, 0); }
    const X = x + S.dist, lump = Math.sin(X * .9) * .5 + Math.sin(X * 2.3 + 1) * .3 + Math.sin(X * .37 + 2) * .6;
    const len = L * mix(0.62, 1.15, c * c) / LIP;
    for (let j = 1; j <= LIP; j++) {
      const w = j / LIP, a = mix(mix(A, -0.35, smooth(0, 0.6, w)), mix(A, 4.45, w), smooth(0, 1, c));
      y += Math.sin(a) * len; z -= Math.cos(a) * len;
      const b = w * w * c * lump; put(y + b * .35, z + b * .7, 1 + w * 0.7, smooth(0.5, 1, w) * smooth(0.12, 0.5, c) * .72);
    }
    tips[i].p.set(x, y, z + z0); tips[i].c = c;
    const drop = Math.max(0, y) * smooth(0.72, 0.97, c);
    for (let j = 1; j <= FALL; j++) { const w = j / FALL; put(y - drop * w, z + w * w * 1.2 * c + c * lump * (.7 + .5 * Math.sin(X * 1.3 + w * 3)), 1.7 + w * 0.3, smooth(0.1, 0.5, c) * mix(.72, 1, w)); }
    const land = tips[i].land = smooth(0.8, 0.97, c), zl = z + 1.2;
    o = fo;
    for (let j = 0; j < FLAT; j++) {
      const f = 1 - j / FLAT, pz = 2.2 * S.L * f + 500 * Math.pow(f, 5);
      const d = pz - zl, foam = land * (d > 0 ? Math.exp(-d * 0.05) : Math.exp(-d * d * 0.12));
      put(-0.0 + Math.sin(pz * 0.13 + (x + S.dist) * 0.07 + S.t) * 0.25 * smooth(8, 30, pz) + foam * (0.9 + .55 * Math.sin(X * 1.1 + pz * .9) + .4 * Math.sin(X * 2.1 - pz * 1.7)), pz, -pz / S.L, foam);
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
// Everything is lit in linear light; the post pass at the end does the film curve.
const C = h => new THREE.Color(h).convertSRGBToLinear();
// tileable noise baked once into two mipmapped textures: ripple slopes, and foam patterns
const grid = n => { const a = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { const t = Math.random() * 6.283; a[i * 2] = Math.cos(t); a[i * 2 + 1] = Math.sin(t); } return a; };
const G64 = grid(64);
function grad(x, y, n) { // periodic gradient noise, n cells per tile
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const g = (a, b) => { const k = ((((yi + b) % n) + n) % n * 64 + (((xi + a) % n) + n) % n) * 2; return G64[k] * (fx - a) + G64[k + 1] * (fy - b); };
  const p = g(0, 0), q = g(1, 0), r = g(0, 1), s = g(1, 1); return p + (q - p) * u + ((r + (s - r) * u) - (p + (q - p) * u)) * v;
}
const TS = 512;
function bake(fill) {
  const d = new Uint8Array(TS * TS * 4); fill(d);
  const t = new THREE.DataTexture(d, TS, TS, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
}
const rippleTex = bake(d => {
  const h = new Float32Array(TS * TS);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const u = x / TS, v = y / TS, wx = grad(u * 4, v * 4, 4) * .12, wy = grad(u * 4 + 9, v * 4 + 5, 4) * .12; let s = 0, a = .5, n = 4;
    for (let o = 0; o < 5; o++) { s += (1 - Math.abs(grad((u + wx) * n + o, (v + wy) * n + o * 3, n)) * 2) * a; a *= .46; n *= 2; }
    h[y * TS + x] = s;
  }
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const i = (y * TS + x) * 4, at = (a, b) => h[((b + TS) % TS) * TS + (a + TS) % TS];
    d[i] = clamp(128 + (at(x + 1, y) - at(x - 1, y)) * 1500, 0, 255); d[i + 1] = clamp(128 + (at(x, y + 1) - at(x, y - 1)) * 1500, 0, 255); d[i + 2] = clamp(h[y * TS + x] * 200, 0, 255); d[i + 3] = 255;
  }
});
const foamTex = bake(d => {
  const cells = n => { const p = new Float32Array(n * n * 2).map(() => Math.random()); return (u, v) => { // distance to the nearest cell wall
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (((yi + j) % n + n) % n * n + ((xi + i) % n + n) % n) * 2, dx = xi + i + p[k] - x, dy = yi + j + p[k + 1] - y, e = Math.sqrt(dx * dx + dy * dy); if (e < a) { b = a; a = e; } else if (e < b) b = e; }
    return b - a; }; };
  const c1 = cells(7), c2 = cells(17), c3 = cells(43);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const u = x / TS, v = y / TS, wx = grad(u * 6, v * 6, 6) * .09 + grad(u * 20, v * 20, 20) * .02, wy = grad(u * 6 + 3, v * 6 + 8, 6) * .09 + grad(u * 20 + 7, v * 20, 20) * .02;
    let s = 0, a = .5, n = 5; for (let o = 0; o < 5; o++) { s += grad(u * n + o, v * n, n) * a; a *= .55; n = Math.min(60, n * 2); }
    const lace = Math.max(1 - c1(u + wx, v + wy) * 2.6, (1 - c2(u + wx, v + wy) * 2.2) * .8, (1 - c3(u + wx * .5, v + wy * .5) * 1.7) * .6), i = (y * TS + x) * 4;
    d[i] = clamp(lace * 200 + s * 130 + 20, 0, 255); d[i + 1] = clamp(128 + s * 260, 0, 255); d[i + 2] = clamp(128 + grad(u * 60, v * 60, 60) * 190 + grad(u * 30, v * 30, 30) * 90, 0, 255); d[i + 3] = 255;
  }
});
const SKY = `
vec3 sky(vec3 d){
  float h=max(d.y,0.),s=max(dot(d,uSun),0.);
  float m=pow(.5+.5*dot(normalize(d.xz+1e-4),normalize(uSun.xz)),3.);
  vec3 c=mix(vec3(.40,.40,.46),vec3(.98,.50,.22),m);
  c=mix(c,vec3(.30,.40,.52),1.-exp(-h*5.5)); c=mix(c,vec3(.055,.14,.31),1.-exp(-h*1.9));
  return c+vec3(1.,.58,.25)*(pow(s,9.)*.20+pow(s,60.)*.40+pow(s,420.)*1.6);
}`;
const MAXSH = 8, WRAP = 210; // every texture tile size divides WRAP, so scrolling never jumps or loses precision
const U = { uSun: { value: SUN }, uT: { value: 0 }, uFlow: { value: 0 }, uDist: { value: 0 }, uL: { value: 16 }, uRip: { value: rippleTex }, uFoam: { value: foamTex }, uMe: { value: new THREE.Vector4(0, -99, 0, 0) },
  uSh: { value: [...Array(MAXSH)].map(() => new THREE.Vector4(0, -999, 0, 1)) }, uShDir: { value: new Float32Array(MAXSH) },
  uRing: { value: [...Array(6)].map(() => new THREE.Vector4()) }, uRingS: { value: new Float32Array(6) } };
const water = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: `attribute vec4 data;varying vec3 vP,vN;varying vec4 vD;
  void main(){vP=position;vN=normal;vD=data;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader: `precision highp float;
  uniform vec3 uSun;uniform float uT,uFlow,uDist,uL;uniform sampler2D uRip,uFoam;uniform vec4 uSh[${MAXSH}],uMe;uniform float uShDir[${MAXSH}];uniform vec4 uRing[6];uniform float uRingS[6];
  varying vec3 vP,vN;varying vec4 vD;${SKY}
  void main(){
    float u=vD.x,s=max(u*uL,0.),far=length(vP-cameraPosition),wall=smoothstep(.0,.4,u);
    vec2 q=vec2(vP.x+uDist,(u<0.?vP.z:-s)+uFlow);
    float squash=.3*s+.7*4.*(1.-exp(-s/4.));                    // ripples stretch into streaks as water is drawn up the face
    vec2 k=vec2(q.x,(u<0.?vP.z:-squash)+uFlow);
    vec4 r1=texture2D(uRip,k/vec2(14.,42.)),r2=texture2D(uRip,k/vec2(6.,10.)+.37),r3=texture2D(uRip,(q+vec2(uT*.4,0.))/2.),r4=texture2D(uRip,vec2(q.x+uT*1.3,q.y)/42.);
    vec2 g=(r1.xy-.5)*mix(.55,.85,wall)+(r2.xy-.5)*.55+(r3.xy-.5)*.30+(r4.xy-.5)*mix(.8,.35,wall);
    g*=1./(1.+far*.012);
    vec3 N0=normalize(vN),B=normalize(cross(vec3(1.,0.,0.),N0)),E=normalize(cameraPosition-vP);
    vec3 N=normalize(N0-vec3(g.x,0.,0.)-B*g.y);
    if(dot(N0,E)<0.)N=-N;
    float up=clamp(u,0.,2.),ne=clamp(dot(N,E),0.,1.),hgt=r1.z*.5+r2.z*.5;
    // light inside the water: deep and dark at the foot, thin and glowing at the lip
    float thin=smoothstep(.35,1.35,up);
    vec3 body=mix(vec3(.002,.030,.042),vec3(.003,.078,.090),smoothstep(-.05,.75,up));
    body=mix(body,vec3(.022,.25,.225),thin*(.35+.65*hgt));
    float back=pow(clamp(dot(-E,uSun)*.5+.5,0.,1.),4.);
    body+=vec3(.16,.50,.30)*back*thin*(.35+hgt)*1.15;
    body*=.65+.6*hgt;
    float F=.02+.98*pow(1.-ne,5.);
    vec3 R=reflect(-E,N);
    float open=smoothstep(-.35,.35,R.z+R.y*.35+.25*(1.-wall));   // rays that hit the wave again see water, not sky
    vec3 Rs=R;Rs.y=abs(R.y)*.9+.02;
    vec3 mir=mix(vec3(.006,.10,.11),sky(normalize(Rs)),open);
    vec3 col=mix(body,mir,clamp(F,0.,.9));
    float sp=max(dot(R,uSun),0.);
    col+=vec3(1.,.70,.40)*(pow(sp,900.)*9.+pow(sp,120.)*.6)*open;
    // foam: coverage decides how much of the pattern shows
    float f1=texture2D(uFoam,q/vec2(10.,14.)).r,f2=texture2D(uFoam,q/vec2(6.,6.)+.5).r,patchy=texture2D(uFoam,k/vec2(42.,70.)).g,fine=texture2D(uFoam,q/2.).b;
    float cov=smoothstep(.50,.80,patchy)*mix(.30,.46,wall);
    float tr=abs(u-vD.w)*uL,age=max(-vP.x-1.,0.);                // the surfer's wake
    float wake=step(vP.x,-.6)*exp(-pow(tr/(.28+age*.10),2.))*exp(-age*.045)*step(-.4,u)*uMe.w;
    float edge=step(vP.x,-.6)*exp(-pow((tr-.35-age*.16)/.22,2.))*exp(-age*.10)*uMe.w;
    cov=max(cov,max(wake*.95,edge*.6));cov=max(cov,vD.y*1.25);
    float pat=f1*.55+f2*.45+(fine-.5)*.18;
    float fall=smoothstep(1.05,1.45,u);
    if(fall>0.){float ro=texture2D(uFoam,vec2(q.x/6.,q.y/42.)).g*.65+texture2D(uFoam,vec2(q.x/2.+.3,q.y/14.)).g*.35;pat=mix(pat,ro*.95+(fine-.5)*.35+f2*.12,fall);}
    float foam=smoothstep(1.02-cov,1.30-cov,pat+.18*cov);
    for(int i=0;i<6;i++)if(uRing[i].w>0.){float ag=uRing[i].w,e=length(vP-uRing[i].xyz)+(r2.x-.5)*.9,rd=uRingS[i]*(1.+ag*6.5),fade=1.-ag/1.3;
      foam=max(foam,max(smoothstep(.35+ag*.9,0.,abs(e-rd)),smoothstep(rd,0.,e)*.55)*fade*smoothstep(.30,.62,pat));}
    float tubeIn=vD.z*smoothstep(.0,.3,u)*(1.-smoothstep(1.3,1.6,u));   // light dancing on the walls of the barrel
    float ca=min(texture2D(uFoam,q/vec2(6.,14.)+vec2(uT*.05,0.)).r,texture2D(uFoam,q/vec2(7.,10.)-vec2(uT*.06,.3)).r);
    col*=1.-.30*vD.z*(1.-smoothstep(.6,1.3,u));col+=vec3(.10,.42,.34)*smoothstep(.42,.80,ca)*tubeIn*.34;
    // sharks below the surface
    for(int i=0;i<${MAXSH};i++){
      vec3 d=vP-uSh[i].xyz;float sz=abs(uSh[i].w);
      if(dot(d,d)<sz*sz*22.){
        float x=d.x*uShDir[i]/sz+(r2.x-.5)*.25,l=length(d.yz)/sz+(r2.y-.5)*.2;
        float w=x>0.?.92*sqrt(max(0.,1.-x*x/9.3)):.92*pow(max(0.,1.+x/2.9),.9)+.06;
        float fin=step(x,.75)*max(0.,1.9-abs(x+.25-(.9-l)*-.62)*3.2);
        float in1=1.-smoothstep(w-.22,w+.20,l),in2=(1.-smoothstep(1.55,1.85,l))*smoothstep(.45,1.25,fin);
        float tail=(1.-smoothstep(.75,1.,l))*smoothstep(.45,.1,abs(x+2.95+l*.25));
        float m=max(max(in1,in2),tail)*step(-3.6,x);
        col=mix(col,vec3(.002,.009,.012),m*.82);foam*=1.-m*.6;
        if(uSh[i].w<0.){float e=length(vec2(d.x*.6,length(d.yz)))/sz;foam=max(foam,smoothstep(.32,0.,abs(e-1.6-.12*sin(uT*9.)))*(.45+pat)*.9);}
      }
    }
    vec3 md=vP-uMe.xyz;md+=uSun*dot(md,N0)*.0;
    float sh=exp(-dot(md*vec3(.62,1.,1.),md*vec3(.62,1.,1.))*.8)*uMe.w;col*=1.-.6*sh;
    if(u>1.62&&pat<(u-1.62)*1.9-.02)discard;                      // the falling lip tears apart
    float lum=.30+.75*max(dot(normalize(N+E*.2),uSun),0.)+.35*max(N.y,0.);
    vec3 white=mix(vec3(.30,.45,.50),vec3(1.,.90,.78),clamp(pat*1.1-.1+fine*.25,0.,1.))*lum;
    white=mix(white,mix(vec3(.05,.20,.22),vec3(.72,.78,.78),smoothstep(.34,.74,pat))*(.55+.45*lum),fall);
    white+=vec3(.55,.38,.20)*back*.45*fall*smoothstep(.4,.7,pat);
    col=mix(col,white,foam*(.93-.35*sh));
    vec3 dir=-E;dir.y=.012;
    col=mix(col,sky(normalize(dir))*.92,1.-exp(-pow(far/330.,1.6)));
    gl_FragColor=vec4(min(col,vec3(12.)),1.);
  }`
});
const waveMesh = new THREE.Mesh(waveGeo, water); waveMesh.frustumCulled = false; scene.add(waveMesh);
{
  const g = new THREE.BufferGeometry(), r = 2600;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-r, -1.5, r, r, -1.5, r, r, -1.5, -r, -r, -1.5, -r], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('data', new THREE.Float32BufferAttribute([-9, 0, 0, -9, -9, 0, 0, -9, -9, 0, 0, -9, -9, 0, 0, -9], 4));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const m = new THREE.Mesh(g, water); m.frustumCulled = false; scene.add(m);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 32), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `precision highp float;uniform vec3 uSun;uniform float uT;uniform sampler2D uFoam;varying vec3 d;${SKY}
    float dens(vec2 p){float a=texture2D(uFoam,p*.11).g,b=texture2D(uFoam,p*.37+.2).g,c=texture2D(uFoam,p*1.3).g;return a*.62+b*.26+c*.12;}
    void main(){vec3 n=normalize(d);vec3 c=sky(n);
      float up=max(n.y,0.);vec2 p=n.xz/(up+.10)*vec2(.42,.85)+vec2(uT*.004,3.1);
      float k=dens(p),cv=smoothstep(.50,.66,k)*smoothstep(.015,.10,n.y);
      vec2 l=normalize(uSun.xz)*.16;float shade=clamp((k-dens(p+l))*5.+.5,0.,1.);
      float s=pow(max(dot(n,uSun),0.),5.);
      vec3 dark=mix(vec3(.17,.20,.28),vec3(.44,.28,.22),s),lit=mix(vec3(.80,.66,.58),vec3(1.9,1.2,.68),s);
      vec3 cl=mix(dark,lit,shade*(1.-.55*smoothstep(.60,.80,k))+.25*s);
      cl=mix(c,cl,smoothstep(.0,.22,n.y)*.75+.2);
      c=mix(c,cl,cv*.85);
      float wisp=smoothstep(.45,.75,texture2D(uFoam,p*vec2(.05,.35)+.6).g)*smoothstep(.1,.35,n.y);c+=vec3(.16,.13,.12)*wisp*(1.-cv);
      c+=vec3(1.,.74,.42)*14.*smoothstep(.99955,.99975,dot(n,uSun))*(1.-cv*.8);
      gl_FragColor=vec4(c,1.);
      #include <encodings_fragment>
    }`
  }));
  dome.renderOrder = -1; scene.add(dome);
  // light the sharks and surfer with the same sky they are under
  const studio = new THREE.Scene(), sea = new THREE.Mesh(new THREE.CircleGeometry(2300, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(.01, .11, .12) }));
  sea.position.y = -20; studio.add(dome.clone(), sea); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(studio, 0, 1, 3000).texture; pm.dispose();
  // eroded volcanic island in the haze
  const ig = new THREE.PlaneGeometry(1000, 420, 190, 80).rotateX(-Math.PI / 2), ip = ig.attributes.position, ic = [];
  for (let i = 0; i < ip.count; i++) {
    const x = ip.getX(i), z = ip.getZ(i), peak = (a, b, r, h) => h * Math.exp(-Math.hypot((x - a) / r, (z - b) / (r * .7)) * 1.5); let rg = 0, a = 1, f = .011;
    for (let o = 0; o < 5; o++) { rg += (1 - Math.abs(grad(x * f + 40, z * f + 40, 64)) * 2.6) * a; a *= .5; f *= 2.05; }
    ip.setY(i, (peak(-120, 0, 190, 300) + peak(150, 40, 170, 190) + peak(330, 0, 130, 90) + peak(-330, 20, 120, 80)) * (.52 + rg * .30) - 16);
  }
  ig.computeVertexNormals(); const inr = ig.attributes.normal, rock = new THREE.Color(), haze = new THREE.Color(.80, .50, .34);
  const sunL = V(-.25, .45, .85).normalize();
  for (let i = 0; i < ip.count; i++) { const l = Math.max(0, inr.getX(i) * sunL.x * -1 + inr.getY(i) * sunL.y + inr.getZ(i) * sunL.z); rock.setRGB(.05 + l * .30, .06 + l * .19, .07 + l * .11).lerp(haze, clamp(.60 - ip.getY(i) * .0011, .3, .8)); ic.push(rock.r, rock.g, rock.b); }
  ig.setAttribute('color', new THREE.Float32BufferAttribute(ic, 3));
  const isle = new THREE.Mesh(ig, new THREE.MeshBasicMaterial({ vertexColors: true })); isle.rotation.y = -Math.PI / 2 + .18; isle.position.set(1500, 0, 250); scene.add(isle);
}
const sunLight = new THREE.DirectionalLight(new THREE.Color(1, .74, .48), 1.75), fillLight = new THREE.DirectionalLight(new THREE.Color(.62, .82, 1), .75);
fillLight.position.set(-1, 0.9, 0.6); scene.add(sunLight, sunLight.target, fillLight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sunLight.castShadow = true; sunLight.shadow.mapSize.set(1024, 1024); sunLight.shadow.bias = -.002; sunLight.shadow.normalBias = .03;
Object.assign(sunLight.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 5, far: 80 });

/* ---------- model tools ---------- */
const spline = (pts, x) => { // smooth curve through [x, value] points
  let i = 1; while (i < pts.length - 1 && x > pts[i][0]) i++; const p = k => pts[clamp(k, 0, pts.length - 1)], a = p(i - 1), b = p(i), t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1), w = b[0] - a[0];
  const ta = (b[1] - p(i - 2)[1]) / Math.max(.001, b[0] - p(i - 2)[0]) * w, tb = (p(i + 1)[1] - a[1]) / Math.max(.001, p(i + 1)[0] - a[0]) * w, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * ta + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * tb; };
function loft(nu, nv, closed, at, paint) { // at(u, v) -> [x, y, z]; v runs round the ring
  const P = [], K = [], T = [], I = [], m = closed ? nv : nv + 1;
  for (let i = 0; i <= nu; i++) for (let j = 0; j < m; j++) { const p = at(i / nu, j / nv); P.push(...p); T.push(p[0] * .33 + .5, Math.abs(p[2]) * .3 + p[1] * .3); const c = paint ? paint(p, i / nu, j / nv) : [1, 1, 1]; K.push(...c); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
function merge(list) {
  const g = new THREE.BufferGeometry(), flat = list.map(x => x.index ? x.toNonIndexed() : x);
  for (const [n, k] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) { const a = new Float32Array(flat.reduce((s, x) => s + x.attributes.position.count * k, 0)); let o = 0; for (const x of flat) { a.set(x.attributes[n].array, o); o += x.attributes.position.count * k; } g.setAttribute(n, new THREE.BufferAttribute(a, k)); }
  return g;
}
const vary = (p, f) => grad(p[0] * f + 20, (p[1] + Math.abs(p[2]) * .7) * f + 20, 64);

/* ---------- shark ---------- */
const TOP = [[-2.75, .12], [-2.4, .14], [-1.8, .27], [-1, .57], [-.2, .84], [.6, .93], [1.4, .82], [1.9, .69], [2.4, .50], [2.8, .29], [3, .13], [3.08, .0]];
const BOT = [[-2.75, .11], [-2.4, .13], [-1.8, .25], [-1, .53], [-.2, .82], [.6, .90], [1.4, .76], [3, .5]];
const WID = [[-2.75, .13], [-2.4, .19], [-1.8, .24], [-1, .48], [-.2, .73], [.6, .83], [1.4, .77], [1.9, .67], [2.4, .50], [2.8, .30], [3, .15], [3.08, .01]];
const lip = x => mix(-.32, -.10, clamp((x - 1.3) / 1.75, 0, 1));
const SLATE = [.052, .068, .078], BELLY = [.47, .49, .47];
const hidePaint = p => { const n = vary(p, 2.2), line = p[1] + .20 + n * .30, k = smooth(-.05, .06, line), m = 1 + n * .55 + vary(p, 9) * .35; return SLATE.map((s, i) => mix(BELLY[i] * (1 + n * .15), s * m, k)); };
const wing = (span, chord, sweep, thick, col) => loft(16, 16, true, (u, v) => { // fin with a real foil section, along +y
  const c = chord(u), a = v * 2 * Math.PI, x = Math.cos(a), t = thick * c * (1 - u * .5); return [sweep(u) + x * c * .5, span * u, Math.sin(a) * t * (.35 + .65 * Math.sqrt(Math.max(0, (x + 1) / 2)))]; }, col);
const finCol = (p, u) => { const m = 1 + vary(p, 5) * .5 - u * .3; return SLATE.map(s => s * m); };
const pecCol = side => p => { const under = p[2] * side < 0; return under && p[1] < 1.35 ? BELLY.map(b => b * .85) : SLATE.map(s => s * .95); };
const place = (g, x, y, z, rx = 0, rz = 0, k = 1) => g.scale(k, k, k).rotateZ(rz).rotateX(rx).translate(x, y, z);
const bodyGeo = (() => {
  const parts = [loft(64, 44, true, (u, v) => { const x = mix(-2.75, 1.42, u), a = v * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a); return [x, s > 0 ? spline(TOP, x) * Math.pow(s, .94) : -spline(BOT, x) * Math.pow(-s, .88), spline(WID, x) * c]; }, hidePaint)];
  const tri = u => 1.15 * Math.pow(1 - u, .72) + .05;
  parts.push(place(wing(1.12, u => tri(u) * .95, u => -.62 * u - .25 * u * u, .11, finCol), .1, .82, 0));
  parts.push(place(wing(.22, u => .26 * (1 - u) + .04, u => -.2 * u, .12, finCol), -1.75, .24, 0));
  for (const s of [-1, 1]) {
    parts.push(place(wing(1.75, u => .78 * Math.pow(1 - u, .6) + .04, u => -.55 * u - .55 * u * u, .11, pecCol(s)), .62, -.42, s * .62, s * 1.98));
    parts.push(place(wing(.42, u => .4 * (1 - u) + .04, u => -.3 * u, .11, finCol), -1.35, -.33, s * .26, s * 2.4));
    for (let i = 0; i < 5; i++) { // gill slits
      const x0 = 1.27 - i * .135; parts.push(loft(12, 6, true, (u, v) => { const t = mix(-.52, .52, u), a = v * 6.283, w = .022 * Math.sin(Math.PI * clamp(u, .03, .97)); const x = x0 - .09 * (1 - t * t * 3) + Math.cos(a) * w, h = spline(TOP, x), y = t * h; return [x, y, s * (spline(WID, x) * Math.sqrt(Math.max(0, 1 - (y / h) ** 2)) + .004 + Math.sin(a) * .012)]; }, () => [.008, .010, .012]));
    }
    parts.push(loft(14, 8, true, (u, v) => { const a = v * 6.283; return [mix(-2.7, -1.9, u), Math.sin(a) * .03, s * (.13 + .10 * Math.sin(Math.PI * u) + Math.cos(a) * .05)]; }, finCol));
  }
  parts.push(place(wing(1.38, u => .62 * Math.pow(1 - u, .7) + .05, u => -.62 * u - .3 * u * u, .09, finCol), -2.7, .02, 0));
  parts.push(place(wing(1.12, u => .58 * Math.pow(1 - u, .7) + .05, u => -.45 * u - .25 * u * u, .09, finCol), -2.7, -.02, 0, Math.PI));
  return merge(parts);
})();
const HX = 1.38;
const GUM = [.42, .10, .10], RAW = [.20, .018, .020], DARK = [.012, .002, .003];
const flesh3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
function jawGeo(upper) {
  const parts = [], len = upper ? 1.70 : 1.30, rx = upper ? 1.14 : 1.06, rz = upper ? .62 : .57, half = x => upper ? spline(WID, x) * .985 : .635 * Math.pow(Math.max(0, 1 - (Math.max(0, x - 1.3) / 1.38) ** 2.4), .5);
  parts.push(loft(34, 30, false, (u, v) => { const x = mix(1.26, HX + len - .02, Math.pow(u, .8)), a = v * Math.PI, s = Math.sin(a), w = half(x), m = lip(x);
    return upper ? [x, m + (spline(TOP, x) - m) * Math.pow(s, .85), w * Math.cos(a)] : [x, m - .03 - (mix(.47, .10, Math.pow(u, 1.6))) * Math.pow(s, .7), w * Math.cos(a)]; }, hidePaint));
  // inside of the mouth, arched, red by the teeth and black toward the throat
  parts.push(loft(18, 20, false, (u, v) => { const x = mix(1.27, HX + len - .03, u), z = (v * 2 - 1) * half(x) * .985, d = 1 - (v * 2 - 1) ** 2; return [x, lip(x) + (upper ? 1 : -.7) * .26 * d * (1 - u * u) - (upper ? 0 : .03), z]; }, (p, u) => flesh3(DARK, RAW, smooth(.05, .8, u))));
  // swollen gum ridge, then two rows of blade teeth
  const arc = (b, k = 1) => { const x = 1.47 + rx * k * Math.cos(b); return [x, lip(x), rz * k * Math.sin(b)]; }, sg = upper ? -1 : 1;
  parts.push(loft(40, 10, true, (u, v) => { const b = mix(-1.5, 1.5, u), c = arc(b), a = v * 6.283, r = .062; return [c[0] + Math.cos(b) * Math.cos(a) * r, c[1] + sg * .015 + Math.sin(a) * r * 1.15, c[2] + Math.sin(b) * Math.cos(a) * r]; }, p => GUM.map(g => g * (1 + vary(p, 12) * .6))));
  for (const [row, n, size] of [[1, upper ? 22 : 24, upper ? .235 : .19], [.87, 19, .13]]) for (let i = 0; i < n; i++) {
    const b = mix(-1.42, 1.42, (i + .5) / n), c = arc(b, row), h = size * (.62 + .5 * Math.cos(b)) * rand(.88, 1.1), w = upper ? .062 : .042, up = -sg, lean = rand(-.12, .12), t = [-Math.sin(b), Math.cos(b)], o = [Math.cos(b), Math.sin(b)];
    parts.push(loft(5, 8, true, (u, v) => { const a = v * 6.283, e = (1 - Math.pow(u, 1.25)) * w * (row < 1 ? .8 : 1), al = Math.cos(a) * e + lean * u * h * .4, ou = Math.sin(a) * e * .36 - u * u * h * .16; return [c[0] + t[0] * al + o[0] * ou, c[1] + sg * (.03 + u * h), c[2] + t[1] * al + o[1] * ou]; }, (p, u) => [.92, .88 - .1 * (1 - u), .78 - .22 * (1 - u)]));
  }
  if (upper) for (const s of [-1, 1]) {
    const nx = 2.72; parts.push(place(tint(new THREE.SphereGeometry(.028, 8, 6).scale(1.8, .6, 1), [.01, .01, .01]), nx, .015, s * spline(WID, nx) * .97));
  }
  return merge(parts).translate(-HX, 0, 0);
}
const skinTex = (() => { // pores, blotches and old scars
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#ececec'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { const g = Math.floor(rand(170, 255)); x.fillStyle = `rgba(${g},${g},${g},.35)`; x.fillRect(rand(0, 512), rand(0, 512), rand(1, 5), 1); }
  for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(255,255,255,${rand(.3, .9)})`; x.lineWidth = rand(.6, 2); x.beginPath(); const a = rand(0, 512), b = rand(0, 512), d = rand(-60, 60); x.moveTo(a, b); x.quadraticCurveTo(a + d, b + rand(-10, 10), a + d * 1.5, b + rand(-30, 30)); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
})();
const sharkGeo = { body: bodyGeo, top: jawGeo(true), low: jawGeo(false), eye: new THREE.SphereGeometry(.082, 18, 14) };
const wetSkin = () => new THREE.MeshPhysicalMaterial({ vertexColors: true, side: 2, map: skinTex, bumpMap: skinTex, bumpScale: .012, roughness: .74, reflectivity: .22, metalness: 0, clearcoat: .14, clearcoatRoughness: .3, envMapIntensity: .75 });
const jawM = wetSkin(), eyeM = new THREE.MeshPhysicalMaterial({ color: 0x010101, roughness: .05, clearcoat: 1, envMapIntensity: 1.6 }), throatM = new THREE.MeshBasicMaterial({ color: new THREE.Color(.010, .001, .002) });
function makeShark() {
  const g = new THREE.Group(), swim = { value: 0 }, bm = wetSkin();
  bm.onBeforeCompile = s => { s.uniforms.swim = swim; s.vertexShader = 'uniform float swim;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;{float b=max(0.,1.1-position.x);transformed.z+=sin(swim+position.x*1.15)*b*b*.045;}'); };
  bm.customProgramCacheKey = () => 'swim';
  g.swim = swim; g.add(new THREE.Mesh(sharkGeo.body, bm));
  const jaw = geo => { const j = new THREE.Group(); j.position.x = HX; j.add(new THREE.Mesh(geo, jawM)); g.add(j); return j; };
  g.top = jaw(sharkGeo.top); g.low = jaw(sharkGeo.low);
  const throat = new THREE.Mesh(new THREE.CircleGeometry(.76, 28), throatM); throat.scale.y = .98; throat.rotation.y = Math.PI / 2; throat.position.x = 1.30; g.add(throat);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(sharkGeo.eye, eyeM), x = 2.02; e.position.set(x - HX, .17, s * (spline(WID, x) * .945 - .015)); g.top.add(e); }
  g.visible = false; scene.add(g); return g;
}
const sharkPool = [...Array(MAXSH)].map(makeShark);

/* ---------- surfer ---------- */
const surfer = new THREE.Group(); scene.add(surfer);
const boardM = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: 2, roughness: .38, envMapIntensity: .8, clearcoat: .7, clearcoatRoughness: .08 });
function outline(lives) { // half-width each side, with shark bites taken out
  const a = [], b = [], N = 90;
  for (let i = 0; i <= N; i++) {
    const t = i / N, w = .3 * Math.pow(Math.sin(Math.PI * Math.pow(mix(.05, 1, t), .85)), .62);
    const bite = (c, r) => { const d = (t - c) / r; return d * d < 1 ? .34 * Math.sqrt(1 - d * d) + .02 * Math.sin(i * 1.9) : 0; };
    a.push([t * 2.5 - 1.25, w - (lives < 3 ? bite(.2, .12) : 0)]); b.push([t * 2.5 - 1.25, -w + (lives < 2 ? bite(.72, .13) : 0)]);
  }
  return [...a, ...b.reverse()];
}
const boardGeos = [1, 1, 2, 3].map(l => { // domed deck, rolled rails, nose rocker
  const o = outline(l), n = o.length / 2, whole = outline(3), parts = [];
  parts.push(loft(n - 1, 28, true, (u, v) => {
    const i = Math.round(u * (n - 1)), x = o[i][0], hi = o[i][1], lo = o[2 * n - 1 - i][1], a = v * 6.2832, c = Math.cos(a), s = Math.sin(a), z = (hi + lo) / 2 + (hi - lo) / 2 * c;
    const th = .046 * Math.min(1, 6 * (1 - Math.abs(x) / 1.27) + .25); return [x, .04 + Math.sign(s) * Math.pow(Math.abs(s), .75) * th + (x > .3 ? (x - .3) ** 2 * .22 : 0) + (x < -.8 ? (x + .8) ** 2 * .15 : 0), -z];
  }, (p, u) => { const i = Math.round(u * (n - 1)), w = whole[i][1], z = Math.abs(p[2]) / Math.max(.02, w), cut = w - Math.min(o[i][1], -o[2 * n - 1 - i][1]) > .02 && (p[2] < 0 ? w - o[i][1] : w + o[2 * n - 1 - i][1]) > .02;
    const near = cut && Math.abs(-p[2] - (p[2] < 0 ? o[i][1] : o[2 * n - 1 - i][1])) < .07;
    if (near) return [.62, .47, .27]; if (Math.abs(p[2]) < .009) return [.20, .10, .04]; if (z > .80) return [.88, .42, .05]; if (p[0] > .45 && p[0] < .62) return [.62, .035, .025]; if (p[0] > .66 && p[0] < .72) return [.62, .035, .025]; return [.84, .82, .74]; }));
  if (l === 3 || l < 3) parts.push(loft(10, 12, false, (u, v) => [mix(-1.08, -.72, u), .098 + .012 * Math.sin(Math.PI * v) + (u < .12 ? .03 : 0), (v - .5) * .30 * (.7 + .3 * u) - (l < 3 ? -.05 : 0)], p => { const k = Math.sin(p[0] * 110) * Math.sin(p[2] * 110) > 0 ? .035 : .018; return [k, k, k]; }));
  for (const [x, z, k] of [[-1.0, 0, .9], [-.78, .15, 1], [-.78, -.15, 1]]) parts.push(place(wing(.2, u => .15 * (1 - u * .8), u => -.11 * u, .07, () => [.03, .03, .035]), x, .0, z, Math.PI, 0, k));
  return merge(parts);
});
const plank = new THREE.Mesh(boardGeos[3], boardM); surfer.add(plank);
const neoTex = skinTex.clone(); neoTex.repeat.set(5, 5); neoTex.needsUpdate = true;
const suit = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.014, .017, .022), roughness: .50, clearcoat: .35, clearcoatRoughness: .4, bumpMap: neoTex, bumpScale: .003, side: 2 });
const panel = suit.clone(); panel.color = new THREE.Color(.46, .025, .018);
const flesh = new THREE.MeshPhysicalMaterial({ color: C(0xb9794f), roughness: .42, clearcoat: .45, clearcoatRoughness: .3, side: 2 }), hairM = new THREE.MeshPhysicalMaterial({ color: C(0x7a5228), roughness: .7, clearcoat: .12, envMapIntensity: .5, side: 2 });
const limbs = {}, ball = new THREE.SphereGeometry(1, 20, 16);
// each limb is a muscle profile from joint a (+z) to joint b (-z)
const muscle = (pts, flat = 1) => loft(16, 16, true, (u, v) => { const r = spline(pts, u), a = v * 6.2832; return [Math.cos(a) * r, Math.sin(a) * r * flat, .5 - u]; });
const SHAPE = {
  thigh: muscle([[0, .112], [.3, .108], [.7, .080], [1, .064]]), shin: muscle([[0, .062], [.28, .071], [.6, .052], [.88, .036], [1, .040]]),
  arm: muscle([[0, .066], [.35, .058], [.75, .044], [1, .041]]), fore: muscle([[0, .042], [.25, .046], [.7, .031], [1, .024]])
};
for (const [n, geo, m, cap] of [['thighB', 'thigh', suit, .064], ['thighF', 'thigh', suit, .064], ['shinB', 'shin', suit, .038], ['shinF', 'shin', suit, .038], ['armB', 'arm', panel, .041], ['armF', 'arm', panel, .041], ['foreB', 'fore', suit, .025], ['foreF', 'fore', suit, .025]]) {
  const o = new THREE.Mesh(SHAPE[geo], m), k = new THREE.Mesh(ball, m); k.scale.setScalar(cap); const j = new THREE.Mesh(ball, m); j.scale.setScalar({ thigh: .111, arm: .068, shin: .063, fore: .041 }[geo]); o.cap = k; o.joint = j; surfer.add(o, k, j); limbs[n] = o;
}
const torso = new THREE.Mesh(loft(26, 26, true, (u, v) => { // hips, waist, ribs, shoulders; y up, z across, x is chest
  const a = v * 6.2832, w = spline([[0, .10], [.1, .150], [.32, .128], [.62, .165], [.82, .190], [.93, .135], [1, .058]], u), d = spline([[0, .09], [.12, .115], [.35, .092], [.68, .115], [.85, .092], [1, .055]], u), c = Math.cos(a), s = Math.sin(a);
  return [s * d * (s < 0 ? 1 - .22 * Math.exp(-c * c * 14) * smooth(.2, .6, u) : 1.05), u * .60 - .06, c * w]; }), suit); surfer.add(torso);
const zip = new THREE.Mesh(loft(12, 6, true, (u, v) => { const a = v * 6.2832; return [-.082 - .012 * Math.sin(u * 3.1) + Math.sin(a) * .006, .12 + u * .30, Math.cos(a) * .008]; }), panel); torso.add(zip);
const head = new THREE.Group(); surfer.add(head); {
  const add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); head.add(o); return o; };
  add(loft(22, 22, true, (u, v) => { const a = v * 6.2832, y = Math.cos(u * Math.PI), r = Math.sin(u * Math.PI), low = smooth(.1, -1, y), c = Math.cos(a), s = Math.sin(a); return [s * r * mix(.098, .076, low) + low * .022 + (s > .8 ? .012 * Math.exp(-((y + .12) ** 2) * 30) : 0), y * .128, c * r * mix(.080, .054, low)]; }), flesh);
  add(loft(14, 24, true, (u, v) => { const a = v * 6.2832, t = u * (Math.sin(a) > .3 ? .36 : .58) * Math.PI, r = Math.sin(t); return [Math.sin(a) * r * .106 - .006, Math.cos(t) * .137 + .003, Math.cos(a) * r * .088]; }), hairM);
  const locks = [];
  for (let i = 0; i < 92; i++) { // each lock runs from the crown down over the skull, then hangs or lifts in the wind
    const a = rand(.15, .85) * Math.PI * 2 + Math.PI / 2, side = Math.sin(a), start = rand(.02, .30), end = side > .1 ? rand(.42, .5) : rand(.60, .80), w = rand(.009, .020), twist = rand(-.35, .35), lift = rand(.0, .05), tone = rand(.45, 1.35);
    locks.push(loft(9, 5, true, (u, v) => { const t = mix(start, end, u) * Math.PI, b = a + twist * u, k = 1.02 + lift * u + .03 * Math.sin(u * 9 + i), r = Math.sin(t), q = v * 6.2832, wd = w * Math.pow(Math.sin(Math.PI * mix(.12, .97, u)), .6);
      const x = Math.sin(b) * r * .110 * k - .006 - (side < 0 ? u * u * .035 : 0), y = Math.cos(t) * .141 * k, z = Math.cos(b) * r * .091 * k; return [x + Math.cos(b) * Math.cos(q) * wd + Math.sin(b) * Math.sin(q) * wd * .45, y + (1 - r) * Math.sin(q) * wd * .5, z - Math.sin(b) * Math.cos(q) * wd + Math.cos(b) * Math.sin(q) * wd * .45]; }, () => [tone, tone * .96, tone * .88]));
  }
  const lockM = hairM.clone(); lockM.vertexColors = true; add(merge(locks), lockM);
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(.026, 10, 8).scale(.7, 1.15, .4), flesh, -.004, -.012, s * .079);
  add(new THREE.CylinderGeometry(.045, .058, .15, 14), flesh, -.018, -.15, 0);
}
const hands = [0, 1].map(() => { const h = new THREE.Group(), m = new THREE.Mesh(ball, flesh); m.scale.set(.032, .015, .048); h.add(m); for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(ball, flesh); f.scale.set(.0075, .0075, .036); f.position.set((i - 1.5) * .017, 0, -.07 + Math.abs(i - 1.5) * .006); f.rotation.y = -(i - 1.5) * .12; h.add(f); } const t = new THREE.Mesh(ball, flesh); t.scale.set(.009, .009, .03); t.position.set(.036, 0, -.018); t.rotation.y = -.7; h.add(t); surfer.add(h); return h; });
const footG = loft(12, 12, true, (u, v) => { const a = v * 6.2832, w = spline([[0, .012], [.12, .034], [.5, .034], [.8, .046], [1, .016]], u), h = spline([[0, .02], [.15, .05], [.4, .042], [.8, .018], [1, .008]], u); return [Math.cos(a) * w, Math.max(0, Math.sin(a) * h + h * .7), .07 - u * .23]; });
const feetM = [0, 1].map(() => { const f = new THREE.Mesh(footG, flesh); surfer.add(f); return f; });
const leash = new THREE.Mesh(new THREE.TorusGeometry(.046, .014, 8, 20).rotateX(Math.PI / 2), panel); surfer.add(leash);
const Zp = V(0, 0, 1), tmpA = V(), tmpB = V(), tmpC = V(), mat = new THREE.Matrix4();
function limb(n, a, b) { const o = limbs[n]; o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(Zp, tmpA.copy(a).sub(b).normalize()); o.scale.set(1, 1, a.distanceTo(b)); o.cap.position.copy(b); o.joint.position.copy(a); return o; }
function bend(a, b, la, lb, hint) { // elbow or knee position for fixed bone lengths
  const d = b.clone().sub(a), l = Math.min(d.length(), (la + lb) * .995); d.normalize(); const x = (la * la - lb * lb + l * l) / (2 * l), h = Math.sqrt(Math.max(0, la * la - x * x));
  return a.clone().addScaledVector(d, x).add(hint.clone().addScaledVector(d, -hint.dot(d)).normalize().multiplyScalar(h));
}
function pose(crouch, lean, arms, t) {
  const sway = Math.sin(t * 5) * .03, hip = V(-.08, .86 - crouch * .34, -lean * .10 + .07), neck = V(.12 + crouch * .16, hip.y + .50 - crouch * .09, hip.z - .08 - lean * .20);
  const fb = V(-.50, .13, .03), ff = V(.40, .13, -.02), across = V(-.38, 0, 1).normalize(), up = neck.clone().sub(hip).normalize();
  across.addScaledVector(up, -across.dot(up)).normalize(); const chest = up.clone().cross(across).normalize();
  mat.makeBasis(chest, up, across); torso.quaternion.setFromRotationMatrix(mat); torso.position.copy(hip);
  const hb = hip.clone().addScaledVector(across, .075).add(V(-.03, .01, 0)), hf = hip.clone().addScaledVector(across, -.075).add(V(.03, .01, 0));
  const kb = bend(hb, fb, .43, .42, V(.35, .3, -1)), kf = bend(hf, ff, .43, .42, V(.9, .4, -.7));
  limb('thighB', hb, kb); limb('thighF', hf, kf); limb('shinB', kb, fb); limb('shinF', kf, ff);
  feetM[0].position.set(-.50, .092, .03); feetM[1].position.set(.40, .092, -.02); feetM[0].rotation.y = .15; feetM[1].rotation.y = -.55; leash.position.set(-.50, .165, .03);
  const sB = neck.clone().addScaledVector(across, .165).addScaledVector(up, -.075), sF = neck.clone().addScaledVector(across, -.165).addScaledVector(up, -.075);
  const wB = sB.clone().add(V(-.22, -.03 + arms * .20 + sway, .40 + lean * .06)), wF = sF.clone().add(V(.30, -.10 + arms * .24 - sway, -.34 + lean * .06));
  const eB = bend(sB, wB, .28, .26, V(-.3, -1, 0)), eF = bend(sF, wF, .28, .26, V(-.2, -1, 0));
  limb('armB', sB, eB); limb('armF', sF, eF); const a = limb('foreB', eB, wB), b = limb('foreF', eF, wF);
  hands[0].quaternion.copy(a.quaternion); hands[0].position.copy(wB).add(tmpA.copy(wB).sub(eB).normalize().multiplyScalar(.03)); hands[1].quaternion.copy(b.quaternion); hands[1].position.copy(wF).add(tmpA.copy(wF).sub(eF).normalize().multiplyScalar(.03));
  head.position.copy(neck).addScaledVector(up, .19).add(V(.035, .02, 0)); head.rotation.set(-lean * .12, -.12 + lean * .2, -.12);
}
// spare board pickup
const spare = new THREE.Group(); { const m = new THREE.Mesh(boardGeos[3], boardM); m.scale.setScalar(1.25); const r = new THREE.Mesh(new THREE.TorusGeometry(1.6, .035, 8, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.9, .8) })); spare.add(m, r); spare.visible = false; scene.add(spare); }

surfer.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
sharkPool.forEach(g => { g.children[0].receiveShadow = true; for (const j of [g.top, g.low]) j.children[0].castShadow = j.children[0].receiveShadow = true; });
function orient(o, p, fwd, up) {
  const X = tmpA.copy(fwd).normalize(), Z = tmpB.crossVectors(X, up).normalize(), Y = tmpC.crossVectors(Z, X);
  mat.makeBasis(X, Y, Z); o.quaternion.setFromRotationMatrix(mat); o.position.copy(p);
}

/* ---------- spray particles ---------- */
const NP = 2600, pp = new Float32Array(NP * 3), pc = new Float32Array(NP * 4), ps = new Float32Array(NP), pv = new Float32Array(NP * 3), pl = new Float32Array(NP), pm = new Float32Array(NP), pg = new Float32Array(NP);
let pn = 0;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pc, 4)); pGeo.setAttribute('size', new THREE.BufferAttribute(ps, 1)); pGeo.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(NP).map((_, i) => i % 977), 1));
const pMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { k: { value: 600 }, n: { value: foamTex }, uSun: U.uSun },
  vertexShader: `attribute vec4 color;attribute float size,seed;uniform float k;uniform vec3 uSun;varying vec4 c;varying vec3 r;
  void main(){c=color;vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(size*(size<.22?.8:1.5)*k/max(-m.z,.1),k*.4);c.a*=smoothstep(1.5,5.,-m.z);
  float s=max(dot(normalize(position-cameraPosition),uSun),0.);c.rgb*=mix(vec3(.50,.60,.66),vec3(1.5,1.05,.70),s*s*s);
  float i=seed;r=vec3(fract(i*.6180),fract(i*.7549),size);}`,
  fragmentShader: `precision highp float;uniform sampler2D n;varying vec4 c;varying vec3 r;
  void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.,a=r.x*6.28;p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
  vec3 t=texture2D(n,p*.22+r.xy).rgb;float drops=smoothstep(.60,.86,texture2D(n,p*clamp(r.z*.55,.3,1.6)+r.yx).b+(t.g-.5)*.5)*smoothstep(.95,.1,d)*.7;
  float mist=smoothstep(.10,.75,(1.-d)*.9+(t.g-.5)*1.1)*smoothstep(1.,.45,d)*.5;
  float al=c.a*(r.z<.22?smoothstep(1.,.4,d):max(mist,drops));if(al<.01)discard;gl_FragColor=vec4(c.rgb,al);}`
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
  S.lives--; S.safe = 2; S.hurt = 1; S.shake = 1; S.combo = 0; S.cause = cause; FX.wet = 1; crown(surfer.position, V(0, 1, 0), 1.7); drawBoard(); sfx.bite(); sfx.splash();
  burst(surfer.position, 45, V(0, 1, 0), 7, [.30, .008, .012], .45); burst(surfer.position, 40, V(0, 1, 0), 9);
  if (S.lives <= 0) die(); else toast(cause === 'foam' ? 'Foam ball got you' : pick(['Chomp', 'Board bitten', 'That was your fin']), true);
}
function die() {
  S.mode = 'dead'; S.deadT = 0; surfer.visible = false; burst(surfer.position, 90, V(0, 1, 0), 10, [.32, .008, .010], .7);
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
      if (k > 0 && !s.broke) { s.broke = 1; const q = surf(s.x, s.u, s.at); crown(q.p, q.n, big ? 3.2 : 1.8); burst(q.p, big ? 90 : 26, q.n, big ? 20 : 11, undefined, big ? 1.5 : .6); sfx.splash(); if (big) { sfx.meg(); S.shake = 1.2; FX.wet = 1; } }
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
        if (S.vh < 0 && S.h < s.h + 2) { s.done = true; s.stomped = 1; S.vh = 10.5; S.stomps++; burst(s.at.p, 40, s.at.n, 9); sfx.splash(); crown(s.at.p, s.at.n, 1.6); FX.slow = .5; FX.wet = Math.max(FX.wet, .6); award(400, 'Shark stomp'); }
      } else if (S.h < s.h + 1.6 * s.size && S.safe <= 0) { s.done = true; hurt(s, s.kind); }
    }
    if (s.stomped) { s.sink = (s.sink || 0) + dt; s.h -= s.sink * 9; }
    if (!s.done && S.mode === 'play' && (s.kind === 'chaser' ? s.t > 4.15 : s.x < -4)) { s.done = true; if (s.kind === 'meg') award(1500, 'Escaped the megalodon'); else if (s.near < 4.2) { if (s.near < 2.6) { FX.wet = Math.max(FX.wet, .5); FX.flash = .5; hiss(700, .4, .5); } award(100, s.near < 2.6 ? 'By a toenail' : 'Close call'); } }
    surf(s.x, s.u, s.at); const m = s.mesh, a = s.at, p = a.p.clone().addScaledVector(a.n, s.h * (s.kind === 'meg' ? 1 : s.size));
    const pitch = clamp(vh * .13, -1.1, 1.1), roll = Math.sin(s.t * 3 + s.ph) * .12;
    orient(m, p, V(dir, 0, 0).addScaledVector(a.n, pitch), a.n.clone().addScaledVector(a.t, roll));
    m.swim.value = s.t * 9 + s.ph; const snap = s.open > .6 ? Math.sin(s.t * 16) * .1 : 0;
    m.top.rotation.z = s.open * .45 + snap; m.low.rotation.z = -s.open * .72 - snap;
    if (s.kind !== 'meg' && s.h > -1 && Math.random() < .7) puff(p.x + a.n.x + rand(-1, 1), p.y + a.n.y * .7, p.z + a.n.z * .7, S.speed * .4, 1.5 + a.n.y * 2, a.n.z * 2, .45, .5);
    if (s.h > .2) for (let j = 0; j < (s.kind === 'meg' ? 7 : 3); j++) puff(p.x + rand(-1.6, 1.6) * s.size, p.y + rand(-.6, .5) * s.size, p.z + rand(-.8, .8) * s.size, S.speed * .5, rand(-3, 0), rand(-1, 1), j ? rand(.05, .14) : rand(.15, .3) * s.size, rand(.4, .9), j ? GLINT : undefined, 14); // water pouring off the body
    if (s.x < -24 || s.t > 14 || (s.kind === 'chaser' && s.t > 5.6)) { m.visible = false; sharks.splice(i, 1); }
  }
  U.uSh.value.forEach((v, i) => { U.uShDir.value[i] = sharks[i] && sharks[i].kind === 'chaser' ? 1 : -1;
    const s = sharks[i], b = marks[i]; let show = false;
    if (s && !s.stomped) {
      const lurk = s.kind === 'leaper' || s.kind === 'meg'; v.set(s.at.p.x, s.at.p.y, s.at.p.z, (s.kind === 'meg' ? 3.1 : 1.15 * s.size) * (lurk && s.warn ? -1 : 1));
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
  Object.assign(S, { mode: 'play', L: 16, u: .5, vu: 0, h: 0, vh: 0, air: false, spin: 0, spun: 0, lead: 24, lives: 3, score: 0, combo: 0, set: 1, setT: 0, safe: 1, shake: 0, spawnT: 1.2, stomps: 0, barrel: 0, hurt: 0, slow: 1, meg: false });
  for (const k in keys) keys[k] = 0; Object.assign(FX, { wet: .4, slow: 0, rush: 0, tube: 0, flash: 0 }); drawBoard(); waveText(); show(true); toast('Ride');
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
let trackD = 0;
const here = spot();
/* ---------- surfing effects ---------- */
const FX = { wet: 0, slow: 0, rush: 0, tube: 0, carved: 0, flash: 0 };
// rings of foam that spread from every splash
let ringN = 0;
function ring(p, size) { const v = U.uRing.value[ringN = (ringN + 1) % 6]; v.set(p.x, p.y, p.z, .01); U.uRingS.value[ringN] = size; }
// a thin sheet of water thrown off the rail: each node remembers where and how hard it was thrown
const SN = 40, SR = 7, sheet = [...Array(SN)].map(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, k: 0, t: 9 }));
const sPos = new Float32Array(SN * SR * 3), sDat = new Float32Array(SN * SR * 4), sheetGeo = new THREE.BufferGeometry(); let sheetT = 0, sheetId = 0;
{
  const idx = []; for (let i = 0; i < SN - 1; i++) for (let j = 0; j < SR - 1; j++) { const a = i * SR + j, b = a + SR; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  sheetGeo.setIndex(idx); sheetGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage)); sheetGeo.setAttribute('d', new THREE.BufferAttribute(sDat, 4).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.Mesh(sheetGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { n: { value: foamTex }, uSun: U.uSun },
    vertexShader: 'attribute vec4 d;varying vec4 c;varying vec3 p;void main(){c=d;p=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `precision highp float;uniform sampler2D n;uniform vec3 uSun;varying vec4 c;varying vec3 p;
    void main(){ // c: along, up, age, strength
      float a=texture2D(n,vec2(c.x*.11,c.y*.16+c.x*.05)).g,b=texture2D(n,vec2(c.x*.42,c.y*.55)).r,f=texture2D(n,vec2(c.x*.9,c.y*1.3)).b;
      float tear=a*.5+b*.35+f*.25,need=.25+c.y*.22+c.z*.52;
      float al=smoothstep(need,need+.16,tear)*c.w*smoothstep(1.,.75,c.y)*smoothstep(0.,.16,c.y+(b-.4)*.2)*smoothstep(2.5,8.,length(p-cameraPosition));
      float s=max(dot(normalize(p-cameraPosition),uSun),0.);
      vec3 col=mix(vec3(.10,.36,.36),vec3(.82,.88,.88),smoothstep(.40,.68,tear+c.y*.2));
      col*=mix(vec3(.75,.82,.88),vec3(2.1,1.5,.95),s*s*s);
      if(al<.01)discard;gl_FragColor=vec4(col,al*.92);}`
  })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
}
function stepSheet(dt) {
  const hard = S.air || S.mode === 'dead' ? 0 : smooth(.12, .85, Math.abs(S.lean)) + FX.rush * .25;
  for (const n of sheet) { n.t += dt; n.x -= S.speed * .42 * dt; }
  const put = n => { // off the outside rail, up and away from the turn
    const side = Math.sign(S.lean || 1), pw = 4 + hard * 9.5; n.x = here.p.x - 1.0; n.y = here.p.y + here.t.y * side * -.25; n.z = here.p.z + here.t.z * side * -.25;
    n.vx = 0; n.vy = here.n.y * pw + here.t.y * side * pw * 1.05 + 1.5 * hard; n.vz = here.n.z * pw + here.t.z * side * pw * 1.05; n.k = Math.min(1, hard); n.t = 0; };
  sheetT += dt; while (sheetT > .02) { sheetT -= .02; sheet.unshift(sheet.pop()); put(sheet[0]); sheetId++; } put(sheet[0]);
  for (let i = 0; i < SN; i++) { const n = sheet[i], t = n.t; for (let j = 0; j < SR; j++) {
    const f = j / (SR - 1), o = (i * SR + j) * 3, e = (i * SR + j) * 4;
    sPos[o] = n.x - f * t * 2; sPos[o + 1] = n.y + n.vy * f * t - 8 * f * t * t; sPos[o + 2] = n.z + n.vz * f * t;
    sDat[e] = (sheetId - i) * .55; sDat[e + 1] = f; sDat[e + 2] = clamp(t / .75, 0, 1); sDat[e + 3] = n.k * smooth(0, .05, t) * smooth(.75, .45, t); } }
  sheetGeo.attributes.position.needsUpdate = sheetGeo.attributes.d.needsUpdate = true;
}
const GLINT = [2.6, 2.1, 1.5];
function crown(p, n, size) { // splash that opens like a crown
  ring(p, size); for (let i = 0; i < 46 * size; i++) { const a = rand(0, 6.283), out = rand(2, 5) * size, up = rand(3, 8) * size, cx = Math.cos(a), cz = Math.sin(a);
    puff(p.x + cx * .5, p.y + .1, p.z + cz * .5, S.speed * .75 + cx * out, n.y * up + rand(0, 2), n.z * up + cz * out, i % 3 ? rand(.05, .16) : rand(.4, .9) * size, rand(.5, 1), i % 3 ? GLINT : undefined, 13); } }
function stepFX(dt, sy) {
  const play = S.mode === 'play', c = curlAt(0);
  FX.wet = Math.max(0, FX.wet - dt * .32); FX.flash = Math.max(0, FX.flash - dt * 2.2);
  FX.rush += ((play && sy > 0 ? .8 : 0) + smooth(.3, .8, -S.vu) * .6 - FX.rush) * dt * 3.5;
  U.uRing.value.forEach(v => { if (v.w > 0) { v.w += dt; v.x -= S.speed * .8 * dt; if (v.w > 1.3) v.w = 0; } });
  if (play) {
    if (S.lead < 16) { FX.tube += dt; FX.wet = Math.max(FX.wet, smooth(13, 6, S.lead) * .6); }
    else if (S.lead > 19) { // the barrel spits you out in a blast of mist
      if (FX.tube > 1.6) { hiss(900, 1.3, .8); tone(90, 40, .7, .35); FX.wet = 1; FX.flash = 1; S.shake = Math.max(S.shake, .5);
        for (let i = 0; i < 190; i++) { const a = rand(0, 6.283), r = rand(1, 6); puff(rand(-16, -7), 4.5 + Math.sin(a) * r * .7, here.p.z + 2 + Math.cos(a) * r, S.speed + rand(14, 34), rand(-1, 3), rand(-3, 3), i % 4 ? rand(.6, 2) : rand(.05, .14), rand(.6, 1.3), i % 4 ? undefined : GLINT, 3); } }
      FX.tube = 0; }
  }
  if (S.mode !== 'dead') {
    const k = Math.abs(S.lean);
    if (!S.air) for (let i = 0; i < 2 + k * 5; i++) { const side = Math.sign(S.lean || 1), pw = rand(2, 5 + k * 8); // sunlit droplets
      puff(here.p.x - 1 + rand(-.4, .3), here.p.y + .15, here.p.z, S.speed * rand(.3, .7), here.n.y * pw + here.t.y * side * pw * .6 + rand(0, 2), here.n.z * pw + here.t.z * side * pw * .6 + rand(-1, 1), rand(.035, .10), rand(.3, .8), GLINT, 14); }
    if (S.air && Math.random() < .8) puff(surfer.position.x - rand(.2, 1.4), surfer.position.y, surfer.position.z + rand(-.3, .3), S.speed * .5, rand(-1, 1), rand(-1, 1), rand(.05, .3), rand(.3, .7), Math.random() < .5 ? GLINT : undefined, 12); // drips off the board
    if (c > .62 && !S.air && S.u > .2 && S.u < .8) { // trailing hand cuts a line in the wall
      const h = surf(-.35, S.u + 1.45 / S.L, spot()); for (let i = 0; i < 3; i++) puff(h.p.x, h.p.y + h.n.y * .2, h.p.z + h.n.z * .2, S.speed * rand(.4, .7), rand(0, 2.5), h.n.z * rand(1, 4), rand(.06, .28), rand(.25, .6), i ? undefined : GLINT, 12); }
    if (k > .75 && FX.carved <= 0 && play && !S.air) { FX.carved = .7; hiss(2600, .45, .28); } FX.carved -= dt;
  }
  // light turns green and dim inside the tube
  sunLight.intensity = mix(1.75, .75, c); fillLight.intensity = mix(.75, 1.25, c); fillLight.color.setRGB(mix(.62, .22, c), mix(.82, .95, c), mix(1, .82, c));
  sunLight.target.position.copy(surfer.position); sunLight.position.copy(surfer.position).addScaledVector(SUN, 40);
  stepSheet(dt);
  gulls.forEach((g, i) => { const a = S.t * g.w + g.a; g.o.position.set(g.x + Math.cos(a) * g.r, g.y + Math.sin(a * 2) * 3, g.z + Math.sin(a) * g.r); g.o.rotation.y = -a - Math.PI; const f = Math.sin(S.t * g.f + i) * (Math.sin(S.t * .7 + i * 2) > -.2 ? .55 : .1) + .12; g.o.children[0].rotation.x = -f; g.o.children[1].rotation.x = f; });
}
const gulls = (() => {
  const wingG = s => loft(8, 8, true, (u, v) => { const a = v * 6.283, c = .30 * Math.pow(1 - u, .55) + .015; return [Math.cos(a) * c * .5 - u * u * .42 + Math.sin(u * 3) * .10, Math.sin(a) * .025 * (1 - u) + Math.sin(u * 2.6) * .14, s * u * 1.15]; }, (p, u) => u > .82 ? [.03, .03, .035] : [.55, .56, .58]);
  const bodyG = loft(12, 10, true, (u, v) => { const a = v * 6.283, r = .115 * Math.pow(Math.sin(Math.PI * mix(.04, .97, u)), .8); return [mix(-.5, .45, u), Math.sin(a) * r, Math.cos(a) * r]; }, (p, u) => u > .97 ? [.6, .3, .03] : [.75, .75, .74]);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: 2 }), L = wingG(1), R = wingG(-1);
  return [...Array(9)].map((_, i) => { const o = new THREE.Group(); o.add(new THREE.Mesh(L, m), new THREE.Mesh(R, m), new THREE.Mesh(bodyG, m)); o.scale.setScalar(1.5); scene.add(o); return { o, x: rand(45, 120), y: rand(17, 34), z: rand(5, 60), r: rand(8, 22), w: rand(.15, .3), f: rand(6, 9), a: rand(0, 6) }; });
})();

const camP = V(0, 5, 8), camL = V(8, 3, 0), camU = V(0, 1, 0);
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
  if (S.u > .97) { if (!S.air && open && S.vu > .4) { S.air = true; S.vh = 15; S.spun = 0; S.lip = 1; S.vu = -.3; sfx.jump(); burst(surfer.position, 35, here.n, 9); crown(here.p, here.n, 1.3); FX.slow = .55; } S.u = .97; S.vu = Math.min(S.vu, 0); }
  wantJump -= dt;
  if (wantJump > 0 && !S.air && play) { wantJump = 0; S.air = true; S.vh = 10.5; S.spun = 0; S.lip = 0; sfx.jump(); crown(here.p, here.n, .7); }
  if (S.air) {
    S.h += S.vh * dt; S.vh -= 23 * dt; const r = (S.lip ? sx || 1 : 0) * 8 * dt; S.spin += r; S.spun += Math.abs(r);
    if (S.h <= 0) { S.h = 0; S.air = false; crown(here.p, here.n, S.lip ? 1.5 : 1); if (S.lip) { FX.wet = Math.max(FX.wet, .7); S.shake = Math.max(S.shake, .45); } hiss(1100, .3, .35); if (play && S.lip) { const d = Math.max(180, Math.round(S.spun / Math.PI) * 180); award(d, `${d} air`); } }
  } else { const w = Math.round(S.spin / Math.PI / 2) * Math.PI * 2; S.spin += (w - S.spin) * Math.min(1, dt * 12); }
  surf(0, S.u, here); trackD += S.speed * dt; while (trackD > TRACK) { trackD -= TRACK; track.copyWithin(1, 0); track[0] = S.air ? -9 : S.u; }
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
  if (!S.air && S.mode !== 'dead') for (let i = 0; i < 6; i++) { const k = .6 + Math.abs(S.lean) * 2.2, s = Math.sign(S.lean || 1) * .3; puff(here.p.x - 1.1 + rand(-.5, .3), here.p.y + .1, here.p.z, S.speed * rand(.45, .8), here.n.y * k * 2.2 + here.t.y * s * k * 6 + rand(0, 1.5), here.n.z * k * 2.2 + here.t.z * s * k * 6 + rand(-.6, .6), rand(.05, .30) * (1 + Math.abs(S.lean)), rand(.3, .65)); }
  for (let i = 0; i < 9; i++) { const t = pick(tips); if (t.p.x > 70) continue;
    if (t.land > .4 && Math.random() < .5) puff(t.p.x, rand(0, 1.5), t.p.z + rand(-1, 3), S.speed * .8, rand(3, 9), rand(-2, 5), rand(.8, 2.4), rand(.5, 1.1), undefined, 12);
    else if (t.c > .1 && t.c < .95) puff(t.p.x + rand(-1, 1), t.p.y, t.p.z, S.speed * .7 + rand(-3, 2), rand(-1, 3), rand(-7, 1), rand(.3, 1.3), rand(.5, 1.3), undefined, 5); }
  stepFX(dt, sy); stepParticles(dt); shapeWave();
  // camera rides behind, tucked inside the barrel
  const k = 1 - Math.exp(-dt * 7), tube = curlAt(-8), tall = innerWidth < innerHeight ? 1.25 : 1;
  const base = surf(-8.2, clamp(S.u, -.1, .9), spot()), cp = base.p.addScaledVector(base.n, mix(3.6, 2.9, tube) * tall).add(V(-1.2 * tall, .9, mix(2.4, .6, tube))); cp.y = Math.max(cp.y, 2.2);
  camP.lerp(cp, k); camL.lerp(here.p.clone().addScaledVector(here.n, 1.3 + S.h * .4).add(V(9, .5, 0)), k); camU.lerp(V(0, 1, 0).addScaledVector(here.n, .35), k);
  camera.position.copy(camP); S.shake = Math.max(0, S.shake - dt * 1.6);
  if (!calm) { const a = S.shake * .45 + smooth(12, 5, S.lead) * .07; camera.position.add(V(0, rand(-a, a), rand(-a, a))); }
  camera.up.copy(camU).normalize(); if (!calm) camera.up.z += S.lean * .17 + (S.air ? Math.sin(S.spin) * .06 : 0); camera.lookAt(camL);
  const fov = (innerWidth < innerHeight ? 84 : 68) + (calm ? 0 : (S.speed - 25) * .7 + FX.rush * 5 - (FX.slow > 0 ? 5 : 0)); if (Math.abs(fov - camera.fov) > .05) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
  U.uT.value = S.t; U.uDist.value = S.dist % WRAP; U.uFlow.value = (S.t * 5) % WRAP;
  U.uMe.value.set(here.p.x - .35, here.p.y, here.p.z, S.mode === 'dead' ? 0 : S.air ? Math.max(0, 1 - S.h * .5) : 1); U.uL.value = S.L;
  // sound follows danger
  if (ac && roar) {
    roar.f.frequency.value = mix(240, 900, curlAt(0)); roar.g.gain.value = mix(.25, .6, curlAt(0));
    const d = play ? Math.min(99, ...sharks.filter(s => !s.done).map(s => s.kind === 'chaser' ? 12 : Math.abs(s.x))) : 99;
    if ((beatT -= dt) < 0 && d < 80) { sfx.beat(mix(.7, .2, d / 80)); beatT = mix(.42, 1.1, d / 80); }
  }
}
/* ---------- film pass: glow, sun rays, tone curve ---------- */
const gl2 = renderer.capabilities.isWebGL2, hdr = gl2 && !!renderer.extensions.get('EXT_color_buffer_float');
const rtOpt = { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const film = gl2 ? new THREE.WebGLMultisampleRenderTarget(4, 4, rtOpt) : new THREE.WebGLRenderTarget(4, 4, rtOpt), small = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, { ...rtOpt, depthBuffer: false }));
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; flat.add(quad);
const pass = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'precision highp float;varying vec2 v;' + frag });
const P = {
  bright: pass('uniform sampler2D a;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==2?-1.:1.,i<2?-1.:1.);c+=min(texture2D(a,v+o*px).rgb,vec3(6.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.75,1.7,l),1.);}', { a: { value: null }, px: { value: new THREE.Vector2() } }),
  blur: pass('uniform sampler2D a;uniform vec2 px;void main(){vec3 c=texture2D(a,v).rgb*.196;c+=(texture2D(a,v+px*1.41).rgb+texture2D(a,v-px*1.41).rgb)*.297;c+=(texture2D(a,v+px*3.29).rgb+texture2D(a,v-px*3.29).rgb)*.094;c+=(texture2D(a,v+px*5.2).rgb+texture2D(a,v-px*5.2).rgb)*.011;gl_FragColor=vec4(c,1.);}', { a: { value: null }, px: { value: new THREE.Vector2() } }),
  rays: pass('uniform sampler2D a;uniform vec2 s;void main(){vec2 d=(s-v)/26.;vec2 p=v+d*fract(sin(dot(v,vec2(12.99,78.23)))*43758.5);vec3 c=vec3(0.);float w=1.;for(int i=0;i<24;i++){c+=texture2D(a,p).rgb*w;p+=d;w*=.95;}gl_FragColor=vec4(c/24.,1.);}', { a: { value: null }, s: { value: new THREE.Vector2() } }),
  out: pass(`uniform sampler2D a,b,c,r;uniform float ray,t,asp,wet,rush,flash;
  vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  float h1(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
  vec2 lens(vec2 u,float n,float sl){ // water drops on the glass, bending the picture behind them
    vec2 g=u*n;g.y+=t*sl*(.4+h1(vec2(floor(g.x),3.)));vec2 i=floor(g),p=fract(g)-.5;float r=h1(i),q=h1(i+17.3),w=h1(i+5.1);
    p-=(vec2(r,q)-.5)*.5;float R=.07+.17*w,on=smoothstep(1.-wet*.55,1.08-wet*.55,h1(i+9.7)),d=length(p*vec2(1.,.82));
    return p*smoothstep(R,R*.55,d)*on;}
  void main(){vec2 mid=v-vec2(.47,.46);vec2 o=vec2(0.);
    if(wet>.01){vec2 u=vec2(v.x*asp,v.y);o=lens(u,6.,.10)*.34+lens(u+4.7,13.,.05)*.20;o*=smoothstep(.12,.42,length(mid));}
    vec2 w=v-o;float edge=smoothstep(.16,.75,length(mid));vec3 k=vec3(0.);
    float sp=(rush*.065+flash*.05)*edge,fr=.0022*edge;
    if(sp>.002){float j=h1(v*713.+fract(t));for(int i=0;i<9;i++){k+=min(texture2D(a,w-mid*sp*(float(i)+j)/9.).rgb,vec3(4.));}k/=9.;}
    else k=vec3(texture2D(a,w-mid*fr).r,texture2D(a,w).g,texture2D(a,w+mid*fr).b);
    k+=vec3(.9,.95,1.)*dot(o,vec2(-.3,1.))*2.2;k*=1.+flash*.16;
    k+=texture2D(b,v).rgb*.14+texture2D(c,v).rgb*.13+texture2D(r,v).rgb*ray*vec3(1.,.8,.58);
    vec2 q=(v-.5)*vec2(min(asp,1.6),1.);k*=1.-dot(q,q)*.42;k=aces(k*.98);k=pow(k,vec3(1./2.2));k=mix(k,k*k*(3.-2.*k),.22);float lu=dot(k,vec3(.3,.59,.11));k=mix(vec3(lu),k,1.10);k+=vec3(-.012,.004,.014)*(1.-lu)+vec3(.014,.004,-.014)*lu;
    k+=(fract(sin(dot(v*917.+fract(t)*31.,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;gl_FragColor=vec4(k,1.);}`, { a: { value: film.texture }, b: { value: small[0].texture }, c: { value: small[2].texture }, r: { value: small[1].texture }, ray: { value: 0 }, wet: { value: 0 }, rush: { value: 0 }, flash: { value: 0 }, t: { value: 0 }, asp: { value: 1 } })
};
let fancy = true;
function run(m, src, dst) { if (src) { m.uniforms.a.value = src.texture; if (m.uniforms.px) m.uniforms.px.value.set(1 / src.width, 1 / src.height); } quad.material = m; renderer.setRenderTarget(dst); renderer.render(flat, flatCam); }
function blur(a, b) { P.blur.uniforms.a.value = a.texture; P.blur.uniforms.px.value.set(1 / a.width, 0); quad.material = P.blur; renderer.setRenderTarget(b); renderer.render(flat, flatCam); P.blur.uniforms.a.value = b.texture; P.blur.uniforms.px.value.set(0, 1 / a.height); renderer.setRenderTarget(a); renderer.render(flat, flatCam); }
function draw() {
  renderer.setRenderTarget(film); renderer.render(scene, camera);
  run(P.bright, film, small[0]);
  const sp = tmpA.copy(SUN).multiplyScalar(1000).add(camera.position).project(camera), seen = sp.z < 1 ? smooth(1.7, .7, Math.max(Math.abs(sp.x), Math.abs(sp.y))) : 0;
  P.out.uniforms.ray.value = fancy ? seen * .26 : 0;
  blur(small[0], small[1]); run(P.blur, small[0], small[2]); blur(small[2], small[3]); blur(small[2], small[3]);
  if (fancy && seen > 0) { P.rays.uniforms.s.value.set(sp.x * .5 + .5, sp.y * .5 + .5); run(P.rays, small[0], small[1]); }
  P.out.uniforms.wet.value = calm ? 0 : FX.wet; P.out.uniforms.rush.value = calm ? 0 : FX.rush; P.out.uniforms.flash.value = calm ? 0 : FX.flash;
  P.out.uniforms.a.value = film.texture; P.out.uniforms.t.value = S.t; P.out.uniforms.asp.value = camera.aspect; quad.material = P.out; renderer.setRenderTarget(null); renderer.render(flat, flatCam);
}

let last = 0, hudT = 0, slowFrames = 0;
function frame(now) {
  requestAnimationFrame(frame); let real = (now - last) / 1000; last = now; if (real > .25) real = .016;
  if (real > .03) { if (++slowFrames > 50 && ratio > .8) { ratio = Math.max(.8, ratio * .75); slowFrames = 0; if (ratio < 1.1) { fancy = false; sunLight.castShadow = false; } resize(); } } else slowFrames = Math.max(0, slowFrames - 1);
  if (S.mode === 'pause') return;
  let dt = Math.min(real, .1); if (S.mode === 'dead') { S.deadT += dt; dt *= .3; if (S.deadT > 1.7) gameOver(); }
  if (FX.slow > 0) { FX.slow -= real; if (!calm && S.mode === 'play') dt *= .42; }
  while (dt > 0) { step(Math.min(dt, .034)); dt -= .034; }
  S.hurt = Math.max(0, S.hurt - real * 1.4); $('hurt').style.opacity = S.mode === 'dead' ? .8 : S.hurt; $('spray').style.opacity = S.mode === 'play' ? smooth(12, 5, S.lead) * .95 : 0;
  if (S.mode === 'play' && (hudT -= real) < 0) { hudT = .07; $('score').textContent = Math.floor(S.score).toLocaleString(); $('mult').textContent = 'x' + mult(); $('you').style.left = clamp((S.lead - 2) / 35 * 100, 0, 100) + '%'; waveText(); }
  draw();
}
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); const w = Math.max(2, Math.floor(innerWidth * ratio)), h = Math.max(2, Math.floor(innerHeight * ratio)); film.setSize(w, h); small.forEach((t, i) => t.setSize(Math.ceil(w / (i < 2 ? 4 : 12)), Math.ceil(h / (i < 2 ? 4 : 12)))); pMat.uniforms.k.value = innerHeight * ratio * .7; }
addEventListener('resize', resize); resize(); drawBoard();
for (let i = 0; i < 40; i++) step(.03);
spawn('cruiser', { x: 60, u: .3 });
window.jawbreak = { S, FX, step, spawn, sharks, render: draw };
requestAnimationFrame(t => { last = t; frame(t); });
}
