// Layer 1b: FW grid & furniture placement geometry.
// =====================================================================
const rdim = (c, r) => r % 2 ? [c.d, c.w] : [c.w, c.d];
const rotP = (i, j, w, d, r) => r === 0 ? [i, j] : r === 1 ? [d - 1 - j, i] : r === 2 ? [w - 1 - i, d - 1 - j] : [j, w - 1 - i];
function rotV([dx, dz], r) { for (let k = 0; k < r; k++) [dx, dz] = [-dz, dx]; return [dx, dz]; }
const dirOf = ([dx, dz]) => dx > 0 ? 'right' : dx < 0 ? 'left' : dz > 0 ? 'down' : 'up';
const doorOf = o => [1, o.d - 1];
function cellsOf(f) {
  const c = CAT[f.k], out = [];
  for (let i = 0; i < c.w; i++) for (let j = 0; j < c.d; j++) { const [a, b] = rotP(i, j, c.w, c.d, f.r); out.push([f.x + a, f.z + b]); }
  return out;
}
function spotsOf(f) {
  const c = CAT[f.k];
  return (c.spots || []).map(s => { const [a, b] = rotP(s.at[0], s.at[1], c.w, c.d, f.r); return { ...s, tile: [f.x + a, f.z + b], face: dirOf(rotV(s.face, f.r)), fid: f.id }; });
}
const key = (x, z) => x + ',' + z;
// Valid when it fits in the room, overlaps nothing, and every seat and machine can still be reached from the door.
function canPlace(st, f, ignore) {
  const O = OFFICES[st.office], inside = ([x, z]) => x >= 0 && z >= 0 && x < O.w && z < O.d, door = doorOf(O), mine = cellsOf(f);
  if (!mine.every(inside)) return false;
  if (CAT[f.k].walk) return true;
  const others = st.furn.filter(o => o.id !== ignore && !CAT[o.k].walk), block = new Set(), occ = new Set(), taken = new Set();
  others.forEach(o => { const pass = CAT[o.k].pass; cellsOf(o).forEach(([x, z]) => { occ.add(key(x, z)); if (!pass) block.add(key(x, z)); }); spotsOf(o).forEach(s => taken.add(key(...s.tile))); });
  if (mine.some(([x, z]) => occ.has(key(x, z)) || taken.has(key(x, z)) || (x === door[0] && z === door[1]))) return false;
  const my = spotsOf(f).map(s => s.tile);
  if (!my.every(inside) || my.some(t => occ.has(key(...t)) || taken.has(key(...t)) || (t[0] === door[0] && t[1] === door[1]))) return false;
  if (!CAT[f.k].pass) mine.forEach(([x, z]) => block.add(key(x, z)));
  if ([...taken].some(k => block.has(k))) return false;
  const seen = new Set([key(...door)]), q = [door];
  for (let h = 0; h < q.length; h++) {
    const [x, z] = q[h];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz, k = key(nx, nz);
      if (nx < 0 || nz < 0 || nx >= O.w || nz >= O.d || block.has(k) || seen.has(k)) continue;
      seen.add(k); q.push([nx, nz]);
    }
  }
  return my.every(t => seen.has(key(...t))) && [...taken].every(k => seen.has(k));
}
function nicePos(st, g) {
  const O = OFFICES[st.office], c = CAT[g.k], [w, d] = rdim(c, g.r);
  if (g.k === 'desk') return g.r === 0 && g.z % 3 === 0 && (g.x - 1) % 4 === 0;   // rows with aisles
  if (CAT[g.k].seats > 1 || g.k === 'meet') return g.r === 0 && g.z >= 2 && g.x >= 1 && (g.z - 2) % 4 === 0 && (g.x - 1) % 2 === 0;   // open floor, room around for chairs
  if (c.walk) return g.x >= 2 && g.z >= 2;
  return g.x === 0 || g.z === 0 || g.x + w === O.w || g.z + d === O.d;           // against a wall
}
function autoPlace(st, f) {
  const O = OFFICES[st.office];
  for (const nice of [true, false]) for (const r of [0, 2, 1, 3]) for (let z = 0; z < O.d; z++) for (let x = 0; x < O.w; x++) {
    const g = { ...f, x, z, r };
    if ((!nice || nicePos(st, g)) && canPlace(st, g, f.id)) return g;
  }
  return null;
}
function layoutFor(st, kinds) {   // place a list of item kinds automatically
  let sold = 0;
  const order = k => ({ desk: 0, table: 0, bigtable: 0, meet: 1, board: 1, copier: 1, server: 1, booth: 1, coffee: 2, cooler: 2, sofa: 3, snacks: 3, arcade: 3, ping: 3, shelf: 4, rug: 6 }[k] ?? 5);
  [...kinds].sort((a, b) => order(a.k) - order(b.k)).forEach(f => {
    const g = autoPlace(st, { ...f, id: f.id ?? st.fid++, r: 0 });
    if (g) st.furn.push(g); else sold += CAT[f.k].cost / 2;
  });
  return sold;
}

// =====================================================================
// STATE
