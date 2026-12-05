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
  // generaties: herhaal tot stabiel, zodat kinderen altijd onder beide ouders komen en partners op dezelfde rij staan
  const gen = new Map<string, number>(people.map(p => [p.id, 0]));
  for (let it = 0, ch = true; ch && it < people.length + 2; it++) {
    ch = false;
    people.forEach(p => {
      let v = gen.get(p.id)!;
      for (const a of [p.fatherId, p.motherId]) if (a && gen.has(a)) v = Math.max(v, gen.get(a)! + 1);
      p.partnerIds.forEach(i => { if (gen.has(i)) v = Math.max(v, gen.get(i)!); });
      if (v !== gen.get(p.id)) { gen.set(p.id, v); ch = true; }
    });
  }
  const pos = new Map<string, number>(), done = new Set<string>(); let slot = 0;
  const place = (p: Person): number => {
    if (done.has(p.id)) return pos.get(p.id)!;
    const unit = [p, ...p.partnerIds.map(i => by.get(i)).filter((q): q is Person => !!q && !done.has(q.id))];
    unit.forEach(u => done.add(u.id));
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
  const out = new Map<string, {x: number; y: number}>();
  people.forEach(p => {
    const a = pos.get(p.id)!, d = gen.get(p.id)!;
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
