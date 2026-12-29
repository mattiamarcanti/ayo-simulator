// Doppia Sopravvivenza: i potenziamenti tra un'ondata e l'altra. Se ne sceglie uno su tre e vale per tutti e due
// i personaggi, fino alla fine della partita. Niente import: questo file lo legge anche la guida.
// - max: quante volte si può prendere (senza: sempre)
// - text(n): cosa fa; icon: disegno in art.js (fotogramma di 'royale:upgrades')
export const UPGRADES = [
  { id: 'damage', name: 'Colpi pesanti', text: '+15% danni', icon: 0 },
  { id: 'life', name: 'Fisico bestiale', text: '+20% vita', icon: 1 },
  { id: 'reload', name: 'Mani veloci', text: 'Ricarichi i colpi il 15% più in fretta', icon: 2, max: 4 },
  { id: 'super', name: 'Super facile', text: 'La Super si carica il 25% più in fretta', icon: 3, max: 4 },
  { id: 'speed', name: 'Scarpe nuove', text: '+8% velocità', icon: 4, max: 3 },
  { id: 'range', name: 'Occhio di falco', text: '+10% distanza dei colpi', icon: 5, max: 3 },
  { id: 'regen', name: 'Recupero lampo', text: 'La vita torna prima e più in fretta', icon: 6, max: 2 },
  { id: 'vampire', name: 'Ruba vita', text: "Recuperi il 6% dei danni che fai", icon: 7, max: 3 },
  { id: 'revive', name: 'Pronto soccorso', text: 'Rianimi in metà tempo e con tutta la vita', icon: 8, max: 1 },
  { id: 'heal', name: 'Tartare Salmone', text: 'Vita piena per tutti e due, e chi è a terra si rialza', icon: 9 },
];

// Il kit di un personaggio con i potenziamenti presi (levels: { id: quante volte }) e il bonus dei danni.
export function upgradeKit(kit, levels, bonus = 1) {
  const n = (id) => levels[id] ?? 0;
  const dmg = (1 + n('damage') * 0.15) * bonus;
  const range = 1 + n('range') * 0.1;
  const move = (m) => ({ ...m, ...(m.dmg && { dmg: m.dmg * dmg }), ...(m.range && { range: m.range * range }) });
  return {
    ...kit,
    hp: Math.round(kit.hp * (1 + n('life') * 0.2)),
    speed: kit.speed * (1 + n('speed') * 0.08),
    reload: kit.reload / (1 + n('reload') * 0.15),
    // la Super si carica coi danni fatti: più danni non devono caricarla prima
    superNeed: (kit.superNeed * dmg) / (1 + n('super') * 0.25),
    attack: move(kit.attack),
    super: move(kit.super),
  };
}
