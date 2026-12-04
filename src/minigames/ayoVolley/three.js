// Librerie 3D di Ayo Volley, caricate solo quando servono (non all'avvio del gioco):
// - three.js (lib/three.module.min.js, versione 0.160.0, licenza MIT in lib/three.LICENSE);
// - per i personaggi fatti con VRoid Studio (file .vrm): GLTFLoader di three.js (lib/GLTFLoader.js)
//   e three-vrm di pixiv (lib/three-vrm.module.min.js, versione 3.5.5, licenza MIT in lib/three-vrm.LICENSE).
// loadThree() scarica three.js (una volta sola), getThree() lo restituisce dopo che è stato caricato.
// createVRM(path) crea un personaggio 3D da un file .vrm (null se il file non c'è).
let THREE = null;
let loading = null;

export function loadThree() {
  if (THREE) return Promise.resolve(THREE);
  loading ??= import('../../../lib/three.module.min.js').then((module) => {
    THREE = module;
    return THREE;
  });
  return loading;
}

export const isThreeLoaded = () => THREE !== null;

export function getThree() {
  if (!THREE) throw new Error('three.js non è ancora caricato: chiamare prima loadThree()');
  return THREE;
}

// ------------------------------------------------------------------ modelli VRM (VRoid Studio)

let vrmLibs = null;
const loadVrmLibs = () => {
  vrmLibs ??= Promise.all([
    loadThree(),
    import('../../../lib/GLTFLoader.js'),
    import('../../../lib/three-vrm.module.min.js'),
  ]).then(([, gltf, vrm]) => ({ GLTFLoader: gltf.GLTFLoader, VRM: vrm }));
  return vrmLibs;
};

// I file si scaricano una volta sola; ogni giocatore poi ha la sua copia del personaggio.
const files = new Map();
function fetchModel(path) {
  if (!files.has(path)) {
    files.set(path, fetch(path).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  }
  return files.get(path);
}

// Un personaggio nuovo dal file .vrm in `path` (relativo alla pagina), o null se il file non c'è
// o non si riesce a leggere (allora il gioco usa il corpo disegnato nel codice).
export async function createVRM(path) {
  if (!path) return null;
  const buffer = await fetchModel(path);
  if (!buffer) return null;
  try {
    const { GLTFLoader, VRM } = await loadVrmLibs();
    const loader = new GLTFLoader();
    loader.register((parser) => new VRM.VRMLoaderPlugin(parser));
    const base = new URL(path, document.baseURI).href.replace(/[^/]*$/, '');
    const gltf = await loader.parseAsync(buffer.slice(0), base);
    const vrm = gltf.userData.vrm;
    if (!vrm) return null;
    // file più leggeri da disegnare
    VRM.VRMUtils.removeUnnecessaryVertices(gltf.scene);
    if (VRM.VRMUtils.combineSkeletons) VRM.VRMUtils.combineSkeletons(gltf.scene);
    vrm.scene.traverse((o) => {
      o.frustumCulled = false;
    });
    return vrm;
  } catch (error) {
    console.warn(`Personaggio 3D non leggibile: ${path}`, error);
    return null;
  }
}
