import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Shared, createEmbers, outline } from './materials';
import { Vec, flip, tapered } from './shapes';

export interface Actor {
  group: THREE.Group;
  embers: ReturnType<typeof createEmbers>;
  shared?: Shared;
  /** Hauteur du corps, quand elle varie selon le rang. */
  height?: number;
  animate(time: number): void;
  /** Gestes propres au personnage pendant une action (progression de 0 à 1). */
  act?(action: string, progress: number): void;
}

export const createShared = (): Shared => ({ uTime: { value: 0 }, uFlash: { value: 0 }, uDissolve: { value: 0 } });

export function bone(parent: THREE.Object3D, at: Vec, turn: Vec = [0, 0, 0]): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  group.rotation.set(...turn);
  parent.add(group);
  return group;
}

export function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Vec = [0, 0, 0], turn: Vec = [0, 0, 0], scale: Vec | number = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  if (typeof scale === 'number') mesh.scale.setScalar(scale); else mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

/** Ajoute la même pièce des deux côtés du corps. */
export function pair(parent: THREE.Object3D, geometry: () => THREE.BufferGeometry, material: THREE.Material, at: Vec, turn: Vec = [0, 0, 0], scale: Vec = [1, 1, 1]): void {
  add(parent, geometry(), material, at, turn, scale);
  add(parent, geometry(), material, [-at[0], at[1], at[2]], [turn[0], -turn[1], -turn[2]], [-scale[0], scale[1], scale[2]]);
}

/** Fusionne les pièces de chaque os par matière (peu d'appels GPU), puis ajoute les contours lumineux. */
export function bake(root: THREE.Object3D, shared: Shared, outlines: Map<THREE.Material, number>): void {
  const lines = new Map<number, THREE.ShaderMaterial>();
  const groups: THREE.Object3D[] = [];
  root.traverse((object) => { if (object instanceof THREE.Group) groups.push(object); });
  for (const group of groups) {
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const mesh of group.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh && !!c.geometry.attributes['bend'])) {
      mesh.updateMatrix();
      const mirrored = mesh.matrix.determinant() < 0;
      mesh.geometry.applyMatrix4(mesh.matrix);
      if (mirrored) flip(mesh.geometry);
      const material = mesh.material as THREE.Material;
      parts.set(material, [...(parts.get(material) ?? []), mesh.geometry]);
      group.remove(mesh);
    }
    for (const [material, geometries] of parts) {
      const merged = mergeGeometries(geometries)!;
      geometries.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, material);
      mesh.frustumCulled = false;
      group.add(mesh);
      const color = outlines.get(material);
      if (color === undefined) continue;
      if (!lines.has(color)) lines.set(color, outline(shared, color));
      const line = new THREE.Mesh(merged, lines.get(color)!);
      line.frustumCulled = false;
      group.add(line);
    }
  }
}

/** Filaments d'encre qui s'enroulent autour du corps. */
export function tendrils(parent: THREE.Object3D, material: THREE.Material, count: number, radius: number, from: number, to: number, seed = 1): void {
  let state = seed * 9301;
  const random = () => ((state = (state * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < count; i++) {
    // Sur les côtés et derrière : jamais devant le torse.
    const start = (i % 2 ? 1 : -1) * (1.15 + random() * 1.3);
    const turn = (random() - 0.5) * 1.1;
    const base = from + random() * (to - from) * 0.6;
    const length = 0.9 + random() * 1.7;
    const points: Vec[] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const r = radius * (0.55 + 0.5 * t + 0.2 * Math.sin(t * 5 + i) + random() * 0.1);
      const angle = start + turn * t + Math.sin(k * 2.1 + i) * 0.16;
      points.push([Math.sin(angle) * r, base + t * length, Math.cos(angle) * r * 0.6 - 0.25]);
    }
    add(parent, tapered(points, 0.05 + random() * 0.05, { sides: 6, steps: 26, sway: 1.6, swell: 0.2, flat: 0.25 }), material);
  }
}
