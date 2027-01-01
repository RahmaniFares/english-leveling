import * as THREE from 'three';
import { Vec } from './shapes';

export type Mesh = THREE.Object3D;

const DEG = Math.PI / 180;
const [THIGH, SHIN, UPPER, FORE, TORSO] = [0.44, 0.43, 0.29, 0.29, 0.5];
const UP = new THREE.Vector3(0, 1, 0);
const vec = (v: Vec) => new THREE.Vector3(...v);
const euler = (v: Vec) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0] * DEG, v[1] * DEG, v[2] * DEG, 'YXZ'));

// ---------- Rythme ----------

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** Passe doucement de 0 à 1 entre a et b. */
export const ease = (a: number, b: number, t: number) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Monte entre a et b, reste, puis redescend entre c et d. */
export const hold = (a: number, b: number, c: number, d: number, t: number) => ease(a, b, t) - ease(c, d, t);
export const wave = (t: number) => Math.sin(t * Math.PI * 2);
export const frac = (t: number) => t - Math.floor(t);
export const mix = (a: Vec, b: Vec, x: number): Vec => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x, a[2] + (b[2] - a[2]) * x];

// ---------- Personnage ----------

/** Angles en degrés. Le personnage regarde vers +z ; sa main droite est du côté -x. */
export interface Pose {
  /** Place et orientation du personnage entier. */
  at?: Vec; turn?: Vec; size?: number;
  /** Bassin (repère du personnage), inclinaison du bassin, puis du dos et de la tête. */
  hip?: Vec; tilt?: Vec; bend?: Vec; head?: Vec;
  /** Mains : position dans le repère du personnage… */
  L?: Vec; R?: Vec;
  /** … ou par rapport à l'épaule, en suivant le buste. */
  l?: Vec; r?: Vec;
  /** Chevilles, et direction des pointes de pied. */
  FL?: Vec; FR?: Vec; toeL?: Vec; toeR?: Vec;
  /** Direction des genoux et des coudes. */
  knee?: Vec; elbow?: Vec;
}

export class Figure {
  readonly group = new THREE.Group();
  readonly head = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly limbs: Record<string, THREE.Mesh> = {};

  constructor(color: number, dark: number) {
    const body = new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: 0.16 });
    const deep = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.6, emissive: dark, emissiveIntensity: 0.2 });
    const eye = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const limb = (name: string, length: number, radius: number, material: THREE.Material) => {
      this.limbs[name] = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 6, 14), material);
      this.group.add(this.limbs[name]);
    };
    for (const side of 'LR') {
      limb('thigh' + side, THIGH, 0.085, deep);
      limb('shin' + side, SHIN, 0.068, deep);
      limb('foot' + side, 0.15, 0.062, body);
      limb('upper' + side, UPPER, 0.062, body);
      limb('fore' + side, FORE, 0.053, body);
      this.limbs['hand' + side] = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), body);
      this.group.add(this.limbs['hand' + side]);
    }
    const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Vec, scale: Vec = [1, 1, 1]) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...at);
      mesh.scale.set(...scale);
      parent.add(mesh);
    };
    add(this.torso, new THREE.CapsuleGeometry(0.15, 0.26, 8, 20), body, [0, 0.27, 0], [1.05, 1, 0.78]);
    add(this.torso, new THREE.SphereGeometry(0.2, 24, 16), body, [0, 0.4, 0], [1.08, 0.72, 0.72]);
    add(this.torso, new THREE.SphereGeometry(0.16, 20, 14), deep, [0, 0.0, 0], [1.08, 0.75, 0.85]);
    add(this.torso, new THREE.CylinderGeometry(0.055, 0.065, 0.14, 14), body, [0, 0.56, 0]);
    add(this.head, new THREE.SphereGeometry(0.165, 28, 20), body, [0, 0.13, 0.01], [0.92, 1.08, 0.98]);
    for (const side of [1, -1]) add(this.head, new THREE.SphereGeometry(0.024, 12, 8), eye, [side * 0.058, 0.15, 0.158], [0.8, 1.35, 0.6]);
    this.group.add(this.torso, this.head);
  }

  pose(p: Pose): void {
    this.group.position.set(...(p.at ?? [0, 0, 0]));
    this.group.quaternion.copy(euler(p.turn ?? [0, 0, 0]));
    this.group.scale.setScalar(p.size ?? 1);
    const hip = vec(p.hip ?? [0, 0.955, 0]);
    const pelvis = euler(p.tilt ?? [0, 0, 0]);
    const chest = pelvis.clone().multiply(euler(p.bend ?? [0, 0, 0]));
    this.torso.position.copy(hip);
    this.torso.quaternion.copy(chest);
    this.head.position.copy(new THREE.Vector3(0, TORSO + 0.11, 0).applyQuaternion(chest).add(hip));
    this.head.quaternion.copy(chest).multiply(euler(p.head ?? [0, 0, 0]));
    for (const [side, x] of [['L', 1], ['R', -1]] as const) {
      const shoulder = new THREE.Vector3(x * 0.205, TORSO - 0.05, 0).applyQuaternion(chest).add(hip);
      const free = (side === 'L' ? p.l : p.r) ?? [x * 0.08, -0.55, 0.05];
      const fixed = side === 'L' ? p.L : p.R;
      const hand = fixed ? vec(fixed) : vec(free).applyQuaternion(chest).add(shoulder);
      const elbow = p.elbow ? vec([x * p.elbow[0], p.elbow[1], p.elbow[2]]) : new THREE.Vector3(x * 0.55, -0.6, -0.7).applyQuaternion(chest);
      this.limb('upper' + side, 'fore' + side, shoulder, hand, elbow, UPPER, FORE);
      this.limbs['hand' + side].position.copy(hand);
      const joint = new THREE.Vector3(x * 0.095, -0.02, 0).applyQuaternion(pelvis).add(hip);
      const foot = vec((side === 'L' ? p.FL : p.FR) ?? [hip.x + x * 0.11, 0.07, hip.z]);
      this.limb('thigh' + side, 'shin' + side, joint, foot, vec(p.knee ? [x * p.knee[0], p.knee[1], p.knee[2]] : [x * 0.12, 0.1, 1]), THIGH, SHIN);
      const toe = vec((side === 'L' ? p.toeL : p.toeR) ?? [x * 0.12, 0, 1]).normalize();
      this.limbs['foot' + side].position.copy(foot).addScaledVector(toe, 0.07);
      this.limbs['foot' + side].quaternion.setFromUnitVectors(UP, toe);
    }
  }

  /** Deux segments articulés qui vont d'une racine à une cible (raccourcie si elle est trop loin). */
  private limb(first: string, second: string, root: THREE.Vector3, target: THREE.Vector3, pole: THREE.Vector3, a: number, b: number): void {
    const line = target.clone().sub(root);
    const length = THREE.MathUtils.clamp(line.length(), Math.abs(a - b) + 0.02, a + b - 0.002);
    line.normalize();
    target.copy(root).addScaledVector(line, length);
    const along = (a * a - b * b + length * length) / (2 * length);
    const side = pole.addScaledVector(line, -pole.dot(line)).normalize();
    const joint = root.clone().addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, a * a - along * along)));
    this.span(first, root, joint);
    this.span(second, joint, target);
  }

  private span(name: string, from: THREE.Vector3, to: THREE.Vector3): void {
    this.limbs[name].position.copy(from).add(to).multiplyScalar(0.5);
    this.limbs[name].quaternion.setFromUnitVectors(UP, to.clone().sub(from).normalize());
  }

  /** Marche ou course sur place ; `phase` compte les cycles de deux pas. */
  gait(phase: number, { stride = 0.3, lift = 0.14, height = 0.9, lean = 4, swing = 0.3, bounce = 0.025, duty = 0.55 }, more: Pose = {}): void {
    const foot = (side: 1 | -1): [Vec, Vec] => {
      const c = frac(phase + (side === 1 ? 0 : 0.5));
      if (c < duty) return [[side * 0.09, 0.07, stride * (1 - (2 * c) / duty)], [0, 0, 1]];
      const u = (c - duty) / (1 - duty);
      return [[side * 0.09, 0.07 + lift * Math.sin(Math.PI * Math.min(1, u * 1.15)), stride * (2 * u - 1) - lift * 0.5 * Math.sin(Math.PI * u)], [0, -1.6 * (1 - u) + 0.35 * u, 1]];
    };
    const arm = Math.cos(phase * Math.PI * 2);
    const bent = clamp((swing - 0.2) / 0.22);
    const hand = (side: 1 | -1): Vec => { const f = -side * arm * swing; return [side * 0.05, -0.53 + bent * 0.26 + Math.max(0, f) * 0.45, f + bent * 0.12]; };
    const [[FL, toeL], [FR, toeR]] = [foot(1), foot(-1)];
    this.pose({ hip: [0, height + bounce * Math.cos(phase * Math.PI * 4 + 1), 0], tilt: [lean, 0, 0], bend: [lean * 0.6, -arm * swing * 22, 0], FL, FR, toeL, toeR, l: hand(1), r: hand(-1), ...more });
  }
}

// ---------- Scène et accessoires ----------

/** Police la plus grande qui fait tenir le texte dans la largeur donnée. */
function fit(c: CanvasRenderingContext2D, text: string, size: number, width: number): string {
  c.font = `800 ${size}px system-ui, sans-serif`;
  return `800 ${Math.floor(size * Math.min(1, width / c.measureText(text).width))}px system-ui, sans-serif`;
}

interface Look { glow?: number; clear?: number }

/** Boîte à outils d'une scène : personnages, objets simples, textes. */
export class Kit {
  readonly scene = new THREE.Scene();

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xd9c8ff, 0x3a2470, 1.9));
    for (const [color, power, ...at] of [[0xffffff, 2.3, -2, 4, 4], [0xb07cff, 2.6, 3, 2.5, -3], [0x6aa8ff, 1.2, -4, 2, -2]]) {
      const light = new THREE.DirectionalLight(color, power);
      light.position.set(at[0], at[1], at[2]);
      this.scene.add(light);
    }
  }

  man(color = 0xa583ff, dark = 0x6a45d8): Figure {
    const figure = new Figure(color, dark);
    this.scene.add(figure.group);
    return figure;
  }
  /** Un second personnage, d'une autre couleur. */
  other = () => this.man(0x54d6e8, 0x2690b0);

  private add(geometry: THREE.BufferGeometry, color: number, { glow = 0.12, clear = 1 }: Look = {}): Mesh {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.6, emissive: color, emissiveIntensity: glow, transparent: clear < 1, opacity: clear, depthWrite: clear === 1, side: THREE.DoubleSide }));
    this.scene.add(mesh);
    return mesh;
  }
  box = (w: number, h: number, d: number, color: number, look?: Look) => this.add(new THREE.BoxGeometry(w, h, d), color, look);
  ball = (r: number, color: number, look?: Look) => this.add(new THREE.SphereGeometry(r, 24, 16), color, look);
  /** Cylindre ou cône, debout. */
  tube = (top: number, bottom: number, h: number, color: number, look?: Look) => this.add(new THREE.CylinderGeometry(top, bottom, h, 24), color, look);
  ring = (r: number, thick: number, color: number, look?: Look) => this.add(new THREE.TorusGeometry(r, thick, 10, 36), color, look);
  /** Tige entre deux points fixes. */
  rod(from: Vec, to: Vec, r: number, color: number, look?: Look): Mesh {
    const mesh = this.tube(r, r, vec(from).distanceTo(vec(to)), color, look);
    this.aim(mesh, from, to);
    return mesh;
  }
  aim(mesh: Mesh, from: Vec, to: Vec): void {
    mesh.position.copy(vec(from).add(vec(to)).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(UP, vec(to).sub(vec(from)).normalize());
  }
  /** Regroupe des objets pour les bouger ensemble. */
  join(...parts: Mesh[]): Mesh {
    const group = new THREE.Group();
    group.add(...parts);
    this.scene.add(group);
    return group;
  }
  put<T extends Mesh>(mesh: T, at: Vec, turn: Vec = [0, 0, 0], size = 1): T {
    mesh.position.set(...at);
    mesh.quaternion.copy(euler(turn));
    mesh.scale.setScalar(Math.max(size, 1e-4));
    mesh.visible = size > 0.001;
    return mesh;
  }

  /** Dessin plat toujours face à la caméra (sons, bulles) ; jamais le verbe lui-même. */
  sprite(size: number, paint: (c: CanvasRenderingContext2D) => void): Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    paint(canvas.getContext('2d')!);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
    // La taille est portée par le sprite : le groupe reste libre d'être agrandi ou caché par put().
    sprite.scale.setScalar(size);
    sprite.renderOrder = 5;
    return this.join(sprite);
  }
  text = (text: string, size: number, color = '#ffffff') => this.sprite(size, (c) => {
    c.font = fit(c, text, 200, 220);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 14;
    c.lineJoin = 'round';
    c.strokeStyle = '#160a30';
    c.fillStyle = color;
    c.strokeText(text, 128, 132);
    c.fillText(text, 128, 132);
  });
  /** Bulle de parole, ou de pensée quand `cloud` est vrai ; `side` dit de quel côté est la personne. */
  bubble = (text: string, size: number, cloud = false, side: 1 | -1 = -1, color = '#5b2fc4') => this.sprite(size, (c) => {
    c.fillStyle = '#ffffff';
    const x = (v: number) => (side === -1 ? v : 256 - v);
    c.beginPath();
    if (cloud) {
      for (const [cx, cy, r] of [[80, 90, 52], [128, 66, 56], [182, 88, 52], [150, 122, 50], [98, 124, 46], [62, 188, 17], [38, 222, 10]]) { c.moveTo(x(cx) + r, cy); c.arc(x(cx), cy, r, 0, 7); }
    } else {
      c.roundRect(16, 24, 224, 138, 42);
      c.moveTo(x(56), 150); c.lineTo(x(34), 214); c.lineTo(x(108), 156);
    }
    c.fill();
    c.fillStyle = color;
    c.font = fit(c, text, 110, 190);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 96);
  });

  /** Sol qui défile vers l'arrière : le personnage avance sur place. */
  road(count = 7, gap = 0.7, width = 0.9): (distance: number) => void {
    const marks = Array.from({ length: count }, () => this.box(width, 0.012, 0.09, 0x7a55d8, { glow: 0.5 }));
    return (distance) => marks.forEach((m, i) => { const z = frac((i * gap - distance) / (count * gap)) * count * gap - (count * gap) / 2; this.put(m, [0, 0.006, z], [0, 0, 0], clamp((count * gap / 2 - Math.abs(z)) * 3)); });
  }
  /** Lit avec oreiller, tête du côté -z. */
  bed(): void {
    this.put(this.box(0.95, 0.24, 2.1, 0x4b3190), [0, 0.2, 0]);
    this.put(this.box(0.9, 0.14, 2.02, 0xe6dcff), [0, 0.38, 0]);
    this.put(this.box(0.95, 0.75, 0.08, 0x4b3190), [0, 0.45, -1.05]);
    this.put(this.box(0.6, 0.12, 0.34, 0xffffff), [0, 0.5, -0.8]);
  }
  chair(z = 0, turn = 0): void {
    const parts = [this.put(this.box(0.46, 0.06, 0.44, 0xc98b4a), [0, 0.44, 0]), this.put(this.box(0.46, 0.55, 0.05, 0xc98b4a), [0, 0.74, -0.22])];
    for (const x of [-0.19, 0.19]) for (const dz of [-0.18, 0.18]) parts.push(this.put(this.box(0.05, 0.42, 0.05, 0x8f5d2c), [x, 0.21, dz]));
    this.put(this.join(...parts), [0, 0, z], [0, turn, 0]);
  }
  table(z: number, w = 0.9, d = 0.5, h = 0.72): void {
    this.put(this.box(w, 0.05, d, 0xb9783a), [0, h, z]);
    for (const x of [-1, 1]) for (const dz of [-1, 1]) this.put(this.box(0.05, h, 0.05, 0x8f5d2c), [x * (w / 2 - 0.05), h / 2, z + dz * (d / 2 - 0.05)]);
  }
  /** Porte dans son cadre, face à +z ; renvoie de quoi la faire pivoter (0 fermée, 1 ouverte). */
  door(z: number): (open: number) => void {
    for (const x of [-0.5, 0.5]) this.put(this.box(0.1, 2.1, 0.14, 0x4b3190), [x, 1.05, z]);
    this.put(this.box(1.1, 0.1, 0.14, 0x4b3190), [0, 2.12, z]);
    const light = this.put(this.box(0.9, 2.05, 0.01, 0xffe7a8, { glow: 1 }), [0, 1.03, z + 0.1]);
    const leaf = this.join(this.put(this.box(0.88, 2.02, 0.06, 0xb9783a), [0.44, 1.02, 0]), this.put(this.ball(0.05, 0xffd35c, { glow: 0.5 }), [0.78, 1, -0.06]), this.put(this.ball(0.05, 0xffd35c, { glow: 0.5 }), [0.78, 1, 0.06]));
    return (open) => { this.put(leaf, [-0.44, 0, z - 0.04], [0, open * 95, 0]); light.visible = open > 0.02; };
  }
  /** Feu : des flammes qui vacillent. */
  fire(at: Vec, size: number, count = 7): (t: number) => void {
    const flames = Array.from({ length: count }, (_, i) => this.tube(0, 0.11, 0.42, [0xff7a1f, 0xffb02e, 0xffe27a][i % 3], { glow: 0.9 }));
    return (t) => flames.forEach((f, i) => { const a = i * 2.4, s = 0.75 + 0.35 * Math.sin(t * 25 + i * 2.1); this.put(f, [at[0] + Math.cos(a) * 0.13 * size, at[1] + 0.18 * s * size, at[2] + Math.sin(a) * 0.13 * size], [Math.sin(t * 19 + i) * 9, 0, Math.cos(t * 17 + i) * 9], s * size * (i ? 0.85 : 1.25)); });
  }
  /** Signes qui montent en s'effaçant (notes, Z, vapeur). */
  rising(marks: Mesh[], from: Vec, to: Vec, sway = 0.08): (t: number) => void {
    return (t) => marks.forEach((m, i) => { const u = frac(t + i / marks.length); const p = mix(from, to, u); this.put(m, [p[0], p[1], p[2] + Math.sin(u * 9 + i) * sway], [0, 0, 0], hold(0, 0.2, 0.75, 1, u) * (0.6 + u * 0.6)); });
  }

  dispose(): void {
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite)) return;
      (object.material as THREE.SpriteMaterial).map?.dispose();
      (object.material as THREE.Material).dispose();
    });
  }
}
