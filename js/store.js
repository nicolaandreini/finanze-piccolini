// Stato in memoria: una Map per collezione, documenti per id (anche quelli cancellati).
export const COLLECTIONS = ['tx', 'accounts', 'snapshots', 'recurring', 'goals', 'config', 'holdings', 'instruments'];

export const newState = () => Object.fromEntries(COLLECTIONS.map(c => [c, new Map()]));

export function merge(state, coll, docs) {
  for (const d of docs) state[coll].set(d.id, d);
}

export const lastSeen = map => Math.max(0, ...[...map.values()].map(d => d.updatedAt || 0));

// ponytail: margine fisso di 1 giorno per orologi dei telefoni non allineati;
// se uno è sballato di più, usare serverTimestamp al posto di Date.now().
export const syncFrom = map => Math.max(0, lastSeen(map) - 86_400_000);

export const values = (state, coll) => [...state[coll].values()].filter(d => !d.deleted);
