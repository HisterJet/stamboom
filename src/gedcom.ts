import type {Person, Tree} from './types';
import {uid} from './store';
const M = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const gd = (s: string) => { const m = s.match(/^(\d{4})-(\d\d)-(\d\d)$/); return m ? `${+m[3]} ${M[+m[2] - 1]} ${m[1]}` : s; };
export function toGedcom(people: Person[]) {
  const ix = new Map(people.map((p, i) => [p.id, '@I' + (i + 1) + '@'])); const by = new Map(people.map(p => [p.id, p]));
  const fams = new Map<string, {a?: string; b?: string; k: string[]}>();
  const fam = (a?: string, b?: string) => { const key = [a || '', b || ''].sort().join('|'); if (!fams.has(key)) fams.set(key, {a, b, k: []}); return fams.get(key)!; };
  people.forEach(p => { p.partnerIds.forEach(i => ix.has(i) && fam(p.id, i)); if (p.fatherId || p.motherId) fam(p.fatherId, p.motherId).k.push(p.id); });
  const fl = [...fams.values()];
  const L = ['0 HEAD', '1 CHAR UTF-8', '1 GEDC', '2 VERS 5.5.1'];
  const ev = (tag: string, d?: string, pl?: string) => { if (d || pl) { L.push('1 ' + tag); d && L.push('2 DATE ' + gd(d)); pl && L.push('2 PLAC ' + pl); } };
  people.forEach(p => {
    L.push(`0 ${ix.get(p.id)} INDI`, `1 NAME ${[p.first, p.middle].filter(Boolean).join(' ')} /${[p.prefix, p.last].filter(Boolean).join(' ')}/`);
    if (p.gender === 'm' || p.gender === 'f') L.push('1 SEX ' + p.gender.toUpperCase());
    ev('BIRT', p.birth, p.birthPlace); ev('DEAT', p.death, p.deathPlace);
    p.job && L.push('1 OCCU ' + p.job); p.bio && L.push('1 NOTE ' + p.bio.replace(/\s*\n\s*/g, ' '));
    fl.forEach((f, i) => { if (f.a === p.id || f.b === p.id) L.push(`1 FAMS @F${i + 1}@`); if (f.k.includes(p.id)) L.push(`1 FAMC @F${i + 1}@`); });
  });
  fl.forEach((f, i) => { L.push(`0 @F${i + 1}@ FAM`);
    [f.a, f.b].forEach(id => { const q = id && by.get(id); if (q) L.push(`1 ${q.gender === 'f' ? 'WIFE' : 'HUSB'} ${ix.get(id!)}`); });
    f.k.forEach(k => L.push('1 CHIL ' + ix.get(k))); });
  L.push('0 TRLR'); return L.join('\n');
}
type Rec = {tag: string; val: string; id?: string; kids: Rec[]};
export function fromGedcom(text: string): Tree {
  const recs: Rec[] = []; let st: Rec[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d+)\s+(@[^@]+@\s+)?(\w+)\s?(.*)$/); if (!m) continue;
    const n: Rec = {tag: m[3], val: m[4], id: m[2]?.trim(), kids: []}, lv = +m[1];
    if (lv === 0) { recs.push(n); st = [n]; } else if (st[lv - 1]) { st.length = lv; st[lv - 1].kids.push(n); st[lv] = n; }
  }
  const g = (n: Rec, ...t: string[]) => t.reduce<Rec | undefined>((c, k) => c?.kids.find(x => x.tag === k), n);
  const ids = new Map<string, string>(), people: Record<string, Person> = {};
  recs.filter(r => r.tag === 'INDI').forEach(r => {
    const id = uid(); ids.set(r.id!, id); const nm = g(r, 'NAME')?.val || '', m = nm.match(/^(.*?)\s*\/(.*?)\/?\s*$/);
    const given = (m ? m[1] : nm).trim().split(/\s+/), sex = g(r, 'SEX')?.val;
    people[id] = {id, first: given[0] || '?', middle: given.slice(1).join(' ') || undefined, last: (m ? m[2] : '') || '?',
      gender: sex === 'M' ? 'm' : sex === 'F' ? 'f' : undefined, birth: g(r, 'BIRT', 'DATE')?.val, birthPlace: g(r, 'BIRT', 'PLAC')?.val,
      death: g(r, 'DEAT', 'DATE')?.val, deathPlace: g(r, 'DEAT', 'PLAC')?.val, job: g(r, 'OCCU')?.val, bio: g(r, 'NOTE')?.val, partnerIds: [], exIds: []};
  });
  recs.filter(r => r.tag === 'FAM').forEach(r => {
    const h = ids.get(g(r, 'HUSB')?.val || ''), w = ids.get(g(r, 'WIFE')?.val || '');
    if (h && w) { people[h].partnerIds.push(w); people[w].partnerIds.push(h); }
    r.kids.filter(k => k.tag === 'CHIL').forEach(k => { const c = people[ids.get(k.val)!]; if (c) { if (h) c.fatherId = h; if (w) c.motherId = w; } });
  });
  return {people};
}
