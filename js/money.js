// Importi: sempre centesimi interi.

// "23,5" → 2350 · "1.234,56" → 123456 · "12.50" → 1250. null se non valido o ≤ 0.
export function parseAmount(str) {
  let s = String(str ?? '').trim().replace(/\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) return null;
  const frac = (m[2] || '').padEnd(3, '0');
  const cents = Number(m[1]) * 100 + Number(frac.slice(0, 2)) + (Number(frac[2]) >= 5 ? 1 : 0);
  return cents > 0 ? cents : null;
}

const fmt = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
export const formatEuro = cents => fmt.format(cents / 100).replace(/[  ]/g, ' ');

export const gbpToEur = (gbpCents, rate) => Math.round(gbpCents * rate);
