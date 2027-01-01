import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RankId } from '../core/models';
import { createEmbers, flame, ink, light, outline } from './materials';
import { Actor, add, bake, bone as group3d, createShared } from './rig';
import { Vec, blade, loft, tapered } from './shapes';
import { SkinColors, skin, skinOutline } from './skin';

type File = 'igris' | 'bellion' | 'hunter';
type Side = 1 | -1;

interface Look {
  file: 'igris' | 'bellion';
  /** Couleurs du corps, de l'énergie, du liseré et du panache. */
  colors: Partial<SkinColors>;
  line: number;
  height?: number;
  swords?: 0 | 1 | 2;
  /** Yeux de lumière dans la fente du heaume. */
  eyes?: boolean;
  aura?: number;
  /** Brasier dans le dos (0 à 1,6). */
  fire?: number;
  /** Fumée sombre derrière le corps (présente par défaut). */
  smoke?: boolean;
  spider?: boolean;
  crystals?: boolean;
}

/** Remplace l'aura ou le brasier prévus pour le rang. */
export type Effects = Partial<Pick<Look, 'aura' | 'fire' | 'smoke'>>;

const VIOLET: Partial<SkinColors> = { base: 0x4a3a78, glow: 0x9a4dff, rim: 0x8a45ff, plume: 0x8a3dff };

/** Les ombres : Igris jusqu'au rang B, puis Bellion pour les généraux. */
const SOLDIERS: Record<RankId, Look> = {
  E: { file: 'igris', eyes: true, line: 0x5a24c4, height: 5.6, aura: 0.8, colors: { ...VIOLET, power: 0.75, plume: 0x3c2466 } },
  D: { file: 'igris', eyes: true, line: 0x6a2be0, height: 5.8, aura: 0.9, swords: 1, colors: { ...VIOLET, power: 1 } },
  C: { file: 'igris', eyes: true, line: 0x6a2be0, height: 6, swords: 1, colors: { ...VIOLET, power: 1.25, plume: 0xff1f3d } },
  B: { file: 'igris', eyes: true, line: 0x8a45ff, height: 6.2, aura: 1.1, swords: 2, fire: 0.5, colors: { ...VIOLET, power: 1.6, glow: 0xb06bff, plume: 0xff1f3d } },
  A: { file: 'bellion', line: 0x6a2be0, aura: 1.05, colors: { ...VIOLET, power: 1.1 } },
  S: { file: 'bellion', line: 0x8a45ff, aura: 1.2, fire: 1, colors: { ...VIOLET, power: 1.5, glow: 0xb878ff } },
};

const BOSSES: Record<RankId, Look> = {
  E: { file: 'bellion', line: 0x7a5a34, aura: 0.9, colors: { base: 0x6d6258, glow: 0xff9a3c, rim: 0xc98a4a, power: 0.9 } },
  D: { file: 'igris', line: 0xa61fd0, height: 6, spider: true, colors: { base: 0x4a2a5c, glow: 0xff3df0, rim: 0xc02dff, plume: 0x7a1fb0, power: 1.4 } },
  C: { file: 'igris', line: 0xc4133f, height: 6.5, swords: 1, aura: 1.1, fire: 0.6, colors: { base: 0x7a1c2c, glow: 0xff2446, rim: 0xff2850, plume: 0xff1026, power: 1.5 } },
  B: { file: 'bellion', line: 0x3a6ee0, crystals: true, colors: { base: 0x40609c, glow: 0x8fd0ff, rim: 0x5f9cff, power: 1.35 } },
  A: { file: 'igris', line: 0x1f9ec0, height: 6.7, swords: 2, aura: 1.25, fire: 0.9, colors: { base: 0x1f4a5e, glow: 0x25e0e8, rim: 0x25b4e0, plume: 0x18c8d8, power: 1.6 } },
  S: { file: 'bellion', line: 0x8a45ff, aura: 1.45, fire: 1.6, colors: { base: 0x3a2a68, glow: 0xc58cff, rim: 0xa050ff, power: 1.9 } },
};

const files = new Map<File, Promise<THREE.Group>>();

/** Chaque fichier n'est téléchargé qu'une fois ; un échec réseau pourra être retenté. */
function load(file: File): Promise<THREE.Group> {
  let pending = files.get(file);
  if (!pending) {
    pending = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/models/${file}.glb`).then((gltf) => gltf.scene);
    pending.catch(() => files.delete(file));
    files.set(file, pending);
  }
  return pending;
}

export async function createFigure(kind: 'soldier' | 'boss' | 'hunter', rank: RankId, effects?: Effects): Promise<Actor> {
  if (kind === 'hunter') return createSung(await load('hunter'));
  const look = { ...(kind === 'boss' ? BOSSES : SOLDIERS)[rank], ...effects };
  const source = await load(look.file);
  return look.file === 'igris' ? createIgris(source, look) : createBellion(source, look);
}

/** Copie du modèle, posée au sol, centrée et mise à la hauteur voulue. */
function place(source: THREE.Group, height: number): { group: THREE.Group; model: THREE.Object3D; meshes: THREE.Mesh[] } {
  const model = clone(source);
  const group = new THREE.Group();
  const holder = new THREE.Group();
  group.add(holder);
  holder.add(model);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const meshes: THREE.Mesh[] = [];
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.frustumCulled = false;
    meshes.push(object);
    if (/Weapon/.test(object.name)) return;
    if (object instanceof THREE.SkinnedMesh) object.computeBoundingBox();
    box.expandByObject(object);
  });
  const scale = height / (box.max.y - box.min.y);
  holder.scale.setScalar(scale);
  holder.position.set(-((box.min.x + box.max.x) / 2) * scale, -box.min.y * scale, -((box.min.z + box.max.z) / 2) * scale);
  group.updateMatrixWorld(true);
  return { group, model, meshes };
}

/** Ajoute à une pièce (animée ou non) son contour lumineux. */
function addOutline(mesh: THREE.Mesh, material: THREE.Material): void {
  let line: THREE.Mesh;
  if (mesh instanceof THREE.SkinnedMesh) {
    const skinned = new THREE.SkinnedMesh(mesh.geometry, material);
    skinned.bind(mesh.skeleton, mesh.bindMatrix);
    line = skinned;
  } else line = new THREE.Mesh(mesh.geometry, material);
  line.frustumCulled = false;
  line.position.copy(mesh.position);
  line.quaternion.copy(mesh.quaternion);
  line.scale.copy(mesh.scale);
  mesh.parent!.add(line);
}

/** Squelette du modèle : pose les os selon des axes du monde, puis les anime autour de cette pose. */
class Bones {
  private readonly list: THREE.Object3D[] = [];
  private readonly rest = new Map<THREE.Object3D, { pose: THREE.Quaternion; parent: THREE.Quaternion }>();
  private readonly q = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();

  constructor(private readonly model: THREE.Object3D) {
    model.traverse((object) => { if (object instanceof THREE.Bone) this.list.push(object); });
  }

  find = (name: string): THREE.Object3D => this.list.find((b) => b.name.includes(name)) ?? new THREE.Bone();
  all = (name: RegExp): THREE.Object3D[] => this.list.filter((b) => name.test(b.name) && b.children.length > 0);

  position(name: string): THREE.Vector3 {
    this.model.updateWorldMatrix(true, true);
    return this.find(name).getWorldPosition(new THREE.Vector3());
  }

  /** Tourne un os autour d'un axe du monde, à partir de sa pose actuelle. */
  pose(name: string, axis: Vec | THREE.Vector3, angle: number): void {
    const target = this.find(name);
    if (!target.parent) return;
    this.model.updateWorldMatrix(true, true);
    const parent = target.parent.getWorldQuaternion(new THREE.Quaternion());
    const local = (axis instanceof THREE.Vector3 ? axis.clone() : new THREE.Vector3(...axis)).applyQuaternion(parent.invert());
    target.quaternion.premultiply(this.q.setFromAxisAngle(local.normalize(), angle));
  }

  /** Oriente le segment [os → enfant] vers une direction du monde. */
  aim(name: string, child: string, direction: Vec): void {
    const from = this.position(child).sub(this.position(name)).normalize();
    const to = new THREE.Vector3(...direction).normalize();
    const angle = from.angleTo(to);
    if (angle > 1e-3) this.pose(name, from.cross(to), angle);
  }

  /** Referme la main autour d'une poignée. */
  fist(letter: 'L' | 'R', inward: Side, amount = 1.15): void {
    const dir = this.position(`${letter}_Finger2_`).sub(this.position(`${letter}_Hand`)).normalize();
    const palm = new THREE.Vector3(inward, 0, 0).addScaledVector(dir, -dir.x * inward).normalize();
    const axis = dir.cross(palm);
    for (const finger of [1, 2, 3, 4])
      for (const part of ['', '1', '2']) this.pose(`${letter}_Finger${finger}${part}_`, axis, amount * (part ? 0.95 : 0.8));
  }

  /** Mémorise la pose finale : les animations partent de là. */
  freeze(): void {
    this.model.updateWorldMatrix(true, true);
    for (const b of this.list) this.rest.set(b, { pose: b.quaternion.clone(), parent: b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert() });
  }

  turn(target: THREE.Object3D, x: number, y: number, z: number): void {
    const rest = this.rest.get(target);
    if (!rest) return;
    const angle = Math.hypot(x, y, z);
    target.quaternion.copy(rest.pose);
    if (angle < 1e-5) return;
    target.quaternion.premultiply(this.q.setFromAxisAngle(this.axis.set(x, y, z).applyQuaternion(rest.parent).normalize(), angle));
  }
}

/** Fixe un objet à un os, à une place donnée dans la scène. */
function hold(group: THREE.Group, target: THREE.Object3D, object: THREE.Object3D, at: THREE.Vector3, up: Vec): void {
  object.position.copy(at);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...up).normalize());
  group.add(object);
  group.updateMatrixWorld(true);
  target.attach(object);
}

const smooth = (from: number, to: number, x: number) => THREE.MathUtils.smoothstep(x, from, to);

function createIgris(source: THREE.Group, look: Look): Actor {
  const shared = createShared();
  const height = look.height ?? 6;
  const { group, model, meshes } = place(source, height);
  const body = meshes.find((m) => m instanceof THREE.SkinnedMesh)!;
  const weapon = meshes.find((m) => m !== body)!;
  const map = (body.material as THREE.MeshStandardMaterial).map!;
  const normalMap = (body.material as THREE.MeshStandardMaterial).normalMap;
  const armor = skin(shared, 'igris', { map, normalMap, colors: look.colors });
  const line = skinOutline(shared, 'igris', look.line);

  // --- Épée : sortie de sa place d'origine, poignée à l'origine et lame vers le haut
  const box = new THREE.Box3().setFromObject(weapon);
  const size = box.getSize(new THREE.Vector3());
  const long = new THREE.Vector3(size.x >= Math.max(size.y, size.z) ? 1 : 0, size.y > Math.max(size.x, size.z) ? 1 : 0, size.z > Math.max(size.x, size.y) ? 1 : 0);
  const geometry = weapon.geometry.clone();
  // Les données compressées sont des entiers : on repasse en flottants avant de transformer.
  for (const name of ['position', 'normal']) {
    const packed = geometry.attributes[name];
    const values = new Float32Array(packed.count * 3);
    for (let i = 0; i < packed.count; i++) values.set([packed.getX(i), packed.getY(i), packed.getZ(i)], i * 3);
    geometry.setAttribute(name, new THREE.BufferAttribute(values, 3));
  }
  geometry.applyMatrix4(weapon.matrixWorld);
  // La garde est près d'une extrémité : la poignée est du côté le plus proche de l'origine de l'arme.
  const origin = weapon.parent!.getWorldPosition(new THREE.Vector3());
  const towards = Math.sign(box.getCenter(new THREE.Vector3()).sub(origin).dot(long)) || 1;
  const grip = box.getCenter(new THREE.Vector3()).addScaledVector(long, -towards * size.dot(long) * 0.42);
  geometry.translate(-grip.x, -grip.y, -grip.z);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(long.multiplyScalar(towards), new THREE.Vector3(0, 1, 0)));
  weapon.removeFromParent();
  body.material = armor;
  addOutline(body, line);

  const bones = new Bones(model);
  const swords = look.swords ?? 0;
  const claws = look.spider;
  // Bras droit du personnage : à gauche de l'écran.
  for (const [letter, side] of [['L', 1], ['R', -1]] as [('L' | 'R'), Side][]) {
    const armed = swords === 2 || (swords === 1 && letter === 'R');
    bones.aim(`${letter}_UpperArm`, `${letter}_Forearm`, claws ? [side * 0.75, -0.6, 0.25] : [side * 0.5, -0.85, armed ? 0.12 : -0.05]);
    bones.aim(`${letter}_Forearm`, `${letter}_Hand`, claws ? [side * 0.35, 0.25, 0.9] : armed ? [side * 0.3, -0.72, 0.62] : [side * 0.12, -0.95, 0.22]);
    bones.aim(`${letter}_Thigh`, `${letter}_Calf`, [side * 0.17, -1, letter === 'R' ? 0.1 : 0]);
    bones.aim(`${letter}_Calf`, `${letter}_Foot`, [side * 0.07, -1, -0.1]);
    bones.fist(letter, -side as Side, armed ? 1.2 : claws ? 0.45 : 0.75);
    if (!armed) continue;
    const sword = new THREE.Mesh(geometry, armor);
    sword.frustumCulled = false;
    const holder = new THREE.Group();
    holder.add(sword);
    addOutline(sword, line);
    const at = bones.position(`${letter}_Hand`).lerp(bones.position(`${letter}_Finger2_`), 0.85);
    hold(group, bones.find(`${letter}_Hand`), holder, at, [side * 0.34, -0.62, 0.72]);
  }
  if (look.eyes) {
    const shine = light(shared, 0xd9b0ff, 2.2);
    const eyes = new THREE.Group();
    for (const side of [1, -1])
      add(eyes, blade([[0.032, -0.008], [0.064, -0.01], [0.108, 0.042], [0.08, 0.036]], 0.004, 0), shine, [0, 0.05, 0.215], [0, side * 0.4, 0], [side, 1, 1]);
    eyes.scale.setScalar(height / 5.6);
    hold(group, bones.find('Head'), eyes, bones.position('Head'), [0, 1, 0.12]); // tête inclinée comme pendant l'animation
  }
  bones.freeze();

  const extras = group3d(group, [0, 0, 0]);
  const legs = look.spider ? addSpiderLegs(extras, shared, look) : [];
  if (look.spider) bake(extras, shared, new Map([[legs[0].userData['material'] as THREE.Material, look.line]]));
  const { embers } = addAura(group, shared, look, height);

  const [spine, chest, neck] = [bones.find('Spine1'), bones.find('Spine2'), bones.find('Neck')];
  const [armL, armR, foreR, foreL] = ['L_UpperArm', 'R_UpperArm', 'R_Forearm', 'L_Forearm'].map(bones.find);
  const plume = bones.all(/Ponytail/), cape = bones.all(/Xtra0/);

  return {
    group, shared, embers, height,
    animate(time) {
      const breath = Math.sin(time * 1.6);
      shared.uTime.value = time;
      embers.material.uniforms['uTime'].value = time;
      embers.material.uniforms['uBurst'].value = shared.uDissolve.value;
      bones.turn(spine, breath * 0.014, Math.sin(time * 0.6) * 0.035, 0);
      bones.turn(chest, breath * 0.02, 0, 0);
      bones.turn(neck, -0.12 - breath * 0.02, Math.sin(time * 0.5) * 0.12, 0);
      bones.turn(armL, 0, 0, breath * 0.022);
      bones.turn(armR, 0, 0, -breath * 0.022);
      bones.turn(foreR, breath * 0.02, 0, 0);
      bones.turn(foreL, breath * 0.02, 0, 0);
      plume.forEach((b, i) => bones.turn(b, Math.sin(time * 2 - i * 0.55) * 0.05, 0, Math.sin(time * 1.6 - i * 0.6) * 0.07));
      cape.forEach((b, i) => bones.turn(b, 0.03 + Math.sin(time * 1.3 - i * 0.7) * 0.05, 0, Math.sin(time * 1.1 - i) * 0.035));
      legs.forEach((leg, i) => (leg.rotation.z = Math.sin(time * 1.9 + i * 1.3) * 0.05));
    },
    act(name, t) {
      if (name === 'attack') {
        // Armer au-dessus de l'épaule, trancher, revenir.
        const lift = smooth(0, 0.35, t) * (1 - smooth(0.4, 0.62, t));
        const cut = smooth(0.4, 0.6, t) * (1 - smooth(0.72, 1, t));
        bones.turn(armR, -2.3 * lift - 0.9 * cut, 0.5 * cut, 0.25 * lift);
        if (swords !== 1) bones.turn(armL, -2.3 * lift - 0.9 * cut, -0.5 * cut, -0.25 * lift);
        bones.turn(spine, -0.18 * lift + 0.38 * cut, 0.35 * lift - 0.45 * cut, 0);
      } else if (name === 'hit' || name === 'critical') {
        const recoil = Math.sin(t * Math.PI) * (name === 'critical' ? 0.5 : 0.28);
        bones.turn(spine, -recoil, recoil * 0.6, 0);
        bones.turn(neck, -recoil * 0.8, 0, recoil * 0.3);
      } else if (name === 'die') {
        bones.turn(spine, smooth(0, 0.6, t) * 0.7, 0, 0);
        bones.turn(neck, smooth(0, 0.6, t) * 0.6, 0, 0);
      }
    },
  };
}

function createBellion(source: THREE.Group, look: Look): Actor {
  const shared = createShared();
  const height = look.height ?? 6.5;
  const { group, meshes } = place(source, height);
  const map = (meshes[0].material as THREE.MeshBasicMaterial).map!;
  const material = skin(shared, 'bellion', { map, colors: look.colors });
  const line = skinOutline(shared, 'bellion', look.line, 0.016);
  for (const mesh of meshes) {
    mesh.material = material;
    addOutline(mesh, line);
  }
  if (look.crystals) addCrystals(group, shared, look);
  const { embers } = addAura(group, shared, look, height);
  return {
    group, shared, embers,
    animate(time) {
      shared.uTime.value = time;
      embers.material.uniforms['uTime'].value = time;
      embers.material.uniforms['uBurst'].value = shared.uDissolve.value;
    },
  };
}

function createSung(source: THREE.Group): Actor {
  const shared = createShared();
  const violet = 0x8a45ff;
  const { group, model, meshes } = place(source, 6.3);
  const line = skinOutline(shared, 'natural', 0x6a2be0, 0.013);
  for (const mesh of meshes) {
    const { map, normalMap } = mesh.material as THREE.MeshStandardMaterial;
    const eye = /Eye/.test(mesh.name);
    mesh.material = skin(shared, eye ? 'light' : 'natural', { map: map!, normalMap, colors: { rim: violet, glow: 0xb77bff, power: 1.7 } });
    if (!eye) addOutline(mesh, line);
  }

  const bones = new Bones(model);
  const glow = light(shared, 0xb77bff, 2);
  const steel = ink(shared, { base: 0x0a0716, light: 0x3b3458, rim: violet });
  const daggerLine = outline(shared, violet, 0.012);
  for (const [letter, side] of [['L', 1], ['R', -1]] as [('L' | 'R'), Side][]) {
    bones.aim(`${letter}_UpperArm`, `${letter}_Forearm`, [side * 0.3, -1, -0.06]);
    bones.aim(`${letter}_Forearm`, `${letter}_Hand`, [side * 0.16, -0.93, 0.36]);
    bones.aim(`${letter}_Thigh`, `${letter}_Calf`, [side * 0.1, -1, letter === 'L' ? 0.08 : 0]);
    bones.fist(letter, -side as Side, 1.25);
    const dagger = new THREE.Group();
    for (const [geometry, material] of [
      [loft([[-0.32, 0.035, 0.045], [0.2, 0.035, 0.045]], { sides: 8, steps: 2 }), steel],
      [blade([[-0.17, 0], [0.17, 0], [0.07, 0.1], [-0.07, 0.1]], 0.05), steel],
      [blade([[-0.075, 0], [0.07, 0], [0.12, 0.7], [0.05, 1.2], [-0.12, 1.75], [-0.055, 0.8]], 0.025, 0.02), steel],
      [blade([[-0.012, 0.08], [0.02, 0.08], [0.03, 0.8], [-0.08, 1.55]], 0.075, 0), glow],
    ] as [THREE.BufferGeometry, THREE.Material][]) {
      const y = dagger.children.length ? 0.2 : 0;
      add(dagger, geometry, material, [0, y, 0], [0, Math.PI / 2, 0]);
      if (material === steel) add(dagger, geometry, daggerLine, [0, y, 0], [0, Math.PI / 2, 0]);
    }
    const at = bones.position(`${letter}_Hand`).lerp(bones.position(`${letter}_Finger2_`), 0.9);
    hold(group, bones.find(`${letter}_Hand`), dagger, at, [side * 0.35, -0.55, 0.75]);
  }

  // Traînée de lumière de l'œil gauche
  const eye = bones.position('Bone_Eye_L');
  const trail = new THREE.Group();
  add(trail, tapered([[0, 0, 0.06], [0.12, 0.03, 0.02], [0.3, 0.13, -0.12], [0.55, 0.13, -0.3], [0.78, 0.32, -0.42]], 0.02, { sides: 5, sway: 0.9 }), glow);
  hold(group, bones.find('Head'), trail, eye, [0, 1, 0]);
  bones.freeze();

  const { embers } = addAura(group, shared, { file: 'igris', line: violet, colors: { rim: violet, glow: violet }, aura: 0.95 }, 6.3);
  const [spine, chest, neck, armL, armR] = ['Spine1', 'Spine2', 'Neck', 'L_UpperArm', 'R_UpperArm'].map(bones.find);
  const coat = bones.all(/Coat/), hair = bones.all(/Xtra_Hair/);

  return {
    group, shared, embers,
    animate(time) {
      const breath = Math.sin(time * 1.5);
      shared.uTime.value = time;
      embers.material.uniforms['uTime'].value = time;
      embers.material.uniforms['uBurst'].value = shared.uDissolve.value;
      bones.turn(spine, breath * 0.012, Math.sin(time * 0.5) * 0.04, 0);
      bones.turn(chest, breath * 0.016, 0, 0);
      bones.turn(neck, 0.08 - breath * 0.015, Math.sin(time * 0.45) * 0.1, 0);
      bones.turn(armL, 0, 0, breath * 0.02);
      bones.turn(armR, 0, 0, -breath * 0.02);
      coat.forEach((b, i) => bones.turn(b, 0.012 + Math.sin(time * 1.4 - i * 0.5) * 0.022, 0, Math.sin(time * 1.1 - i * 0.7) * 0.02));
      hair.forEach((b, i) => bones.turn(b, Math.sin(time * 1.8 + i) * 0.03, 0, Math.cos(time * 1.5 + i) * 0.03));
    },
  };
}

/** Fumée d'ombre derrière le corps, brasier éventuel et braises. */
function addAura(group: THREE.Group, shared: ReturnType<typeof createShared>, look: Look, height: number) {
  const { aura = 1, fire = 0, smoke: smoky = true, colors } = look;
  const wide = look.file === 'bellion' ? 1.35 : 1;
  if (smoky) {
    const smoke = flame(shared, colors.rim!, 0, 4.4 * aura * wide, height * 1.18 * aura, 0.9);
    smoke.position.y = -0.4;
    group.add(smoke);
  }
  if (fire) {
    const blaze = flame(shared, colors.glow!, 1, (2.6 + fire * 1.7) * wide, height * 0.6 * Math.sqrt(fire), 1.1);
    blaze.position.y = height * 0.58;
    blaze.renderOrder = -2;
    group.add(blaze);
  }
  const embers = createEmbers(Math.round(130 * aura), colors.glow!, 2 * wide, height * 1.1, false);
  group.add(embers);
  return { embers };
}

function addSpiderLegs(parent: THREE.Object3D, shared: ReturnType<typeof createShared>, look: Look): THREE.Group[] {
  const material = ink(shared, { base: 0x07020c, light: 0x3a1450, rim: look.colors.rim!, cracks: 0.6 });
  const legs: THREE.Group[] = [];
  for (const side of [1, -1])
    for (let i = 0; i < 4; i++) {
      const leg = group3d(parent, [side * 0.2, 4 - i * 0.16, -0.45]);
      const reach = 2.7 - Math.abs(i - 1.2) * 0.25, top = 2 - i * 0.85;
      add(leg, tapered([[0, 0, 0], [side * reach * 0.45, top * 0.75, -0.45], [side * reach * 0.8, top, -0.35], [side * reach * 1.02, top - 1.3, 0.05], [side * reach * 1.12, top - 3, 0.3]], 0.17, { steps: 30, sides: 9, flat: 0.7, swell: 0.12 }), material);
      for (const [at, size] of [[0.42, 0.7], [0.8, 1]] as const)
        add(leg, tapered([[side * reach * at, top * (at > 0.5 ? 1 : 0.72), -0.42], [side * reach * (at + 0.05), top * (at > 0.5 ? 1 : 0.72) + 0.55 * size, -0.55]], 0.09), material);
      leg.userData['material'] = material;
      legs.push(leg);
    }
  return legs;
}

/** Éclats de glace plantés dans les épaules et au sol. */
function addCrystals(group: THREE.Group, shared: ReturnType<typeof createShared>, look: Look): void {
  const ice = ink(shared, { base: 0x0b1c40, light: 0x7fb4ff, rim: look.colors.glow!, shine: 1.6 });
  const holder = group3d(group, [0, 0, 0]);
  const shard = (at: Vec, turn: Vec, size: number) =>
    add(holder, loft([[0, 0.09, 0.07], [0.3, 0.17, 0.13], [1.5, 0.004, 0.004]], { sides: 5, steps: 1 }), ice, at, turn, size);
  for (const side of [1, -1]) {
    for (let i = 0; i < 4; i++) shard([side * (1.1 + i * 0.22), 5.3 - i * 0.12, -0.3], [-0.25, 0, -side * (0.15 + i * 0.28)], 0.95 - i * 0.13);
    for (let i = 0; i < 5; i++) shard([side * (1 + i * 0.36), -0.1, 0.2 - (i % 2) * 0.7], [0.1, i, -side * (0.1 + i * 0.13)], 1.15 - i * 0.16);
  }
  bake(holder, shared, new Map([[ice, look.line]]));
}
