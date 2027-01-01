import * as THREE from 'three';
import { RankId } from '../core/models';
import { createEmbers, flame, ink, light } from './materials';
import { Actor, add, bake, bone, createShared } from './rig';
import { blade, loft } from './shapes';

/** Couleur de l'énergie : violet, bleu de mana ou or du Monarque. */
const COLORS: Partial<Record<RankId, { rim: number; line: number; base: number; metal: number }>> = {
  E: { rim: 0x8a45ff, line: 0x6a2be0, base: 0x160b2c, metal: 0x4b3a78 },
  B: { rim: 0x3f9dff, line: 0x2a6fe0, base: 0x081a36, metal: 0x35608f },
  S: { rim: 0xffb93a, line: 0xd98a1a, base: 0x2a1238, metal: 0xa87a2c },
};
const [WIDE, HIGH, DEEP] = [3, 1.25, 1.9];

const rect = (w: number, h: number): [number, number][] => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
/** Profil bombé du couvercle. */
const dome = (deep: number, high: number): [number, number][] =>
  Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * Math.PI) * deep / 2, Math.sin((i / 12) * Math.PI) * high] as [number, number]);

/** Coffre construit par code. « open » soulève le couvercle, qui reste ouvert. */
export function createChest(rank: RankId): Actor {
  const { rim, line, base, metal } = COLORS[rank] ?? COLORS.E!;
  const shared = createShared();
  const root = new THREE.Group();
  const holder = bone(root, [0, 0, 0]);
  const wood = ink(shared, { base: 0x05030b, light: base, rim, cracks: 0.75 });
  const steel = ink(shared, { base: 0x0a0716, light: metal, rim, shine: 1.8 });
  const hot = light(shared, rim, 2.6);
  const turn: [number, number, number] = [0, Math.PI / 2, 0];

  add(holder, blade(rect(WIDE, HIGH), DEEP, 0.03), wood);
  add(holder, blade(rect(WIDE + 0.16, 0.2), DEEP + 0.16, 0.03), steel);
  add(holder, blade(rect(WIDE + 0.12, 0.13), DEEP + 0.12, 0.03), steel, [0, HIGH - 0.13, 0]);
  for (const x of [-1.42, -0.72, 0.72, 1.42]) add(holder, blade(rect(0.2, HIGH), DEEP + 0.14, 0.03), steel, [x, 0, 0]);
  for (const x of [-1.45, 1.45]) for (const z of [-0.9, 0.9]) add(holder, loft([[-0.22, 0.05, 0.05], [0, 0.2, 0.2], [0.22, 0.13, 0.13]], { sides: 6, steps: 1 }), steel, [x, 0, z]);

  const lid = bone(holder, [0, HIGH, -DEEP / 2]);
  add(lid, blade(dome(DEEP, 0.85), WIDE, 0.03), wood, [0, 0, DEEP / 2], turn);
  for (const x of [-1.42, -0.72, 0.72, 1.42]) add(lid, blade(dome(DEEP + 0.14, 0.93), 0.2, 0.03), steel, [x, 0, DEEP / 2], turn);
  // Serrure en losange et cornes du Monarque
  add(lid, blade([[0, -0.42], [0.3, 0], [0, 0.42], [-0.3, 0]], 0.14, 0.03), steel, [0, 0, DEEP + 0.06]);
  add(lid, blade([[0, -0.2], [0.13, 0], [0, 0.2], [-0.13, 0]], 0.2, 0), hot, [0, 0, DEEP + 0.1]);
  if (rank === 'S') for (const side of [1, -1]) add(lid, blade([[0, 0], [0.16, 0.1], [0.42, 0.55], [0.3, 1], [0.24, 0.55], [-0.06, 0.16]], 0.1, 0.02), steel, [side * 0.35, 0.8, DEEP / 2], [0, side > 0 ? 0 : Math.PI, 0]);
  // Trésor : une nappe de lumière sous le couvercle
  add(holder, blade(rect(WIDE - 0.3, DEEP - 0.3), 0.04, 0), hot, [0, HIGH - 0.2, (DEEP - 0.3) / 2], [-Math.PI / 2, 0, 0]);
  bake(holder, shared, new Map([[wood, line], [steel, line]]));

  const aura = flame(shared, rim, 1, 5.2, 3.2, 1.6, 0, 0.35);
  aura.position.y = -0.1;
  const beam = flame(shared, rim, 1, 3.2, 2.5, 0.2, 0, 0.9);
  beam.position.y = HIGH - 0.35;
  beam.visible = false;
  const embers = createEmbers(150, rim, 2.2, 3.6, false);
  root.add(aura, beam, embers);

  let open = 0;
  return {
    group: root, shared, embers,
    animate(time) {
      shared.uTime.value = time;
      embers.material.uniforms['uTime'].value = time * (1 + open);
      embers.material.uniforms['uBurst'].value = open * 0.8;
      // Avant l'ouverture, le coffre tressaute par à-coups : quelque chose veut sortir.
      const jolt = Math.max(0, Math.sin(time * 2.1) - 0.75) * 4 * (1 - open);
      holder.rotation.z = Math.sin(time * 34) * 0.02 * jolt;
      holder.position.y = Math.abs(Math.sin(time * 17)) * 0.07 * jolt;
      lid.rotation.x = -(0.05 * jolt + open * 1.85);
      beam.visible = open > 0.05;
    },
    act(name, t) {
      if (name !== 'open') return;
      // Dépasse un peu, puis revient : le couvercle a du poids.
      const x = Math.min(1, t * 1.6) - 1;
      open = 1 + 2.2 * x * x * x + 1.2 * x * x;
    },
  };
}
