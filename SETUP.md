# Finanze Piccolini: come metterla in funzione

Serve una volta sola, circa 15 minuti. Ti serve un account Google (per Firebase) e il tuo account GitHub.

## 1. Crea il progetto Firebase (dove stanno i dati)

1. Vai su <https://console.firebase.google.com> ed entra con il tuo account Google.
2. **Crea un progetto** → nome `finanze-piccolini` → Google Analytics **disattivato** → Crea.
3. Nella pagina del progetto clicca l'icona **`</>`** (Web) per aggiungere un'app web:
   - nickname: `finanze`
   - **non** spuntare Firebase Hosting
   - clicca *Registra app*.
4. Ti mostra un blocco `const firebaseConfig = { apiKey: ..., authDomain: ..., ... }`.
   **Copialo e incollalo a Claude.** (Non è una password: la protezione sta nelle regole del punto 3.)

## 2. Crea il database

1. Menu a sinistra → **Build → Firestore Database** → *Crea database*.
2. Posizione: **eur3 (europe-west)** → Avanti.
3. Scegli **Avvia in modalità di produzione** → Crea.

## 3. Crea i due accessi e proteggi i dati

1. Menu → **Build → Authentication** → *Inizia* → scheda **Metodo di accesso** → **Email/password** → Abilita → Salva.
2. Scheda **Utenti** → *Aggiungi utente*: la tua email e una password. Ripeti per Marti.
3. Nella lista utenti c'è la colonna **UID utente** (una stringa tipo `aB3dE...`). **Copia i due UID e mandali a Claude** (dicendo quale è di chi).
4. Claude ti restituisce il testo delle regole. Vai su **Firestore Database → Regole**, sostituisci tutto con quel testo e clicca **Pubblica**.
   Da quel momento solo voi due potete leggere e scrivere i dati.

## 4. Installa l'app sul telefono

Claude ti darà l'indirizzo (tipo `https://<tuo-utente>.github.io/finanze-piccolini/`).

- **iPhone**: apri il link con **Safari** → tasto Condividi (quadrato con freccia) → **Aggiungi alla schermata Home**.
- **Android**: apri il link con **Chrome** → menu ⋮ → **Installa app** (o *Aggiungi a schermata Home*).

Apri l'app dall'icona ed entra con email e password. Rimani collegato: non serve rifare l'accesso.

## 5. Uso quotidiano

- **+** in basso: nuovo movimento. Con **£** l'app converte in euro al cambio BCE del giorno (lo puoi correggere).
- **Altro → Patrimonio → Aggiorna saldi del mese**: una volta al mese, i saldi dei conti.
- **Altro → Impostazioni**: categorie, budget, conti, **Esporta in Excel**, **Scarica backup completo**.
- Funziona anche senza rete: quello che inserisci si sincronizza appena torna la connessione.

**Consiglio:** una volta al mese, *Impostazioni → Scarica backup completo* e salva il file su Drive/PC.
