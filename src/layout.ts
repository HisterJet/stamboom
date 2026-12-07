import type {Person} from './types';
export const W = 168, H = 62;
export type Dir = 'v' | 'h';
/** Automatische indeling: generaties = niveau, partners naast elkaar, ouders gecentreerd boven hun kinderen. */
export function layout(people: Person[], dir: Dir) {
  const by = new Map(people.map(p => [p.id, p]));
  const kids = new Map<string, Person[]>();
  people.forEach(c => [c.fatherId, c.motherId].forEach(a => {
    if (a && by.has(a)) { const l = kids.get(a) || []; if (!l.includes(c)) l.push(c); kids.set(a, l); }
  }));
  // generaties: partners en broers/zussen staan op dezelfde rij; ouders komen zo dicht mogelijk boven hun kinderen
  const uf = new Map<string, string>(people.map(p => [p.id, p.id]));
  const find = (x: string): string => { while (uf.get(x) !== x) { uf.set(x, uf.get(uf.get(x)!)!); x = uf.get(x)!; } return x; };
  const join = (a: string, b: string) => { if (uf.has(a) && uf.has(b)) uf.set(find(a), find(b)); };
  people.forEach(p => p.partnerIds.forEach(i => join(p.id, i)));
  kids.forEach(list => list.slice(1).forEach(c => join(list[0].id, c.id)));
  const cls = new Set(people.map(p => find(p.id))), lv = new Map([...cls].map(c => [c, 0] as [string, number]));
  const par = new Map<string, Set<string>>(), chd = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) => { if (!m.has(k)) m.set(k, new Set()); m.get(k)!.add(v); };
  people.forEach(c => [c.fatherId, c.motherId].forEach(a => { if (a && by.has(a)) { const A = find(a), C = find(c.id); if (A !== C) { add(par, C, A); add(chd, A, C); } } }));
  for (let it = 0, ch = true; ch && it < cls.size + 2; it++) { ch = false;   // zo ondiep mogelijk onder de ouders
    par.forEach((ps, c) => ps.forEach(a => { if (lv.get(c)! < lv.get(a)! + 1) { lv.set(c, lv.get(a)! + 1); ch = true; } })); }
  for (let it = 0, ch = true; ch && it < cls.size + 2; it++) { ch = false;   // ouders zo laag mogelijk, direct boven hun kinderen
    chd.forEach((cs, a) => { const t = Math.min(...[...cs].map(c => lv.get(c)!)) - 1; if (t > lv.get(a)!) { lv.set(a, t); ch = true; } }); }
  const gen = new Map(people.map(p => [p.id, lv.get(find(p.id))!] as [string, number]));
  const pos = new Map<string, number>(), done = new Set<string>(), units: Person[][] = []; let slot = 0;
  const place = (p: Person): number => {
    if (done.has(p.id)) return pos.get(p.id)!;
    const unit = [p, ...p.partnerIds.map(i => by.get(i)).filter((q): q is Person => !!q && !done.has(q.id))];
    unit.forEach(u => done.add(u.id)); units.push(unit);
    // kinderen met een aangetrouwde partner (waarvan de ouders nog elders komen) staan het laatst, zodat lijnen niet kruisen
    const outsider = (c: Person) => c.partnerIds.some(i => { const q = by.get(i); return !!q && !done.has(q.id) && !!hasPar(q); });
    const ch = [...new Set(unit.flatMap(u => kids.get(u.id) || []))].filter(c => !done.has(c.id)).sort((x, y) => +outsider(x) - +outsider(y));
    const s0 = slot, xs = ch.map(place);
    let start = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 - (unit.length - 1) / 2 : s0;
    start = Math.max(start, s0); unit.forEach((u, i) => pos.set(u.id, start + i));
    slot = Math.max(slot, start + unit.length);
    return start + (unit.length - 1) / 2;
  };
  const hasPar = (p: Person) => (p.fatherId && by.has(p.fatherId)) || (p.motherId && by.has(p.motherId));
  people.filter(p => !hasPar(p)).forEach(place); people.forEach(place);
  // verfijnen: elke groep partners schuift zo dicht mogelijk naar het midden van zijn ouders/kinderen, zonder volgorde of afstand te verstoren
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const pava = (t: number[]) => { const bl: {s: number; n: number}[] = [];
    t.forEach(v => { bl.push({s: v, n: 1}); while (bl.length > 1 && bl[bl.length - 2].s / bl[bl.length - 2].n > bl[bl.length - 1].s / bl[bl.length - 1].n) { const b = bl.pop()!, a = bl.pop()!; bl.push({s: a.s + b.s, n: a.n + b.n}); } });
    return bl.flatMap(b => Array<number>(b.n).fill(b.s / b.n)); };
  const rows = new Map<number, Person[][]>();
  units.forEach(u => { const g = gen.get(u[0].id)!; if (!rows.has(g)) rows.set(g, []); rows.get(g)!.push(u); });
  rows.forEach(r => r.sort((a, b) => pos.get(a[0].id)! - pos.get(b[0].id)!));
  // gewenste startpositie van een groep (positie van de eerste persoon). Alles wordt op de persoon zelf uitgelijnd, zodat er geen drift ontstaat:
  // met kinderen: precies in het midden boven de kinderen; zonder kinderen: onder de ouders
  const target = (u: Person[]) => { const t: number[] = [], seenC = new Set<string>();
    u.forEach(m => (kids.get(m.id) || []).forEach(c => { if (seenC.has(c.id)) return; seenC.add(c.id);
      const off = u.map((x, i) => (x.id === c.fatherId || x.id === c.motherId) ? i : -1).filter(i => i >= 0); t.push(pos.get(c.id)! - mean(off)); }));
    if (t.length) return mean(t);
    u.forEach((m, i) => { const ps = [m.fatherId, m.motherId].filter((a): a is string => !!a && pos.has(a)); if (ps.length) t.push(mean(ps.map(a => pos.get(a)!)) - i); });
    return t.length ? mean(t) : undefined; };
  // sorteersleutel: broers/zussen hebben dezelfde ouders en blijven dus bij elkaar; zonder ouders telt het midden van de kinderen
  const okey = (u: Person[]) => { const ps = u.flatMap(m => [m.fatherId, m.motherId].filter((a): a is string => !!a && pos.has(a)));
    if (ps.length) return mean(ps.map(a => pos.get(a)!)); const ch = u.flatMap(m => kids.get(m.id) || []); return ch.length ? mean(ch.map(c => pos.get(c.id)!)) : pos.get(u[0].id)!; };
  // twee partners die allebei ouders hebben: wie met zijn/haar ouders links staat, komt zelf ook links
  const flip = (u: Person[]) => { if (u.length < 2) return;
    const ks = u.map(m => { const ps = [m.fatherId, m.motherId].filter((x): x is string => !!x && pos.has(x)); return ps.length ? mean(ps.map(x => pos.get(x)!)) : undefined; });
    if (ks.some(v => v === undefined)) return;
    const st = Math.min(...u.map(m => pos.get(m.id)!)), sorted = u.map((m, i) => ({m, k: ks[i]!})).sort((x, y) => x.k - y.k).map(x => x.m);
    sorted.forEach((m, i) => { u[i] = m; pos.set(m.id, st + i); }); };
  const solve = (r: Person[][], damp: number) => { let S = 0; const starts: number[] = [];
    const t = r.map(u => { const v = (target(u) ?? pos.get(u[0].id)!) - S; starts.push(S); S += u.length; return v; });
    pava(t).forEach((y, i) => { const cur = pos.get(r[i][0].id)!, nx = cur + damp * (y + starts[i] - cur); r[i].forEach((m, k) => pos.set(m.id, nx + k)); }); };
  const order = [...rows.keys()].sort((a, b) => a - b);
  for (let it = 0; it < 8; it++) (it % 2 ? [...order].reverse() : order).forEach(g => {   // volgorde per rij verbeteren (minder kruisingen)
    const r = rows.get(g)!; r.forEach(flip); const k = new Map(r.map(u => [u, okey(u)] as [Person[], number]));
    r.sort((a, b) => k.get(a)! - k.get(b)! || pos.get(a[0].id)! - pos.get(b[0].id)!); solve(r, 1); });
  for (let it = 0; it < 30; it++) rows.forEach(r => solve(r, .6));
  const mn = Math.min(...pos.values(), 0);   // altijd links bovenaan beginnen, ook als de verfijning iets verschoof
  const out = new Map<string, {x: number; y: number}>();
  people.forEach(p => {
    const a = pos.get(p.id)! - mn, d = gen.get(p.id)!;
    out.set(p.id, dir === 'v' ? {x: a * (W + 28), y: d * (H + 90)} : {x: d * (W + 90), y: a * (H + 26)});
  });
  return out;
}

/** Haalt overlappende kaarten uit elkaar. Handmatig geplaatste personen (fixed) blijven zoveel mogelijk staan. */
export function separate(pos: Map<string, {x: number; y: number}>, fixed: Set<string>, dir: Dir) {
  const out = new Map([...pos].map(([k, v]) => [k, {...v}])), ids = [...out.keys()];
  const [a, b, ga, gb] = (dir === 'v' ? ['x', 'y', W + 24, H + 18] : ['y', 'x', H + 18, W + 24]) as ['x' | 'y', 'x' | 'y', number, number];
  for (let pass = 0; pass < 4; pass++) {
    let moved = false; ids.sort((i, j) => out.get(i)![a] - out.get(j)![a]);
    for (let i = 0; i < ids.length; i++) {
      const A = out.get(ids[i])!;
      for (let j = i + 1; j < ids.length; j++) {
        const B = out.get(ids[j])!; if (B[a] - A[a] >= ga) break;
        if (Math.abs(B[b] - A[b]) < gb) { if (fixed.has(ids[j]) && !fixed.has(ids[i])) A[a] = B[a] - ga; else B[a] = A[a] + ga; moved = true; }
      }
    }
    if (!moved) break;
  }
  return out;
}
