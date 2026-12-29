// Doppia Sopravvivenza: i boss. Ogni cinque ondate uno dei nemici arriva dentro una macchina da guerra, con attacco
// e Super della macchina e non i suoi. I tipi di attacco sono quelli di kits.js; il disegno è in bossView.js.
// Niente import: questo file lo legge anche la guida.
// - big: quanto la macchina è più larga di un personaggio normale (chi guida resta della sua grandezza); flying: passa sopra muri e acqua
// - crush: camminando sfonda muri, cespugli e casse entro questa distanza
// - reach (Super): da quanto vicino la usa; root: secondi in cui sta fermo dopo un attacco
export const BOSSES = [
  {
    id: 'robot',
    name: 'Robottone',
    title: 'sul Robottone',
    text: 'Un robot con un martello gigante: da vicino fa malissimo. Con la Super scarica la corrente tutto intorno.',
    big: 0.7,
    crush: 1,
    root: 0.75,
    height: 5,
    kit: {
      hp: 15000, speed: 2.35, reload: 1.5, superNeed: 6000,
      attack: { name: 'Martellata', type: 'lob', kind: 'hammer', dmg: 1500, range: 2.7, time: 0.6, area: 1.75, push: 8 },
      super: { name: 'Scossa', type: 'lob', kind: 'shock', dmg: 1500, range: 0, reach: 4.6, time: 1.15, area: 4.6, push: 6, stun: 0.9 },
    },
  },
  {
    id: 'copter',
    name: 'Laccacottero',
    title: 'sul Laccacottero',
    text: 'Una bomboletta di lacca volante: passa sopra i muri e lancia bombe. Con la Super ne fa piovere tante insieme.',
    big: 0.6,
    flying: true,
    root: 0,
    height: 5.6,
    kit: {
      hp: 12500, speed: 2.7, reload: 1.35, superNeed: 5000,
      attack: { name: 'Bomba', type: 'lob', kind: 'bomb', dmg: 1100, range: 5.5, time: 0.9, area: 1.6, push: 4 },
      super: { name: 'Pioggia di bombe', type: 'rain', kind: 'bomb', n: 8, scatter: 3.4, dmg: 1000, range: 6, time: 1.15, area: 1.5, push: 4 },
    },
  },
  {
    id: 'armor',
    name: 'Armatura',
    title: "nell'Armatura coi cannoni",
    text: 'Una corazza enorme con due cannoni sulle spalle, guidata da dentro: spara raffiche da lontano. Con la Super lancia razzi che cadono dal cielo.',
    big: 0.6,
    crush: 1,
    root: 0.3,
    height: 4.6,
    kit: {
      hp: 14000, speed: 2.5, reload: 1.6, superNeed: 5000,
      attack: { name: 'Raffica', type: 'burst', kind: 'bullet', n: 7, gap: 0.09, dmg: 290, range: 8.5, speed: 13, r: 0.26, jitter: 0.13 },
      super: { name: 'Razzi', type: 'rain', kind: 'rocket', n: 6, scatter: 2.7, dmg: 1150, range: 8, time: 1.25, area: 1.6, push: 5 },
    },
  },
];

export const getBoss = (id) => BOSSES.find((b) => b.id === id) ?? null;
