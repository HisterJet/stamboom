import {useEffect, useMemo, useRef, useState} from 'react';
import L from 'leaflet'; import 'leaflet/dist/leaflet.css';
import type {Person} from './types'; import {full, yr} from './util'; import {uid} from './store'; import {putMedia, getMedia, resizeImage} from './media';
type Upd = (id: string, patch: Partial<Person>) => void;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export function Timeline({people, onSelect}: {people: Person[]; onSelect: (id: string) => void}) {
  const [f, setF] = useState({b: true, d: true, e: true});
  const ev = useMemo(() => { const o: {y: number; t: string; k: 'b' | 'd' | 'e'; id: string; pl?: string}[] = [];
    people.forEach(p => { const b = yr(p.birth), d = yr(p.death);
      if (b) o.push({y: b, t: 'Geboorte: ' + full(p), k: 'b', id: p.id, pl: p.birthPlace});
      if (d) o.push({y: d, t: 'Overlijden: ' + full(p), k: 'd', id: p.id, pl: p.deathPlace});
      (p.events || []).forEach(e => { const y = yr(e.date); if (y) o.push({y, t: `${e.title} – ${full(p)}`, k: 'e', id: p.id, pl: e.place}); }); });
    return o.filter(e => f[e.k]).sort((a, b) => a.y - b.y); }, [people, f]);
  return <div className="tl"><div className="seg">{([['b', 'Geboortes'], ['d', 'Overlijdens'], ['e', 'Gebeurtenissen']] as const).map(([k, l]) =>
    <button key={k} className={f[k] ? 'on' : ''} onClick={() => setF({...f, [k]: !f[k]})}>{l}</button>)}</div>
    {ev.length === 0 && <p className="mute">Nog geen gebeurtenissen met een jaartal.</p>}
    {ev.map((e, i) => <button key={i} className="ev" onClick={() => onSelect(e.id)}><b>{e.y}</b><span>{e.t}</span><i>{e.pl}</i></button>)}</div>;
}

export function MapView({people, sel, onSelect}: {people: Person[]; sel?: string; onSelect: (id: string) => void}) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map>(); const layer = useRef<L.LayerGroup>();
  const [f, setF] = useState({b: true, d: true, r: true});
  const [geo, setGeo] = useState<Record<string, [number, number] | null>>(() => { try { return JSON.parse(localStorage.getItem('geo-v1') || '{}'); } catch { return {}; } });
  useEffect(() => { const m = L.map(el.current!).setView([30, 10], 2);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© OpenStreetMap'}).addTo(m);
    map.current = m; layer.current = L.layerGroup().addTo(m); return () => { m.remove(); }; }, []);
  const places = useMemo(() => { const m = new Map<string, {p: Person; k: string}[]>();
    people.forEach(p => ([['b', p.birthPlace, 'geboren'], ['d', p.deathPlace, 'overleden'], ['r', p.residence, p.death || p.deathPlace ? 'woonde' : 'woont']] as const).forEach(([k, pl, lbl]) => {
      if (pl && f[k]) m.set(pl, [...(m.get(pl) || []), {p, k: lbl}]); })); return m; }, [people, f]);
  useEffect(() => { let stop = false; (async () => { const g = {...geo};
    for (const pl of places.keys()) { if (stop) return; if (pl in g) continue;
      try { const r = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(pl))).json();
        g[pl] = r[0] ? [+r[0].lat, +r[0].lon] : null; } catch { return; }
      setGeo({...g}); localStorage.setItem('geo-v1', JSON.stringify(g)); await sleep(1100); } })(); return () => { stop = true; }; }, [places]);
  useEffect(() => { const ly = layer.current!; ly.clearLayers();
    places.forEach((list, pl) => { const c = geo[pl]; if (!c) return;
      const d = document.createElement('div'); const h = document.createElement('b'); h.textContent = pl; d.append(h);
      ['woont', 'woonde', 'geboren', 'overleden'].forEach(k => { const g = list.filter(x => x.k === k).sort((a, b) => full(a.p).localeCompare(full(b.p))); if (!g.length) return;
        const t = document.createElement('div'); t.className = 'ph'; t.textContent = k[0].toUpperCase() + k.slice(1); d.append(t);
        const ul = document.createElement('ul'); g.forEach(({p}) => { const li = document.createElement('li'); li.className = 'pp'; li.textContent = full(p); li.onclick = () => onSelect(p.id); ul.append(li); }); d.append(ul); });
      L.circleMarker(c, {radius: 6 + Math.min(10, list.length), color: '#3b6cf6', fillOpacity: .6}).bindPopup(d).addTo(ly); }); }, [places, geo]);
  useEffect(() => { const p = people.find(x => x.id === sel); if (!p) return;
    const c = [p.residence, p.birthPlace, p.deathPlace].map(x => x && geo[x]).find(Boolean); if (c) map.current?.flyTo(c, 7); }, [sel]);
  return <div className="mapwrap"><div ref={el} className="map"/><div className="seg maptools">{([['b', 'Geboorte'], ['d', 'Overlijden'], ['r', 'Woonplaats']] as const).map(([k, l]) =>
    <button key={k} className={f[k] ? 'on' : ''} onClick={() => setF({...f, [k]: !f[k]})}>{l}</button>)}</div></div>;
}

export function Sources({p, upd}: {p: Person; upd: Upd}) {
  const [t, setT] = useState('Website'), [x, setX] = useState('');
  return <><h3>Bronnen</h3>{(p.sources || []).map((s, i) => <div className="src" key={i}><span>{s.type}</span>
    {/^https?:/.test(s.text) ? <a href={s.text} target="_blank" rel="noreferrer">{s.text}</a> : <em>{s.text}</em>}
    <button onClick={() => upd(p.id, {sources: p.sources!.filter((_, j) => j !== i)})}>✕</button></div>)}
    <div className="actions"><select value={t} onChange={e => setT(e.target.value)}>{['Website', 'Boek', 'Archief', 'Akte', 'Vrije tekst', 'Link'].map(o => <option key={o}>{o}</option>)}</select>
      <input value={x} onChange={e => setX(e.target.value)} placeholder="Tekst of url"/>
      <button onClick={() => { if (x) { upd(p.id, {sources: [...(p.sources || []), {type: t, text: x}]}); setX(''); } }}>+</button></div></>;
}

export function Events({p, upd}: {p: Person; upd: Upd}) {
  const [e, setE] = useState({date: '', title: '', place: ''});
  return <><h3>Gebeurtenissen (huwelijk, verhuizing, …)</h3>{(p.events || []).map((v, i) => <div className="src" key={i}><span>{v.date}</span><em>{v.title}{v.place ? ' · ' + v.place : ''}</em>
    <button onClick={() => upd(p.id, {events: p.events!.filter((_, j) => j !== i)})}>✕</button></div>)}
    <div className="evform"><input placeholder="Jaar/datum" value={e.date} onChange={a => setE({...e, date: a.target.value})}/><input placeholder="Titel" value={e.title} onChange={a => setE({...e, title: a.target.value})}/>
      <input placeholder="Plaats" value={e.place} onChange={a => setE({...e, place: a.target.value})}/>
      <button onClick={() => { if (e.title) { upd(p.id, {events: [...(p.events || []), {...e}]}); setE({date: '', title: '', place: ''}); } }}>+</button></div></>;
}

export function MediaPanel({p, upd, url}: {p: Person; upd: Upd; url?: string}) {
  const pick = async (f?: File) => { if (!f) return; try { const b = await resizeImage(f); const id = uid(); await putMedia(id, b); upd(p.id, {photo: id}); } catch { alert('Deze foto kon niet worden verwerkt.'); } };
  return <div className="media"><div className="avatar">{url ? <img src={url} alt=""/> : <span>{(p.first[0] || '?').toUpperCase()}</span>}</div>
    <div className="mbtns"><label className="btn">{p.photo ? 'Foto wijzigen' : 'Profielfoto kiezen'}<input type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }}/></label>
      {p.photo && <button onClick={() => upd(p.id, {photo: undefined})}>Foto verwijderen</button>}</div></div>;
}

export function Docs({p, upd}: {p: Person; upd: Upd}) {
  const add = async (fs: FileList | null) => { if (!fs?.length) return; const n: {id: string; name: string; type: string}[] = [];
    try { for (const f of Array.from(fs)) { const id = uid(); await putMedia(id, f); n.push({id, name: f.name, type: f.type}); } } catch { alert('Een bestand kon niet worden opgeslagen.'); }
    if (n.length) upd(p.id, {docs: [...(p.docs || []), ...n]}); };
  const open = async (id: string) => { const b = await getMedia(id); if (b) window.open(URL.createObjectURL(b), '_blank'); };
  return <><h3>Documenten, foto's, pdf, video, audio</h3>{(p.docs || []).map(d => <div className="src" key={d.id}><button className="lnk" onClick={() => open(d.id)}>{d.name}</button>
    <button onClick={() => upd(p.id, {docs: p.docs!.filter(x => x.id !== d.id)})}>✕</button></div>)}
    <label className="btn">+ Bestanden toevoegen<input type="file" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }}/></label></>;
}
