// Categorie e conti iniziali. Tenere allineato con CATEGORIES/ACCOUNTS in tools/import_ods.py
export const DEFAULT_CATEGORIES = [
 {
  "name": "Casa",
  "type": "out",
  "icon": "🏠",
  "subs": [
   "Affitto",
   "Mutuo",
   "Utenze",
   "Condominio",
   "Manutenzione",
   "Arredamento"
  ]
 },
 {
  "name": "Trasporti",
  "type": "out",
  "icon": "🚗",
  "subs": [
   "Carburante",
   "Assicurazione",
   "Bollo",
   "Manutenzione Auto",
   "Parcheggio",
   "Trasporto Pubblico",
   "Rata Auto",
   "Multa"
  ]
 },
 {
  "name": "Vitto",
  "type": "out",
  "icon": "🍽️",
  "subs": [
   "Supermercato",
   "Ristoranti",
   "Bar",
   "Delivery",
   "Pranzo Lavoro"
  ]
 },
 {
  "name": "Sport",
  "type": "out",
  "icon": "🎾",
  "subs": [
   "Palestra",
   "Attrezzatura",
   "Corsi",
   "Abbigliamento Sport",
   "Tennis",
   "Sci"
  ]
 },
 {
  "name": "Salute",
  "type": "out",
  "icon": "💊",
  "subs": [
   "Medico",
   "Farmacia",
   "Dentista",
   "Visite Specialistiche",
   "Assicurazione Salute"
  ]
 },
 {
  "name": "Viaggi",
  "type": "out",
  "icon": "✈️",
  "subs": [
   "Voli",
   "Hotel",
   "Noleggio",
   "Escursioni",
   "Trasporti Viaggio"
  ]
 },
 {
  "name": "Divertimento",
  "type": "out",
  "icon": "🎬",
  "subs": [
   "Cinema",
   "Concerti",
   "Streaming",
   "Libri",
   "Giochi",
   "Eventi"
  ]
 },
 {
  "name": "Regali",
  "type": "out",
  "icon": "🎁",
  "subs": [
   "Compleanni",
   "Natale",
   "Matrimoni",
   "Vari"
  ]
 },
 {
  "name": "Shopping",
  "type": "out",
  "icon": "🛍️",
  "subs": [
   "Abbigliamento",
   "Elettronica",
   "Beauty",
   "Casa Decor"
  ]
 },
 {
  "name": "Altro",
  "type": "out",
  "icon": "📦",
  "subs": [
   "Varie",
   "Imprevisti",
   "Commissioni",
   "Abbonamenti"
  ]
 },
 {
  "name": "Tasse",
  "type": "out",
  "icon": "🧾",
  "subs": [
   "Libera professione"
  ]
 },
 {
  "name": "Magic",
  "type": "both",
  "icon": "🃏",
  "subs": [
   "Bustine/Box",
   "Carte singole",
   "Tornei",
   "Accessori",
   "Vendite Cardmarket",
   "Altre vendite"
  ]
 },
 {
  "name": "Straordinarie",
  "type": "out",
  "icon": "⚠️",
  "subs": [
   "Visto/IHS",
   "Trasloco UK",
   "Matrimonio",
   "Imprevisti grossi"
  ],
  "extraordinary": true
 },
 {
  "name": "Entrate",
  "type": "in",
  "icon": "💰",
  "subs": [
   "Stipendio Nino",
   "Stipendio Marti",
   "Bonus Nino",
   "Bonus Marti",
   "Altro Entrate"
  ]
 }
];
export const DEFAULT_ACCOUNTS = [
 {
  "id": "cc-nino",
  "name": "Conto Corrente Nino",
  "active": true,
  "order": 0
 },
 {
  "id": "dep-nino",
  "name": "Conto Deposito Nino",
  "active": true,
  "order": 1
 },
 {
  "id": "cash-nino",
  "name": "Contanti Nino",
  "active": true,
  "order": 2
 },
 {
  "id": "inv-nino",
  "name": "Investimenti Nino",
  "active": true,
  "order": 3
 },
 {
  "id": "mkm",
  "name": "MKM",
  "active": true,
  "order": 4
 },
 {
  "id": "cc-marti",
  "name": "Conto Corrente Marti",
  "active": true,
  "order": 5
 },
 {
  "id": "dep-marti",
  "name": "Conto Deposito Marti",
  "active": true,
  "order": 6
 },
 {
  "id": "cash-marti",
  "name": "Contanti Marti",
  "active": true,
  "order": 7
 },
 {
  "id": "inv-marti",
  "name": "Investimenti Marti",
  "active": true,
  "order": 8
 },
 {
  "id": "fp-marti",
  "name": "Fondo Pensione Marti",
  "active": true,
  "order": 9
 }
];
