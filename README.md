# Finanze Piccolini

App per il telefono (PWA) per tenere le spese di casa di Nino e Marti: movimenti, statistiche, budget, patrimonio, Magic.
Sostituisce il vecchio foglio LibreOffice.

- **App:** https://nicolaandreini.github.io/finanze-piccolini/
- **Codice:** https://github.com/nicolaandreini/finanze-piccolini (pubblico: **mai dati personali qui**)
- **Dati:** Firebase, progetto `finanze-piccolini` (Firestore + Authentication email/password)
- **Messa in funzione / installazione sul telefono:** vedi [SETUP.md](SETUP.md)

Questo file è il riferimento per chi deve fare modifiche: com'è fatta l'app, le regole da rispettare, come provarla e pubblicarla.

---

## 1. Cosa fa

| Schermata | Contenuto |
|---|---|
| **Home** | Spese, entrate e risparmio del mese con grafico degli ultimi 6 mesi, spese ricorrenti da confermare, budget, mese corrente rispetto alla media dei 6 mesi prima, ultimi movimenti |
| **+** | Inserimento veloce: uscita/entrata, importo in € o £ (cambio BCE modificabile), categoria, sottocategoria, descrizione, data |
| **Movimenti** | Ricerca per testo, filtri (categoria, date, importo), totale del risultato; tocca un movimento per modificarlo o eliminarlo |
| **Analisi** | Mese / Anno / Periodo: spese per categoria e sottocategoria con la media (nel mese: media dei 6 mesi prima; in anno/periodo: media al mese), andamento mensile, anno contro anno precedente, entrate per voce |
| **Altro → Patrimonio** | Fotografia mensile dei saldi per conto, storico e grafico |
| **Altro → Investimenti** | Deposito titoli dal file Excel della banca: valore (prezzi live da Yahoo), variazioni a 1 giorno, settimana, mese, 3 mesi, inizio anno e 1 anno accanto a MSCI World, andamento dal primo acquisto ricostruito dai prezzi di carico (ogni titolo comprato nella settimana in cui costava quanto il carico medio) contro gli stessi versamenti in MSCI World, dove mettere il versamento del mese rispetto all'allocazione obiettivo, volatilità e calo peggiore a 5 anni, aree e settori dentro gli ETF, ETF doppioni, costi (TER), zainetto fiscale, proiezione a 10-15 anni, scheda di ogni titolo |
| **Altro → Magic** | Bilancio netto (vendite − acquisti) del mese, dell'anno e da sempre, grafico cumulato |
| **Altro → Spese straordinarie** | Totale per anno ed elenco |
| **Altro → Riepilogo del mese** | Speso, entrato, risparmiato, categorie cresciute di più, Magic, straordinarie |
| **Altro → Obiettivi** | Obiettivi di risparmio con stima di arrivo al ritmo attuale |
| **Altro → Ricorrenti** | Spese che tornano ogni mese, confermate con un tocco dalla Home |
| **Altro → Impostazioni** | Categorie e sottocategorie, budget, conti, esporta Excel, backup e ripristino, esci |

## 2. Regole di dominio (non cambiarle senza motivo)

- **Importi sempre in centesimi interi** (`cents`), mai decimali. Conversione testo→centesimi solo con `parseAmount`, visualizzazione solo con `formatEuro`.
- **Tutto in euro.** La sterlina è solo un modo di inserire: si salvano `cents` (euro), `gbpCents` e `rate`.
- **Date come testo** `YYYY-MM-DD`, mesi `YYYY-MM`. Mai `new Date('2026-11-01')` per ricavare mesi (sposta il fuso orario). Per scorrere i mesi usare `monthsBetween` / `addMonths` (confronto numerico: come testo `"10000-01" < "9999-12"`, vedi bug §8).
- **Nessun campo "Chi"**: tutte le spese sono comuni.
- **Categoria Straordinarie** (`extraordinary: true`): conta in totali, saldo e patrimonio; **esclusa** da medie, confronti e budget.
- **Categoria Magic** (`type: 'both'`): le spese contano nelle uscite, le vendite nelle entrate; la sezione Magic mostra il netto.
- **Confronto con la media:** media dei 6 mesi completi precedenti (dal primo mese con dati), straordinarie escluse. Avviso solo se la differenza è **≥ 30 €** e **≥ 20%**.
- **Budget:** `ok` sotto l'80%, `warn` dall'80% al 100%, `over` oltre.
- **Cancellazioni "morbide":** un documento eliminato resta con `deleted: true`; tutte le statistiche lo ignorano.

## 3. Struttura del codice

Niente build, niente framework: file statici e moduli JavaScript. Librerie da CDN (Firebase 13.4.0, Chart.js 4.6.1, SheetJS 0.20.3 solo per l'export).

```
index.html            guscio dell'app, barra in basso, login
style.css             tutta la grafica (tema chiaro bianco/blu, variabili CSS in :root)
manifest.webmanifest  installazione come app
sw.js                 service worker: cache offline (alzare CACHE a ogni rilascio, vedi §6)
firestore.rules       regole di sicurezza (incollate a mano nella console Firebase)
icons/                icone dell'app

js/money.js           parseAmount, formatEuro, gbpToEur            (puro, testato)
js/stats.js           tutte le statistiche                         (puro, testato)
js/store.js           stato in memoria + logica di sincronizzazione (puro, testato)
js/backup.js          backup JSON, validazione, export Excel        (testato in parte)
js/rate.js            cambio GBP→EUR da Frankfurter/BCE, fallback offline (testato)
js/invest.js          investimenti: lettura export banca, classi, versamento, rischio, fisco (puro, testato)
js/prices.js          prezzi e storico da Yahoo attraverso il Worker
js/defaults.js        categorie e conti iniziali
js/db.js              collegamento Firebase, modalità demo, put/remove/putMany
js/firebase-config.js configurazione pubblica del progetto Firebase
js/ui.js              escape HTML, router, refresh, grafici, toast, pannelli
js/app.js             avvio, login, schermata "Altro"
js/screens/*.js       una schermata per file (registrata con route('nome', ...))
js/screens/common.js  pezzi condivisi: riga movimento, monogramma, grafico patrimonio

tests/*.test.mjs      test (node --test)
worker/               Cloudflare Worker "finanze-prezzi": ponte verso Yahoo Finance (solo GET /chart: storico settimanale 5 anni e giornaliero 2 anni, cache 1 h)
```

**Flusso dei dati:** `db.js` tiene tutto in `state` (una `Map` per collezione). Le schermate leggono con `all('tx')`, `get()`, `config()` e scrivono con `put()` / `remove()` / `putMany()`. Ogni modifica (anche dall'altro telefono) chiama `refresh()`, che ridisegna la schermata corrente al massimo una volta ogni 300 ms e mai mentre si sta scrivendo in un campo o sulla schermata "+".

## 4. Dati su Firebase

Collezioni Firestore (ogni documento ha `id`, `updatedAt` in ms e `deleted`):

| Collezione | Documento |
|---|---|
| `tx` | `{date, type: 'out'\|'in', cents, cat, sub, desc, gbpCents?, rate?, recurringId?}` |
| `snapshots` | id = `YYYY-MM`, `{balances: {idConto: cents}, legacy?: {Nino, Marti}}`; `legacy` = storico 2025 solo per persona |
| `accounts` | `{name, active, order}` |
| `recurring` | `{desc, cents, type, cat, sub, day: 1..28, active}` |
| `goals` | `{name, targetCents, savedCents}` |
| `holdings` | id = data del caricamento, `{date, cashCents, positions: [{isin, name, kind: 'azione'\|'etf'\|'etc', qty, avgPrice, price, ccy, costCents, valueCents}]}` |
| `instruments` | id = ISIN, scheda del titolo: `{name, symbol (Yahoo), histSymbol? (ETF equivalente con storico più lungo), cls, buy?, index?, ter, sectors: {nome: frazione}, regions: {nome: frazione}}` |
| `config` | un solo documento `main`: `{categories: [{name, type, icon, subs[], extraordinary?}], budgets: {categoria: cents}, invest?: {monthlyCents, targets: [{cls, pct, isin ('' = ETF con buy nella scheda, '-' = non si compra)}], taxLosses: [{year, cents}]}}` |

- **Offline:** Firestore con cache persistente; le scritture partono quando torna la rete.
- **Letture contenute:** all'avvio si legge dalla cache del telefono, poi dal server solo i documenti con `updatedAt` più recente (meno un giorno di margine per gli orologi dei telefoni), così le letture non crescono con lo storico.
- **Sicurezza:** `firestore.rules` consente lettura e scrittura solo ai due UID di Nino e Marti. Per aggiungere una persona: crearla in Authentication, aggiungere il suo UID alle regole e ripubblicarle dalla console.

## 5. Provare l'app sul PC

```bash
npm test                               # tutti i test (servono ~0,1 s)
python3 -m http.server 8765            # poi apri http://localhost:8765/?demo
```

`?demo` usa i dati del file locale `demo-data.json`, senza Firebase; le modifiche restano in memoria. `demo-data.json` non è nel repository (contiene dati veri): si genera copiando `import.json` (vedi §7).

## 6. Pubblicare una modifica

1. `npm test` deve essere tutto verde (c'è anche un test che blocca dati personali nel repository e controlla che ogni file `js/` sia nella cache offline).
2. Se aggiungi un file in `js/`, aggiungilo all'elenco `SHELL` in `sw.js`.
3. **Alza la versione** `CACHE = 'finanze-vN'` in `sw.js`, altrimenti i telefoni continuano a usare i file vecchi.
4. `git push`: GitHub Pages pubblica in circa un minuto.
5. Sui telefoni basta riaprire l'app: con la rete carica sempre l'ultima versione (`sw.js` usa prima la rete per i file dell'app, la cache solo offline).

**Worker dei prezzi** (solo se cambi `worker/index.js`): `cd worker && npx wrangler deploy` (account Cloudflare di Nicola). L'indirizzo è in `WORKER` dentro `js/prices.js`.

## 7. File solo locali (mai su GitHub)

Nella cartella sul PC, esclusi da `.gitignore` perché contengono dati personali:

- `financial_tracking_piccolini.ods`: il vecchio foglio.
- `tools/import_ods.py`: converte il foglio nel formato di backup dell'app (`python3 -I tools/import_ods.py financial_tracking_piccolini.ods import.json --self-test`). Il self-test confronta i totali con quelli del foglio; le correzioni manuali vanno in `tools/import_overrides.json`.
- `import.json`, `demo-data.json`: dati importati, caricabili con *Impostazioni → Ripristina da backup*.
- `patrimonio.xlsx` (e ogni `.xlsx`): export del deposito titoli.
- `tools/instruments.json`: schede dei titoli (classe, simbolo Yahoo, TER, settori, aree; dati indicativi), generate da `python3 -I tools/make_instruments.py tools/instruments.json` e caricate con *Impostazioni → Ripristina da backup*. Da aggiornare circa una volta l'anno o quando compri un titolo nuovo (in alternativa: tocca il titolo in Investimenti e scegli classe e simbolo).
- `docs/superpowers/`: documento di progetto e piano di lavoro originali.

## 8. Problemi già risolti (da non reintrodurre)

| Problema | Causa | Soluzione |
|---|---|---|
| App bloccata dopo l'importazione ("ha smesso di funzionare") | Ogni ridisegno creava nuovi grafici Chart.js senza distruggere i vecchi: centinaia di grafici invisibili in memoria durante la sincronizzazione | `render()` distrugge tutti i grafici prima di ridisegnare; `refresh()` raggruppa gli aggiornamenti (300 ms); animazioni dei grafici disattivate |
| Analisi → Periodo bloccava l'app | Periodo senza date = anno 9999; contando i mesi come testo, `"10000-01" <= "9999-12"` è vero, quindi il ciclo non finiva mai | Mesi contati con numeri (`monthsBetween`), periodo predefinito dal primo movimento a oggi; test dedicato |
| Dati personali nel repository pubblico | Documento di progetto e importatore contenevano cifre reali | Spostati fuori dal repository (storia riscritta prima della prima pubblicazione) + test `privacy.test.mjs` |
| Prima apertura offline con schermata vuota | Firebase non era nella cache offline | File Firebase in `SHELL` di `sw.js` + test |
| Ascoltatori di eventi che si accumulavano | Ogni schermata aggiungeva listener allo stesso `#main` | `render()` sostituisce `#main` con un elemento nuovo |

## 9. Cose note da migliorare

- In Magic tutte le sottocategorie compaiono sia per le uscite sia per le entrate.
- Il campo `icon` delle categorie è ancora salvato ma non più mostrato (si usano i monogrammi).
- Se gli orologi dei due telefoni differiscono di più di un giorno, la sincronizzazione potrebbe perdere modifiche: in quel caso usare `serverTimestamp` al posto di `Date.now()` in `db.js` (commento `ponytail:` in `store.js`).
- La registrazione di nuovi utenti non è bloccata in Firebase (chiunque con la chiave pubblica può creare un account), ma le regole impediscono a chiunque altro di leggere o scrivere dati. Per chiudere anche questo: Authentication → Impostazioni → disattivare la creazione di account dal client.

## 10. Idee per il futuro

- Più valute oltre a £ (stesso schema di `gbpCents`/`rate`).
- Notifica a fine mese con il riepilogo.
- Grafico del patrimonio per conto (oggi solo totale).
- Investimenti: storico ricostruito dalle operazioni, investimenti di Marti, aggiornare da solo Patrimonio → "Investimenti Nino" dopo il caricamento del file.
- Collegamento a Cardmarket per importare le vendite Magic.
