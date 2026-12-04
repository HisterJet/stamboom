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
  const gen = new Map<string, number>();
  const g = (p: Person, seen = new Set<string>()): number => {
    if (gen.has(p.id)) return gen.get(p.id)!; if (seen.has(p.id)) return 0; seen.add(p.id);
    let v = 0; for (const a of [p.fatherId, p.motherId]) { const q = a ? by.get(a) : undefined; if (q) v = Math.max(v, g(q, seen) + 1); }
    gen.set(p.id, v); return v;
  };
  people.forEach(p => g(p));
  for (let i = 0; i < 3; i++) people.forEach(p => p.partnerIds.forEach(id => {
    const q = by.get(id); if (q) { const m = Math.max(gen.get(p.id)!, gen.get(id)!); gen.set(p.id, m); gen.set(id, m); }
  }));
  const pos = new Map<string, number>(), done = new Set<string>(); let slot = 0;
  const place = (p: Person): number => {
    if (done.has(p.id)) return pos.get(p.id)!;
    const unit = [p, ...p.partnerIds.map(i => by.get(i)).filter((q): q is Person => !!q && !done.has(q.id))];
    unit.forEach(u => done.add(u.id));
    const ch = [...new Set(unit.flatMap(u => kids.get(u.id) || []))].filter(c => !done.has(c.id));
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
