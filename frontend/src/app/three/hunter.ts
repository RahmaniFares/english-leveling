import * as THREE from 'three';
import { createEmbers, flame, ink, light } from './materials';
import { Actor, add, bake, bone, createShared, pair, tendrils } from './rig';
import { Vec, blade, loft, plate, tapered } from './shapes';

/** Basques du manteau : un tour de taille ouvert devant, qui s'évase et flotte vers le bas. */
function skirt(radius: number, length: number): THREE.BufferGeometry {
  const geometry = plate({ arc: 2.66, radius: (v) => radius * (1 + 0.62 * v), drop: (v) => v * length, thick: 0.03 });
  const position = geometry.attributes['position'], bend = geometry.attributes['bend'];
  for (let i = 0; i < position.count; i++) {
    const v = -position.getY(i) / length;
    const angle = Math.atan2(position.getX(i), position.getZ(i));
    const fold = 1 + Math.sin(angle * 9) * 0.07 * v;
    // Le panneau est retourné (ouverture devant) et aplati comme un vrai manteau porté.
    position.setXYZ(i, -position.getX(i) * fold, position.getY(i), -position.getZ(i) * fold * 0.74 - v * v * 0.25);
    bend.setX(i, v * v * 0.8);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Le joueur : silhouette élancée, long manteau noir ouvert, cheveux en épis, regard lumineux. */
export function createHunter(): Actor {
  const shared = createShared();
  const violet = 0x8a45ff;
  const coat = ink(shared, { base: 0x030206, light: 0x0f0b19, rim: violet, shine: 0.25 });
  const hem = ink(shared, { base: 0x030206, light: 0x0f0b19, rim: violet, shine: 0, torn: [-2.75, 0.35] });
  const hair = ink(shared, { base: 0x020104, light: 0x130d22, rim: violet, shine: 0.7 });
  const pants = ink(shared, { base: 0x040308, light: 0x110d1a, rim: violet, shine: 0.1 });
  const shirt = ink(shared, { base: 0x141c33, light: 0x3f5684, rim: 0x6f7dff, shine: 0 });
  const skin = ink(shared, { base: 0x4a2c28, light: 0x9a6c56, rim: 0xa873ff, shine: 0 });
  const shade = ink(shared, { base: 0x160b16, light: 0x160b16, rim: violet, shine: 0 });
  const glow = light(shared, 0xd9b8ff, 2.4);
  const steel = ink(shared, { base: 0x0c0a14, light: 0x3a3152, rim: 0xb07cff, cracks: 0.4 });
  const wisp = ink(shared, { base: 0x010003, light: 0x030108, rim: violet, shine: 0 });
  const outlines = new Map<THREE.Material, number>([[coat, 0x6a2be0], [hair, 0x2b1163], [pants, 0x3a1780], [steel, 0x8a45ff], [wisp, 0x6a2be0], [skin, 0x1a0a14], [shirt, 0x120a24]]);

  const group = new THREE.Group();
  const body = bone(group, [0, 0, 0]);
  const hips = bone(body, [0, 3.45, 0]);
  for (const side of [1, -1]) {
    const leg = bone(hips, [side * 0.19, 0, 0], [side === 1 ? -0.06 : 0.03, side * 0.16, side * 0.055]);
    leg.scale.x = side;
    add(leg, loft([[0.12, 0.23, 0.25], [-0.5, 0.21, 0.23], [-1.6, 0.145, 0.16], [-2, 0.15, 0.17, -0.02], [-2.9, 0.12, 0.13], [-3.15, 0.14, 0.15]]), pants);
    add(leg, loft([[0.16, 0.11, 0.09], [0.05, 0.14, 0.13], [-0.3, 0.13, 0.1], [-0.52, 0.09, 0.055], [-0.6, 0.02, 0.02]]), coat, [0, -3.32, -0.04], [-Math.PI / 2, 0, 0]);
  }
  const torso = bone(hips, [0, 0, 0]);
  add(torso, loft([[-0.2, 0.33, 0.24], [0.3, 0.3, 0.22], [0.9, 0.38, 0.27], [1.45, 0.46, 0.29], [1.8, 0.36, 0.24], [2, 0.15, 0.14]]), shirt);
  add(torso, loft([[1.85, 0.16, 0.16, 0], [2, 0.13, 0.13, 0.02], [2.3, 0.115, 0.125, 0.05]]), skin);

  // Manteau : dos et pans ouverts sur la chemise, col relevé, basques qui flottent
  add(torso, plate({ arc: 2.62, radius: (v) => 0.5 + 0.04 * Math.sin(v * 5) - 0.06 * v, drop: (v) => v * 1.65, thick: 0.05 }), coat, [0, 1.75, 0], [0, Math.PI, 0], [1.06, 1, 0.76]);
  add(torso, plate({ arc: 2.3, radius: (v) => 0.12 + 0.42 * Math.sin(Math.min(1, v * 1.15) * 1.57), drop: (v) => (1 - Math.cos(v * 1.45)) * 0.4 }), coat, [0, 1.98, 0], [0, Math.PI, 0], [1.12, 1, 0.75]);
  add(torso, plate({ arc: 2.35, radius: (v) => 0.29 - 0.05 * v, drop: (v) => v * 0.42, thick: 0.04 }), coat, [0, 2.24, -0.02], [-0.16, Math.PI, 0]);
  pair(torso, () => plate({ arc: 0.34, radius: (v) => 0.4 + 0.06 * v, drop: (v) => v * 1.5, width: (v) => 0.55 + 0.45 * Math.sin(v * 3) - v * 0.1, tip: 0.05 }), coat, [0, 1.9, 0.0], [-0.04, 0.62, 0.06]);
  add(torso, skirt(0.5, 2.75), hem, [0, 0.42, 0]);

  const arms = [1, -1].map((side) => {
    const arm = bone(torso, [side * 0.54, 1.66, 0], [0.05, 0, side * 0.17]);
    arm.scale.x = side;
    add(arm, loft([[0.16, 0.08, 0.1], [0.05, 0.21, 0.21], [-0.35, 0.18, 0.19], [-1.05, 0.15, 0.16]]), coat);
    const elbow = bone(arm, [0, -1.05, 0], [-0.32, 0, -0.1]);
    add(elbow, loft([[0.05, 0.15, 0.16], [-0.3, 0.155, 0.165], [-0.85, 0.15, 0.16], [-0.9, 0.12, 0.13]]), coat);
    const hand = bone(elbow, [0, -0.92, 0]);
    add(hand, loft([[0.06, 0.06, 0.07], [-0.1, 0.055, 0.1], [-0.24, 0.04, 0.09]]), skin);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.048;
      add(hand, tapered([[0, -0.2, z], [0.01, -0.3, z], [-0.08, -0.35, z], [-0.12, -0.27, z]], 0.032, { swell: 0.4 }), skin);
    }
    // Dague en prise inversée, lame courbe vers l'arrière
    const dagger = bone(hand, [-0.06, -0.25, 0], [-1.75, 0, 0]);
    add(dagger, loft([[-0.16, 0.03, 0.03], [0.2, 0.028, 0.028]], { sides: 8, steps: 2 }), coat);
    add(dagger, blade([[-0.05, 0.2], [0.07, 0.2], [0.13, 0.7], [0.08, 1.15], [-0.06, 1.55], [-0.02, 1.05], [-0.03, 0.6]], 0.012, 0.012), steel, [0, 0, 0], [0, Math.PI / 2, 0]);
    return arm;
  });

  // --- Tête : mâchoire fine, haut du visage dans l'ombre des cheveux
  const head = bone(torso, [0, 2.5, 0.07]);
  add(head, loft([[-0.33, 0.045, 0.045, 0.14], [-0.27, 0.1, 0.12, 0.08], [-0.12, 0.175, 0.2, 0.02], [0.08, 0.205, 0.235], [0.28, 0.19, 0.225, -0.02], [0.4, 0.09, 0.12, -0.03], [0.44, 0.01, 0.01, -0.03]], { keel: 0.06 }), skin);
  add(head, plate({ arc: 1.15, radius: () => 0.232, drop: (v) => v * 0.27, width: (v) => 1 - v * 0.12, tip: 0.05, thick: 0.02 }), shade, [0, 0.2, 0.012], [0, 0, 0], [0.92, 1, 1.05]);
  add(head, tapered([[0, -0.03, 0.235], [0, -0.09, 0.268], [0, -0.12, 0.23]], 0.016, { sides: 6 }), skin);
  add(head, blade([[-0.045, 0], [0, 0.007], [0.05, 0.002], [0, -0.006]], 0.01, 0), shade, [0, -0.215, 0.222]);
  pair(head, () => loft([[-0.09, 0.012, 0.02], [0, 0.025, 0.05], [0.08, 0.012, 0.035]], { sides: 8, steps: 3 }), skin, [0.205, -0.02, -0.02]);
  pair(head, () => blade([[-0.048, -0.008], [0, 0.02], [0.062, 0.026], [0.03, -0.012]], 0.01, 0), glow, [0.088, 0.0, 0.252], [0, 0.3, 0.08]);
  // Traînée lumineuse de l'œil gauche
  add(head, tapered([[0.12, 0.01, 0.25], [0.24, 0.05, 0.2], [0.42, 0.18, 0.02], [0.72, 0.2, -0.2], [0.95, 0.42, -0.35]], 0.022, { sides: 5, sway: 0.9 }), glow);

  add(head, loft([[-0.05, 0.215, 0.2, -0.07], [0.15, 0.245, 0.26, -0.05], [0.34, 0.2, 0.23, -0.05], [0.47, 0.06, 0.08, -0.06]]), hair);
  // Mèches : [angle autour de la tête, hauteur de racine, portée, chute (négatif) ou montée]
  const locks: [number, number, number, number][] = [];
  for (let i = 0; i < 9; i++) locks.push([-1.2 + i * 0.3, 0.36, 0.1, i === 4 ? -0.4 : -0.31 - (i % 3) * 0.05]);
  for (let i = 0; i < 9; i++) locks.push([-1.6 + i * 0.4, 0.4, 0.2 + (i % 2) * 0.07, 0.02 + (i % 3) * 0.07]);
  for (let i = 0; i < 12; i++) locks.push([1.35 + i * 0.33, 0.3, 0.24 + (i % 3) * 0.06, -0.12 + (i % 2) * 0.18]);
  for (let i = 0; i < 12; i++) locks.push([1.45 + i * 0.31, 0.14, 0.17 + (i % 2) * 0.06, -0.3 - (i % 3) * 0.05]);
  for (const [angle, root, reach, rise] of locks) {
    const point = (r: number, y: number, twist: number): Vec => [Math.sin(angle + twist) * r, y, Math.cos(angle + twist) * r * 1.08 - 0.04];
    const lift = Math.max(0, 0.07 + rise * 0.2);
    add(head, tapered([point(0.05, root - 0.1, 0), point(0.2, root + lift, 0.05), point(0.23 + reach * 0.5, root + lift * 0.5 + rise * 0.5, 0.13), point(0.23 + reach, root + rise, 0.26)], 0.095, { sides: 7, flat: 0.45, swell: 0.12, sway: 0.1 }), hair);
  }
  head.scale.setScalar(1.16);

  tendrils(body, wisp, 9, 0.95, 0.4, 4.6, 7);
  bake(group, shared, outlines);
  const aura = flame(shared, violet, 0, 3.9, 7.6, 0.8);
  aura.position.y = -0.4;
  const embers = createEmbers(150, 0x9a5cff, 1.7, 7, false);
  group.add(aura, embers);

  return {
    group, shared, embers,
    animate(time) {
      const breath = Math.sin(time * 1.5);
      shared.uTime.value = time;
      torso.position.y = breath * 0.018;
      torso.rotation.y = Math.sin(time * 0.5) * 0.04;
      head.rotation.set(0.13 + breath * 0.012, Math.sin(time * 0.45) * 0.09, 0);
      arms.forEach((arm, i) => (arm.rotation.z = (i ? -1 : 1) * (0.2 + breath * 0.012)));
      embers.material.uniforms['uTime'].value = time;
      embers.material.uniforms['uBurst'].value = shared.uDissolve.value;
    },
  };
}
