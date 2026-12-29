// Intese: i gruppi di personaggi (id) che vanno d'accordo tra di loro, tutti con tutti. Si vedono nella
// sezione Personaggi (scheda INFO, INTESE) e nella guida, e contano nella Doppia Sopravvivenza di Ayo Battle: un compagno
// che ha intesa con Ayo dà a tutti e due più danni (FRIEND_BONUS in survival.js). Negli altri minigiochi niente.
// Un personaggio può stare in più gruppi. Questo file non importa niente, così lo usa anche la guida.
export const CHEMISTRY_GROUPS = [
  ['ayo', 'lello', 'nucchio', 'alex'],
  ['tota', 'alex'],
  ['olise', 'yamal'],
  ['baby_gang', 'morad', 'capo_plaza'],
];

// Gli id dei personaggi con cui `id` ha intesa (vuoto se nessuno).
export function chemistryWith(id) {
  const friends = CHEMISTRY_GROUPS.filter((group) => group.includes(id)).flat();
  return [...new Set(friends)].filter((other) => other !== id);
}
