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
// Mentre si scarica si contano i byte arrivati, per la barra di caricamento (modelProgress).
const files = new Map();
function fetchModel(path) {
  if (!files.has(path)) {
    const file = { loaded: 0, total: 0, done: false };
    file.promise = download(path, file)
      .catch(() => null)
      .finally(() => {
        file.done = true;
      });
    files.set(path, file);
  }
  return files.get(path).promise;
}

async function download(path, file) {
  const response = await fetch(path);
  if (!response.ok) return null;
  file.total = Number(response.headers.get('content-length')) || 0;
  if (!response.body?.getReader) return response.arrayBuffer();
  const reader = response.body.getReader();
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    file.loaded += value.byteLength;
  }
  const out = new Uint8Array(file.loaded);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out.buffer;
}

// Comincia a scaricare il file .vrm in `path` (se non è già in corso), e intanto anche le librerie
// che servono a leggerlo.
export function preloadModel(path) {
  if (!path) return;
  fetchModel(path);
  loadVrmLibs().catch(() => {});
}

// Quanto è stato scaricato del file in `path`, da 0 a 1 (1 = finito, anche se il file non c'era).
export function modelProgress(path) {
  const file = path && files.get(path);
  if (!file) return path ? 0 : 1;
  if (file.done) return 1;
  return file.total ? Math.min(0.99, file.loaded / file.total) : 0;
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
