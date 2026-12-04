import {useEffect, useRef, useState} from 'react';
import type {Tree} from './types';
const KEY = 'stamboom-v1';
/** Schoont gegevens op: ontbrekende velden aanvullen en verwijzingen naar niet-bestaande of dezelfde persoon verwijderen. */
export function clean(t: any): Tree {
  const P: Tree['people'] = {}, src = t?.people && typeof t.people === 'object' ? t.people : {};
  for (const k of Object.keys(src)) { const p = src[k]; if (p && typeof p === 'object') P[k] = {...p, id: k, first: String(p.first ?? '?'), last: String(p.last ?? ''),
    partnerIds: Array.isArray(p.partnerIds) ? p.partnerIds : [], exIds: Array.isArray(p.exIds) ? p.exIds : [], tags: Array.isArray(p.tags) ? p.tags : undefined,
    sources: Array.isArray(p.sources) ? p.sources : undefined, events: Array.isArray(p.events) ? p.events : undefined}; }
  for (const p of Object.values(P)) {
    const ok = (i?: string) => (i && i !== p.id && P[i] ? i : undefined);
    p.fatherId = ok(p.fatherId); p.motherId = ok(p.motherId);
    p.partnerIds = [...new Set(p.partnerIds)].filter(i => i !== p.id && P[i]); p.exIds = [...new Set(p.exIds)].filter(i => i !== p.id && P[i]);
    if (typeof p.x !== 'number' || typeof p.y !== 'number' || !isFinite(p.x) || !isFinite(p.y)) { p.x = undefined; p.y = undefined; }
  }
  return {people: P};
}
export const uid = () => Math.random().toString(36).slice(2, 10);
export function useTree() {
  const [tree, setTree] = useState<Tree>(() => {
    try { const t = JSON.parse(localStorage.getItem(KEY) || ''); if (t?.people) return clean(t); } catch {}
    return {people: {}};
  });
  const ref = useRef(tree); ref.current = tree;
  const past = useRef<Tree[]>([]); const future = useRef<Tree[]>([]);
  const commit = (fn: (t: Tree) => Tree) => {
    past.current.push(ref.current); if (past.current.length > 200) past.current.shift();
    future.current = []; setTree(fn(ref.current));
  };
  const undo = () => { const p = past.current.pop(); if (p) { future.current.push(ref.current); setTree(p); } };
  const redo = () => { const n = future.current.pop(); if (n) { past.current.push(ref.current); setTree(n); } };
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(tree)); }, [tree]); // autosave
  return {tree, commit, undo, redo};
}
