// Corpo di un giocatore fatto con VRoid Studio (file .vrm), mosso dalle stesse animazioni del gioco.
//
// Le animazioni di art.js danno, fotogramma per fotogramma, dove stanno le articolazioni (anche, ginocchia,
// spalle, gomiti, mani...: vedi Player3D.js). Qui ogni osso del modello VRM (coscia, stinco, braccio,
// avambraccio, busto...) viene girato in modo da puntare come il pezzo corrispondente dello scheletro del
// gioco: così qualunque personaggio di VRoid, alto o basso, fa gli stessi movimenti.
// In più: la testa e gli occhi seguono la palla, le mani sono un po' chiuse, gli occhi sbattono,
// la faccia è contenta quando si fa festa e triste quando si perde il punto; i capelli e i vestiti
// si muovono da soli (le "spring bones" del modello).
//
// Spazio del giocatore (Player3D): x in avanti, y in alto, z a destra (unità del gioco).
// Spazio del modello VRM 1.0: guarda verso +Z, la sua sinistra è +X (in VRM 0.0 è tutto girato di 180°).
import { getThree } from './three.js';

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
const FINGER_CURL = [0.35, 0.55, 0.4]; // prossimale, intermedia, distale (radianti)
const THUMB_CURL = 0.3;
const FIST_CURL = [1.35, 1.5, 1.0]; // pugno chiuso
const FIST_THUMB = 0.7;
const HEAD_YAW = 0.9; // quanto può girare la testa verso la palla (radianti)
const HEAD_PITCH = 0.45;
// ossa della maglia e delle gambe (per capire quali pezzi dei vestiti sono la maglia: paintShirt)
const SHIRT_BONES = /^(spine|chest|upperChest|neck|(left|right)(Shoulder|UpperArm|LowerArm|Hand))$/;
const LEG_BONES = /(UpperLeg|LowerLeg|Foot|Toes)$/;
const MAX_TEXTURE = 512; // lato massimo delle immagini dei modelli (lighten)

export class VrmBody {
  // vrm: il modello (da createVRM); colors: { jersey, shorts } della squadra; standHip: altezza dell'anca
  // del gioco quando il giocatore è in piedi (serve a dare al modello l'altezza giusta).
  constructor(vrm, { colors, standHip }) {
    const THREE = getThree();
    this.THREE = THREE;
    this.vrm = vrm;
    this.v0 = vrm.meta?.metaVersion === '0';
    const h = vrm.humanoid;
    this.bone = (name) => h.getNormalizedBoneNode(name);
    // misure del modello a riposo (in metri)
    vrm.scene.updateMatrixWorld(true);
    const pos = (name) => {
      const n = this.bone(name);
      return n ? n.getWorldPosition(new THREE.Vector3()) : null;
    };
    const hips = pos('hips');
    this.restHips = this.bone('hips').position.clone();
    this.scale = standHip / Math.max(0.3, hips.y);
    const leg = (side) => {
      const up = pos(`${side}UpperLeg`);
      const low = pos(`${side}LowerLeg`);
      const foot = pos(`${side}Foot`);
      const toes = pos(`${side}Toes`);
      return {
        hipOffsetY: up.y - hips.y,
        thigh: up.distanceTo(low),
        shin: low.distanceTo(foot),
        ankleY: foot.y,
        footDir: toes ? toes.clone().sub(foot).normalize() : new THREE.Vector3(0, -0.3, this.v0 ? -1 : 1).normalize(),
      };
    };
    this.legs = { left: leg('left'), right: leg('right') };
    // braccia: lunghezze del braccio e dell'avambraccio, nelle unità del gioco (servono a portare
    // i polsi del modello esattamente dove sono le mani del gioco, cioè sul pallone)
    const arm = (side) => {
      const up = pos(`${side}UpperArm`);
      const low = pos(`${side}LowerArm`);
      const hand = pos(`${side}Hand`);
      return { upper: up.distanceTo(low) * this.scale, fore: low.distanceTo(hand) * this.scale };
    };
    this.arms = { left: arm('left'), right: arm('right') };
    // il modello dentro al gruppo del giocatore: il suo "avanti" diventa l'avanti del giocatore
    vrm.scene.scale.setScalar(this.scale);
    vrm.scene.rotation.y = this.v0 ? -Math.PI / 2 : Math.PI / 2;
    this.lighten();
    this.tintKit(colors);
    this.curlFingers();
    // Capelli e vestiti (spring bones): si muovono rispetto al giocatore, non al mondo. Senza, correndo e
    // girandosi (il modello è anche ingrandito) i capelli volano di lato come col vento.
    for (const joint of vrm.springBoneManager?.joints ?? []) joint.center = vrm.scene;
    this.physicsReady = false;
    // la palla da guardare con gli occhi
    this.lookTarget = new THREE.Object3D();
    if (vrm.lookAt) {
      vrm.lookAt.target = this.lookTarget;
      vrm.lookAt.autoUpdate = true;
    }
    this.mood = null;
    this.moodValue = 0;
    this.blinkIn = 1 + Math.random() * 3;
    this.blinkT = 0;
    this.q = {
      inv: new THREE.Quaternion(), id: new THREE.Quaternion(),
      a: new THREE.Vector3(), b: new THREE.Vector3(), dir: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0),
      sh: new THREE.Vector3(), twist: new THREE.Quaternion(),
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
    };
  }

  get object() {
    return this.vrm.scene;
  }

  // Dallo spazio del giocatore (x avanti, y su, z destra) a quello del modello.
  toModel(p, out) {
    return this.v0 ? out.set(p.z, p.y, -p.x) : out.set(-p.z, p.y, p.x);
  }

  // Modello più leggero da disegnare (il caricamento della partita era lento soprattutto per questo):
  // i modelli di VIVERSE hanno per ogni materiale 3 immagini 1024×1024 (colori, rilievo, lucido/metallo),
  // ma in campo un giocatore è alto un centinaio di pixel. Si tengono solo i colori, rimpiccioliti a
  // MAX_TEXTURE, e la superficie diventa opaca e non metallica (come la davano le immagini tolte).
  lighten() {
    const THREE = this.THREE;
    const small = new Map(); // immagine originale -> rimpicciolita (la stessa può servire a più materiali)
    const shrink = (texture) => {
      if (!texture?.image?.width) return texture;
      if (small.has(texture)) return small.get(texture);
      let out = texture;
      const { width, height } = texture.image;
      const k = MAX_TEXTURE / Math.max(width, height);
      if (k < 1) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * k);
        canvas.height = Math.round(height * k);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(texture.image, 0, 0, canvas.width, canvas.height);
        out = new THREE.CanvasTexture(canvas);
        for (const key of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'channel']) {
          if (key in texture) out[key] = texture[key];
        }
        texture.dispose();
      }
      small.set(texture, out);
      return out;
    };
    this.vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const key of ['normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'bumpMap']) {
          if (!m[key]) continue;
          m[key].dispose();
          m[key] = null;
        }
        if ('metalness' in m) m.metalness = 0;
        if ('roughness' in m) m.roughness = 1;
        // colori (e luce propria, che in VIVERSE è la stessa immagine)
        for (const key of ['map', 'emissiveMap', 'shadeMultiplyTexture', 'alphaMap']) {
          if (m[key]) m[key] = shrink(m[key]);
        }
        m.needsUpdate = true;
      }
    });
  }

  // Colori della squadra sui vestiti.
  // - VRoid: i materiali hanno nel nome Tops (maglia) e Bottoms (pantaloncini). Il colore si moltiplica
  //   per quello del vestito, quindi in VRoid vanno fatti bianchi.
  // - VIVERSE (e altri): un solo materiale "clothing" con un'unica immagine per maglia, pantaloni e scarpe.
  //   Lì si ridipinge solo la maglia, di qualunque colore fosse (paintShirt).
  tintKit(colors) {
    const THREE = this.THREE;
    const shade = (hex) => new THREE.Color(hex).multiplyScalar(0.7);
    const meshes = [];
    this.vrm.scene.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    for (const o of meshes) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        const name = m.name ?? '';
        // (in VRoid anche i pantaloncini hanno CLOTH nel nome: Bottoms va controllato prima)
        if (/bottoms/i.test(name)) this.multiply(m, colors.shorts, shade);
        else if (/tops|onepiece/i.test(name)) this.multiply(m, colors.jersey, shade);
        else if (/cloth/i.test(name) && !this.paintShirt(o, m, colors.jersey)) this.multiply(m, colors.jersey, shade);
      }
    }
  }

  multiply(m, color, shade) {
    m.color?.set(color);
    if (m.shadeColorFactor) m.shadeColorFactor.copy(shade(color));
  }

  // Ridipinge col colore della squadra la maglia dentro l'immagine dei vestiti, lasciando com'erano
  // pantaloni e scarpe. Quali pezzi sono la maglia si capisce dalle ossa a cui sono attaccati: ogni pezzo
  // di stoffa (i triangoli collegati tra loro) è "sopra" se pesa più su busto e braccia che sulle gambe.
  // Il colore nuovo tiene pieghe e ombre del vecchio (la luminosità rispetto a quella media della maglia),
  // così una maglia nera e una bianca diventano tutte e due del colore della squadra.
  // false se non si riesce (niente immagine, niente ossa): allora si moltiplica il colore come in VRoid.
  paintShirt(mesh, m, color) {
    const THREE = this.THREE;
    const g = mesh.geometry;
    const image = m.map?.image;
    const { skinIndex, skinWeight, uv, position } = g.attributes;
    if (!mesh.isSkinnedMesh || !image?.width || !skinIndex || !skinWeight || !uv || !g.index) return false;
    const h = this.vrm.humanoid;
    const boneNames = new Map();
    for (const name of Object.keys(h.humanBones)) {
      const node = h.getRawBoneNode(name);
      if (node) boneNames.set(node, name);
    }
    const kind = mesh.skeleton.bones.map((b) => {
      const name = boneNames.get(b) ?? '';
      if (SHIRT_BONES.test(name)) return 1;
      if (LEG_BONES.test(name)) return -1;
      return 0;
    });
    // pezzi di stoffa: vertici uniti dai triangoli e dalle cuciture (stessa posizione, coordinate diverse)
    const n = skinIndex.count;
    const parent = new Int32Array(n);
    for (let v = 0; v < n; v++) parent[v] = v;
    const find = (a) => {
      while (parent[a] !== a) a = parent[a] = parent[parent[a]];
      return a;
    };
    const join = (a, b) => {
      a = find(a);
      b = find(b);
      if (a !== b) parent[a] = b;
    };
    const seen = new Map();
    for (let v = 0; v < n; v++) {
      const key = `${Math.round(position.getX(v) * 1e4)},${Math.round(position.getY(v) * 1e4)},${Math.round(position.getZ(v) * 1e4)}`;
      if (seen.has(key)) join(v, seen.get(key));
      else seen.set(key, v);
    }
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      join(idx[i], idx[i + 1]);
      join(idx[i], idx[i + 2]);
    }
    const score = new Map();
    for (let v = 0; v < n; v++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += kind[skinIndex.getComponent(v, k)] * skinWeight.getComponent(v, k);
      const r = find(v);
      score.set(r, (score.get(r) ?? 0) + s);
    }
    // la maschera della maglia, disegnando i suoi triangoli nell'immagine (con un bordino, per non
    // lasciare righe del colore vecchio sulle cuciture)
    const W = image.width;
    const H = image.height;
    const mask = document.createElement('canvas');
    mask.width = W;
    mask.height = H;
    const mx = mask.getContext('2d');
    mx.fillStyle = mx.strokeStyle = '#fff';
    mx.lineWidth = 2;
    mx.lineJoin = 'round';
    mx.beginPath();
    let any = false;
    for (let i = 0; i < idx.length; i += 3) {
      if (!(score.get(find(idx[i])) > 0)) continue;
      any = true;
      for (let k = 0; k < 3; k++) {
        const v = idx[i + k];
        // le immagini dei glTF non sono capovolte (flipY false): v = 0 è la riga in alto
        const px = uv.getX(v) * W;
        const py = (m.map.flipY ? 1 - uv.getY(v) : uv.getY(v)) * H;
        if (k) mx.lineTo(px, py);
        else mx.moveTo(px, py);
      }
      mx.closePath();
    }
    if (!any) return false;
    mx.fill();
    mx.stroke();
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const cx = canvas.getContext('2d', { willReadFrequently: true });
    cx.drawImage(image, 0, 0);
    const pixels = cx.getImageData(0, 0, W, H);
    const px = pixels.data;
    const inside = mx.getImageData(0, 0, W, H).data;
    // luminosità media della maglia (in una scala che va da 0 a 255)
    let sum = 0;
    let count = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (inside[i + 3] < 128) continue;
      sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      count++;
    }
    const mean = sum / Math.max(1, count);
    const team = new THREE.Color(color);
    const r = team.r * 255;
    const gr = team.g * 255;
    const b = team.b * 255;
    const soft = 40; // smorza le differenze nei colori molto scuri (dove sarebbero solo disturbo)
    for (let i = 0; i < px.length; i += 4) {
      const a = inside[i + 3] / 255;
      if (a <= 0) continue;
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const s = Math.min(1.35, Math.max(0.45, (lum + soft) / (mean + soft)));
      px[i] += (Math.min(255, r * s) - px[i]) * a;
      px[i + 1] += (Math.min(255, gr * s) - px[i + 1]) * a;
      px[i + 2] += (Math.min(255, b * s) - px[i + 2]) * a;
    }
    cx.putImageData(pixels, 0, 0);
    const old = m.map;
    const map = new THREE.CanvasTexture(canvas);
    for (const key of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'channel']) {
      if (key in old) map[key] = old[key];
    }
    map.needsUpdate = true;
    // l'immagine può servire anche ad altro (VIVERSE la usa anche come luce propria, emissiveMap):
    // va cambiata dappertutto, se no il colore vecchio torna fuori
    for (const key of Object.keys(m)) {
      if (m[key] === old) m[key] = map;
    }
    m.color?.set(0xffffff);
    m.needsUpdate = true;
    old.dispose();
    return true;
  }

  // Mani un po' chiuse (a riposo le dita di VRoid sono dritte e aperte). grip: 0 = rilassate,
  // 1 = pugno (le esultanze coi pugni). Le dita non sono tutte uguali: verso il mignolo si chiudono di più.
  curlFingers(grip = 0) {
    for (const side of ['left', 'right']) {
      const s = this.side(side);
      FINGERS.forEach((f, n) => {
        const more = 1 + n * 0.08;
        ['Proximal', 'Intermediate', 'Distal'].forEach((part, i) => {
          const c = (FINGER_CURL[i] + (FIST_CURL[i] - FINGER_CURL[i]) * grip) * more;
          this.bone(`${side}${f}${part}`)?.rotation.set(0, 0, s * c);
        });
      });
      this.bone(`${side}ThumbProximal`)?.rotation.set(0, -s * (THUMB_CURL + (FIST_THUMB - THUMB_CURL) * grip), 0);
    }
  }

  // Segno delle rotazioni che chiudono la mano (dita e polso verso il palmo) per il lato `side`.
  side(side) {
    return (side === 'left' ? -1 : 1) * (this.v0 ? -1 : 1);
  }

  // Gira l'osso `name` perché punti da a verso b (punti dello spazio del giocatore); rest = la direzione
  // dell'osso a riposo nel modello; parent = rotazione (nel modello) dell'osso padre.
  aim(name, a, b, rest, parent) {
    const { inv, dir } = this.q;
    const world = new this.THREE.Quaternion();
    this.toModel(b, dir);
    dir.sub(this.toModel(a, this.q.a)).normalize();
    world.setFromUnitVectors(rest, dir);
    const node = this.bone(name);
    if (node) node.quaternion.copy(inv.copy(parent).invert().multiply(world));
    return world;
  }

  // Gomito per portare il polso da `sh` (spalla del modello) a `hand` con braccio lungo a e avambraccio
  // lungo b (cinematica inversa a due ossa). Il gomito si piega dalla parte del gomito del gioco (pole).
  // Restituisce { elbow, hand } (la mano si avvicina se è troppo lontana). Punti { x, y, z } del giocatore.
  solveArm(sh, hand, pole, a, b) {
    let dx = hand.x - sh.x;
    let dy = hand.y - sh.y;
    let dz = hand.z - sh.z;
    const len = Math.hypot(dx, dy, dz) || 1e-6;
    const d = Math.max(Math.abs(a - b) + 0.01, Math.min(a + b - 0.01, len));
    dx /= len;
    dy /= len;
    dz /= len;
    // direzione verso il gomito del gioco, senza la parte lungo spalla-mano
    let px = pole.x - sh.x;
    let py = pole.y - sh.y;
    let pz = pole.z - sh.z;
    const k = px * dx + py * dy + pz * dz;
    px -= dx * k;
    py -= dy * k;
    pz -= dz * k;
    let pl = Math.hypot(px, py, pz);
    if (pl < 1e-4) {
      // gomito del gioco sulla linea spalla-mano: si piega verso il basso
      px = 0;
      py = -1;
      pz = 0;
      const k2 = py * dy;
      px -= dx * k2;
      py -= dy * k2;
      pz -= dz * k2;
      pl = Math.hypot(px, py, pz) || 1;
    }
    px /= pl;
    py /= pl;
    pz /= pl;
    const cos = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
    const sin = Math.sqrt(1 - cos * cos);
    const elbow = {
      x: sh.x + (dx * cos + px * sin) * a,
      y: sh.y + (dy * cos + py * sin) * a,
      z: sh.z + (dz * cos + pz * sin) * a,
    };
    return { elbow, hand: { x: sh.x + dx * d, y: sh.y + dy * d, z: sh.z + dz * d } };
  }

  // La posa J (articolazioni del giocatore, vedi Player3D) sul modello. look: dove sta la palla, nello
  // spazio del giocatore (null = guarda avanti).
  pose(J, look) {
    const THREE = this.THREE;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const X = this.v0 ? -1 : 1; // la sinistra del modello è +X (in VRM 0.0 è -X)
    const FWD = this.v0 ? -1 : 1;
    const id = this.q.id;

    // busto: il bacino resta dritto, la schiena si piega come lo scheletro del gioco e le spalle girano
    // (twist, + = spalla destra indietro) attorno alla schiena
    const spine = this.aim('spine', J.hip, J.neck, V(0, 1, 0), id);
    for (const name of ['upperChest', 'neck', 'leftShoulder', 'rightShoulder']) this.bone(name)?.quaternion.identity();
    this.bone('hips').quaternion.identity();
    const chestBone = this.bone('chest');
    const twist = this.q.twist.setFromAxisAngle(this.q.up, chestBone ? (-(J.twist ?? 0) * Math.PI) / 180 : 0);
    chestBone?.quaternion.copy(twist);
    const chest = spine.clone().multiply(twist);

    // gambe: la gamba "davanti" (F) del gioco è la destra
    const legs = [['right', J.legF], ['left', J.legB]];
    let lowest = -Infinity; // altezza del bacino che tiene a terra il piede più basso
    for (const [side, L] of legs) {
      const thigh = this.aim(`${side}UpperLeg`, L.hip, L.knee, V(0, -1, 0), id);
      const shin = this.aim(`${side}LowerLeg`, L.knee, L.ankle, V(0, -1, 0), thigh);
      this.aim(`${side}Foot`, L.heel, L.toe, this.legs[side].footDir, shin);
      // quanto scende la caviglia del modello sotto al bacino con queste direzioni: il bacino va messo
      // all'altezza giusta perché il piede più basso tocchi terra
      const m = this.legs[side];
      const d1 = this.toModel(L.knee, V()).sub(this.toModel(L.hip, V())).normalize();
      const d2 = this.toModel(L.ankle, V()).sub(this.toModel(L.knee, V())).normalize();
      lowest = Math.max(lowest, m.ankleY - (m.hipOffsetY + m.thigh * d1.y + m.shin * d2.y));
    }

    // testa: dritta e girata verso la palla (entro HEAD_YAW / HEAD_PITCH)
    let yaw = 0;
    let pitch = 0;
    if (look) {
      const neck = J.neck;
      const dx = look.x - neck.x;
      const dy = look.y - (neck.y + 8);
      const dz = look.z - neck.z;
      yaw = Math.max(-HEAD_YAW, Math.min(HEAD_YAW, Math.atan2(-dz, dx)));
      pitch = Math.max(-HEAD_PITCH, Math.min(HEAD_PITCH, -Math.atan2(dy, Math.hypot(dx, dz)))) * FWD;
    }
    const headWorld = new THREE.Quaternion().slerpQuaternions(spine, id, 0.6)
      .multiply(new THREE.Quaternion().setFromEuler(this.q.euler.set(pitch, yaw, 0)));
    this.bone('head')?.quaternion.copy(chest.clone().invert().multiply(headWorld));

    // bacino: avanti/indietro e di lato come lo scheletro; in altezza in modo che il piede più basso
    // tocchi terra. In aria (o sdraiato, nel tuffo) sta dove dice lo scheletro: il salto lo fa il gioco.
    const hip = this.toModel(J.hip, V()).divideScalar(this.scale);
    const hips = this.bone('hips');
    const free = Math.max(J.air ?? 0, J.floor ?? 0);
    hips.position.set(hip.x, lowest + (hip.y - lowest) * free, hip.z);

    // braccia: il braccio "davanti" (F) del gioco è il destro; a riposo (a T) il sinistro punta verso +X.
    // Il polso del modello va esattamente sulla mano del gioco (dove arriva il pallone), il gomito si
    // piega come quello del gioco.
    const arms = [['right', J.armF, -X], ['left', J.armB, X]];
    const group = this.object.parent;
    for (const [side, A, x] of arms) {
      const node = this.bone(`${side}UpperArm`);
      if (!node || !group) continue;
      node.updateWorldMatrix(true, false);
      const w = group.worldToLocal(node.getWorldPosition(this.q.sh));
      const { elbow, hand } = this.solveArm({ x: w.x, y: w.y, z: w.z }, A.hand, A.elbow, this.arms[side].upper, this.arms[side].fore);
      const upper = this.aim(`${side}UpperArm`, w, elbow, V(x, 0, 0), chest);
      this.aim(`${side}LowerArm`, elbow, hand, V(x, 0, 0), upper);
      // polso: un po' piegato verso il palmo, come una mano rilassata (Player3D: wristF / wristB)
      const flex = (side === 'right' ? J.wristF : J.wristB) ?? 0;
      this.bone(`${side}Hand`)?.rotation.set(0, 0, this.side(side) * flex);
    }
    // dita: rilassate o a pugno, cambiano piano (Player3D: grip)
    const grip = J.grip ?? 0;
    if (Math.abs(grip - (this.gripShown ?? 0)) > 0.02) {
      this.gripShown = grip;
      this.curlFingers(grip);
    }
  }

  // Espressione della faccia: 'happy', 'sad' o null.
  setMood(mood) {
    this.mood = mood;
  }

  // Ogni fotogramma: espressioni, battito delle ciglia, capelli e vestiti che si muovono.
  update(dt, lookWorld) {
    const em = this.vrm.expressionManager;
    if (em) {
      // la faccia cambia piano piano
      const target = this.mood ? 1 : 0;
      this.moodValue += (target - this.moodValue) * Math.min(1, dt * 8);
      for (const name of ['happy', 'sad']) em.setValue(name, this.mood === name ? this.moodValue : 0);
      this.blinkIn -= dt;
      if (this.blinkIn <= 0) {
        this.blinkT += dt;
        const u = this.blinkT / 0.16;
        em.setValue('blink', u < 1 ? Math.sin(u * Math.PI) : 0);
        if (u >= 1) {
          this.blinkT = 0;
          this.blinkIn = 1.5 + Math.random() * 3.5;
        }
      }
    }
    if (lookWorld) this.lookTarget.position.copy(lookWorld);
    if (!this.physicsReady) {
      // la prima volta, con il giocatore già al suo posto, i capelli partono fermi
      this.vrm.scene.updateMatrixWorld(true);
      this.vrm.springBoneManager?.reset();
      this.physicsReady = true;
    }
    this.vrm.update(dt);
  }
}
