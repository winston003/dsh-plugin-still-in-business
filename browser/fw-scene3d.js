// Layer 3c (3D Scene): Three.js office & street renderer.
// =====================================================================
// 3D WORLD (three.js). Same palette and chunky shapes as the pixel office.
// =====================================================================
let gl = null;
try { gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }); } catch { gl = null; }
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, .5, 400);
const world = new THREE.Group(), chars = new THREE.Group(), ghostG = new THREE.Group();
scene.add(world, chars, ghostG);
const SKY = new THREE.Color('#9cc7e8');
scene.background = SKY.clone(); scene.fog = new THREE.Fog('#a9cfe9', 90, 190);
const hemi = new THREE.HemisphereLight('#e2f0ff', '#8a7660', .72); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', .78);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006;
scene.add(sun, sun.target);
if (gl) {
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  // if the GPU resets, three.js restores the context; we just rebuild the office
  gl.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); });
  gl.domElement.addEventListener('webglcontextrestored', () => { worldDirty = true; });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('scene').appendChild(gl.domElement);
} else document.getElementById('scene').innerHTML = '<div id="nogl"><p><b>The 3D view is turned off in this browser.</b><br>Close every browser window and open the game again. If it still fails, turn on hardware acceleration in the browser settings. The menus and the simulation still work.</p></div>';
function applyGfx() {
  ui.gfx ||= matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
  sun.castShadow = ui.gfx === 'high';
  if (gl) { gl.setPixelRatio(ui.gfx === 'high' ? Math.min(devicePixelRatio || 1, 2) : 1); resize(); }
}
function resize() { if (!gl) return; gl.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); document.documentElement.style.setProperty('--tbh', tbBottom() + 'px'); }
addEventListener('resize', resize); resize();

// ---------- building blocks ----------
const MATS = {};
const mat = c => MATS[c] || (MATS[c] = new THREE.MeshLambertMaterial({ color: c }));
const basic = c => MATS['b' + c] || (MATS['b' + c] = new THREE.MeshBasicMaterial({ color: c }));
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(.5, .5, 1, 14), SPH = new THREE.SphereGeometry(.5, 12, 10), CONE = new THREE.ConeGeometry(.5, 1, 14);
let owned = [];   // textures/materials made per build, disposed on rebuild
function mesh(geo, parent, w, h, d, m, x, y, z, cast = true) {   // y = bottom of the shape
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  o.scale.set(w, h, d); o.position.set(x, y + h / 2, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}
const box = (p, w, h, d, m, x, y, z, cast) => mesh(BOX, p, w, h, d, m, x, y, z, cast);
const cyl = (p, r, h, m, x, y, z) => mesh(CYL, p, r * 2, h, r * 2, m, x, y, z);
function canvasTex(w, h, draw, pixel = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (pixel) t.magFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.userData = { c, g }; owned.push(t); return t;
}
function floorTex(kind, rx, ry) {   // one 2×2-tile swatch, same colors as the pixel floors
  const t = canvasTex(48, 48, g => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const X = x * 24, Y = y * 24, F = (c) => { g.fillStyle = c; };
      if (kind === 'concrete') { F((x + y) % 2 ? '#a6a6a0' : '#9d9d97'); g.fillRect(X, Y, 24, 24); F('#8d8d87'); if (x === y) g.fillRect(X + 7, Y + 10, 6, 3); }
      else if (kind === 'wood') { F(y % 2 ? '#c4955f' : '#cc9e6b'); g.fillRect(X, Y, 24, 24); F('#b0834f'); g.fillRect(X, Y + 23, 24, 1); if ((x + y) % 2) g.fillRect(X, Y, 1, 24); }
      else if (kind === 'parquet') { F((x + y) % 2 ? '#7a5134' : '#86593a'); g.fillRect(X, Y, 24, 24); F('#5e3d27'); if ((x + y) % 2) for (let k = 0; k < 24; k += 6) g.fillRect(X + k, Y, 1, 24); else for (let k = 0; k < 24; k += 6) g.fillRect(X, Y + k, 24, 1); }
      else if (kind === 'carpet') { F((x + y) % 2 ? '#56669f' : '#5b6ba6'); g.fillRect(X, Y, 24, 24); }
      else if (kind === 'moss') { F((x + y) % 2 ? '#5f9a6a' : '#66a171'); g.fillRect(X, Y, 24, 24); }
      else if (kind === 'tiles') { F((x + y) % 2 ? '#e8eaee' : '#dadde4'); g.fillRect(X, Y, 24, 24); F('#c6cad3'); g.fillRect(X, Y + 23, 24, 1); g.fillRect(X + 23, Y, 1, 24); }
      else if (kind === 'grass') { F('#6fae5a'); g.fillRect(X, Y, 24, 24); F((x + y) % 2 ? '#78b862' : '#66a352'); g.fillRect(X + 4, Y + 6, 3, 3); g.fillRect(X + 15, Y + 16, 3, 3); }
      else if (kind === 'walk') { F('#c9c6bd'); g.fillRect(X, Y, 24, 24); F('#b5b2a9'); g.fillRect(X, Y + 23, 24, 1); g.fillRect(X + 23, Y, 1, 24); }
    }
  });
  t.repeat.set(rx, ry); return t;
}
function plane(parent, w, d, m, x, z, y = 0) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; parent.add(o); owned.push(o.geometry); return o;
}
const texMat = t => { const m = new THREE.MeshLambertMaterial({ map: t }); owned.push(m); return m; };
function disposeOwned() { owned.forEach(o => o.dispose && o.dispose()); owned = []; }
function clearGroup(g) { for (let i = g.children.length - 1; i >= 0; i--) g.remove(g.children[i]); }

// ---------- the office + street (rebuilt when the office changes) ----------
let walls = [], deskViz = {}, dyn = {}, builtFor = null, furnGroups = [], RW = 10, RD = 8;
const MENU_ST = (() => {
  const st = { office: 4, furn: [], fid: 1, style: { floor: 'wood', wall: '#e3dccb' }, hist: [3, 5, 9, 12, 18, 30, 44, 61, 80, 97, 120, 150] };
  const n = (k, c) => Array(c).fill(k), HW = OFFICES[4].w, cx = HW - 8;
  for (let z = 0; z < 6; z++) st.furn.push({ k: 'glass', x: cx, z, r: 0, id: st.fid++ });
  for (let x = cx + 1; x < HW; x++) st.furn.push({ k: x === cx + 3 ? 'door' : 'glass', x, z: 5, r: 0, id: st.fid++ });
  st.furn.push({ k: 'desk', x: cx + 2, z: 1, r: 0, id: st.fid++ }, { k: 'shelf', x: cx + 5, z: 0, r: 0, id: st.fid++ }, { k: 'plant', x: cx + 1, z: 0, r: 0, id: st.fid++ }, { k: 'plant', x: HW - 1, z: 4, r: 0, id: st.fid++ });
  layoutFor(st, [...n('desk', 28), ...n('table', 2), 'meet', ...n('board', 3), ...n('copier', 2), ...n('server', 2), ...n('booth', 2), ...n('coffee', 2), 'cooler', ...n('sofa', 3), 'snacks', ...n('arcade', 2), 'ping',
    ...n('shelf', 3), ...n('plant', 14), ...n('lamp', 4), ...n('rug', 4), 'aquarium', ...n('beanbag', 2)].map(k => ({ k })));
  return st;
})();
const scrOff = basic('#2a3140');
let scrOn = null, scrErr = null;
const TRIM = '#2f3347';
// Small offices sit on a street; the neighborhood changes as the company grows.
function tree(x, z, s = .9, y = 0) { cyl(world, .14 * s, .9 * s, '#7a5233', x, y, z); box(world, 1.3 * s, 1 * s, 1.3 * s, '#3f9a52', x, y + .8 * s, z); box(world, .9 * s, .7 * s, .9 * s, '#4cae5f', x, y + 1.7 * s, z); }
function gable(x, y, z, w, d, h, c) {   // pitched roof, ridge along x
  const a = Math.atan2(h, d / 2), len = Math.hypot(h, d / 2) + .35;
  [-1, 1].forEach(sg => { const m = box(world, w + .5, .16, len, c, x, 0, z + sg * d / 4); m.position.y = y + h / 2; m.rotation.x = sg * a; });
  [-1, 1].forEach(sx => { for (let i = 0; i < 4; i++) { const hh = h / 4, dd = d * (1 - i / 4); box(world, .12, hh + .02, dd, c, x + sx * (w / 2 - .06), y + h * i / 4, z, false); } });
}
function windowsOn(x0, x1, y0, y1, z, step = 1.6, c = '#bfe3ff', sz = .8) {
  for (let y = y0; y + sz <= y1; y += step) for (let x = x0; x + sz <= x1; x += step) box(world, sz, sz, .06, c, x + sz / 2, y, z, false);
}
function house(x, z, w, d, wall, roof, f) {   // f = +1 if the front faces +z (the street)
  box(world, w, 2.8, d, wall, x, 0, z);
  gable(x, 2.8, z, w, d, 1.5, roof);
  const fz = z + f * (d / 2 + .03);
  box(world, 1, 2, .06, '#7a5233', x, 0, fz, false);
  [-1, 1].forEach(sx => { box(world, 1.2, 1, .06, '#bfe3ff', x + sx * w / 3.2, 1.1, fz, false); box(world, 1.4, .12, .1, '#ffffff', x + sx * w / 3.2, 1, fz, false); });
}
function fence(x0, x1, z) { for (let x = x0; x <= x1; x += .5) box(world, .1, .7, .08, '#f4f1ea', x, 0, z, false); box(world, x1 - x0, .08, .06, '#f4f1ea', (x0 + x1) / 2, .5, z, false); }
function lamp(x, z) { cyl(world, .06, 3, '#3a3f4f', x, 0, z); box(world, .5, .14, .3, '#3a3f4f', x, 3, z); box(world, .36, .06, .2, basic('#fff3c4'), x, 2.95, z, false); }
function buildStreet(office, W, D, T) {
  const S0 = D + T, ROAD = S0 + 4.5, FAR = S0 + 9.2;
  if (office === 0) plane(world, W + 160, D + 120, texMat(floorTex('grass', (W + 160) / 4, (D + 120) / 4)), W / 2, D / 2 + 6, -.03);
  else plane(world, W + 160, D + 120, mat(office === 1 ? '#bdb9ae' : '#8f8b82'), W / 2, D / 2 + 6, -.03);
  plane(world, W + 80, 2, texMat(floorTex('walk', (W + 80) / 2, 1)), W / 2, S0 + 1, -.01);
  plane(world, W + 160, 5, mat('#4b4f5c'), W / 2, ROAD, -.015);
  for (let x = -70; x < W + 70; x += 4) box(world, 2, .02, .18, '#e9e3c8', x, -.01, ROAD, false);
  plane(world, W + 160, 2, texMat(floorTex('walk', (W + 160) / 2, 1)), W / 2, S0 + 8, -.01);
  if (office === 0) {
    // suburbs: the garage is attached to the family house; quiet houses with lawns across the street
    house(-T - 5.6, D / 2, 10.6, D, '#f0e2c8', '#9c4a3c', 1);
    box(world, .2, 1, .2, '#3a3f4f', -4, 0, S0 + .4); box(world, .45, .35, .7, '#2f7de1', -4, 1, S0 + .4);   // mailbox
    house(W + T + 6, D / 2 - .5, 9, D - 1, '#cfe0f0', '#4a5070', 1);
    fence(-12, -T - .4, -1.2); fence(W + T + .4, W + 11, -1.2);
    [['#f6d3b8', '#9c4a3c'], ['#d8ecd6', '#4a5070'], ['#fff1c9', '#7a5233'], ['#e6dcf5', '#9c4a3c'], ['#cfe0f0', '#5d6170'], ['#f9d9d9', '#4a5070']].forEach(([wc, rc], i) => {
      const x = W / 2 - 30 + i * 12, z = FAR + 6;
      house(x, z, 8, 6, wc, rc, -1);
      fence(x - 5.5, x - 1, FAR + .6); fence(x + 1, x + 5.5, FAR + .6);
      tree(x + 5.8, FAR + 3, .8);
    });
    for (let x = 4; x < W; x += 6) tree(x, S0 + 1.6, .7);
    for (let z = -5; z > -17; z -= 4) for (let x = -14; x < W + 14; x += 6) tree(x + (z % 8 ? 3 : 0), z, 1);
  } else if (office === 1) {
    // a small-town main street: shops with awnings, street lamps and neighbors wall to wall
    [[-T - 3.4, 6.4, 4.6, '#d98c6a'], [-T - 9.8, 6.2, 6, '#e9d7b0'], [W + T + 3.4, 6.4, 5.2, '#8fb3d9'], [W + T + 9.8, 6.2, 4.4, '#c9b3e0']].forEach(([x, w, h, c]) => {
      box(world, w, h, D, c, x, 0, D / 2); box(world, w + .2, .25, D + .2, '#5d6170', x, h, D / 2);
      box(world, w - 1.4, 1.6, .06, '#cfeeff', x, .5, D + .03, false); windowsOn(x - w / 2 + .8, x + w / 2 - .6, 2.8, h - .4, D + .03);
    });
    [['#d98c6a', 7, 5, '#c0392b'], ['#e9d7b0', 8, 7, '#2a9d63'], ['#8fb3d9', 6, 4.5, '#e6b422'], ['#c9b3e0', 9, 8, '#2f7de1'], ['#9fd1b8', 7, 6, '#c0392b'], ['#f0c27b', 8, 4.5, '#6d5a8c'], ['#e3dccb', 7, 6.5, '#2a9d63']].forEach(([c, w, h, aw], i) => {
      const x = W / 2 - 27 + i * 8.6, z = FAR;
      box(world, w, h, 6, c, x, 0, z + 3); box(world, w + .2, .25, 6.2, '#5d6170', x, h, z + 3);
      box(world, w - 1.6, 1.7, .06, '#cfeeff', x, .4, z - .03, false);
      const awn = box(world, w - 1, .1, 1.2, aw, x, 2.35, z - .55, false); awn.rotation.x = -.35;
      windowsOn(x - w / 2 + .8, x + w / 2 - .6, 3.1, h - .4, z - .03);
    });
    for (let x = -20; x < W + 20; x += 8) { lamp(x, S0 + 1.8); lamp(x + 4, S0 + 7.2); }
    for (let x = 2; x < W; x += 6) { box(world, 1.1, .45, 1.1, '#8a8f9e', x, 0, S0 + 1.2); tree(x, S0 + 1.2, .6, .45); }
  } else {
    // the industrial district: brick warehouses, a water tower and stacks of shipping containers
    [[-T - 4, 7.6, 5.4], [W + T + 4, 7.6, 6.2]].forEach(([x, w, h]) => {
      box(world, w, h, D, '#8e4a3e', x, 0, D / 2); box(world, w + .2, .3, D + .2, '#4a3a36', x, h, D / 2);
      windowsOn(x - w / 2 + .7, x + w / 2 - .5, 1.2, h - .5, D + .03, 1.5, '#9fb7c9', .9);
    });
    [[-10, 14, 6.5], [6, 13, 5.5], [21, 15, 7]].forEach(([dx, w, h], i) => {
      const x = W / 2 + dx, z = FAR + 5;
      box(world, w, h, 10, i % 2 ? '#a8584a' : '#94503f', x, 0, z);
      for (let k = 0; k < 4; k++) { const m = box(world, w + .2, .16, 2.9, '#5d6170', x, 0, z - 3.75 + k * 2.5); m.position.y = h + .7; m.rotation.x = -.5; }   // sawtooth roof
      box(world, 4, 3.6, .08, '#7d8291', x - w / 4, 0, z - 5.03, false);
      for (let s2 = 0; s2 < 6; s2++) box(world, 3.8, .05, .1, '#5d6170', x - w / 4, .4 + s2 * .55, z - 5.06, false);
      windowsOn(x, x + w / 2 - .6, h - 2, h - .5, z - 5.03, 1.4, '#9fb7c9', 1);
    });
    const wt = W / 2 - 14, wz = FAR + 7;   // water tower on the first warehouse
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => cyl(world, .1, 2.4, '#4a3a36', wt + sx, 6.5, wz + sz));
    cyl(world, 1.5, 2.2, '#8a6a4a', wt, 8.9, wz); mesh(CONE, world, 3.3, 1.2, 3.3, '#5d6170', wt, 11.1, wz);
    cyl(world, .6, 10, '#7d3f33', W / 2 + 30, 0, FAR + 9);   // chimney
    const cols = ['#c0392b', '#2f7de1', '#e6b422', '#2a9d63', '#e86a92'];
    [[-14, 0, 0], [-14, 0, 2.6], [-14, 2.5, 1.3], [W + 14, 0, 0], [W + 14, 0, 2.6], [W + 14, 2.5, 0]].forEach(([x, y, dz], i) => {
      const z = -4 - dz; box(world, 6, 2.4, 2.4, cols[i % cols.length], x, y, z);
      for (let r = -2.6; r <= 2.6; r += .65) box(world, .08, 2.2, .05, '#2b2b33', x + r, y + .1, z + 1.22, false);
    });
    for (let x = -16; x < W + 16; x += 1.5) box(world, .08, 1.6, .08, '#7d8291', x, 0, -8, false);
    box(world, W + 32, .06, .06, '#7d8291', W / 2, 1.5, -8, false);
  }
}
// ---------- street life: people walking by, traffic, and your campaigns out in the world ----------
// Rebuilt with the office. How many people walk by follows the neighborhood, the buzz and street events.
let street = null;
const PED_SHIRTS = ['#e0573f', '#2f7de1', '#3fbf8a', '#f2c94c', '#a77bf0', '#f4f1ea', '#26272e', '#e86a92', '#8fb3d9'];
function streetChar(emp, x, y, z) {
  const g = makeChar({ emp: { id: 900 + Math.floor(Math.random() * 1e5), role: 'dev', ...randomLook(), ...emp }, x: 0, y: 0, dir: 'down' });
  const u = g.userData; g.remove(u.ring); g.remove(u.hit); u.ring = null; u.hit = null;
  g.position.set(x, y, z); street.g.add(g); return g;
}
function signTex(text, sub, bg, fg = '#ffffff') {
  return canvasTex(256, 128, g => {
    g.fillStyle = bg; g.fillRect(0, 0, 256, 128); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 112, 256, 16);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fit = (t, max, px) => { let s = px; do { g.font = `800 ${s}px Nunito, sans-serif`; s -= 2; } while (g.measureText(t).width > max && s > 10); };
    fit(text, 236, 40); g.fillText(text, 128, sub ? 46 : 60);
    if (sub) { fit(sub, 236, 22); g.globalAlpha = .9; g.fillText(sub, 128, 88); g.globalAlpha = 1; }
  }, false);
}
const signMat = (text, sub, bg, fg) => { const m = new THREE.MeshBasicMaterial({ map: signTex(tr(text), tr(sub), bg, fg) }); owned.push(m); return m; };
function signBoard(p, w, h, m, x, y, z, ry = 0, two = true) {   // a flat sign with the same face on both sides
  const geo = new THREE.PlaneGeometry(w, h); owned.push(geo);
  [0, Math.PI].slice(0, two ? 2 : 1).forEach(r => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry + r; o.translateZ(.02); p.add(o); });
}
// Downtown the street is many floors down, so the city also comes alive at our height:
// a city screen that plays your campaigns (or other people's ads), banners on our facade,
// a window cleaner's gondola and birds.
const CITY_ADS = [['Fresh Juice Co', 'now open downtown', '#3fbf8a'], ['Metro Bank', 'loans for small business', '#2f3347'],
  ['Summer Fest', 'this Saturday', '#e86a92'], ['NovaPhone 9', 'pre-order now', '#26272e'], ['City Gym', 'first month free', '#e0573f']];
const MK_COL = { social: '#2f7de1', search: '#3fbf8a', influencer: '#e86a92', promoters: '#f2a632', flyers: '#3fbf8a', booth: '#2f7de1', billboard: '#26272e', content: '#a77bf0', partners: '#2f3347' };
function bannerMat(head, brand, bg) {   // a tall banner: the headline wrapped over a few lines, the brand at the bottom
  head = tr(head); brand = tr(brand);
  const t = canvasTex(128, 224, g => {
    g.fillStyle = bg; g.fillRect(0, 0, 128, 224); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 0, 128, 8); g.fillRect(0, 216, 128, 8);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const words = String(head).split(/\s+/), lines = []; let px = 26;
    for (; px >= 14; px -= 2) {
      g.font = `800 ${px}px Nunito, sans-serif`; lines.length = 0; let cur = '';
      words.forEach(w => { const t2 = cur ? cur + ' ' + w : w; if (g.measureText(t2).width > 112 && cur) { lines.push(cur); cur = w; } else cur = t2; });
      if (cur) lines.push(cur);
      if (lines.length * px * 1.15 <= 140 && lines.every(l => g.measureText(l).width <= 116)) break;
    }
    lines.forEach((l, i) => g.fillText(l, 64, 90 - (lines.length - 1) * px * .575 + i * px * 1.15));
    let bp = 20; do { g.font = `700 ${bp}px Nunito, sans-serif`; bp -= 2; } while (g.measureText(brand).width > 112 && bp > 9);
    g.globalAlpha = .85; g.fillText(brand, 64, 186); g.globalAlpha = 1;
  }, false);
  const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }); owned.push(m); return m;
}
function buildSkyLife(g, W, D, T, brand, ev, act) {
  const FZ = D + T + .23, H = 2.6;
  // 1. the city screen, on a pylon across the plaza, a bit above our floor
  const scr = new THREE.Group(); scr.position.set(W + 3.2, 0, D * .3); scr.rotation.y = -.7; g.add(scr);
  const sw = 6.4, sh = 3.6, top = 6;
  box(scr, .9, top - sh - .2 - street.gy, .9, '#3a3f4f', 0, street.gy, -.3);
  box(scr, sw + .5, sh + .5, .45, '#1d1f27', 0, top - sh - .25, -.25);
  const bill = act.filter(c => c.ch === 'billboard');
  let slides = bill.length ? bill.map(c => [c.head || brand, brand, '#26272e', '#ffd27e'])   // you rented the screen
    : act.map(c => [c.head || brand, c.ch === 'social' || c.ch === 'influencer' ? '#' + brand.replace(/\s+/g, '') : c.ch === 'search' ? 'Sponsored · ' + brand : brand, MK_COL[c.ch] || '#2f7de1']);
  if (ev && ev.k === 'rival') slides.push(['Try RivalCo', '50% off this week', '#6d3fb5']);
  if (!bill.length) slides = slides.concat(CITY_ADS.slice(0, Math.max(2, 4 - slides.length)));
  const mats = slides.map(([a, b, c, f]) => signMat(a, b, c, f)), geo = new THREE.PlaneGeometry(sw, sh); owned.push(geo);
  const face = new THREE.Mesh(geo, mats[0]); face.position.set(0, top - sh / 2, .01); scr.add(face);
  street.screen = { face, mats, i: 0, t: 0 };
  // 2. a banner down our facade for every street campaign (the action itself is in the plaza below)
  act.filter(c => MKCH[c.ch].street).slice(0, 3).forEach((c, i, a) => {
    const x = W * [.25, .75, .5][i], bw = 3.2, bh = 4.6;
    box(g, bw + .5, .14, .14, '#5d6170', x, -.75, FZ + .12, false);
    const bg = new THREE.PlaneGeometry(bw, bh); owned.push(bg);
    const b = new THREE.Mesh(bg, bannerMat(c.head || brand, c.ch === 'booth' ? 'Stand in the plaza' : brand, MK_COL[c.ch] || '#f2a632'));
    b.position.set(x, -.75 - bh / 2, FZ + .08); g.add(b);
  });
  // 3. a window cleaner's gondola going slowly up and down
  const gon = new THREE.Group(), gx = 2.4; gon.position.set(gx, -8, FZ + .55); g.add(gon);
  box(gon, 3.2, .18, .8, '#e6b422', 0, 0, 0); box(gon, 3.2, .9, .06, '#c99a14', 0, .18, .38, false); box(gon, .06, .9, .8, '#c99a14', -1.6, .18, 0, false); box(gon, .06, .9, .8, '#c99a14', 1.6, .18, 0, false);
  const cleaners = [-.7, .7].map((dx, i) => { const m = streetChar({ shirt: '#2f7de1', acc: 'cap' }, gx + dx, 0, FZ + .5); gon.attach(m); m.position.set(dx, .18, 0); m.rotation.y = Math.PI; return { m, ph: i * 2 }; });
  const cables = [-1.4, 1.4].map(dx => box(g, .04, 1, .04, '#2b2b33', gx + dx, 0, FZ + .5, false));
  street.gondola = { g: gon, cleaners, cables, top: H + .2 };
  // 4. birds
  street.birds = [];
  for (let i = 0; i < (ui.gfx === 'low' ? 2 : 4); i++) {
    const b = new THREE.Group(); g.add(b);
    box(b, .18, .14, .5, '#3a3f4f', 0, 0, 0, false);
    const wings = [-1, 1].map(sd => { const p = new THREE.Group(); p.position.set(sd * .08, .1, 0); b.add(p); box(p, .5, .04, .26, '#4a5064', sd * .25, 0, 0, false); return p; });
    street.birds.push({ g: b, wings, a: i * 1.7, r: 26 + i * 4, y: 5 + i * 1.3, sp: .22 + i * .05 * (i % 2 ? -1 : 1), cx: W / 2, cz: D / 2 });
  }
}
function buildStreetLife(st, W, D, T) {
  if (street) disposeChar(street.g);
  street = null;
  // 【UI 适配层 Step 1｜#scene 街景投影解耦】
  // 怎么考虑：buildStreetLife 已接收 st，内部却混读全局 S.office / S.name；
  // 做了什么改变：通过 FWUI.scene() 判断是否实况经营态，并优先读取传入 st 的楼层与品牌字段；
  // 为什么：3D 街景与广告牌渲染只依赖场景投影对象，不绑死全局 S。
  const sceneView = typeof FWUI !== 'undefined' ? FWUI.scene() : null;
  if (sceneView ? !sceneView.isLiveWorld(st) : (st !== S || !S)) return;
  const g = new THREE.Group(); world.add(g);
  const offIdx = st.office ?? (sceneView ? sceneView.officeIndex : 0);
  const tower = offIdx >= 3, N = offIdx === 4 ? 10 : 6, gy = tower ? -N * 3.2 - .4 + .1 : 0;
  const S0 = D + T, front = tower ? D + T + 5 : S0 + 1, far = tower ? -T - 5 : S0 + 8;
  const x0 = tower ? W / 2 - 22 : -24, x1 = tower ? W / 2 + 22 : W + 24;
  street = { g, peds: [], cars: [], promos: [], gy, x0, x1, t: 0, screen: null, gondola: null, birds: [] };
  const brand = st.name || (sceneView ? sceneView.brand : 'Our startup'), ev = sceneView ? sceneView.streetEvent : streetEv(), act = sceneView ? sceneView.activeCampaigns : mkActive();
  // people walking by
  const maxP = ui.gfx === 'low' ? 5 : 12;
  for (let i = 0; i < maxP; i++) {
    const dir = i % 2 ? 1 : -1, z = (i % 4 < 2 ? front : far) + (Math.random() - .5) * .6;
    const m = streetChar({ shirt: pick(PED_SHIRTS), acc: Math.random() < .25 ? pick(['glasses', 'cap', 'phones']) : '' }, x0 + Math.random() * (x1 - x0), gy, z);
    m.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    street.peds.push({ m, dir, z, x: m.position.x, sp: .9 + Math.random() * .6, ph: Math.random() * 6, on: true });
  }
  // traffic (only where there is a street right outside)
  if (!tower) {
    const ROAD = S0 + 4.5, cols = ['#e0573f', '#2f7de1', '#f2c94c', '#f4f1ea', '#3fbf8a', '#26272e'];
    for (let i = 0; i < (ui.gfx === 'low' ? 2 : 4); i++) {
      const c = new THREE.Group(), col = pick(cols), dir = i % 2 ? 1 : -1;
      box(c, 2.4, .7, 1.1, col, 0, .25, 0); box(c, 1.3, .55, 1, col, -.15, .95, 0); box(c, 1.25, .45, 1.02, '#cfeeff', -.15, 1, 0, false);
      [[-.8, .56], [.8, .56], [-.8, -.56], [.8, -.56]].forEach(([wx, wz]) => cyl(c, .24, .16, '#1d1f27', wx, .05, wz).rotation.x = Math.PI / 2);
      c.position.set(x0 + Math.random() * (x1 - x0), 0, ROAD + (dir > 0 ? -1.2 : 1.2)); c.rotation.y = dir > 0 ? 0 : Math.PI; g.add(c);
      street.cars.push({ m: c, dir, sp: 4 + Math.random() * 3, wait: 0 });
    }
  }
  // your campaigns, out on the street
  const door = W / 2, spots = [door - 3, door + 3, door - 5.5, door + 5.5, door - 8, door + 8, door - 10.5, door + 10.5];
  act.forEach(c => {
    const head = c.head || brand, color = '#f2a632';
    if (c.ch === 'promoters') for (let i = 0; i < c.n; i++) {
      const x = spots[i % spots.length], z = front + (tower ? 0 : -.2), m = streetChar({ shirt: color, acc: 'cap' }, x, gy, z);
      signBoard(g, .9, .55, signMat(head, brand, '#f2a632'), x + .45, gy + 1.75, z + .05, 0);
      cyl(g, .03, 1.5, '#5a3d26', x + .45, gy, z + .05);
      street.promos.push({ m, ph: i * 1.3 });
    }
    if (c.ch === 'booth') {
      const x = door + (tower ? 7 : 6.5), z = front + .3;
      box(g, 2.4, .95, .9, '#f4f1ea', x, gy, z); box(g, 2.5, .1, 1, '#e0573f', x, gy + .95, z);
      [[-1.15, -.4], [1.15, -.4], [-1.15, .4], [1.15, .4]].forEach(([dx, dz]) => cyl(g, .04, 2.2, '#5d6170', x + dx, gy, z + dz));
      const aw = new THREE.MeshLambertMaterial({ map: canvasTex(32, 8, q => { for (let k = 0; k < 8; k++) { q.fillStyle = k % 2 ? '#ffffff' : '#e0573f'; q.fillRect(k * 4, 0, 4, 8); } }) }); owned.push(aw);
      box(g, 2.7, .12, 1.3, aw, x, gy + 2.2, z);
      signBoard(g, 2.2, .7, signMat(brand, head, '#2f7de1'), x, gy + 2.7, z + .2, 0);
      street.promos.push({ m: streetChar({ shirt: color }, x, gy, z - .8), ph: 2, stand: true });
    }
    if (c.ch === 'flyers') for (let i = 0; i < 6; i++) {
      const x = door - 11 + i * 4.4 + (i >= 3 ? 4 : 0), z = tower ? front + 1 : far - .6;
      cyl(g, .04, 1.9, '#3a3f4f', x, gy, z);
      signBoard(g, .7, .95, signMat(head, brand, i % 2 ? '#e86a92' : '#3fbf8a'), x, gy + 1.4, z - .06, 0);
    }
    if (c.ch === 'billboard' && !tower) {
      const x = W + 7, z = far + 1.4, h = 5.2;
      [-2.2, 2.2].forEach(dx => box(g, .25, h, .25, '#5d6170', x + dx, 0, z));
      box(g, 6.6, 2.8, .25, '#2f3347', x, h, z);
      signBoard(g, 6.2, 2.4, signMat(brand, head, '#26272e', '#ffd27e'), x, h + 1.4, z, 0);
    }
  });
  // street events
  if (ev && ev.k === 'rival') for (let i = 0; i < 2; i++) {
    const x = door + (i ? 4.5 : -4.5), z = far + .2, m = streetChar({ shirt: '#6d3fb5', acc: 'cap' }, x, gy, z); m.rotation.y = Math.PI;
    signBoard(g, .9, .55, signMat('Try RivalCo', '50% off', '#6d3fb5'), x + .45, gy + 1.75, z - .05, 0);
    cyl(g, .03, 1.5, '#5a3d26', x + .45, gy, z - .05);
    street.promos.push({ m, ph: i, rival: true });
  }
  if (ev && ev.k === 'foodtruck' && !tower) {
    const x = door - 9, z = S0 + 3.1;
    box(g, 4.2, 2.2, 1.9, '#f2c94c', x, .35, z); box(g, 1.4, 1.5, 1.85, '#e0573f', x + 2.6, .35, z);
    box(g, 2.2, .9, .05, '#26272e', x - .4, 1.3, z - .97, false);
    signBoard(g, 2.6, .6, signMat('TACOS', 'today only', '#e0573f'), x, 2.95, z, 0);
    [[-1.4, .8], [1.4, .8], [2.8, .8], [-1.4, -.8], [1.4, -.8], [2.8, -.8]].forEach(([dx, dz]) => cyl(g, .3, .25, '#1d1f27', x + dx, .2, z + dz).rotation.x = Math.PI / 2);
  }
  if (ev && ev.k === 'fair') ['#e0573f', '#2f7de1', '#3fbf8a', '#a77bf0', '#f2c94c'].forEach((c, i) => {
    const x = (tower ? W / 2 - 14 : -10) + i * 6.5, z = far + (tower ? -1.5 : 1.2);
    box(g, 2, .9, .9, '#f4f1ea', x, gy, z);
    const m = box(g, 2.3, .1, 1.3, c, x, gy + 2, z); m.rotation.x = .12;
    [[-1, -.4], [1, -.4], [-1, .4], [1, .4]].forEach(([dx, dz]) => cyl(g, .04, 2, '#5d6170', x + dx, gy, z + dz));
  });
  if (tower) buildSkyLife(g, W, D, T, brand, ev, act);
}
function streetTick(t, dt) {
  if (!street) return;
  const sceneView = typeof FWUI !== 'undefined' ? FWUI.scene() : null;
  const ev = sceneView ? sceneView.streetEvent : streetEv(), buzz = sceneView ? sceneView.buzz : S.buzz;
  const wet = ev && ev.k === 'rain';
  setRain(!!wet);
  const want = Math.round(clamp((2 + footK() * 4 + buzz / 15) * (wet ? .5 : 1), 2, street.peds.length));
  street.peds.forEach((p, i) => {
    p.x += p.dir * p.sp * dt; p.ph += dt * p.sp * 6;
    if (p.x > street.x1 || p.x < street.x0) { p.x = p.dir > 0 ? street.x0 : street.x1; p.on = i < want; }
    p.m.visible = p.on; if (!p.on) return;
    const u = p.m.userData, sw = Math.sin(p.ph);
    p.m.position.set(p.x, street.gy, p.z);
    u.legs[0].rotation.x = sw * .6; u.legs[1].rotation.x = -sw * .6; u.arms[0].rotation.x = -sw * .5; u.arms[1].rotation.x = sw * .5;
    u.body.position.y = Math.abs(sw) * .035;
    // 雨天打伞：一把小伞 lazily 挂到行人头顶
    if (wet && !p.umb) {
      const um = new THREE.Group();
      cyl(um, .035, .45, '#3a3f4f', 0, 1.0, 0);
      mesh(CONE, um, 1.05, .32, 1.05, pick(['#e0573f', '#2f7de1', '#f2c94c', '#3fbf8a', '#e86a92']), 0, 1.32, 0, false);
      p.m.add(um); p.umb = um;
    }
    if (p.umb) p.umb.visible = !!wet;
  });
  street.cars.forEach(c => {
    c.m.position.x += c.dir * c.sp * dt;
    if (c.m.position.x > street.x1 + 6) c.m.position.x = street.x0 - 6; else if (c.m.position.x < street.x0 - 6) c.m.position.x = street.x1 + 6;
  });
  street.promos.forEach(p => {   // promoters wave at people walking by
    const u = p.m.userData;
    u.arms[0].rotation.x = p.stand ? -.9 + Math.sin(t * 3 + p.ph) * .15 : -2.4 + Math.sin(t * 5 + p.ph) * .35;
    u.arms[1].rotation.x = p.stand ? -.9 : -.6;
    u.body.position.y = Math.abs(Math.sin(t * 2 + p.ph)) * .02;
  });
  const sc = street.screen;
  if (sc && sc.mats.length > 1 && (sc.t += dt) > 4) { sc.t = 0; sc.i = (sc.i + 1) % sc.mats.length; sc.face.material = sc.mats[sc.i]; }
  const gd = street.gondola;
  if (gd) {
    const y = -8.5 + (Math.sin(t * .07) + 1) * 3.2;   // drifts between the floors below ours
    gd.g.position.y = y;
    gd.cables.forEach(c => { const len = gd.top - y - .9; c.scale.y = len; c.position.y = y + .9 + len / 2; });
    gd.cleaners.forEach(c => { const u = c.m.userData; u.arms[0].rotation.x = -1.9 + Math.sin(t * 4 + c.ph) * .5; u.arms[1].rotation.x = -.4; });
  }
  street.birds.forEach(b => {
    b.a += b.sp * dt;
    b.g.position.set(b.cx + Math.cos(b.a) * b.r, b.y + Math.sin(t * .8 + b.r) * .6, b.cz + Math.sin(b.a) * b.r * .7);
    b.g.rotation.y = Math.atan2(-Math.sin(b.a) * b.sp, Math.cos(b.a) * .7 * b.sp);
    const f = Math.sin(t * 9 + b.r) * .6; b.wings[0].rotation.z = f; b.wings[1].rotation.z = -f;
  });
}

// =====================================================================
// FX LAYER (纯表现，零素材，不碰结算): rain, umbrellas, coffee steam,
// productivity motes, fish, bankruptcy lights-out and the follow camera.
// =====================================================================
let rainG = null;
function setRain(on) {
  if (rainG && !rainG.parent) rainG = null;   // 世界重建后旧雨组已被清掉
  if (on && !rainG) {
    rainG = new THREE.Group(); world.add(rainG);
    const n = ui.gfx === 'low' ? 120 : 260, pos = new Float32Array(n * 6), drops = [];
    for (let i = 0; i < n; i++) {
      // 雨落在室外：避开办公室地板范围，从空中落下
      drops.push({ x: Math.random() < .5 ? rand(-30, -2) : rand(RW + 2, RW + 30), y: rand(2, 26), z: rand(-16, RD + 14), v: rand(17, 26) });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.LineBasicMaterial({ color: '#9fc2e4', transparent: true, opacity: .4 });
    owned.push(g, m);
    rainG.add(new THREE.LineSegments(g, m));
    rainG.userData = { drops, g };
  } else if (!on && rainG) { rainG.removeFromParent(); rainG = null; }
}
function rainTick(dt) {
  if (!rainG) return;
  const { drops, g } = rainG.userData, pos = g.attributes.position.array;
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    d.y -= d.v * dt;
    if (d.y < 0) { d.y = rand(16, 26); d.x = Math.random() < .5 ? rand(-30, -2) : rand(RW + 2, RW + 30); d.z = rand(-16, RD + 14); }
    const j = i * 6;
    pos[j] = d.x; pos[j + 1] = d.y; pos[j + 2] = d.z; pos[j + 3] = d.x + .1; pos[j + 4] = d.y + .55; pos[j + 5] = d.z;
  }
  g.attributes.position.needsUpdate = true;
}
const easeK = k => k * k * (3 - 2 * k);
function steamTick(t, dt) {
  if (ui.gfx !== 'high' || !dyn.coffee || !dyn.coffee.length) return;
  const brewing = POIS.filter(p => p.busy && p.busy.state === 'idle' && p.busy.task === 'break' && dyn.coffee.some(c => c.fid === p.fid));
  if (brewing.length && (dyn.steamT -= dt) <= 0) {
    dyn.steamT = .3;
    const src = pick(brewing), c = dyn.coffee.find(q => q.fid === src.fid).c;
    const m = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .36 }));
    m.scale.setScalar(.09); m.position.set(c[0] + rand(-.2, .2), 1.4, c[1] + rand(-.12, .12));
    world.add(m); dyn.steam.push({ m, t: 0 });
  }
  for (let i = dyn.steam.length - 1; i >= 0; i--) {
    const s = dyn.steam[i]; s.t += dt;
    const k = s.t / 1.5;
    if (k >= 1) { world.remove(s.m); s.m.material.dispose(); dyn.steam.splice(i, 1); continue; }
    s.m.position.y += dt * .5; s.m.position.x += Math.sin(t * 3 + i * 2) * dt * .12;
    s.m.material.opacity = .36 * (1 - k); s.m.scale.setScalar(.09 * (1 + k * 1.8));
  }
}
function moteTick(t, dt) {
  if (ui.gfx !== 'high' || !dyn.moteTarget) return;
  if ((dyn.moteT -= dt) <= 0) {
    dyn.moteT = rand(.9, 1.9);
    const busy = actors.filter(a => !a.gone && !a.emp.visitor && a.state === 'idle' && a.task === 'desk');
    if (busy.length && dyn.motes.length < 10) {
      const a = pick(busy);
      const m = new THREE.Mesh(BOX, new THREE.MeshLambertMaterial({ color: ROLES[a.emp.role].c }));
      m.scale.setScalar(.12); m.position.set(a.x + .5 + rand(-.15, .15), 1.3, a.y + .5);
      world.add(m);
      dyn.motes.push({ m, from: m.position.clone(), t: 0, dur: rand(1.6, 2.4) });
    }
  }
  for (let i = dyn.motes.length - 1; i >= 0; i--) {
    const s = dyn.motes[i]; s.t += dt;
    const k = s.t / s.dur;
    if (k >= 1) { world.remove(s.m); s.m.material.dispose(); dyn.motes.splice(i, 1); continue; }
    s.m.position.lerpVectors(s.from, dyn.moteTarget, easeK(k));
    s.m.position.y += Math.sin(k * Math.PI) * 1.1;
    s.m.scale.setScalar(.12 * (1 - k * .6));
    s.m.rotation.y = t * 4;
  }
}
function fishTick(t) {
  (dyn.fish || []).forEach(f => {
    const w = Math.sin(t * f.sp + f.ph);
    f.m.position.set(f.x0 + w * .5, f.y0 + Math.sin(t * .8 + f.ph) * .05, .08 + Math.cos(t * f.sp * .6 + f.ph) * .12);
    f.m.rotation.y = Math.cos(t * f.sp + f.ph) > 0 ? 0 : Math.PI;
    f.m.rotation.z = w * .15;
  });
}
// 破产熄灯：灯一路调暗、屏幕一台台熄灭、镜头缓缓推近，然后才弹出复盘弹窗
function lightsOut(cb) {
  FWX.dark = { t: 0, cb, night: new THREE.Color('#141a2e'), pushed: false, done: false, rel: false };
  nightT = 2.4; ovText = tr('💸 Out of cash');
  sfx('dirge');
}
function endDark() { if (FWX.dark && FWX.dark.done) FWX.dark.rel = true; }
function darkTick(real) {
  const D = FWX.dark; if (!D) return;
  D.t += D.rel ? -real * 1.4 : real;
  if (D.t <= 0) { FWX.dark = null; ovText = null; return; }
  const f = clamp(D.t / 2.2, 0, 1), dim = 1 - f * .92;
  sun.intensity *= dim; hemi.intensity *= dim;
  scene.background.lerp(D.night, f * .6); scene.fog.color.copy(scene.background);
  if (!D.pushed) { D.pushed = true; cam.goal = { x: RW / 2, z: RD / 2, dist: Math.min(cam.dist, 18) }; cam.follow = null; }
  if (!D.done && D.t >= 2.4) { D.done = true; D.cb && D.cb(); }
}
// 跟随视角：镜头平滑跟着选中的人走，拖动画面/滚轮即取消
function followTick(real) {
  const f = cam.follow;
  if (!f) return;
  if (f.gone || !actors.includes(f)) { cam.follow = null; return; }
  const k = 1 - Math.exp(-real * 3.2);
  cam.x += (f.x + .5 - cam.x) * k; cam.z += (f.y + .6 - cam.z) * k;
  cam.dist += (Math.min(cam.dist, 15) - cam.dist) * k;
  cam.x = clamp(cam.x, -8, RW + 8); cam.z = clamp(cam.z, -6, RD + 10);
}
// 每帧表现层入口（fw-loop 在街景更新后调用；darkTick 由主循环无条件驱动，熄灯不依赖游戏画面状态）
function fxTick(t, real) {
  fishTick(t);
  steamTick(t, real);
  moteTick(t, real);
  rainTick(real);
}
// The top floor of a glass tower, with the city far below.
function facadeTex(rng) {
  return canvasTex(128, 64, g => {
    for (let m = 0; m < 4; m++) {
      const X = m * 32;
      g.fillStyle = '#e9edf2'; g.fillRect(X, 0, 32, 7);                         // floor slab
      const lit = rng() < .3;
      const gr = g.createLinearGradient(X, 7, X + 32, 64);
      gr.addColorStop(0, lit ? '#ffe7b0' : '#a9d3f2'); gr.addColorStop(1, lit ? '#f2c27a' : '#5f93c4');
      g.fillStyle = gr; g.fillRect(X, 7, 32, 57);
      g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(X + 6, 9, 4, 53);        // reflection
      g.fillStyle = '#2b3448'; g.fillRect(X, 7, 2, 57); g.fillRect(X + 16, 7, 1, 57);   // mullions
    }
  }, false);
}
function towerBox(w, h, d, x, y, z, tint, floors) {
  let seed = Math.floor(x * 13 + z * 7 + h) + 99;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tf = facadeTex(rng), ts = facadeTex(rng);
  tf.repeat.set(w / 6.4, floors); ts.repeat.set(d / 6.4, floors);
  const mf = new THREE.MeshLambertMaterial({ map: tf, color: tint }), ms = new THREE.MeshLambertMaterial({ map: ts, color: tint }), top = mat('#5d6170');
  owned.push(mf, ms);
  const o = new THREE.Mesh(BOX, [ms, ms, top, top, mf, mf]);
  o.scale.set(w, h, d); o.position.set(x, y + h / 2, z); o.receiveShadow = true; world.add(o); return o;
}
function buildTower(W, D, T, N) {
  const FH = 3.2, HB = N * FH, G = -HB - .4, BW = W + 2 * T + .4, BD = D + 2 * T + .4;
  towerBox(BW, HB, BD, W / 2, G, D / 2, '#ffffff', N);
  box(world, BW + .3, .4, BD + .3, '#e9edf2', W / 2, -.42, D / 2, false);            // edge of our floor
  box(world, BW + 4, 1.2, BD + 4, '#c9c6bd', W / 2, G - 1.1, D / 2, false);            // plaza
  box(world, 6, 3.2, 1.2, basic('#bfe7ff'), W / 2, G, D + T + 2.4, false);            // lobby doors
  box(world, 7, .3, 2.6, '#2f3347', W / 2, G + 3.3, D + T + 2.6, false);
  // the city: asphalt, sidewalks, parks and shorter towers all around
  plane(world, 400, 400, mat('#4b4f5c'), W / 2, D / 2, G - .02);
  const tree = (x, z) => { cyl(world, .15, 1, '#7a5233', x, G, z); box(world, 1.5, 1.2, 1.5, '#3f9a52', x, G + .9, z); box(world, 1, .8, 1, '#4cae5f', x, G + 2, z); };
  const tints = ['#ffffff', '#ffe9d6', '#d9e6ff', '#e6ffe9', '#f0e0ff', '#fff6d0'];
  let k = 0;
  for (let gx = -4; gx <= 4; gx++) for (let gz = -4; gz <= 4; gz++) {
    const cx = W / 2 + gx * 22, cz = D / 2 + gz * 18;
    if (Math.abs(gx) <= 1 && Math.abs(gz) <= 1) continue;                           // our block
    k++;
    plane(world, 18, 14, mat('#c9c6bd'), cx, cz, G);
    if (k % 7 === 3) { plane(world, 16, 12, mat('#6fae5a'), cx, cz, G + .02); tree(cx - 4, cz - 3); tree(cx + 3, cz + 2); tree(cx - 1, cz + 3); continue; }
    const far = Math.max(Math.abs(gx), Math.abs(gz)), fl = Math.max(2, Math.round((N - 2) * (.35 + ((k * 37) % 10) / 16) + (far > 2 ? 2 : 0)));
    const w = 10 + (k * 5) % 6, d = 8 + (k * 3) % 5;
    towerBox(w, Math.min(fl, N + (far > 3 ? 4 : -1)) * FH, d, cx, G, cz, tints[k % tints.length], Math.min(fl, N + (far > 3 ? 4 : -1)));
  }
  // our block: plaza trees and a ring of plain ground under the tower
  plane(world, BW + 26, BD + 22, mat('#c9c6bd'), W / 2, D / 2, G);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => tree(W / 2 + sx * (BW / 2 + 5), D / 2 + sz * (BD / 2 + 4)));
}
function buildWorld(st) {
  clearGroup(world); disposeOwned(); walls = []; deskViz = {}; dyn = { balls: {}, leds: [], iwalls: [], fish: [], motes: [], steam: [], coffee: [], moteT: 1, steamT: 0, moteTarget: null }; furnGroups = [];
  if (!scrOn) {
    scrOn = new THREE.MeshBasicMaterial({ map: canvasTex(32, 20, g => { g.fillStyle = '#1e3b57'; g.fillRect(0, 0, 32, 20); ['#7ee0ff', '#ffd27e', '#c49bff', '#8dffb0', '#7ee0ff'].forEach((c, k) => { g.fillStyle = c; g.fillRect(3 + (k % 2) * 3, 3 + k * 3, 8 + (k * 7) % 12, 1.5); }); }) });
    scrErr = new THREE.MeshBasicMaterial({ map: canvasTex(32, 20, g => { g.fillStyle = '#3d1219'; g.fillRect(0, 0, 32, 20); g.fillStyle = '#ff7a6b'; for (let i = 0; i < 6; i++) g.fillRect(rand(0, 22), 2 + i * 3, rand(4, 12), 1.5); g.fillStyle = '#ffd27e'; g.fillRect(rand(0, 20), rand(2, 16), rand(3, 9), 1.5); }) });
    owned = [];
  }
  const O = OFFICES[st.office], W = O.w, D = O.d, style = st.style || O.style, wallC = style.wall, T = .3, H = 2.6, door = doorOf(O);
  RW = W; RD = D;
  CUR_WALL = wallC; CUR_DESK = (DESK_FIN[style.desk] || DESK_FIN.oak).c;
  WALLMAP = new Map(st.furn.filter(o => CAT[o.k].fam).map(o => [key(o.x, o.z), CAT[o.k].fam]));
  // light and shadows sized to this office
  Object.assign(sun.shadow.camera, { left: -(W / 2 + 14), right: W / 2 + 14, top: D / 2 + 14, bottom: -(D / 2 + 14), near: 1, far: 160 });
  sun.shadow.camera.updateProjectionMatrix(); sun.target.position.set(W / 2, 0, D / 2);
  if (st.office >= 3) buildTower(W, D, T, st.office === 4 ? 10 : 6);   // big offices are the top floor of a tower downtown
  else buildStreet(st.office, W, D, T);
  buildStreetLife(st, W, D, T);
  // floor
  plane(world, W, D, texMat(floorTex(style.floor, W / 2, D / 2)), W / 2, D / 2);
  // walls: they butt into each other (no overlapping boxes) and fold down when the camera is behind them
  const wallGroup = test => { const g = new THREE.Group(); world.add(g); walls.push({ g, test }); return g; };
  const back = wallGroup(() => camera.position.z < 0);
  box(back, W + 2 * T, H, T, wallC, W / 2, 0, -T / 2); box(back, W + 2 * T, .12, T + .04, TRIM, W / 2, H, -T / 2);
  if (!winMat) winMat = new THREE.MeshBasicMaterial({ color: WIN_DAY.clone() });   // 独立材质：昼夜只染窗玻璃，不染街景玻璃门
  for (let x = 1; x + 2 <= W - 1; x += 4) {
    box(back, 2, 1.12, .05, '#252839', x + 1, .85, .025, false);
    box(back, 1.84, .98, .02, winMat, x + 1, .92, .055, false);
    box(back, .06, .98, .03, '#252839', x + 1, .92, .06, false);
  }
  const ct = canvasTex(64, 64, () => { }, false);
  dyn.clock = { t: ct, m: -1 };
  const cm = new THREE.Mesh(new THREE.CircleGeometry(.27, 24), new THREE.MeshBasicMaterial({ map: ct })); owned.push(cm.geometry, cm.material);
  cm.position.set(W - 1.5, 2.25, .03); back.add(cm);
  const left = wallGroup(() => camera.position.x < 0);
  box(left, T, H, D, wallC, -T / 2, 0, D / 2); box(left, T + .04, .12, D - .1, TRIM, -T / 2, H, D / 2);
  const right = wallGroup(() => camera.position.x > W);
  box(right, T, H, D, wallC, W + T / 2, 0, D / 2); box(right, T + .04, .12, D - .1, TRIM, W + T / 2, H, D / 2);
  const sceneView = typeof FWUI !== 'undefined' ? FWUI.scene() : null;
  const signC = style.sign || '#2f7de1', label = (sceneView ? sceneView.isLiveWorld(st) : st === S) ? (st.name || (sceneView ? sceneView.brand : tr("Still in Business"))) : tr("Still in Business");
  if (signC !== 'none' && label) {   // the company name on the wall
    const sw = Math.min(D * .62, 6.5), sh = sw / 4.6;
    const t = canvasTex(460, 100, (g2, w, h) => {
      g2.fillStyle = signC; g2.beginPath(); g2.roundRect ? g2.roundRect(4, 4, w - 8, h - 8, 18) : g2.rect(4, 4, w - 8, h - 8); g2.fill();
      g2.fillStyle = '#ffffff'; let fs = 64; g2.font = `700 ${fs}px "Pixelify Sans", sans-serif`;
      while (g2.measureText(label).width > w - 50 && fs > 20) { fs -= 2; g2.font = `700 ${fs}px "Pixelify Sans", sans-serif`; }
      g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(label, w / 2, h / 2 + 3);
    }, false);
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), texMat(t)); owned.push(sm.geometry);
    sm.rotation.y = -Math.PI / 2; sm.position.set(W - .02, 1.75, D / 2); right.add(sm);
  }
  const front = wallGroup(() => camera.position.z > D);
  const dx = door[0];
  box(front, dx + T, H, T, wallC, (dx - T) / 2, 0, D + T / 2);
  box(front, W + T - dx - 1, H, T, wallC, (dx + 1 + W + T) / 2, 0, D + T / 2);
  box(front, 1, H - 1.95, T, wallC, dx + .5, 1.95, D + T / 2);
  box(front, W + 2 * T, .12, T + .04, TRIM, W / 2, H, D + T / 2);
  box(front, .95, 1.92, .08, '#8b5e3c', dx + .5, 0, D + T / 2); box(front, .07, .07, .1, '#f2c94c', dx + .82, .95, D + T / 2 - .06, false);
  // build-mode helpers: grid lines and the door tile (must stay free)
  const pts = [];
  for (let x = 0; x <= W; x++) pts.push(x, .02, 0, x, .02, D);
  for (let z = 0; z <= D; z++) pts.push(0, .02, z, W, .02, z);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const gm = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .4 }); owned.push(gg, gm);
  dyn.grid = new THREE.LineSegments(gg, gm); world.add(dyn.grid);
  const dm = new THREE.MeshBasicMaterial({ color: '#2fa66d', transparent: true, opacity: .45, depthWrite: false }); owned.push(dm);
  dyn.doorMark = plane(world, .9, .9, dm, door[0] + .5, door[1] + .5, .025);
  // furniture
  if (st.furn.some(f => f.k === 'board')) dyn.board = { t: canvasTex(512, 280, () => { }, false), sig: null };
  for (const f of st.furn) {
    if (st === S && build.hold && !build.isNew && f.id === build.hold.id) continue;
    const g = makeFurn(f.k, f.id, f); placeFurn(g, f); world.add(g); furnGroups.push(g);
  }
  // 表现层挂点：咖啡机蒸汽的原点、产出粒子飞向的白板/房间中心
  dyn.coffee = st.furn.filter(f => f.k === 'coffee').map(f => ({ fid: f.id, c: itemCenter(f) }));
  const bft = st.furn.find(f => f.k === 'board'), bc = bft ? itemCenter(bft) : [W / 2, D / 2];
  dyn.moteTarget = new THREE.Vector3(bc[0], 1.2, bc[1]);
  mergeStatic();
}
// Hundreds of little boxes (houses, windows, towers) become a handful of meshes: far fewer draw calls.
function mergeStatic() {
  const keep = new Set([dyn.grid, dyn.doorMark, ...Object.values(dyn.balls), ...dyn.leds, ...(dyn.fish || []).map(f => f.m)]), buckets = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  Object.values(deskViz).forEach(d => keep.add(d.screen).add(d.mug));
  const wallGs = new Set(walls.map(w => w.g)), cands = [];
  world.updateMatrixWorld(true);
  // furniture keeps an invisible box so it can still be clicked in build mode
  furnGroups.forEach(g => {
    const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), hb = new THREE.Mesh(BOX, hitMat);
    bb.getSize(hb.scale); hb.position.copy(g.worldToLocal(c)); hb.rotation.y = -g.rotation.y; hb.visible = false; g.add(hb); keep.add(hb);   // raycasts still hit invisible meshes
  });
  world.traverse(o => { if (o.isMesh && !keep.has(o) && !wallGs.has(o.parent) && !o.parent.userData.dyn && (o.parent === world || furnGroups.includes(o.parent) || furnGroups.includes(o.parent?.parent))) cands.push(o); });
  for (const o of cands) {
    if (Array.isArray(o.material) || !o.visible) continue;
    const g = o.geometry; if (!g.index || !g.attributes.uv || !g.attributes.normal) continue;
    const vc = o.material.isMeshLambertMaterial && !o.material.map && !o.material.transparent && !o.material.vertexColors;
    const k = (vc ? 'vc' : o.material.uuid) + (o.castShadow ? '+' : '');
    if (!buckets.has(k)) buckets.set(k, { m: vc ? VC_MAT : o.material, vc, cast: o.castShadow, list: [] });
    buckets.get(k).list.push(o);
  }
  for (const { m, vc, cast, list } of buckets.values()) {
    if (list.length < 2) continue;
    let nv = 0, ni = 0; list.forEach(o => { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; });
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni), col = vc ? new Float32Array(nv * 3) : null;
    let vo = 0, io = 0;
    for (const o of list) {
      const { position: P, normal: N, uv: U } = o.geometry.attributes, I = o.geometry.index;
      nm.getNormalMatrix(o.matrixWorld); if (vc) TMPC.copy(o.material.color);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z;
        uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i);
        if (vc) { col[(vo + i) * 3] = TMPC.r; col[(vo + i) * 3 + 1] = TMPC.g; col[(vo + i) * 3 + 2] = TMPC.b; }
      }
      for (let i = 0; i < I.count; i++) idx[io + i] = I.getX(i) + vo;
      vo += P.count; io += I.count;
      o.parent.remove(o);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (vc) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere(); owned.push(geo);
    const mm = new THREE.Mesh(geo, m); mm.castShadow = cast; mm.receiveShadow = true; world.add(mm);
  }
}
function placeFurn(g, f) {
  const [w, d] = rdim(CAT[f.k], f.r);
  g.position.set(f.x + w / 2, 0, f.z + d / 2); g.rotation.y = -f.r * Math.PI / 2;
}
// Furniture meshes in local space: footprint centered on the origin, front facing +z.
function makeFurn(k, fid, f) {
  const g = new THREE.Group(), live = fid != null; g.userData.fid = fid;
  switch (k) {
    case 'desk': {
      rbox(g, 2.8, .08, .9, .03, CUR_DESK[0], 0, .7, 0); box(g, 2.72, .06, .06, CUR_DESK[1], 0, .66, .41);
      [[-1.32, -.38], [1.32, -.38], [-1.32, .38], [1.32, .38]].forEach(([x, z]) => box(g, .08, .7, .08, CUR_DESK[1], x, 0, z));
      box(g, 2.6, .45, .04, CUR_DESK[2], 0, .25, -.4);
      box(g, .16, .12, .12, '#333', 0, .78, -.25); box(g, .05, .16, .05, '#333', 0, .78, -.25); rbox(g, 1, .58, .06, .025, '#1d1f27', 0, .92, -.25);
      box(g, .6, .03, .2, '#e3e3e3', 0, .78, .18); box(g, .34, .015, .44, '#f5f0d8', .95, .78, 0);
      cyl(g, .05, .36, '#30333f', 0, 0, 1); rbox(g, .56, .08, .5, .035, '#3b3f4d', 0, .36, 1); rbox(g, .54, .38, .08, .035, '#3b3f4d', 0, .46, 1.27);
      if (live) {
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(.9, .5), scrOff); owned.push(screen.geometry); screen.position.set(0, 1.21, -.215); g.add(screen);
        const mug = new THREE.Mesh(CYL, new THREE.MeshLambertMaterial({ color: '#fff' })); owned.push(mug.material);
        mug.scale.set(.14, .16, .14); mug.position.set(-.95, .86, 0); mug.castShadow = true; g.add(mug);
        deskViz[fid * 10] = { screen, mug };
      }
      break;
    }
    case 'board': {
      [-.82, .82].forEach(x => box(g, .06, 1.55, .06, '#8a8f9e', x, 0, .05));
      box(g, 1.9, 1.05, .06, '#8a8f9e', 0, .5, 0);
      if (live && dyn.board) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, .95), new THREE.MeshBasicMaterial({ map: dyn.board.t })); owned.push(m.geometry, m.material); m.position.set(0, 1.025, .035); g.add(m); }
      else box(g, 1.8, .95, .02, '#fbfbf7', 0, .55, .03);
      break;
    }
    case 'copier':
      box(g, .8, .9, .7, '#e8ebf0', 0, 0, -.05); box(g, .82, .08, .72, '#b9bec9', 0, .9, -.05); box(g, .6, .05, .35, '#4b4f5c', 0, .98, -.1);
      box(g, .5, .04, .3, '#f5f0d8', 0, .55, .32, false); box(g, .12, .05, .03, basic('#3fbf8a'), .25, .82, .31, false);
      break;
    case 'server':
      box(g, .8, 1.9, .8, '#1d1f27', 0, 0, 0);
      for (let r = 0; r < 6; r++) { box(g, .66, .2, .02, '#2f3347', 0, .2 + r * .27, .41, false); box(g, .05, .04, .02, basic(r % 2 ? '#3fbf8a' : '#7ee0ff'), .25, .28 + r * .27, .425, false); }
      break;
    case 'booth':
      box(g, .9, 2.1, .08, '#3a7bd5', 0, 0, -.42); box(g, .08, 2.1, .9, '#3a7bd5', -.42, 0, 0); box(g, .08, 2.1, .9, '#3a7bd5', .42, 0, 0);
      box(g, .9, .08, .9, '#2c5fa8', 0, 2.1, 0); box(g, .5, .06, .3, '#8a8f9e', 0, 1.0, -.25); box(g, .18, .14, .1, '#222', 0, 1.06, -.28);
      break;
    case 'cooler': box(g, .5, .75, .5, '#e8ebf0', 0, 0, 0); cyl(g, .2, .45, '#7fc8ff', 0, .75, 0); break;
    case 'coffee':
      box(g, 1.9, .9, .8, '#9aa0ad', 0, 0, -.05); box(g, 1.94, .05, .84, '#c7ccd6', 0, .9, -.05);
      box(g, .55, .65, .45, '#2d2f36', -.45, .95, -.15); box(g, .3, .2, .15, '#555', -.45, 1.05, .12);
      { const led = box(g, .06, .06, .02, basic('#ff5b5b'), -.3, 1.45, .08, false); if (live) dyn.leds.push(led); }
      cyl(g, .07, .14, '#ffffff', .35, .95, 0); cyl(g, .07, .14, '#ffd27e', .6, .95, 0);
      break;
    case 'sofa':
      rbox(g, 2.9, .42, .9, .1, '#8466b8', 0, 0, .05); rbox(g, 2.9, .72, .26, .1, '#6a4f99', 0, .2, -.37);
      rbox(g, .26, .62, .95, .1, '#5a4285', -1.37, 0, .03); rbox(g, .26, .62, .95, .1, '#5a4285', 1.37, 0, .03);
      [-.5, .5].forEach(x => box(g, .04, .05, .6, '#6a4f99', x, .4, .15, false));
      break;
    case 'snacks':
      box(g, .9, 1.9, .85, '#c0392b', 0, 0, -.02); box(g, .7, 1.2, .04, '#1d1f27', -.05, .5, .42, false);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) box(g, .22, .16, .03, ['#ffd27e', '#7ee0ff', '#ff9ab8', '#8dffb0'][(r + c) % 4], -.2 + c * .3, .62 + r * .26, .445, false);
      box(g, .1, .3, .03, '#e3e3e3', .35, .9, .43, false);
      break;
    case 'arcade':
      box(g, .8, 1.65, .7, '#6d4cc2', 0, 0, -.08); box(g, .6, .45, .04, basic('#7ee0ff'), 0, 1.0, .29, false);
      box(g, .82, .22, .12, basic('#ffd27e'), 0, 1.45, .24, false); box(g, .8, .08, .32, '#3a2a7a', 0, .78, .32);
      cyl(g, .03, .12, '#222', -.15, .86, .35); mesh(SPH, g, .08, .08, .08, '#e0573f', -.15, .96, .35); mesh(SPH, g, .07, .04, .07, '#ffd27e', .12, .86, .38);
      break;
    case 'ping': {
      box(g, 3.6, .07, 1.6, '#1f7a5a', 0, .7, 0);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(g, .08, .7, .08, '#155a42', a * 1.5, 0, b * .6));
      box(g, 3.5, .005, .04, basic('#ffffff'), 0, .772, 0, false); box(g, .06, .16, 1.8, '#e9e9e9', 0, .77, 0);
      if (live) { const b = mesh(SPH, world, .09, .09, .09, basic('#fff7e0'), 0, -5, 0, false); dyn.balls[fid] = b; }
      break;
    }
    case 'plant':
      cyl(g, .24, .38, '#b5653c', 0, 0, 0); cyl(g, .27, .06, '#c87849', 0, .36, 0);
      rbox(g, .42, .38, .42, .14, '#2f8f4e', 0, .45, 0); rbox(g, .3, .3, .3, .11, '#46b56a', .05, .8, -.03); rbox(g, .2, .22, .2, .08, '#3aa35c', -.12, .72, .12);
      break;
    case 'lamp':
      cyl(g, .2, .05, '#2d2f36', 0, 0, 0); cyl(g, .03, 1.45, '#2d2f36', 0, .05, 0);
      if (!lampMat) lampMat = new THREE.MeshBasicMaterial({ color: LAMP_OFF.clone() });
      if (!glowMat) glowMat = new THREE.MeshBasicMaterial({ color: '#fff0c0', transparent: true, opacity: 0, depthWrite: false });
      mesh(CONE, g, .5, .32, .5, lampMat, 0, 1.4, 0, false);
      // 地面光晕只在真实家具上加（幽灵预览会频繁重建，不能往 owned 里塞几何）
      if (live) { const gl = new THREE.Mesh(new THREE.CircleGeometry(1.05, 24), glowMat); gl.rotation.x = -Math.PI / 2; gl.position.y = .022; g.add(gl); owned.push(gl.geometry); }
      break;
    case 'shelf': {
      // a hollow cabinet (back, sides, top, base, shelves) with the books set back inside, so nothing shares a surface
      const W = 1.8, Hh = 1.9, D = .4, z0 = -.25, wood = '#7f5634', dark = '#5e3d27';
      box(g, W, Hh, .04, dark, 0, 0, z0 - D / 2 + .02);
      [-1, 1].forEach(sx => box(g, .06, Hh, D, wood, sx * (W / 2 - .03), 0, z0));
      box(g, W, .06, D, wood, 0, Hh - .06, z0); box(g, W - .12, .08, D, wood, 0, 0, z0);
      const cols = ['#e86a92', '#4f8ef7', '#f2a632', '#3fbf8a', '#a77bf0', '#e8ebf0'];
      for (let s = 0; s < 3; s++) {
        const y = .08 + s * .6;
        if (s) box(g, W - .12, .04, D - .05, dark, 0, y - .04, z0 - .02, false);
        for (let b = 0; b < 7; b++) box(g, .16, .38 + (b % 3) * .05, .25, cols[(b + s * 2) % 6], -.66 + b * .22, y, z0 - .025, false);
      }
      break;
    }
    case 'partition': case 'wall': case 'glass': case 'door': wallPiece(g, k, f); break;
    case 'table': case 'bigtable': case 'meet': {
      const c = CAT[k], W = c.w, D = c.d, isMeet = k === 'meet';
      if (isMeet) { rbox(g, W - .15, .08, D - .15, .35, '#e9e4da', 0, .7, 0); cyl(g, .12, .7, '#3a3d48', 0, 0, 0); rbox(g, .9, .05, .6, .2, '#3a3d48', 0, 0, 0, false); }
      else { rbox(g, W - .1, .08, .95, .03, CUR_DESK[0], 0, .7, 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(g, .08, .7, .08, CUR_DESK[1], sx * (W / 2 - .12), 0, sz * .38)); }
      let si = 0;
      c.spots.forEach(sp => {
        const lx = sp.at[0] + .5 - W / 2, lz = sp.at[1] + .5 - D / 2, [fx, fz] = sp.face;
        cyl(g, .05, .36, '#30333f', lx, 0, lz); rbox(g, .5, .08, .5, .035, '#3b3f4d', lx, .36, lz);
        rbox(g, fx ? .08 : .5, .36, fx ? .5 : .08, .03, '#3b3f4d', lx - fx * .23, .46, lz - fz * .23);   // chair back, behind the person
        if (sp.desk) {   // a laptop and a mug at every seat
          const tz = lz + fz * .62, i = si++;
          box(g, .42, .02, .3, '#c9ccd3', lx, .78, tz);
          box(g, .4, .26, .015, '#3b3f4d', lx, .79, tz + fz * .155);
          if (live) {
            const screen = new THREE.Mesh(new THREE.PlaneGeometry(.36, .22), scrOff); owned.push(screen.geometry);
            screen.position.set(lx, .92, tz + fz * .145); screen.rotation.y = fz > 0 ? Math.PI : 0; g.add(screen);
            const mug = new THREE.Mesh(CYL, new THREE.MeshLambertMaterial({ color: '#fff' })); owned.push(mug.material);
            mug.scale.set(.12, .14, .12); mug.position.set(lx + .32, .85, tz); mug.castShadow = true; g.add(mug);
            deskViz[fid * 10 + i] = { screen, mug };
          }
        }
      });
      break;
    }
    case 'aquarium':
      box(g, 1.8, .7, .7, '#2d2f36', 0, 0, 0); box(g, 1.76, .72, .64, AQUA, 0, .7, 0, false); box(g, 1.8, .06, .7, '#2d2f36', 0, 1.42, 0);
      box(g, 1.7, .08, .58, '#e6d3a3', 0, .7, 0, false);
      // 真实家具的鱼是活的（保持不被合批，逐帧游动）；幽灵预览仍是静态方块
      [[-.5, .95, '#ff8c3a'], [.2, 1.12, '#ffd27e'], [.55, .9, '#7ee0ff'], [-.15, 1.2, '#ff5b8a']].forEach(([x, y, c], i) => {
        const f = box(g, .14, .08, .04, basic(c), x, y, .1, false);
        if (live) dyn.fish.push({ m: f, ph: i * 1.7, sp: rand(.45, .8), x0: x, y0: y });
      });
      [-.65, .45].forEach(x => box(g, .06, .4, .06, '#3fae5f', x, .78, -.1, false));
      break;
    case 'beanbag':
      [[-.5, '#e0573f'], [.5, '#2f7de1']].forEach(([x, c]) => { mesh(SPH, g, .85, .5, .8, c, x, 0, .12); mesh(SPH, g, .7, .45, .35, c, x, .2, -.18); });
      break;
    case 'rug':
      box(g, 2.9, .025, 1.9, '#b85c5c', 0, 0, 0, false); box(g, 2.5, .03, 1.5, '#d98b74', 0, 0, 0, false);
      [-.4, 0, .4].forEach(z => box(g, 2.3, .035, .08, '#f2d2a9', 0, 0, z, false));
      break;
  }
  return g;
}
// 白板演「你还不知道的事」：跑过压力测试就画 100 futures 的分布（死局那根红色），
// 旁边一张便利贴写龙卷风图排第一的假设；没跑过就只画一个大问号。
// 没有 idea 模型（纯行业预设）或 ?board=mrr 时退回原来的 MRR 折线。
// 贴图分辨率是 512×280：世界尺寸不变，像素翻四倍，拉近看不糊。
function drawBoard() {
  const b = dyn.board; if (!b) return;
  const sceneView = typeof FWUI !== 'undefined' ? FWUI.scene() : null;
  const hs = sceneView ? sceneView.hist : (S || MENU_ST).hist.slice(-12);
  const stress = sceneView ? sceneView.stress : null, hasIdea = sceneView ? sceneView.hasIdea : false;
  const forceMrr = typeof location !== 'undefined' && /[?&]board=mrr/.test(location.search);
  const mode = !hasIdea || forceMrr ? 'mrr' : stress && stress.hist ? 'futures' : 'unknown';
  const tor = stress && stress.tornado && stress.tornado.length ? stress.tornado[0] : null;
  const sig = mode + '|' + hs.join(',') + '|' + (stress ? stress.day + ':' + stress.months + ':' + stress.runs : '') + '|' + (tor ? tor.k + tor.rho : '');
  if (sig === b.sig) return; b.sig = sig;
  const { c, g } = b.t.userData, w = c.width, h = c.height;
  g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f2a44'; g.textBaseline = 'alphabetic';
  if (mode === 'mrr') {
    g.font = '700 36px Nunito, sans-serif'; g.fillText(tr('MRR'), 24, 48);
    if (hs.length > 1) {
      const mx = Math.max(...hs, 1); g.strokeStyle = '#3fbf8a'; g.lineWidth = 10; g.lineJoin = 'round'; g.beginPath();
      hs.forEach((v, i) => { const px = 40 + i / (hs.length - 1) * (w - 80), py = h - 28 - v / mx * (h - 88); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke();
    } else { g.fillStyle = '#ffd27e'; g.fillRect(100, 100, 140, 44); g.fillStyle = '#ff9ab8'; g.fillRect(260, 128, 120, 44); }
  } else if (mode === 'unknown') {
    g.font = '700 30px Nunito, sans-serif'; g.fillText(tr('What could go wrong?'), 24, 52);
    g.fillStyle = '#c9ccd3'; g.font = '900 150px Nunito, sans-serif'; g.textAlign = 'center'; g.fillText('?', w / 2, h - 34); g.textAlign = 'left';
    g.fillStyle = '#66708a'; g.font = '700 24px Nunito, sans-serif'; g.fillText(tr('Run 100 futures'), 24, h - 24);
  } else {
    g.font = '700 26px Nunito, sans-serif'; g.fillText(tr('Stress test ({} months, {} worlds)').replace('{}', stress.months).replace('{}', stress.runs), 24, 44);
    const n = stress.hist.length, bx = 24, bw = (w - 48) / n, hm = Math.max(...stress.hist, 1), top = 62, bot = h - 46;
    stress.hist.forEach((v, i) => { g.fillStyle = i === 0 ? '#e0573f' : '#2f7de1'; const bh = v / hm * (bot - top); g.fillRect(bx + i * bw + 3, bot - bh, bw - 6, Math.max(bh, 3)); });
    g.fillStyle = '#66708a'; g.font = '700 22px Nunito, sans-serif';
    g.fillText(money(0), 24, h - 18); g.textAlign = 'right'; g.fillText(money(stress.mx), w - 24, h - 18); g.textAlign = 'left';
    if (tor && typeof ASSUME !== 'undefined' && ASSUME[tor.k]) {   // 便利贴：龙卷风图排第一的假设
      const A = ASSUME[tor.k], nw = 150, nh = 62, nx = w - nw - 20, ny = 54;
      g.fillStyle = '#ffe27e'; g.fillRect(nx, ny, nw, nh);
      g.fillStyle = '#1f2a44'; g.font = '800 22px Nunito, sans-serif'; g.textAlign = 'center';
      g.fillText(A.ic + ' ' + tr(A.n).slice(0, 12), nx + nw / 2, ny + 28);
      g.fillStyle = '#66708a'; g.font = '700 18px Nunito, sans-serif'; g.fillText(Math.round(tor.rho * tor.rho * 100) + '%', nx + nw / 2, ny + 50);
      g.textAlign = 'left';
    }
  }
  b.t.needsUpdate = true;
}
function drawClock(min) {
  const k = dyn.clock; if (!k || Math.floor(min) === k.m) return; k.m = Math.floor(min);
  const { g } = k.t.userData, c = 32;
  g.fillStyle = '#252839'; g.beginPath(); g.arc(c, c, 32, 0, 7); g.fill(); g.fillStyle = '#f4f1e8'; g.beginPath(); g.arc(c, c, 27, 0, 7); g.fill();
  const m = min % 60, hh = (min / 60) % 12;
  g.strokeStyle = '#222'; g.lineCap = 'round'; g.lineWidth = 4; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(hh / 12 * 6.283) * 14, c - Math.cos(hh / 12 * 6.283) * 14); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(m / 60 * 6.283) * 21, c - Math.cos(m / 60 * 6.283) * 21); g.stroke();
  k.t.needsUpdate = true;
}

// ---------- ghost for build mode ----------
const GHOST_OK = new THREE.MeshBasicMaterial({ color: '#3fbf8a', transparent: true, opacity: .55, depthWrite: false });
const GHOST_BAD = new THREE.MeshBasicMaterial({ color: '#e0573f', transparent: true, opacity: .55, depthWrite: false });
const AURA_MAT = new THREE.MeshBasicMaterial({ color: '#ffd27e', transparent: true, opacity: .18, depthWrite: false });
const SPOT_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .45, depthWrite: false });
function makeGhost() {
  removeGhost(); const h = build.hold, c = CAT[h.k], g = makeFurn(h.k, null);
  const fp = new THREE.Mesh(new THREE.PlaneGeometry(c.w, c.d), GHOST_OK); fp.rotation.x = -Math.PI / 2; fp.position.y = .03; g.add(fp);
  if (c.aura) { const r = new THREE.Mesh(new THREE.CircleGeometry(c.aura.r, 48), AURA_MAT); r.rotation.x = -Math.PI / 2; r.position.y = .02; r.userData.spot = true; g.add(r); }
  (c.spots || []).forEach(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.7, .7), SPOT_MAT); m.rotation.x = -Math.PI / 2; m.position.set(s.at[0] + .5 - c.w / 2, .03, s.at[1] + .5 - c.d / 2); m.userData.spot = true; g.add(m); });
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; if (!o.userData.spot) o.material = GHOST_OK; } });
  ghostG.add(g);
}
function removeGhost() { clearGroup(ghostG); }
function updateGhost() {
  const h = build.hold, g = ghostG.children[0]; if (!h || !g) return;
  placeFurn(g, h); g.position.y = .04;
  build.valid = canPlace(S, h, build.isNew ? -1 : h.id);
  g.traverse(o => { if (o.isMesh && !o.userData.spot) o.material = build.valid ? GHOST_OK : GHOST_BAD; });
  syncBuild();
}

// ---------- characters: chunky versions of the pixel people ----------
const CH = 1.22;   // characters are a bit oversized, like in classic tycoon games
const YAW = { down: 0, up: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const RING = new THREE.RingGeometry(.34, .46, 28);
// Soft boxes: bevelled edges with smooth normals, so close-ups don't look like stacked cubes (still cheap low-poly).
const RBG = {};
function rboxGeo(w, h, d, r) {
  const k = [w, h, d, r].map(v => v.toFixed(3)).join('|'); if (RBG[k]) return RBG[k];
  r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001);
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const ix = w / 2 - r, iy = h / 2 - r, iz = d / 2 - r;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); c.set(clamp(v.x, -ix, ix), clamp(v.y, -iy, iy), clamp(v.z, -iz, iz)); n.subVectors(v, c);
    if (n.lengthSq() > 1e-10) { n.normalize(); v.copy(c).addScaledVector(n, r); P.setXYZ(i, v.x, v.y, v.z); N.setXYZ(i, n.x, n.y, n.z); }
  }
  return RBG[k] = g;
}
function rbox(p, w, h, d, r, m, x, y, z, cast = true) {   // y = bottom of the shape, like box()
  const o = new THREE.Mesh(rboxGeo(w, h, d, r), typeof m === 'string' ? mat(m) : m);
  o.position.set(x, y + h / 2, z); o.castShadow = cast; o.receiveShadow = true; p.add(o); return o;
}
// One vertex-coloured material for characters and static scenery: many coloured parts → one mesh → one draw call.
const VC_MAT = new THREE.MeshLambertMaterial({ vertexColors: true }), TMPC = new THREE.Color();
function partsMesh(parts, cast = true) {
  let nv = 0, ni = 0; parts.forEach(q => { nv += q.g.attributes.position.count; ni += q.g.index.count; });
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const q of parts) {
    const P = q.g.attributes.position, N = q.g.attributes.normal, I = q.g.index, [sx, sy, sz] = q.s; TMPC.set(q.c);
    for (let i = 0; i < P.count; i++) {
      const j = (vo + i) * 3;
      pos[j] = P.getX(i) * sx + q.x; pos[j + 1] = P.getY(i) * sy + q.y; pos[j + 2] = P.getZ(i) * sz + q.z;
      const nx = N.getX(i) / sx, ny = N.getY(i) / sy, nz = N.getZ(i) / sz, l = Math.hypot(nx, ny, nz) || 1;
      nor[j] = nx / l; nor[j + 1] = ny / l; nor[j + 2] = nz / l; col[j] = TMPC.r; col[j + 1] = TMPC.g; col[j + 2] = TMPC.b;
    }
    for (let i = 0; i < I.count; i++) idx[io + i] = I.getX(i) + vo;
    vo += P.count; io += I.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.userData.own = true;
  const m = new THREE.Mesh(g, VC_MAT); m.castShadow = cast; m.receiveShadow = true; return m;
}
const rbP = (list, w, h, d, r, c, x, y, z) => list.push({ g: rboxGeo(w, h, d, r), s: [1, 1, 1], c, x, y: y + h / 2, z });   // y = bottom
const bxP = (list, w, h, d, c, x, y, z) => list.push({ g: BOX, s: [w, h, d], c, x, y: y + h / 2, z });
function disposeChar(m) { m.traverse(o => { if (o.geometry && o.geometry.userData.own) o.geometry.dispose(); }); }
function makeChar(a) {
  const e = a.emp, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const shirt = e.visitor ? '#26272e' : e.shirt || (e.founder ? '#2b2b33' : ROLES[e.role].c), pants = e.visitor ? '#1c1d22' : '#2f3550';
  const legs = [-.09, .09].map(x => { const p = new THREE.Group(), L = []; p.position.set(x, .34, 0); body.add(p); rbP(L, .14, .32, .16, .05, pants, 0, -.31, 0); rbP(L, .15, .08, .22, .035, '#24262e', 0, -.34, .03); p.add(partsMesh(L)); return p; });
  const B = [];
  rbP(B, .38, .38, .25, .08, shirt, 0, .31, 0);                 // torso
  rbP(B, .39, .07, .26, .03, pants, 0, .29, 0);                 // waistband
  if (e.founder || e.visitor) bxP(B, .07, .24, .02, e.visitor ? '#e6b422' : ROLES[e.role].c, 0, .4, .128);
  if (e.visitor) rbP(B, .2, .26, .06, .03, '#5a3d26', .3, .1, .1);   // briefcase
  body.add(partsMesh(B));
  const arms = [-.235, .235].map(x => { const p = new THREE.Group(), L = []; p.position.set(x, .62, 0); body.add(p); rbP(L, .11, .3, .13, .05, shirt, 0, -.28, 0); rbP(L, .1, .09, .11, .04, e.skin, 0, -.35, 0); p.add(partsMesh(L)); return p; });
  const head = new THREE.Group(), H = []; head.position.y = .69; body.add(head);
  rbP(H, .42, .4, .4, .09, e.skin, 0, 0, 0);
  bxP(H, .09, .025, .02, '#c0786a', 0, .08, .205);
  [-.15, .15].forEach(x => bxP(H, .055, .03, .01, '#f0a99c', x, .11, .201));   // a little blush
  const Hc = e.hair, st = e.style, long = st === 'long';
  if (st === 'mohawk') rbP(H, .12, .17, .42, .05, Hc, 0, .33, -.01);
  else if (st !== 'bald') {   // the hair is one "helmet": a cap, a fringe, a back and short sides
    rbP(H, .46, .17, .45, .08, Hc, 0, .3, -.005);
    rbP(H, .44, .07, .07, .03, Hc, 0, .32, .185);
    rbP(H, .46, long ? .42 : .3, .1, .045, Hc, 0, long ? 0 : .12, -.185);
    [-1, 1].forEach(sx => rbP(H, .055, long ? .38 : .17, .3, .025, Hc, sx * .215, long ? .02 : .2, -.045));
    if (st === 'bun') rbP(H, .2, .18, .18, .08, Hc, 0, .42, -.14);
    if (st === 'curly') [-.14, 0, .14].forEach((x, i) => rbP(H, .18, .16, .18, .08, Hc, x, .38 + (i === 1 ? .04 : 0), -.02));
  }
  const acc = e.acc;
  if (acc === 'glasses' || acc === 'shades') [-.09, .09].forEach(x => { bxP(H, .13, .11, .02, '#1d1f27', x, .145, .208); bxP(H, .09, .07, .022, acc === 'shades' ? '#2d3550' : '#cfeeff', x, .165, .212); });
  if (acc === 'cap') { const cc = shirt === '#f4f1ea' ? '#2f7de1' : shirt; rbP(H, .48, .13, .47, .06, cc, 0, .36, -.005); rbP(H, .4, .035, .2, .015, cc, 0, .36, .27); }
  if (acc === 'phones') { rbP(H, .5, .05, .1, .025, '#222', 0, st === 'curly' || st === 'bun' ? .53 : .46, -.02); [-1, 1].forEach(sx => rbP(H, .07, .16, .15, .03, '#222', sx * .245, .1, -.02)); }
  if (acc === 'beard') rbP(H, .4, .1, .06, .03, Hc, 0, -.02, .19);
  head.add(partsMesh(H));
  const EY = []; [-.09, .09].forEach(x => bxP(EY, .06, .09, .02, '#222', x, -.045, .205));
  const eyes = partsMesh(EY, false); eyes.position.y = .215; head.add(eyes);   // blinking scales this around the eye line
  const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: '#2f7de1', transparent: true, opacity: .9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
  const hit = new THREE.Mesh(BOX, hitMat); hit.scale.set(.7, 1.3, .7); hit.position.y = .65; hit.visible = false; g.add(hit); hit.userData.actor = a;
  g.userData = { body, legs, arms, head, eyes: [eyes], ring, hit, role: e.role, actor: a, sig: lookSig(e) };
  g.scale.setScalar(CH);
  g.position.set(a.x + .5, 0, a.y + .5); g.rotation.y = YAW[a.dir] || 0;
  return g;
}
function dropOverlay(a) { if (a.ov) { a.ov.n.remove(); a.ov.b.remove(); a.ov.p.remove(); a.ov = null; } }
function clearChars() {
  chars.children.forEach(disposeChar); clearGroup(chars);
  actors.forEach(a => { a.mesh = null; dropOverlay(a); });
  document.getElementById('labels').innerHTML = '';
}
function moodColor(v) { return v >= 60 ? '#3fbf8a' : v >= 30 ? '#f2c94c' : '#e0573f'; }
function updateChar(a, t, dt) {
  const g = a.mesh, u = g.userData, e = a.emp;
  g.visible = !a.hiddenOut;   // 创始人外出跑测试：人真的不在办公室
  const fx = a.fx || (a.fx = {});
  if (fx.cele > 0) fx.cele -= dt;
  if (fx.reactT > 0) fx.reactT -= dt;
  const deskSit = a.state === 'idle' && a.task === 'desk', sitBreak = a.state === 'idle' && (a.task === 'break' || a.task === 'meet') && a.poi && a.poi.sit;
  const sit = deskSit || sitBreak, walking = a.state === 'walking', yaw = YAW[a.dir];
  // 情绪姿态：士气/精力低 → 垂头慢步；刚成单/发版 → 小跳举手；被围观反应 → 停下手里的活
  const sad = !e.visitor && (e.morale < 30 || e.energy < 20), cele = fx.cele > 0, reacting = fx.reactT > 0;
  let x = a.x + .5, z = a.y + .5;
  if (sitBreak) { const b = a.poi.back || 0; x -= Math.sin(yaw) * b; z -= Math.cos(yaw) * b; }
  g.position.set(x, 0, z);
  let dy = yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); g.rotation.y += dy * Math.min(1, dt * 14);
  const sw = walking ? Math.sin(a.phase) * (sad ? .45 : 1) : 0;
  const hop = cele && !walking ? Math.abs(Math.sin(t * 9 + e.id)) * .07 : 0;
  u.body.position.y = (sit ? .02 : walking ? Math.abs(Math.sin(a.phase)) * .04 : Math.sin(t * 2 + e.id) * .006) + hop;
  u.legs[0].rotation.x = sit ? -Math.PI / 2 : sw * .65; u.legs[1].rotation.x = sit ? -Math.PI / 2 : -sw * .65;
  const typing = deskSit && !reacting ? Math.sin(t * 16 + e.id) * (sad ? .05 : .12) : 0;
  u.arms[0].rotation.x = cele ? -2.5 + Math.sin(t * 10 + e.id) * .15 : deskSit ? -.95 + typing : reacting ? -.5 : sad && !walking ? -.1 : -sw * .55;
  u.arms[1].rotation.x = cele ? -2.5 - Math.sin(t * 10 + e.id) * .15 : deskSit ? -.95 - typing : reacting ? -.5 : sad && !walking ? -.1 : sw * .55;
  u.head.rotation.y = reacting ? fx.look || 0 : deskSit ? 0 : Math.sin(t * .7 + e.id * 2) * .12;
  u.head.rotation.x = sad ? .32 : cele ? -.2 : 0;
  const bl = ((t + e.id * 1.7) % 4) < .12 ? .15 : 1; u.eyes.forEach(o => o.scale.y = bl);
  const sel = e.id === selectedId, v = ui.view;
  u.ring.visible = sel || (v !== 'normal' && !e.visitor) || e.visitor;
  u.ring.material.color.set(e.visitor ? '#e6b422' : sel && v === 'normal' ? '#2f7de1' : v === 'energy' ? moodColor(e.energy) : v === 'morale' ? moodColor(e.morale) : v === 'role' ? ROLES[e.role].c : '#2f7de1');
  u.ring.scale.setScalar(sel || e.visitor ? 1 + Math.sin(t * 5) * .06 : .9);
}

// ---------- name tags, speech bubbles, tap bubbles and floating numbers (HTML over the canvas) ----------
const lblLayer = document.getElementById('labels'), V3 = new THREE.Vector3();
function toScreen(x, y, z) { V3.set(x, y, z).project(camera); return V3.z > 1 ? null : [(V3.x + 1) / 2 * innerWidth, (1 - V3.y) / 2 * innerHeight]; }
function overlays() {
  const showNames = ui.names && cam.dist < 62;
  for (const a of actors) {
    if (!a.mesh) continue;
    if (!a.ov) {
      const n = document.createElement('div'), b = document.createElement('div'), p = document.createElement('button');
      n.className = 'nm'; b.className = 'bub'; p.className = 'pick'; p.hidden = true;
      p.addEventListener('pointerdown', ev => { ev.stopPropagation(); collectPick(a); });
      lblLayer.append(n, b, p); a.ov = { n, b, p, txt: '', bt: '', pk: '' };
    }
    const { n, b, p } = a.ov, e = a.emp, pos = a.mesh.position, sit = a.state === 'idle' && (a.task === 'desk' || ((a.task === 'break' || a.task === 'meet') && a.poi?.sit));
    const txt = e.visitor ? '🕴️ VIP' : (e.founder ? '⭐ ' : '') + e.name;
    if (a.ov.txt !== txt) { n.textContent = txt; a.ov.txt = txt; n.style.setProperty('--rc', ROLES[e.role].c); n.classList.toggle('vip', !!e.visitor); }
    n.classList.toggle('sel', e.id === selectedId);
    const foot = showNames || e.visitor ? toScreen(pos.x, 0, pos.z) : null;
    if (foot) { n.hidden = false; n.style.transform = `translate(${foot[0]}px,${foot[1] + 4}px) translate(-50%,0)`; } else n.hidden = true;
    const top = toScreen(pos.x, (sit ? 1.45 : 1.6) * CH, pos.z);
    if (a.bubble && top) {
      const bb = a.bubble;
      if (a.ov.bt !== bb.text) { b.textContent = bb.text; a.ov.bt = bb.text; b.className = 'bub' + (bb.emoji ? ' e' : ''); b.style.setProperty('--rc', ROLES[e.role].c); }
      b.hidden = false; b.style.opacity = Math.max(0, Math.min(1, bb.t * 5, (bb.max - bb.t) * 8 + .2)); b.style.transform = `translate(${top[0]}px,${top[1] - 10}px) translate(-50%,-100%)`;
    } else b.hidden = true;
    if (a.pick && top && !build.on) {
      const P = PICKS[a.pick.role];
      if (a.ov.pk !== a.pick.role) { p.innerHTML = `<span>${P.e}</span><small>${P.t}</small>`; a.ov.pk = a.pick.role; p.title = 'Tap for a bonus'; }
      p.hidden = false; p.style.opacity = Math.min(1, a.pick.t / 2);
      p.style.transform = `translate(${top[0]}px,${top[1] - (a.bubble ? 62 : 16)}px) translate(-50%,-100%)`;
    } else if (!p.hidden) { p.hidden = true; a.ov.pk = ''; }
  }
  for (const f of floats) {
    if (!f.el) { f.el = document.createElement('div'); f.el.className = 'flt'; f.el.textContent = f.text; f.el.style.color = f.color; lblLayer.appendChild(f.el); }
    const s = toScreen(f.x, f.h, f.z); f.el.style.opacity = Math.min(1, f.t);
    if (s) f.el.style.transform = `translate(${s[0]}px,${s[1]}px) translate(-50%,-50%)`;
  }
  lblLayer.querySelectorAll('.flt').forEach(el => { if (!floats.some(f => f.el === el)) el.remove(); });
}
function syncChars() {
  for (const a of actors) if (!a.mesh || a.mesh.userData.sig !== lookSig(a.emp)) { if (a.mesh) { chars.remove(a.mesh); disposeChar(a.mesh); } a.mesh = makeChar(a); chars.add(a.mesh); }
  for (let i = chars.children.length - 1; i >= 0; i--) {
    const m = chars.children[i], a = m.userData.actor;
    if (!actors.includes(a) || a.mesh !== m) { chars.remove(m); if (!actors.includes(a)) dropOverlay(a); }
  }
}

// ---------- camera: drag to pan, right-drag to rotate, wheel to zoom ----------
const cam = { x: 16, z: 10.5, dist: 34, yaw: 0, pitch: .92, goal: null };
function applyCam() {
  const cp = Math.cos(cam.pitch);
  camera.position.set(cam.x + Math.sin(cam.yaw) * cp * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.z + Math.cos(cam.yaw) * cp * cam.dist);
  camera.lookAt(cam.x, .6, cam.z);
}
function focusOffice(instant) {
  const O = OFFICES[(S || MENU_ST).office], portrait = innerHeight > innerWidth, span = Math.max(O.w, O.d * 1.5);
  const goal = { x: O.w / 2, z: O.d / 2 + .5, dist: portrait ? clamp(span * 2.1, 26, 90) : clamp(span + 12, 22, 80) };
  if (instant) { Object.assign(cam, goal); cam.yaw = 0; cam.pitch = .92; cam.goal = null; } else cam.goal = goal;
}
function panBy(dx, dy) {
  const pp = 2 * cam.dist * Math.tan(camera.fov * Math.PI / 360) / innerHeight;
  const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw), fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), k = 1 / Math.sin(cam.pitch);
  cam.x += -rx * dx * pp + fx * dy * pp * k; cam.z += -rz * dx * pp + fz * dy * pp * k;
  cam.x = clamp(cam.x, -8, RW + 8); cam.z = clamp(cam.z, -6, RD + 10);
}
const ray = new THREE.Raycaster(), NDC = new THREE.Vector2(), FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), HIT = new THREE.Vector3();
function aim(cx, cy) { NDC.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(NDC, camera); }
function actorAt(cx, cy) {
  aim(cx, cy);
  const hits = ray.intersectObjects(actors.filter(a => a.mesh).map(a => a.mesh.userData.hit), false);
  return hits.length ? hits[0].object.userData.actor : null;
}
function furnAt(cx, cy) {
  aim(cx, cy);
  const hits = ray.intersectObjects(furnGroups, true);
  const sceneView = typeof FWUI !== 'undefined' ? FWUI.scene() : null;
  for (const h of hits) { let o = h.object; while (o && o.userData.fid == null) o = o.parent; if (o) return sceneView ? sceneView.findFurn(o.userData.fid) : S.furn.find(f => f.id === o.userData.fid); }
  return null;
}
function tileAt(cx, cy) { aim(cx, cy); return ray.ray.intersectPlane(FLOOR, HIT) ? [Math.floor(HIT.x), Math.floor(HIT.z)] : null; }
function hoverAt(e) {
  if (!S) return;
  if (build.on) {
    if (build.hold) { const t = tileAt(e.clientX, e.clientY); if (t) holdAt(...t); }
    else gl.domElement.classList.toggle('hov', !!furnAt(e.clientX, e.clientY));
  } else gl.domElement.classList.toggle('hov', !!actorAt(e.clientX, e.clientY));
}
function clickAt(e) {
  if (!S) return;
  if (build.on) {
    if (build.hold) {
      const t = tileAt(e.clientX, e.clientY), h = build.hold;
      if (t && e.pointerType !== 'mouse') { const bx = h.x, bz = h.z; holdAt(...t); if (bx !== h.x || bz !== h.z) return; }   // touch: first tap moves, second places
      tryPlace();
    } else { const f = furnAt(e.clientX, e.clientY); if (f) startHold(f, false); }
    return;
  }
  if (deskPick != null) return finishDeskPick(furnAt(e.clientX, e.clientY));
  const a = actorAt(e.clientX, e.clientY);
  if (a) { if (a.emp.visitor) toast(`🕴️ A partner from ${esc(a.emp.firm)} is touring your office.`); else selectPerson(a.emp.id); return; }
  // 点白板 = 打开验证窗口里的压力测试。白板演的是「你还不知道的事」，看到就得能立刻去测。
  const f = furnAt(e.clientX, e.clientY);
  if (f && f.k === 'board' && typeof openWin === 'function') openWin('validate');
}
if (gl) {
  const cv = gl.domElement, ptrs = new Map(); let drag = null;
  const pinch = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); cam.goal = null; cam.follow = null; closeMenus();
    if (ptrs.size === 1 && e.button === 0 && e.pointerType === 'mouse' && !e.shiftKey && build.on && build.hold && build.isNew && repeatable(build.hold.k)) {
      const t = tileAt(e.clientX, e.clientY);
      if (t) { drag = { mode: 'paint', moved: true, start: t, done: new Set() }; paintTo(drag, e.clientX, e.clientY); return; }
    }
    if (ptrs.size === 1) drag = { mode: e.button === 2 || e.button === 1 || e.shiftKey ? 'rot' : 'pan', x0: e.clientX, y0: e.clientY, moved: false };
    else drag = { mode: 'pinch', moved: true, ...pinch() };
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') hoverAt(e); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (!drag) return;
    if (drag.mode === 'paint') { paintTo(drag, e.clientX, e.clientY); return; }
    if (drag.mode === 'pinch') {
      if (ptrs.size < 2) return;
      const n = pinch(); cam.dist = clamp(cam.dist * drag.d / Math.max(1, n.d), 8, 90);
      let da = n.a - drag.a; da = Math.atan2(Math.sin(da), Math.cos(da)); cam.yaw -= da;
      panBy(n.mx - drag.mx, n.my - drag.my); Object.assign(drag, n); return;
    }
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) { drag.moved = true; cv.classList.add('drag'); }
    if (!drag.moved) return;
    if (drag.mode === 'rot') { cam.yaw -= dx * .006; cam.pitch = clamp(cam.pitch + dy * .004, .38, 1.45); }
    else panBy(dx, dy);
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (e.type === 'pointerup' && drag && !drag.moved) {
      if (drag.mode === 'pan') clickAt(e);
      else if (drag.mode === 'rot' && build.hold) cancelHold();
    }
    if (!ptrs.size) { drag = null; cv.classList.remove('drag'); }
    else if (drag && drag.mode === 'pinch') { const [q] = ptrs.values(); drag = { mode: 'pan', moved: true, x0: q.x, y0: q.y }; }
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { e.preventDefault(); cam.goal = null; cam.follow = null; cam.dist = clamp(cam.dist * (1 + clamp(e.deltaY, -120, 120) * .0012), 8, 90); }, { passive: false });
}
function keyCam(dt) {
  if (!keys.size) return;
  const s = 1.1 * dt / (2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight);
  if (keys.has('KeyW') || keys.has('ArrowUp')) panBy(0, s);
  if (keys.has('KeyS') || keys.has('ArrowDown')) panBy(0, -s);
  if (keys.has('KeyA') || keys.has('ArrowLeft')) panBy(s, 0);
  if (keys.has('KeyD') || keys.has('ArrowRight')) panBy(-s, 0);
  if (keys.has('KeyQ')) cam.yaw += 1.4 * dt;
  if (keys.has('KeyE')) cam.yaw -= 1.4 * dt;
  if (keys.has('Equal') || keys.has('NumpadAdd')) cam.dist = Math.max(8, cam.dist * (1 - dt));
  if (keys.has('Minus') || keys.has('NumpadSubtract')) cam.dist = Math.min(90, cam.dist * (1 + dt));
  cam.goal = null;
}

// ---------- light follows the working day ----------
// 傍晚亮灯：窗玻璃与灯罩都是不受光材质（MeshBasicMaterial），改颜色就等于发光——
// 不升级渲染器、不加光源，零迁移风险。窗与灯各用一份独立材质，避免连带染到街景玻璃门。
let winMat = null, lampMat = null, glowMat = null;
const WIN_DAY = new THREE.Color('#bfe7ff'), WIN_EVE = new THREE.Color('#ffd98a'), WIN_NIGHT = new THREE.Color('#2a3350');
const LAMP_OFF = new THREE.Color('#ffe7a8'), LAMP_ON = new THREE.Color('#fff8dc');
const tmpC = new THREE.Color(), C_MORN = new THREE.Color('#ffe2b8'), C_NOON = new THREE.Color('#fff8ec'), C_EVE = new THREE.Color('#ff9f5a');
const SKY_EVE = new THREE.Color('#f2b68c'), SKY_NIGHT = new THREE.Color('#1d2440');
function dayLight(min, night) {
  const t = clamp((min - 540) / 540, 0, 1);
  tmpC.copy(C_MORN).lerp(C_NOON, Math.min(1, t * 2.5)); if (t > .7) tmpC.lerp(C_EVE, (t - .7) / .3);
  sun.color.copy(tmpC); sun.intensity = .8 - Math.max(0, t - .75) * .9 - night * .55;
  hemi.intensity = .72 - Math.max(0, t - .8) * .6 - night * .45;
  sun.position.set(RW / 2 - 26 + t * 40, 30 - Math.abs(t - .5) * 14, RD / 2 + 18);
  scene.background.copy(SKY); if (t > .7) scene.background.lerp(SKY_EVE, (t - .7) / .3 * .7); if (night > 0) scene.background.lerp(SKY_NIGHT, night);
  scene.fog.color.copy(scene.background);
  // 房间回应天色：傍晚窗玻璃转暖黄、入夜转暗蓝；灯与地面光晕同步亮起。
  const eve = clamp((t - .62) / .3, 0, 1), lit = clamp(eve * .9 + night * .6, 0, 1);
  if (winMat) { winMat.color.copy(WIN_DAY).lerp(WIN_EVE, eve).lerp(WIN_NIGHT, night * .85); }
  if (lampMat) lampMat.color.copy(LAMP_OFF).lerp(LAMP_ON, lit);
  if (glowMat) glowMat.opacity = .34 * lit;
}


const AQUA = new THREE.MeshBasicMaterial({ color: '#5fc3f0', transparent: true, opacity: .5, depthWrite: false });
