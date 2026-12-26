// Data di oggi scritta su uno sfondo (campo "date" del catalogo, es. la copertina di Vanity Fair):
// { "x", "y": punto in alto a sinistra nel PNG dello sfondo, "color": colore del mese, "yearColor": dell'anno }.
// Il mese sta su una riga ("DIC") e l'anno su quella sotto. Il file non importa niente, perché lo usano
// anche la guida e il pannello dell'admin.
const MONTHS = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
const LINE_H = 7;

// lettere alte 5 pixel, come quelle disegnate nello sfondo
const GLYPHS = {
  A: '.#./#.#/###/#.#/#.#', B: '##./#.#/###/#.#/###', C: '###/#../#../#../###', D: '##./#.#/#.#/#.#/##.',
  E: '###/#../##./#../###', F: '###/#../##./#../#..', G: '###/#../#.#/#.#/###', I: '#/#/#/#/#',
  L: '#../#../#../#../###', M: '#...#/##.##/#.#.#/#...#/#...#', N: '#..#/##.#/#.##/#..#/#..#', O: '###/#.#/#.#/#.#/###',
  P: '###/#.#/###/#../#..', R: '##./#.#/##./#.#/#.#', S: '###/#../###/..#/###', T: '###/.#./.#./.#./.#.',
  U: '#.#/#.#/#.#/#.#/###', V: '#.#/#.#/#.#/#.#/.#.',
  0: '###/#.#/#.#/#.#/###', 1: '##/.#/.#/.#/.#', 2: '###/..#/###/#../###', 3: '###/..#/.##/..#/###', 4: '#.#/#.#/###/..#/..#',
  5: '###/#../###/..#/###', 6: '###/#../###/#.#/###', 7: '###/..#/..#/..#/..#', 8: '###/#.#/###/#.#/###', 9: '###/#.#/###/..#/###',
};

// Cambia ogni mese: serve a chi conserva l'immagine già disegnata.
export const dateKey = (now = new Date()) => `${now.getFullYear()}-${now.getMonth() + 1}`;

// Scrive la data sulla tela `ctx`, con lo sfondo disegnato a grandezza naturale in (left, top).
export function drawBackgroundDate(ctx, date, left = 0, top = 0, now = new Date()) {
  const line = (text, y, color) => {
    ctx.fillStyle = color;
    let x = left + date.x;
    for (const char of text) {
      const rows = GLYPHS[char].split('/');
      rows.forEach((row, j) => [...row].forEach((dot, i) => {
        if (dot === '#') ctx.fillRect(x + i, y + j, 1, 1);
      }));
      x += rows[0].length + 1;
    }
  };
  line(MONTHS[now.getMonth()], top + date.y, date.color);
  line(String(now.getFullYear()), top + date.y + LINE_H, date.yearColor);
}
