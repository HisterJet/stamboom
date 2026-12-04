import {useEffect, useRef, useState} from 'react';
import type {Tree} from './types';
const KEY = 'stamboom-v1';
export const uid = () => Math.random().toString(36).slice(2, 10);
export function useTree() {
  const [tree, setTree] = useState<Tree>(() => {
    try { const t = JSON.parse(localStorage.getItem(KEY) || ''); if (t?.people) return t; } catch {}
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
