import {zipSync, unzipSync, strToU8, strFromU8} from 'fflate';
import {getMedia, putMedia} from './media'; import type {Tree} from './types';
/** Volledige back-up: stamboom + alle foto's en documenten in één ZIP-bestand. */
export async function makeBackup(tree: Tree): Promise<Blob> {
  const files: Record<string, Uint8Array> = {}, types: Record<string, string> = {}, ids = new Set<string>();
  Object.values(tree.people).forEach(p => { if (p.photo) ids.add(p.photo); p.docs?.forEach(d => ids.add(d.id)); });
  for (const id of ids) { const b = await getMedia(id); if (b) { files['media/' + id] = new Uint8Array(await b.arrayBuffer()); types[id] = b.type; } }
  files['stamboom.json'] = strToU8(JSON.stringify(tree)); files['media.json'] = strToU8(JSON.stringify(types));
  return new Blob([zipSync(files, {level: 0}) as BlobPart], {type: 'application/zip'});
}
/** Leest een back-up: zet de bestanden terug in de browseropslag en geeft de stamboom terug. */
export async function readBackup(f: File): Promise<Tree> {
  const z = unzipSync(new Uint8Array(await f.arrayBuffer())); if (!z['stamboom.json']) throw new Error('geen back-up');
  const types = z['media.json'] ? JSON.parse(strFromU8(z['media.json'])) : {};
  for (const k of Object.keys(z)) if (k.startsWith('media/')) { const id = k.slice(6); await putMedia(id, new Blob([z[k] as BlobPart], {type: types[id] || ''})); }
  return JSON.parse(strFromU8(z['stamboom.json']));
}
