import type {Person} from './types';
export const full = (p: Person) => [p.first, p.middle, p.prefix, p.last].filter(Boolean).join(' ');
export const yr = (s?: string) => { const m = s?.match(/\d{4}/); return m ? +m[0] : undefined; };
export const years = (p: Person) => (p.birth || p.death) ? `${yr(p.birth) ?? '?'} – ${yr(p.death) ?? ''}` : '';
