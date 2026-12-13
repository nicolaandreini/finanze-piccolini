// Backup completo (JSON, ripristinabile) ed esportazione Excel.
import { COLLECTIONS, values } from './store.js';

export const toBackup = state =>
  ({ version: 1, exportedAt: Date.now(), ...Object.fromEntries(COLLECTIONS.map(c => [c, values(state, c)])) });

// Collezioni aggiunte dopo: i backup precedenti non le hanno.
const OPTIONAL = ['holdings', 'instruments'];

export function validateBackup(b) {
  if (!b || typeof b !== 'object') return ['Il file non è un backup valido'];
  const errs = [];
  if (b.version !== 1) errs.push(`Versione non supportata: ${b.version}`);
  for (const c of COLLECTIONS) if (!Array.isArray(b[c] ?? (OPTIONAL.includes(c) ? [] : null))) errs.push(`Manca la sezione "${c}"`);
  for (const t of Array.isArray(b.tx) ? b.tx : []) {
    if (!Number.isInteger(t.cents) || t.cents <= 0) errs.push(`Movimento ${t.id}: cents non valido (${t.cents})`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date)) errs.push(`Movimento ${t.id}: data non valida (${t.date})`);
    if (t.type !== 'in' && t.type !== 'out') errs.push(`Movimento ${t.id}: tipo non valido (${t.type})`);
  }
  return errs;
}

export const XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';

export async function exportXlsx(state, accountsSorted) {
  const X = await import(XLSX_URL);
  const wb = X.utils.book_new();
  const tx = values(state, 'tx').sort((a, b) => (a.date < b.date ? -1 : 1));
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(tx.map(t => ({
    Data: t.date, Tipo: t.type === 'in' ? 'Entrata' : 'Uscita', 'Importo €': t.cents / 100, Categoria: t.cat,
    Sottocategoria: t.sub, Descrizione: t.desc, 'Importo £': t.gbpCents ? t.gbpCents / 100 : '', Cambio: t.rate || '',
  }))), 'Movimenti');
  const snaps = values(state, 'snapshots').sort((a, b) => (a.id < b.id ? -1 : 1));
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(snaps.map(s => ({
    Mese: s.id,
    ...Object.fromEntries(accountsSorted.map(a => [a.name, (s.balances?.[a.id] ?? 0) / 100])),
    ...Object.fromEntries(Object.entries(s.legacy || {}).map(([k, v]) => [`${k} (storico)`, v / 100])),
  }))), 'Patrimonio');
  const cats = values(state, 'config')[0]?.categories || [];
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(cats.flatMap(c => (c.subs.length ? c.subs : ['']).map(s => ({
    Categoria: c.name, Sottocategoria: s, Straordinaria: c.extraordinary ? 'sì' : '',
  })))), 'Categorie');
  X.writeFile(wb, `finanze-${new Date().toLocaleDateString('sv-SE')}.xlsx`);
}

export function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
