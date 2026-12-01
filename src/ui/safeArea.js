// Margini di sicurezza (notch, barra Home) in pixel del gioco, che coincidono coi punti CSS.
//
// Per provarli sul desktop: ?safe=iphone oppure ?safe=alto,destra,basso,sinistra
// (es. index.html?safe=47,0,34,0).

const ZERO = { top: 0, right: 0, bottom: 0, left: 0 };
const PRESETS = {
  iphone: { top: 47, right: 0, bottom: 34, left: 0 },
};

function readOverride() {
  const value = new URLSearchParams(location.search).get('safe');
  if (!value) return null;
  if (PRESETS[value]) return PRESETS[value];
  const [top = 0, right = 0, bottom = 0, left = 0] = value.split(',').map((n) => Number(n) || 0);
  return { top, right, bottom, left };
}

const override = readOverride();

export function getSafeArea() {
  if (override) return { ...override };
  const probe = document.getElementById('safe-area-probe');
  if (!probe) return { ...ZERO };
  const style = getComputedStyle(probe);
  const px = (v) => Math.ceil(parseFloat(v) || 0);
  return {
    top: px(style.paddingTop),
    right: px(style.paddingRight),
    bottom: px(style.paddingBottom),
    left: px(style.paddingLeft),
  };
}
