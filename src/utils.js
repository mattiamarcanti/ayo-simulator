// '#rrggbb' -> 0xrrggbb, il formato che vuole Phaser per riempimenti e tint.
export const hex = (css) => parseInt(css.replace('#', ''), 16);

// Arrotonda al numero pari successivo: con metà larghezze intere i centri restano su pixel interi.
export const even = (n) => Math.ceil(n / 2) * 2;

// Come `even`, ma arrotonda per difetto (per non sforare uno spazio disponibile).
export const evenDown = (n) => Math.floor(n / 2) * 2;

export const pickRandom = (list, avoid) => {
  if (!list.length) return undefined;
  if (list.length === 1) return list[0];
  let value;
  do {
    value = list[Math.floor(Math.random() * list.length)];
  } while (value === avoid);
  return value;
};
