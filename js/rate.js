// Cambio GBP→EUR della BCE (via Frankfurter); offline usa l'ultimo salvato.
const URL = 'https://api.frankfurter.dev/v1/latest?base=GBP&symbols=EUR';
const KEY = 'fx-gbp-eur';

export async function getRate({ fetchFn = globalThis.fetch, storage = globalThis.localStorage } = {}) {
  try {
    const r = await fetchFn(URL);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const saved = { rate: j.rates.EUR, date: j.date };
    storage.setItem(KEY, JSON.stringify(saved));
    return { ...saved, stale: false };
  } catch {
    const saved = JSON.parse(storage.getItem(KEY) || 'null');
    return { rate: saved?.rate ?? null, date: saved?.date ?? null, stale: true };
  }
}
