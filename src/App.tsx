import {useEffect, useMemo, useRef, useState} from 'react';
import {useTree, uid, clean} from './store';
import {layout, separate, W, H, Dir} from './layout';
import type {Person, Tree} from './types';
import {full, yr, years} from './util'; import {toGedcom, fromGedcom} from './gedcom'; import {Timeline, MapView, Sources, Events, MediaPanel, Docs} from './Views'; import {getMedia} from './media'; import {makeBackup, readBackup} from './backup';

type Mode = 'all' | 'anc' | 'desc' | 'branch';
const FIELDS: [keyof Person, string][] = [['first', 'Voornaam *'], ['last', 'Achternaam *'], ['middle', 'Tweede naam'], ['prefix', 'Tussenvoegsel'], ['nick', 'Bijnaam'],
  ['birth', 'Geboortedatum / -jaar'], ['birthPlace', 'Geboorteplaats'], ['death', 'Overlijdensdatum / -jaar'], ['deathPlace', 'Overlijdensplaats'], ['job', 'Beroep'], ['residence', 'Woonplaats'], ['nationality', 'Nationaliteit']];

export default function App() {
  const {tree, commit, undo, redo} = useTree();
  const [sel, setSel] = useState<string>();
  const [mode, setMode] = useState<Mode>('all'); const [anchor, setAnchor] = useState<string>(); const [dir, setDir] = useState<Dir>('v');
  const [view, setView] = useState({x: 300, y: 120, k: 1});
  const [menu, setMenu] = useState<{x: number; y: number; id: string} | null>(null);
  const [q, setQ] = useState(''); const [stats, setStats] = useState(false); const [urls, setUrls] = useState<Record<string, string>>({}); const [tab, setTab] = useState<'tree' | 'map' | 'time'>('tree');
  const [drag, setDrag] = useState<{id: string; x: number; y: number} | null>(null);
  const [dark, setDark] = useState(matchMedia('(prefers-color-scheme: dark)').matches);
  const svg = useRef<SVGSVGElement>(null); const space = useRef(false); const act = useRef<any>(null);

  const all = useMemo(() => Object.values(tree.people), [tree]);
  const vis = useMemo(() => {   // filter op voorouders, nakomelingen of een hele tak, vastgezet op de persoon die je koos
    if (mode === 'all' || !anchor || !tree.people[anchor]) return all;
    const s = new Set([anchor]), seen = new Set<string>();
    const up = (id: string) => { const p = tree.people[id]; [p?.fatherId, p?.motherId].forEach(a => { if (a && tree.people[a] && !s.has(a)) { s.add(a); up(a); } }); };
    const down = (id: string) => all.forEach(c => { if ((c.fatherId === id || c.motherId === id) && !s.has(c.id)) { s.add(c.id); down(c.id); } });
    // tak = deze persoon + partner(s) + alle nakomelingen, steeds met hun partners
    const branch = (id: string) => { if (seen.has(id)) return; seen.add(id); const grp = [id, ...(tree.people[id]?.partnerIds || [])].filter(x => tree.people[x]); grp.forEach(x => s.add(x));
      all.forEach(c => { if (grp.some(x => c.fatherId === x || c.motherId === x)) { s.add(c.id); branch(c.id); } }); };
    mode === 'anc' ? up(anchor) : mode === 'desc' ? down(anchor) : branch(anchor);
    return all.filter(p => s.has(p.id));
  }, [tree, mode, anchor]);
  const pickMode = (m: Mode) => { setMode(m); setAnchor(m === 'all' ? undefined : sel); };   // zonder gekozen persoon: eerst een persoon aanklikken
  const placed = useMemo(() => { const l = layout(vis, dir), fixed = new Set<string>();
    vis.forEach(p => { if (p.x != null && p.y != null) { l.set(p.id, {x: p.x, y: p.y}); fixed.add(p.id); } });
    return separate(l, fixed, dir); }, [vis, dir]);
  const pos = (p: Person) => drag?.id === p.id ? drag : placed.get(p.id) || {x: 0, y: 0};

  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const t = (e.target as HTMLElement).tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
      if (e.ctrlKey && e.key === 'z') { e.preventDefault(); undo(); }
      if (e.ctrlKey && e.key === 'y') { e.preventDefault(); redo(); }
      if (e.code === 'Space') { space.current = true; e.preventDefault(); }
    };
    const ku = (e: KeyboardEvent) => { if (e.code === 'Space') space.current = false; };
    addEventListener('keydown', kd); addEventListener('keyup', ku);
    return () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); };
  }, []);
  useEffect(() => {
    const el = svg.current!;
    const f = (e: WheelEvent) => {
      e.preventDefault(); const r = el.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      setView(v => { const k = Math.min(8, Math.max(.04, v.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015))));
        return {k, x: mx - (mx - v.x) * k / v.k, y: my - (my - v.y) * k / v.k}; });
    };
    el.addEventListener('wheel', f, {passive: false}); return () => el.removeEventListener('wheel', f);
  }, []);

  const loading = useRef(new Set<string>());
  useEffect(() => { all.forEach(p => { const id = p.photo; if (id && !loading.current.has(id)) { loading.current.add(id);
    getMedia(id).then(b => b && setUrls(u => ({...u, [id]: URL.createObjectURL(b)}))).catch(() => {}); } }); }, [all]);
  const upd = (id: string, patch: Partial<Person>) => commit(t => ({people: {...t.people, [id]: {...t.people[id], ...patch}}}));
  const addFirst = () => { const p: Person = {id: uid(), first: 'Nieuw', last: '', partnerIds: [], exIds: []}; commit(t => ({people: {...t.people, [p.id]: p}})); setSel(p.id); };
  const rel = (kind: 'parent' | 'child' | 'partner' | 'ex', id: string) => {
    const b = tree.people[id]; if (kind === 'parent' && b.fatherId && b.motherId) return;
    const n: Person = {id: uid(), first: 'Nieuw', last: b.last, partnerIds: [], exIds: []};
    const B = {...b};
    if (kind === 'parent') { if (!b.fatherId) { n.gender = 'm'; B.fatherId = n.id; } else { n.gender = 'f'; n.last = ''; B.motherId = n.id; } }
    if (kind === 'child') { if (b.gender === 'f') { n.motherId = id; n.fatherId = b.partnerIds[0]; } else { n.fatherId = id; n.motherId = b.partnerIds[0]; } }
    if (kind === 'partner') { n.partnerIds = [id]; B.partnerIds = [...b.partnerIds, n.id]; if (b.gender === 'm') n.gender = 'f'; else if (b.gender === 'f') n.gender = 'm'; }
    if (kind === 'ex') { n.exIds = [id]; B.exIds = [...b.exIds, n.id]; }
    commit(t => { const P = {...t.people, [id]: B, [n.id]: n};
      // eerste partner: kinderen met alleen deze ouder krijgen de nieuwe partner als tweede ouder
      if (kind === 'partner' && b.partnerIds.length === 0) Object.values(t.people).forEach(c => {
        if (c.fatherId === id && !c.motherId) P[c.id] = {...c, motherId: n.id};
        else if (c.motherId === id && !c.fatherId) P[c.id] = {...c, fatherId: n.id}; });
      return {people: P}; }); setSel(n.id);
  };
  const del = (id: string) => { commit(t => { const P: Record<string, Person> = {};
    for (const p of Object.values(t.people)) if (p.id !== id) P[p.id] = {...p, fatherId: p.fatherId === id ? undefined : p.fatherId, motherId: p.motherId === id ? undefined : p.motherId,
      partnerIds: p.partnerIds.filter(x => x !== id), exIds: p.exIds.filter(x => x !== id)};
    return {people: P}; }); setSel(undefined); };
  const focus = (id: string) => { setSel(id); setQ(''); if (mode !== 'all' && !anchor) setAnchor(id); const r = svg.current!.getBoundingClientRect(), p = pos(tree.people[id]);
    setView(v => ({...v, x: r.width / 2 - (p.x + W / 2) * v.k, y: r.height / 2 - (p.y + H / 2) * v.k})); };
  const reflow = () => commit(t => ({people: Object.fromEntries(Object.values(t.people).map(p => [p.id, {...p, x: undefined, y: undefined}]))}));
  const world = (cx: number, cy: number) => { const r = svg.current!.getBoundingClientRect(); return {x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k}; };
  const idAt = (e: React.MouseEvent) => (e.target as Element).closest('[data-id]')?.getAttribute('data-id') || undefined;

  const down = (e: React.PointerEvent) => {
    setMenu(null); if (e.button !== 0) return; const id = idAt(e);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    if (id && !space.current) { const o = pos(tree.people[id]); act.current = {t: 'n', id, sx: e.clientX, sy: e.clientY, ox: o.x, oy: o.y, m: false}; setSel(id); if (mode !== 'all' && !anchor) setAnchor(id); }
    else act.current = {t: 'p', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y};
  };
  const move = (e: React.PointerEvent) => {
    const a = act.current; if (!a) return; const dx = e.clientX - a.sx, dy = e.clientY - a.sy;
    if (a.t === 'p') setView(v => ({...v, x: a.vx + dx, y: a.vy + dy}));
    else if (a.m || Math.hypot(dx, dy) > 3) { a.m = true; setDrag({id: a.id, x: a.ox + dx / view.k, y: a.oy + dy / view.k}); }
  };
  const up = () => { const a = act.current; act.current = null;
    if (a?.t === 'n' && a.m && drag) upd(a.id, {x: drag.x, y: drag.y}); setDrag(null); };

  const hits = q.trim() ? all.filter(p => [full(p), p.nick, p.birthPlace, p.deathPlace, p.job, p.birth, p.death, ...(p.tags || [])].join(' ').toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];
  const edge = (a: {x: number; y: number}, b: {x: number; y: number}) => dir === 'v'  // a = middelpunt van de ouder(s)
    ? `M${a.x},${a.y} C${a.x},${a.y + H / 2 + 45} ${b.x + W / 2},${b.y - 45} ${b.x + W / 2},${b.y}`
    : `M${a.x},${a.y} C${a.x + W / 2 + 45},${a.y} ${b.x - 45},${b.y + H / 2} ${b.x},${b.y + H / 2}`;
  const ids = new Set(vis.map(p => p.id));
  const inView = (o: {x: number; y: number}) => o.x + W >= -view.x / view.k - 150 && o.x <= (innerWidth - view.x) / view.k + 150 && o.y + H >= -view.y / view.k - 150 && o.y <= (innerHeight - view.y) / view.k + 150;
  // Stamboomlijnen: vanuit het midden van de ouders één lijn omlaag, dan een horizontale lijn, dan korte lijnen naar elk kind
  const famEdges = () => { const g = new Map<string, {ps: Person[]; ks: Person[]}>(), v = dir === 'v';
    vis.forEach(c => { const ps = [c.fatherId, c.motherId].filter((x): x is string => !!x && ids.has(x)); if (!ps.length) return;
      const k = ps.join('|'); if (!g.has(k)) g.set(k, {ps: ps.map(x => tree.people[x]), ks: []}); g.get(k)!.ks.push(c); });
    const fam = [...g.entries()].map(([k, {ps, ks}]) => { const P = ps.map(pos), K = ks.map(pos);
      const ax = P.reduce((s, z) => s + z.x, 0) / P.length + W / 2, ay = P.reduce((s, z) => s + z.y, 0) / P.length + H / 2;
      const pe = v ? Math.max(...P.map(z => z.y)) + H : Math.max(...P.map(z => z.x)) + W, ke = v ? Math.min(...K.map(z => z.y)) : Math.min(...K.map(z => z.x));
      const a0 = v ? ax : ay, along = K.map(z => { const c = v ? z.x + W / 2 : z.y + H / 2; return Math.abs(c - a0) <= 24 ? a0 : c; });  // bijna recht onder de ouders: dan een rechte lijn
      return {k, P, K, ax, ay, pe, ke, along, mid: ke > pe + 20 ? pe + (ke - pe) / 2 : pe + 20, i0: Math.min(...along, a0), i1: Math.max(...along, a0), c: 0};
    });
    // elke familie krijgt een eigen "baan" voor de dwarslijn, zodat dwarslijnen van verschillende gezinnen nooit over elkaar heen lopen
    const placed = new Map<number, {c: number; i0: number; i1: number}[]>();
    const free = (f: {i0: number; i1: number}, c: number) => { const bk = Math.round(c / 10);
      return ![bk - 1, bk, bk + 1].some(b => (placed.get(b) || []).some(o => Math.abs(o.c - c) < 9 && o.i0 < f.i1 + 12 && o.i1 > f.i0 - 12)); };
    [...fam].sort((x, y) => x.i0 - y.i0).forEach(f => {
      const lo = f.pe + 10, hi = f.ke - 10;
      f.c = f.i1 - f.i0 < 1 ? f.mid : [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map(n => f.mid + n * 10).find(c => (c === f.mid || (c >= lo && c <= hi)) && free(f, c)) ?? f.mid;
      const bk = Math.round(f.c / 10); placed.set(bk, [...(placed.get(bk) || []), {c: f.c, i0: f.i0, i1: f.i1}]);
    });
    return fam.map(f => { const {k, P, K, ax, ay, c, along, i0, i1} = f;
      const d = v ? `M${ax},${ay}V${c}M${i0},${c}H${i1}` + K.map((z, i) => `M${along[i]},${c}V${z.y}`).join('')
        : `M${ax},${ay}H${c}M${c},${i0}V${i1}` + K.map((z, i) => `M${c},${along[i]}H${z.x}`).join('');
      return {k, d, show: [...P, ...K].some(inView)}; }); };
  const dl = (n: string, b: Blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); };
  const sub = (): Tree => clean({people: Object.fromEntries(vis.map(p => [p.id, p]))});   // alleen de personen van de huidige weergave/tak
  const exportJson = (v = false) => dl(v ? 'stamboom-tak.json' : 'stamboom.json', new Blob([JSON.stringify(v ? sub() : tree, null, 2)], {type: 'application/json'}));
  const exportZip = (v = false) => { makeBackup(v ? sub() : tree).then(b => dl(v ? 'stamboom-tak-backup.zip' : 'stamboom-backup.zip', b)).catch(() => alert('Back-up maken is mislukt.')); };
  const exportGed = (v = false) => dl(v ? 'stamboom-tak.ged' : 'stamboom.ged', new Blob([toGedcom(v ? Object.values(sub().people) : all)], {type: 'text/plain'}));
  const svgStr = () => { if (!vis.length) return ''; const ps = vis.map(pos);
    const x0 = Math.min(...ps.map(o => o.x)) - 30, y0 = Math.min(...ps.map(o => o.y)) - 30, w = Math.max(...ps.map(o => o.x)) + W + 30 - x0, h = Math.max(...ps.map(o => o.y)) + H + 30 - y0;
    const esc = (t: string) => t.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]!));
    let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${w}" height="${h}" font-family="Arial,sans-serif"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fff"/>`;
    famEdges().forEach(f => { o += `<path d="${f.d}" fill="none" stroke="#999" stroke-width="1.5"/>`; });
    vis.forEach(a => a.partnerIds.forEach(i => { if (ids.has(i) && a.id < i) { const A = pos(a), B = pos(tree.people[i]); o += `<line x1="${A.x + W / 2}" y1="${A.y + H / 2}" x2="${B.x + W / 2}" y2="${B.y + H / 2}" stroke="#3b6cf6"/>`; } }));
    vis.forEach(n => { const c = pos(n); o += `<rect x="${c.x}" y="${c.y}" width="${W}" height="${H}" rx="12" fill="#fff" stroke="#bbb"/><text x="${c.x + 14}" y="${c.y + 26}" font-size="13" font-weight="600">${esc(full(n).slice(0, 22))}</text><text x="${c.x + 14}" y="${c.y + 46}" font-size="11" fill="#777">${esc(years(n))}</text>`; });
    return o + '</svg>'; };
  const exportSvg = () => { const s = svgStr(); s && dl('stamboom.svg', new Blob([s], {type: 'image/svg+xml'})); };
  const exportPng = () => { const s = svgStr(); if (!s) return; const m = s.match(/width="([\d.]+)" height="([\d.]+)"/)!, sc = Math.min(3, 8000 / Math.max(+m[1], +m[2])), im = new Image();
    im.onload = () => { const c = document.createElement('canvas'); c.width = +m[1] * sc; c.height = +m[2] * sc; const x = c.getContext('2d')!; x.scale(sc, sc); x.drawImage(im, 0, 0); c.toBlob(b => b && dl('stamboom.png', b)); };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); };
  const exportPdf = () => { const w = open(''); if (!w) return; w.document.write('<style>@page{margin:10mm}svg{width:100%;height:auto}</style>' + svgStr()); w.document.close(); w.print(); };
  const importFile = async (f?: File) => { if (!f) return;
    if (/\.zip$/i.test(f.name)) { try { const t = await readBackup(f); commit(() => clean(t)); } catch { alert('Dit is geen geldige back-up.'); } return; }
    const txt = await f.text();
    try { if (/\.ged$/i.test(f.name)) commit(() => clean(fromGedcom(txt))); else { const t = JSON.parse(txt); if (t.people) commit(() => clean(t)); else throw 0; } } catch { alert('Dit bestand kon niet worden gelezen als JSON of GEDCOM.'); } };

  const p = sel ? tree.people[sel] : undefined;
  return (
    <div className="app">
      <header>
        <b className="logo">Stamboom</b>
        <div className="seg">{([['tree', 'Boom'], ['map', 'Kaart'], ['time', 'Tijdlijn']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
        <div className="search"><input placeholder="Zoek op naam, plaats, jaar, beroep, tag…" value={q} onChange={e => setQ(e.target.value)}/>
          {hits.length > 0 && <div className="pop">{hits.map(h => <button key={h.id} onClick={() => focus(h.id)}>{full(h)} <i>{years(h)}</i></button>)}</div>}</div>
        <div className="seg">{([['all', 'Hele familie'], ['anc', 'Voorouders'], ['desc', 'Nakomelingen'], ['branch', 'Tak']] as [Mode, string][]).map(([m, l]) =>
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => pickMode(m)} title={m === 'all' ? '' : 'Toont de gekozen persoon (eerst aanklikken) met ' + (m === 'anc' ? 'zijn/haar voorouders' : m === 'desc' ? 'alle nakomelingen' : 'partner en alle nakomelingen met hun partners')}>{l}</button>)}</div>
        {mode !== 'all' && <span className="chip">{anchor && tree.people[anchor]
          ? <>{{anc: 'Voorouders', desc: 'Nakomelingen', branch: 'Tak'}[mode]} van {full(tree.people[anchor])} · {vis.length} personen</>
          : <>Klik op een persoon om te kiezen</>} <button onClick={() => pickMode('all')} title="Filter uitzetten">✕</button></span>}
        <div className="seg"><button className={dir === 'v' ? 'on' : ''} onClick={() => { setDir('v'); reflow(); }}>Verticaal</button><button className={dir === 'h' ? 'on' : ''} onClick={() => { setDir('h'); reflow(); }}>Horizontaal</button></div>
        <button onClick={reflow}>Herindelen</button><button onClick={undo}>↶</button><button onClick={redo}>↷</button>
        <button onClick={() => setStats(true)}>Statistieken</button><select className="exp" value="" onChange={e => { ({zip: () => exportZip(), json: () => exportJson(), ged: () => exportGed(), vzip: () => exportZip(true), vjson: () => exportJson(true), vged: () => exportGed(true), svg: exportSvg, png: exportPng, pdf: exportPdf} as Record<string, () => void>)[e.target.value]?.(); }}>
          <option value="" disabled>Exporteer…</option>
          <optgroup label="Hele stamboom"><option value="zip">Back-up met foto's (ZIP)</option><option value="json">JSON (alleen gegevens)</option><option value="ged">GEDCOM</option></optgroup>
          <optgroup label="Huidige weergave / tak"><option value="vzip">Back-up met foto's (ZIP)</option><option value="vjson">JSON</option><option value="vged">GEDCOM</option><option value="svg">SVG</option><option value="png">PNG</option><option value="pdf">PDF</option></optgroup></select>
        <label className="btn">Importeer<input type="file" accept=".json,.ged,.zip" hidden onChange={e => { importFile(e.target.files?.[0]); e.target.value = ''; }}/></label>
        <button onClick={() => setDark(!dark)}>{dark ? '☀' : '☾'}</button>
      </header>
      <main>
        <svg ref={svg} className="canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up}
          
          onContextMenu={e => { e.preventDefault(); const id = idAt(e); if (id) { setSel(id); setMenu({x: e.clientX, y: e.clientY, id}); } }}
          style={{cursor: space.current ? 'grab' : 'default'}}>
          <defs><clipPath id="av"><rect x="12" y="11" width="40" height="40" rx="10"/></clipPath><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform={`translate(${view.x} ${view.y}) scale(${view.k})`}><circle cx="1" cy="1" r="1" fill="var(--dot)"/></pattern></defs>
          <rect width="100%" height="100%" fill="url(#dots)"/>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {famEdges().filter(f => f.show).map(f => <path key={f.k} d={f.d} className="edge"/>)}
            {vis.flatMap(a => [...a.partnerIds.map(i => [i, 0] as const), ...a.exIds.map(i => [i, 1] as const)]
              .filter(([i]) => ids.has(i) && (a.id < i || !tree.people[i].partnerIds.includes(a.id) && !tree.people[i].exIds.includes(a.id)))
              .map(([i, ex]) => { const A = pos(a), B = pos(tree.people[i]); return <line key={a.id + i} x1={A.x + W / 2} y1={A.y + H / 2} x2={B.x + W / 2} y2={B.y + H / 2} className={'edge partner' + (ex ? ' ex' : '')}/>; }))}
            {vis.map(n => { const o = pos(n); if (!inView(o)) return null; const hp = !!(n.photo && urls[n.photo]), small = view.k < .6, tx = hp ? 60 : 18, fs = small ? Math.min(22, 8 / view.k) : 13, mx = small ? Math.max(6, Math.floor((W - tx - 8) / (fs * .58))) : hp ? 16 : 22; return (
              <g key={n.id} data-id={n.id} transform={`translate(${o.x} ${o.y})`} className={'node' + (sel === n.id ? ' sel' : '')}>
                <rect width={W} height={H} rx="12"/><rect width="5" height={H - 20} x="0" y="10" rx="2.5" className={'g-' + (n.gender || 'x')}/>
                {hp && <image href={urls[n.photo!]} x="12" y="11" width="40" height="40" clipPath="url(#av)" preserveAspectRatio="xMidYMid slice"/>}
                {small ? <text x={tx} y={H / 2 + fs * .35} className="nm" style={{fontSize: fs}}>{`${n.first} ${n.last}`.trim().slice(0, mx)}</text>
                  : <><text x={tx} y="26" className="nm">{full(n).slice(0, mx)}</text><text x={tx} y="46" className="yr">{years(n)}{n.birthPlace && !hp ? '  ' + n.birthPlace.slice(0, 14) : ''}</text></>}
              </g>); })}
          </g>
        </svg>
        {!all.length && <div className="empty"><button onClick={addFirst}>Eerste persoon toevoegen</button></div>}
        {tab === 'time' && <div className="overlay"><Timeline people={all} onSelect={setSel}/></div>}
        {tab === 'map' && <div className="overlay"><MapView people={all} sel={sel} onSelect={setSel}/></div>}
        {menu && <div className="ctx" style={{left: menu.x, top: menu.y}}>
          {([['parent', 'Voeg ouder toe'], ['child', 'Voeg kind toe'], ['partner', 'Voeg partner toe'], ['ex', 'Voeg ex-partner toe']] as const).map(([k, l]) => <button key={k} onClick={() => { rel(k, menu.id); setMenu(null); }}>{l}</button>)}
          <button className="danger" onClick={() => { del(menu.id); setMenu(null); }}>Verwijderen</button></div>}
        {p && <aside>
          <div className="row"><h2>{full(p)}</h2><button onClick={() => setSel(undefined)}>✕</button></div>
          <MediaPanel p={p} upd={upd} url={p.photo ? urls[p.photo] : undefined}/>
          <div className="actions">{([['parent', '+ Ouder'], ['child', '+ Kind'], ['partner', '+ Partner'], ['ex', '+ Ex']] as const).map(([k, l]) => <button key={k} onClick={() => rel(k, p.id)}>{l}</button>)}</div>
          {FIELDS.map(([k, l]) => <label key={k}>{l}<input key={p.id + k + (p[k] || '')} defaultValue={(p[k] as string) || ''} onBlur={e => e.target.value !== (p[k] || '') && upd(p.id, {[k]: e.target.value.trim()})}/></label>)}
          <label>Geslacht<select value={p.gender || ''} onChange={e => upd(p.id, {gender: (e.target.value || undefined) as Person['gender']})}><option value="">–</option><option value="m">Man</option><option value="f">Vrouw</option><option value="x">Anders</option></select></label>
          <label>Tags (komma-gescheiden)<input key={p.id + (p.tags || []).join()} defaultValue={(p.tags || []).join(', ')} onBlur={e => upd(p.id, {tags: e.target.value.split(',').map(s => s.trim()).filter(Boolean)})}/></label>
          <label>Biografie / notities<textarea key={p.id + (p.bio || '')} defaultValue={p.bio || ''} rows={5} onBlur={e => e.target.value !== (p.bio || '') && upd(p.id, {bio: e.target.value})}/></label>
          <Events p={p} upd={upd}/><Docs p={p} upd={upd}/><Sources p={p} upd={upd}/><h3>Familie</h3>
          <div className="links">{[['Vader', p.fatherId ? [p.fatherId] : []], ['Moeder', p.motherId ? [p.motherId] : []], ['Partner', p.partnerIds], ['Ex', p.exIds],
            ['Kinderen', all.filter(c => c.fatherId === p.id || c.motherId === p.id).map(c => c.id)]].map(([l, l2]) => (l2 as string[]).length > 0 &&
            <div key={l as string}><span>{l as string}</span>{(l2 as string[]).map(i => tree.people[i] && <button key={i} onClick={() => focus(i)}>{full(tree.people[i])}</button>)}</div>)}</div>
          <button className="danger wide" onClick={() => confirm('Persoon verwijderen?') && del(p.id)}>Persoon verwijderen</button>
        </aside>}
        {stats && <Stats people={all} onClose={() => setStats(false)}/>}
      </main>
    </div>);
}

function Stats({people, onClose}: {people: Person[]; onClose: () => void}) {
  const top = (xs: (string | undefined)[]) => { const m: Record<string, number> = {}; xs.forEach(x => x && (m[x] = (m[x] || 0) + 1)); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${v})`).join(', ') || '–'; };
  const withY = people.filter(p => yr(p.birth)); const old = [...withY].sort((a, b) => yr(a.birth)! - yr(b.birth)!);
  const ages = people.filter(p => yr(p.birth) && yr(p.death)).map(p => yr(p.death)! - yr(p.birth)!);
  const kc = (p: Person) => people.filter(c => c.fatherId === p.id || c.motherId === p.id).length;
  const big = [...people].sort((a, b) => kc(b) - kc(a))[0];
  const gens = (() => { const m = layout(people, 'v'); return new Set([...m.values()].map(v => v.y)).size; })();
  const rows: [string, string][] = [['Personen', String(people.length)], ['Mannen / vrouwen', `${people.filter(p => p.gender === 'm').length} / ${people.filter(p => p.gender === 'f').length}`],
    ['Oudste (geboortejaar)', old[0] ? `${full(old[0])} (${yr(old[0].birth)})` : '–'], ['Jongste', old.length ? `${full(old[old.length - 1])} (${yr(old[old.length - 1].birth)})` : '–'],
    ['Gemiddelde leeftijd (overleden)', ages.length ? (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1) + ' jaar' : '–'],
    ['Meeste kinderen', big && kc(big) ? `${full(big)} (${kc(big)})` : '–'], ['Generaties', String(people.length ? gens : 0)],
    ['Meest voorkomende achternamen', top(people.map(p => p.last))], ['Plaatsen met de meeste familieleden', top(people.flatMap(p => [p.birthPlace, p.deathPlace]))]];
  return <div className="modal" onClick={onClose}><div className="card" onClick={e => e.stopPropagation()}><div className="row"><h2>Statistieken</h2><button onClick={onClose}>✕</button></div>
    {rows.map(([a, b]) => <div className="stat" key={a}><span>{a}</span><b>{b}</b></div>)}</div></div>;
}
