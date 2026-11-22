// Collegamento a Firebase (o modalità demo con ?demo). Tutto passa da `state` in memoria.
import { COLLECTIONS, newState, merge, syncFrom, values } from './store.js';
import { firebaseConfig } from './firebase-config.js';
import { DEFAULT_CATEGORIES } from './defaults.js';

const FB = 'https://www.gstatic.com/firebasejs/13.4.0/';
export const state = newState();
export const demo = new URLSearchParams(location.search).has('demo');
let fs, auth, db, onChange = () => {}, onError = console.error;

export const all = coll => values(state, coll);
export const get = (coll, id) => { const d = state[coll].get(id); return d && !d.deleted ? d : undefined; };

export async function initDb(opts) {
  ({ onChange, onError = console.error } = opts);
  if (demo) {
    const data = await (await fetch('demo-data.json')).json();
    for (const c of COLLECTIONS) merge(state, c, data[c] || []);
    return;
  }
  const [{ initializeApp }, a, f] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(m => import(FB + m)));
  const app = initializeApp(firebaseConfig);
  fs = f;
  auth = a.getAuth(app);
  auth._mod = a;
  db = f.initializeFirestore(app, { localCache: f.persistentLocalCache({ tabManager: f.persistentMultipleTabManager() }) });
}

export function onAuth(cb) {
  if (demo) return cb({ email: 'demo' });
  let started = false;
  auth._mod.onAuthStateChanged(auth, user => {
    if (user && !started) { started = true; startSync(); }
    cb(user);
  });
}

export const login = (email, pw) => auth._mod.signInWithEmailAndPassword(auth, email, pw);
export const logout = () => (demo ? location.reload() : auth._mod.signOut(auth).then(() => location.reload()));

async function startSync() {
  for (const c of COLLECTIONS) {
    const ref = fs.collection(db, c);
    try { merge(state, c, (await fs.getDocsFromCache(ref)).docs.map(d => d.data())); } catch { /* cache vuota */ }
    onChange();
    // Solo le modifiche dall'ultimo accesso: le letture non crescono con lo storico.
    fs.onSnapshot(fs.query(ref, fs.where('updatedAt', '>', syncFrom(state[c]))), snap => {
      merge(state, c, snap.docChanges().map(ch => ch.doc.data()));
      onChange();
    }, onError);
  }
}

function stamp(doc) {
  return { ...doc, id: doc.id || crypto.randomUUID(), updatedAt: Date.now(), deleted: doc.deleted ?? false };
}

// Non aspetta il server: offline la scrittura parte appena torna la rete.
export function put(coll, doc) {
  const d = stamp(doc);
  merge(state, coll, [d]);
  onChange();
  if (!demo) fs.setDoc(fs.doc(db, coll, d.id), d).catch(onError);
  return d;
}

export const remove = (coll, id) => put(coll, { ...state[coll].get(id), id, deleted: true });

export async function putMany(coll, docs) {
  const ds = docs.map(stamp);
  merge(state, coll, ds);
  onChange();
  if (demo) return;
  for (let i = 0; i < ds.length; i += 400) {
    const b = fs.writeBatch(db);
    for (const d of ds.slice(i, i + 400)) b.set(fs.doc(db, coll, d.id), d);
    await b.commit();
  }
}

export const config = () => get('config', 'main') || { id: 'main', categories: DEFAULT_CATEGORIES, budgets: {} };
export const catOf = name => config().categories.find(c => c.name === name);
