import * as THREE from 'three';
import { RankId } from '../core/models';
import { Shared, createEmbers, flame, ink, light } from './materials';
import { Actor, add, bake, bone, createShared, pair, tendrils } from './rig';
import { Vec, blade, cloth, loft, plate, tapered } from './shapes';

type Helm = 'soldier' | 'knight' | 'insect' | 'demon' | 'skull' | 'stone' | 'frost' | 'spider';
type Weapon = 'spear' | 'sword' | 'greatsword' | 'claws' | 'fists';

interface Look {
  helm: Helm; weapon: Weapon; bulk: number;
  rim: number; line: number; base: number; light: number; glow: number;
  cracks: number; pauldron: number; tendrils: number; aura: number;
  cape?: number; plume?: boolean; fire?: number; wings?: boolean; spider?: boolean; crystals?: boolean; chest?: boolean; shroud?: boolean;
}

const SHADOW = { rim: 0x8a45ff, line: 0x6a2be0, base: 0x04020a, light: 0x241447, glow: 0xd9a8ff };

const SOLDIERS: Record<RankId, Look> = {
  E: { ...SHADOW, helm: 'soldier', weapon: 'spear', bulk: 0.94, cracks: 0.25, pauldron: 0.8, tendrils: 7, aura: 0.85 },
  D: { ...SHADOW, helm: 'soldier', weapon: 'sword', bulk: 1, cracks: 0.45, pauldron: 1, tendrils: 9, aura: 0.9, cape: 0.8 },
  C: { ...SHADOW, helm: 'knight', weapon: 'sword', bulk: 1, cracks: 0.55, pauldron: 1.05, tendrils: 10, aura: 1, plume: true, chest: true },
  B: { ...SHADOW, helm: 'knight', weapon: 'greatsword', bulk: 1.06, cracks: 0.8, pauldron: 1.25, tendrils: 13, aura: 1.05, plume: true, cape: 1, chest: true },
  A: { ...SHADOW, rim: 0xa03cff, helm: 'insect', weapon: 'claws', bulk: 1.08, cracks: 0.95, pauldron: 1.45, tendrils: 15, aura: 1.1, wings: true, chest: true },
  S: { ...SHADOW, helm: 'skull', weapon: 'greatsword', bulk: 1.15, cracks: 0.9, pauldron: 1.5, tendrils: 16, aura: 1.15, cape: 1.2, fire: 1, chest: true },
};

const BOSSES: Record<RankId, Look> = {
  E: { ...SHADOW, helm: 'stone', weapon: 'fists', bulk: 1.5, base: 0x0b0815, light: 0x2a2140, cracks: 1.5, pauldron: 1.5, tendrils: 6, aura: 1, chest: true },
  D: { ...SHADOW, rim: 0xb02dff, line: 0x8b1fd8, helm: 'spider', weapon: 'claws', bulk: 0.95, cracks: 0.7, pauldron: 0.9, tendrils: 9, aura: 1, spider: true, chest: true },
  C: { rim: 0xff2850, line: 0xc4133f, base: 0x0b0206, light: 0x3a0716, glow: 0xffd9df, helm: 'knight', weapon: 'greatsword', bulk: 1.12, cracks: 0.5, pauldron: 1.3, tendrils: 10, aura: 1.05, plume: true, cape: 1.1 },
  B: { rim: 0x5f86ff, line: 0x3a5ee0, base: 0x030612, light: 0x16264f, glow: 0xdcebff, helm: 'frost', weapon: 'spear', bulk: 1.1, cracks: 0.8, pauldron: 1.2, tendrils: 9, aura: 1.05, cape: 1.05, crystals: true, chest: true },
  A: { ...SHADOW, rim: 0x9a35ff, helm: 'demon', weapon: 'greatsword', bulk: 1.3, glow: 0xffd6f3, cracks: 1.2, pauldron: 1.6, tendrils: 14, aura: 1.25, cape: 1.2, fire: 0.75, chest: true },
  S: { ...SHADOW, helm: 'skull', weapon: 'claws', bulk: 1.3, cracks: 1.3, pauldron: 1.9, tendrils: 20, aura: 1.45, cape: 1.7, fire: 1.6, chest: true, shroud: true },
};

export function createWarrior(rank: RankId, boss: boolean): Actor {
  const look = (boss ? BOSSES : SOLDIERS)[rank];
  const shared = createShared();
  const colors = { base: look.base, light: look.light, rim: look.rim };
  const armor = ink(shared, { ...colors, cracks: look.cracks });
  const plain = ink(shared, colors);
  const under = ink(shared, { base: 0x020106, light: 0x0a0616, rim: look.rim, shine: 0.3 });
  const glow = light(shared, look.glow, 1.25);
  const hot = light(shared, look.rim, 2.2);
  const wisp = ink(shared, { base: 0x010003, light: 0x030108, rim: look.rim, shine: 0 });
  const outlines = new Map<THREE.Material, number>([[armor, look.line], [plain, look.line], [wisp, look.line]]);

  const group = new THREE.Group();
  const body = bone(group, [0, 0, 0]);
  const b = look.bulk;
  const hips = bone(body, [0, 3.35, 0]);
  const slim = look.helm === 'insect' || look.helm === 'spider' ? 0.82 : 1;

  // --- Jambes : cuissarde, genouillère, grève et soleret pointu
  for (const side of [1, -1]) {
    const leg = bone(hips, [side * 0.3 * b, -0.05, 0], [-0.1, side * 0.22, side * 0.13]);
    leg.scale.x = side;
    add(leg, loft([[0.1, 0.3 * b, 0.32 * b], [-0.45, 0.27 * b, 0.29 * b], [-1.1, 0.2 * b, 0.22 * b], [-1.6, 0.17 * b, 0.19 * b]]), under);
    add(leg, plate({ arc: 1.7, radius: (v) => (0.33 - 0.09 * v) * b, drop: (v) => 0.1 + v * 1.05, tip: 0.3, ridge: 0.07 }), armor);
    const knee = bone(leg, [0, -1.62, 0.02], [0.2, 0, -0.05]);
    add(knee, plate({ arc: 1.35, radius: (v) => (0.17 + 0.14 * Math.sin(v * Math.PI)) * b, drop: (v) => v * 0.42 - 0.26, tip: 0.2, ridge: 0.12 }), plain);
    add(knee, tapered([[0, 0.05, 0.25 * b], [0, 0.25, 0.42 * b], [0, 0.52, 0.44 * b]], 0.075 * b), plain);
    add(knee, loft([[0, 0.18 * b, 0.19 * b], [-0.4, 0.21 * b, 0.25 * b, -0.04], [-1.05, 0.14 * b, 0.16 * b], [-1.5, 0.12 * b, 0.14 * b]]), under);
    add(knee, plate({ arc: 2.2, radius: (v) => (0.25 + 0.05 * Math.sin(v * 3) - 0.07 * v) * b, drop: (v) => 0.12 + v * 1.3, tip: -0.1, ridge: 0.08 }), armor);
    add(knee, tapered([[0.16 * b, -0.3, -0.18 * b], [0.3 * b, -0.1, -0.4 * b], [0.34 * b, 0.25, -0.55 * b]], 0.07 * b, { flat: 0.4 }), plain);
    add(knee, loft([[0.12, 0.13 * b, 0.1], [0.05, 0.17 * b, 0.13], [-0.35, 0.17 * b, 0.1], [-0.72, 0.1 * b, 0.06], [-1, 0.015, 0.015]], { keel: 0.4 }), armor, [0, -1.56, -0.04], [-Math.PI / 2 - 0.1, 0, 0]);
  }

  // --- Torse : taille fine, cage large, plastron en arête, lames d'abdomen
  const torso = bone(hips, [0, 0, 0]);
  add(torso, loft([[-0.25, 0.36 * b, 0.27 * b], [0.05, 0.42 * b, 0.3 * b], [0.45, 0.33 * b * slim, 0.25 * b], [0.9, 0.5 * b, 0.36 * b], [1.45, 0.68 * b, 0.42 * b], [1.85, 0.52 * b, 0.33 * b], [2.05, 0.2 * b, 0.19 * b], [2.35, 0.16 * b, 0.17 * b, 0.05]]), under);
  for (let i = 0; i < 4; i++) {
    add(torso, plate({ arc: 1.15 - i * 0.05, radius: (v) => (0.36 + 0.035 * i + 0.03 * v) * b * (0.8 + slim * 0.2), drop: (v) => v * 0.26, tip: 0.13, ridge: 0.05 }), i % 2 ? plain : armor, [0, 0.42 + i * 0.17, -0.02]);
  }
  pair(torso, () => plate({ arc: 0.86, radius: (v) => (0.3 + 0.34 * Math.sin(0.25 + v * 1.75)) * b, drop: (v) => v * 0.86 + 0.1 * Math.sin(v * 3), width: (v) => 0.72 + 0.28 * Math.sin(v * 2.6) - v * 0.35, tip: 0.26, ridge: 0.1 }), armor, [0.09 * b, 1.88, -0.08], [-0.12, 0.62, 0.12]);
  add(torso, plate({ arc: 1.5, radius: (v) => (0.52 + 0.1 * Math.sin(v * 3)) * b, drop: (v) => v * 1.25, width: (v) => 1 - v * 0.4, tip: 0.25, ridge: 0.05 }), armor, [0, 1.95, 0.06], [0.05, Math.PI, 0]);
  // Gorgerin évasé
  add(torso, plate({ arc: 2.7, radius: (v) => (0.38 - 0.13 * v) * b, drop: (v) => v * 0.36, ridge: 0.08, jag: 0 }), plain, [0, 2.3, -0.03], [-0.12, Math.PI, 0]);
  pair(torso, () => tapered([[0.16 * b, 1.95, -0.25], [0.42 * b, 2.3, -0.38], [0.52 * b, 2.85, -0.42]], 0.13 * b, { flat: 0.35 }), plain, [0, 0, 0]);
  // Ceinture et tassettes
  for (const [angle, size] of [[0, 1], [0.85, 0.9], [-0.85, 0.9], [1.75, 0.95], [-1.75, 0.95], [Math.PI, 1]] as const) {
    add(torso, plate({ arc: 0.52, radius: (v) => (0.44 + 0.16 * v) * b, drop: (v) => v * 0.75 * size, width: (v) => 1 - 0.35 * v, tip: 0.32, ridge: 0.06 }), armor, [0, 0.12, 0], [0, angle, 0], [1, 1, 0.86]);
  }
  add(torso, plate({ arc: Math.PI, radius: () => 0.46 * b, drop: (v) => v * 0.14 }), plain, [0, 0.17, 0], [0, 0, 0], [1, 1, 0.8]);

  // --- Poitrine incandescente
  if (look.chest) {
    const z = 0.6 * b;
    add(torso, blade([[0, -0.3], [0.09, -0.02], [0.3, 0.2], [0.1, 0.13], [0, 0.26], [-0.1, 0.13], [-0.3, 0.2], [-0.09, -0.02]], 0.05), glow, [0, 1.56, z - 0.01], [-0.16, 0, 0], b * 0.72);
    for (const points of [
      [[0.1, 1.6, 0], [0.32, 1.78, -0.05], [0.4, 1.66, -0.08], [0.6, 1.86, -0.2]],
      [[0.05, 1.4, 0], [0.2, 1.22, -0.03], [0.17, 1.02, -0.06], [0.3, 0.82, -0.14]],
      [[0.2, 1.68, 0], [0.24, 1.9, -0.08], [0.16, 2.02, -0.14]],
    ] as Vec[][]) pair(torso, () => tapered(points.map(([x, y, dz]) => [x * b, y, z + dz + 0.02] as Vec), 0.026, { sides: 5 }), hot, [0, 0, 0]);
  }

  // --- Bras
  const arms = [1, -1].map((side) => {
    const armed = side === 1 && look.weapon !== 'claws' && look.weapon !== 'fists';
    const long = look.weapon === 'claws' || look.weapon === 'fists' ? 1.18 : 1;
    const arm = bone(torso, [side * 0.74 * b, 1.72, -0.02], [armed ? -0.22 : 0.06, 0, side * 0.3]);
    arm.scale.x = side;
    add(arm, loft([[0.18, 0.12 * b, 0.13 * b], [0, 0.24 * b, 0.25 * b], [-0.4, 0.2 * b, 0.21 * b], [-1.02 * long, 0.14 * b, 0.15 * b]]), under);
    add(arm, plate({ arc: 2, radius: (v) => (0.25 - 0.04 * v) * b, drop: (v) => 0.42 + v * 0.55, tip: 0.12, ridge: 0.04 }), armor, [0, 0, 0], [0, Math.PI / 2, 0]);
    // Épaulière : trois lames superposées, de plus en plus pointues
    const p = look.pauldron;
    for (let i = 0; i < 3; i++) {
      add(arm, plate({
        arc: 1.75 - i * 0.12, tip: 0.18 + i * 0.12 * p, ridge: 0.08 * p, thick: 0.06,
        radius: (v) => (0.12 + (0.36 + i * 0.05) * Math.sin(Math.min(1, v * 1.1) * 1.6)) * b * (0.86 + p * 0.16), drop: (v) => (1 - Math.cos(v * 1.5)) * 0.52 * b,
      }), i === 1 ? plain : armor, [0.03 + i * 0.02, 0.34 * b - i * 0.17, 0], [0, Math.PI / 2, 0], [1, 1, 1]);
    }
    if (look.helm === 'stone') {
      // Golem : blocs de roche empilés sur l'épaule et l'avant-bras
      for (const [x, y, z, size] of [[0.12, 0.42, 0, 0.62], [0.45, 0.12, 0.12, 0.5], [0.42, 0.2, -0.3, 0.46], [0.05, 0.72, -0.12, 0.34], [0.2, -0.55, 0.05, 0.36]] as const)
        add(arm, loft([[-0.8, 0.25, 0.25], [-0.45, 0.85, 0.75], [0.2, 1, 0.9], [0.65, 0.6, 0.65], [0.85, 0.15, 0.15]], { sides: 7, steps: 1, rough: 0.16 }), armor, [x * b, y * b, z * b], [x * 3, y * 5, z * 4], size * b * 0.8);
    }
    const spikes = look.helm === 'stone' ? 0 : Math.round(p * 2.2);
    for (let i = 0; i < spikes; i++) {
      const reach = (0.3 + 0.35 * (i % 2) + 0.16 * p) * b;
      const spread = (i / Math.max(1, spikes - 1) - 0.5) * 1.5;
      add(arm, tapered([[0.16, 0.24 * b, spread * 0.3], [0.3 + reach * 0.35, 0.42 * b + reach * 0.3, spread * 0.55], [0.3 + reach * 0.75, 0.4 * b + reach, spread * 0.75 - 0.1]], 0.15 * b, { flat: 0.4 }), plain);
    }
    const elbow = bone(arm, [0, -1.05 * long, 0], [armed ? -0.75 : -0.42, 0, -0.16]);
    add(elbow, loft([[0.08, 0.14 * b, 0.15 * b], [-0.3, 0.17 * b, 0.18 * b], [-0.95 * long, 0.09 * b, 0.1 * b]]), under);
    add(elbow, plate({ arc: 2.3, radius: (v) => (0.25 - 0.09 * v + 0.03 * Math.sin(v * 6)) * b, drop: (v) => v * 0.86 * long, tip: 0.08, ridge: 0.06 }), armor, [0, 0.02, 0], [0, Math.PI / 2, 0]);
    add(elbow, tapered([[0.1, -0.1, -0.12], [0.24, 0.1, -0.34], [0.26, 0.5, -0.5]], 0.1 * b, { flat: 0.4 }), plain);
    add(elbow, tapered([[0.15 * b, -0.42, 0], [0.34 * b, -0.3, -0.05], [0.46 * b, 0.05, -0.12]], 0.075 * b, { flat: 0.4 }), plain);
    const hand = bone(elbow, [0, -0.98 * long, 0]);
    const claw = look.weapon === 'claws' ? 1.75 : look.weapon === 'fists' ? 1.25 : 0.85;
    add(hand, loft([[0.05, 0.08 * b, 0.1 * b], [-0.12, 0.08 * b, 0.14 * b], [-0.26, 0.05 * b, 0.12 * b]]), plain);
    const curl = armed ? 1 : 0.35;
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.075 * b;
      add(hand, tapered([[0.02, -0.2, z], [0.05, -0.36 * claw, z * 1.15], [-0.05 - 0.12 * curl, -0.5 * claw + 0.12 * curl, z * 1.2], [-0.14 - 0.06 * curl, -0.62 * claw + 0.34 * curl, z * 1.2]], 0.045 * b), plain);
    }
    add(hand, tapered([[0, -0.08, 0.12 * b], [-0.03, -0.22 * claw, 0.24 * b], [-0.14, -0.38 * claw, 0.22 * b]], 0.045 * b), plain);
    if (armed) addWeapon(hand, look, { plain, armor, hot });
    return arm;
  });

  // --- Tête
  const head = bone(torso, [0, 2.42, 0.08]);
  head.scale.setScalar(look.helm === 'skull' || look.helm === 'demon' ? 1.12 : 1);
  addHelm(head, look, { armor, plain, under, glow, hot });
  if (look.plume) {
    // Long panache rouge en arc, comme une queue de cheval
    const red = ink(shared, { base: 0x3a0309, light: 0x7d0d1c, rim: 0xff3047, shine: 0.4 });
    outlines.set(red, 0x2a0208);
    for (let i = 0; i < 22; i++) {
      const s = (i / 21 - 0.5) * 2, lag = (i % 4) * 0.07;
      add(head, tapered([[s * 0.04, 0.5, -0.08], [0.16 + s * 0.1, 1.02 - lag, -0.36], [0.62 + s * 0.13, 1.12 - lag * 1.6, -0.78], [1.08 + s * 0.16, 0.5 - lag, -1.02], [1.24 + s * 0.2, -0.65, -1.05], [1.12 + s * 0.3, -1.9 - lag * 5, -0.9]], 0.075, { sides: 6, steps: 24, sway: 1.1, swell: 0.25 }), red);
    }
  }
  if (look.fire) {
    const fire = flame(shared, look.rim, 1, 3.1 * look.fire, 3.3 * look.fire, 0.75);
    fire.position.set(0, -0.35, -0.2);
    fire.renderOrder = 0;
    head.add(fire);
  }

  // --- Cape, linceul et ailes
  if (look.cape) {
    const length = 3.7 * Math.min(1.25, look.cape);
    const fabric = ink(shared, { base: 0x020106, light: look.light, rim: look.rim, torn: [-length, 1.5], shine: 0, cracks: look.shroud ? 0.55 : 0 });
    add(torso, cloth(0.72 * b * look.cape, length, { arc: 1.1, flare: 0.75, radius: 0.42 * b, sway: 1.7 }), fabric, [0, 1.92, 0.06]);
  }
  if (look.shroud) {
    // Le monarque : de grandes épaules d'ombre en lambeaux
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      pair(torso, () => tapered([[0.5, 1.9 - t * 0.5, -0.35], [1.5 + t * 0.3, 2.35 - t * 0.9, -0.55], [2.2 + (i % 3) * 0.25, 2.55 - t * 2.3, -0.6], [2.5 + (i % 2) * 0.5, 2.1 - t * 3.4, -0.45]], 0.36 - t * 0.12, { flat: 0.3, sway: 1.2, swell: 0.3 }), armor, [0, 0, 0]);
    }
  }
  const wings: THREE.Group[] = [];
  if (look.wings) for (const side of [1, -1]) for (const low of [0, 1]) {
    const wing = bone(torso, [side * 0.2, 1.6 - low * 0.3, -0.45], [0.2, side * 0.5, side * (low ? 0.15 : 0.55)]);
    wing.scale.x = side;
    add(wing, blade([[0, 0], [0.5, 0.35], [1.7, 0.75], [2.5 - low * 0.6, 0.55], [2.2 - low * 0.6, 0.1], [1.2, -0.22], [0.4, -0.18]], 0.01, 0.01), armor);
    wings.push(wing);
  }
  const legs: THREE.Group[] = [];
  if (look.spider) for (const side of [1, -1]) for (let i = 0; i < 4; i++) {
    const leg = bone(torso, [side * 0.25, 1.35 - i * 0.18, -0.4], [0, side * (0.35 - i * 0.28), 0]);
    leg.scale.x = side;
    const lift = 1.75 - i * 0.42;
    add(leg, tapered([[0, 0, 0], [0.6, lift * 0.7, -0.15], [1.35 + i * 0.08, lift, -0.2]], 0.17, { swell: 0.5 }), armor);
    add(leg, tapered([[1.35 + i * 0.08, lift + 0.05, -0.2], [2.05 + i * 0.05, lift - 0.55, 0], [2.35, -1.2 + i * 0.05, 0.25], [2.25, -3.2, 0.4]], 0.14, { steps: 24 }), armor);
    legs.push(leg);
  }
  if (look.crystals) for (let i = 0; i < 9; i++) {
    const x = 0.62 + (i % 3) * 0.2, tall = 0.7 + ((i * 7) % 5) * 0.2;
    pair(torso, () => loft([[0, 0.02, 0.02], [0.2, 0.1, 0.1], [tall, 0.07, 0.07], [tall + 0.3, 0.004, 0.004]], { sides: 5, steps: 1 }), i % 4 === 0 ? hot : plain, [x * b, 1.75 + (i % 2) * 0.12, -0.32 + Math.floor(i / 3) * 0.16], [-0.35 + (i % 3) * 0.12, 0, -0.25 - (i % 3) * 0.32]);
  }

  tendrils(body, wisp, look.tendrils, 1.25 * b, 1.4, 5.2, rank.charCodeAt(0));
  bake(group, shared, outlines);

  const aura = flame(shared, look.rim, 0, 5.8 * look.aura * (0.7 + b * 0.3), 8.6 * look.aura, 0.9);
  aura.position.y = -0.4;
  const mist = flame(shared, look.rim, 0, 7 * b, 3.4, -0.6, 0.85);
  mist.position.y = -0.9;
  mist.renderOrder = 2;
  const embers = createEmbers(boss ? 220 : 140, look.rim, 1.9 * b, 7, false);
  group.add(aura, mist, embers);

  return {
    group, shared, embers,
    animate(time) {
      const breath = Math.sin(time * 1.7);
      shared.uTime.value = time;
      torso.position.y = breath * 0.03;
      torso.rotation.set(0.05 + breath * 0.012, 0.12 + Math.sin(time * 0.6) * 0.05, 0);
      head.rotation.set(0.1 + Math.sin(time * 0.8) * 0.035, -0.1 + Math.sin(time * 0.5) * 0.1, 0);
      arms.forEach((arm, i) => (arm.rotation.z = (i ? -1 : 1) * (0.3 + breath * 0.025)));
      wings.forEach((wing, i) => (wing.rotation.y = (i < 2 ? 1 : -1) * (0.5 + Math.sin(time * (i % 2 ? 2.4 : 2)) * 0.14)));
      legs.forEach((leg, i) => (leg.rotation.x = Math.sin(time * 1.8 + i * 1.3) * 0.06));
      embers.material.uniforms['uTime'].value = time;
      embers.material.uniforms['uBurst'].value = shared.uDissolve.value;
    },
  };
}

type Mats = Record<'armor' | 'plain' | 'hot', THREE.Material>;

function addWeapon(hand: THREE.Object3D, look: Look, { plain, armor, hot }: Mats): void {
  const spear = look.weapon === 'spear', great = look.weapon === 'greatsword' ? 1.28 : 1;
  const grip = bone(hand, [-0.08, -0.3, 0], [spear ? 0.95 : 1.95, 0, spear ? 0 : 0.12]);
  if (spear) {
    add(grip, loft([[-2.6, 0.035, 0.035], [2.4, 0.035, 0.035]], { sides: 8, steps: 2 }), plain);
    add(grip, blade([[0, 0], [0.16, 0.22], [0.07, 0.34], [0.12, 0.62], [0, 1.25], [-0.12, 0.62], [-0.07, 0.34], [-0.16, 0.22]], 0.02), armor, [0, 2.35, 0], [0, Math.PI / 2, 0]);
    add(grip, blade([[0, 0.1], [0.025, 0.4], [0, 1.05], [-0.025, 0.4]], 0.075, 0), hot, [0, 2.35, 0], [0, Math.PI / 2, 0]);
    return;
  }
  add(grip, loft([[-0.4, 0.05, 0.05], [0.3, 0.045, 0.045]], { sides: 8, steps: 2 }), plain);
  add(grip, blade([[0, 0.12], [0.3, 0.2], [0.52, 0.42], [0.34, 0.05], [0, -0.06], [-0.34, 0.05], [-0.52, 0.42], [-0.3, 0.2]], 0.07), plain, [0, 0.3, 0], [0, Math.PI / 2, 0], great);
  add(grip, blade([[-0.11, 0], [0.11, 0], [0.085, 0.4], [0.12, 0.75], [0.1, 2.4], [0, 3], [-0.1, 2.4], [-0.12, 0.75], [-0.085, 0.4]], 0.02, 0.025), armor, [0, 0.36, 0], [0, Math.PI / 2, 0], great);
  add(grip, blade([[-0.018, 0.1], [0.018, 0.1], [0, 2.6]], 0.085, 0), hot, [0, 0.38, 0], [0, Math.PI / 2, 0], great);
}

function addHelm(head: THREE.Object3D, look: Look, { armor, plain, under, glow, hot }: Mats & Record<'under' | 'glow', THREE.Material>): void {
  /** Yeux effilés, légèrement remontés vers les tempes. */
  const eyes = (x: number, y: number, z: number, size: number, tilt = 0.35, turn = 0.35) =>
    pair(head, () => blade([[-0.09, -0.012], [0.02, 0.034], [0.13, 0.05], [0.05, -0.016]], 0.02, 0), glow, [x, y, z], [0, turn, tilt], [size, size, 1]);
  const skull = (wide = 1, deep = 1) => add(head, loft([[-0.36, 0.1, 0.12, 0.06], [-0.2, 0.2 * wide, 0.24 * deep, 0.02], [0.05, 0.25 * wide, 0.3 * deep], [0.28, 0.22 * wide, 0.27 * deep, -0.02], [0.42, 0.1, 0.13, -0.05], [0.46, 0.01, 0.01, -0.05]]), under);
  /** Cornes en lyre du monarque et des démons. */
  const horns = (size: number, thick: number, out = 1) =>
    pair(head, () => tapered([[0.16, 0.26, 0], [0.42 * out, 0.42, -0.06], [0.56 * out * size, 0.42 + 0.42 * size, 0.02], [0.36 * out * size, 0.46 + 0.82 * size, 0.12], [0.44 * out * size, 0.5 + 1.08 * size, 0.1]], thick, { steps: 26, sides: 10 }), plain, [0, 0, 0]);

  switch (look.helm) {
    case 'soldier':
      skull();
      add(head, plate({ arc: 2.4, radius: (v) => 0.02 + 0.33 * Math.sin(Math.min(1, v * 1.25) * 1.57), drop: (v) => -0.52 + v * 0.48, ridge: 0.04 }), armor);
      pair(head, () => plate({ arc: 0.75, radius: (v) => 0.33 - 0.1 * v, drop: (v) => v * 0.42, width: (v) => 1 - v * 0.5, tip: 0.08 }), plain, [0, 0.02, 0], [0, 0.85, 0]);
      add(head, blade([[-0.03, 0.3], [0.03, 0.3], [0.045, 0], [0, -0.24], [-0.045, 0]], 0.03), plain, [0, 0, 0.34]);
      eyes(0.13, -0.04, 0.3, 1.3);
      pair(head, () => tapered([[0.24, 0.2, -0.05], [0.4, 0.4, -0.15], [0.42, 0.75, -0.3]], 0.07, { flat: 0.4 }), plain, [0, 0, 0]);
      break;
    case 'knight':
      skull();
      add(head, plate({ arc: 2.5, radius: (v) => 0.02 + 0.34 * Math.sin(Math.min(1, v * 1.2) * 1.57), drop: (v) => -0.54 + v * 0.42, ridge: 0.07, tip: 0.05 }), armor);
      // Mentonnière en bec, séparée de la visière par la fente des yeux
      pair(head, () => plate({ arc: 0.62, radius: (v) => 0.34 - 0.13 * v, drop: (v) => v * 0.42, width: (v) => 1 - v * 0.3, tip: 0.05, ridge: 0.05 }), armor, [0, -0.13, 0.02], [0.05, 0.56, 0]);
      add(head, tapered([[0, -0.1, 0.35], [0, -0.28, 0.42], [0, -0.54, 0.29]], 0.075, { flat: 0.6 }), plain);
      eyes(0.14, -0.045, 0.32, 1.5, 0.28);
      // Ailerons rabattus vers l'arrière et crête
      for (const [y, long] of [[0.16, 1], [0.02, 0.75], [0.3, 0.7]] as const)
        pair(head, () => tapered([[0.26, y, 0.02], [0.42, y + 0.2, -0.2], [0.46, y + 0.62 * long, -0.55 * long]], 0.1, { flat: 0.3 }), plain, [0, 0, 0]);
      add(head, tapered([[0, 0.4, 0.22], [0, 0.72, 0.05], [0, 0.95, -0.35]], 0.09, { flat: 0.5 }), plain);
      break;
    case 'insect':
      // Tête de fourmi : crête fuyante, mandibules, longues antennes
      add(head, loft([[-0.42, 0.05, 0.07, 0.24], [-0.22, 0.2, 0.2, 0.14], [0.05, 0.31, 0.3, 0.02], [0.3, 0.3, 0.36, -0.14], [0.55, 0.18, 0.28, -0.36], [0.78, 0.02, 0.03, -0.6]], { keel: 0.25 }), armor);
      eyes(0.15, 0.02, 0.29, 1.75, 0.75, 0.5);
      pair(head, () => tapered([[0.13, -0.24, 0.22], [0.25, -0.44, 0.36], [0.17, -0.66, 0.46], [0.03, -0.72, 0.44]], 0.075, { flat: 0.6 }), plain, [0, 0, 0]);
      pair(head, () => tapered([[0.06, -0.32, 0.3], [0.09, -0.5, 0.36], [0.02, -0.58, 0.37]], 0.04), plain, [0, 0, 0]);
      pair(head, () => tapered([[0.12, 0.42, 0], [0.26, 1.05, 0.12], [0.42, 1.75, 0], [0.74, 2.3, -0.4]], 0.045, { steps: 26, sway: 0.6 }), plain, [0, 0, 0]);
      pair(head, () => tapered([[0.24, 0.3, -0.1], [0.5, 0.52, -0.3], [0.62, 0.95, -0.62]], 0.12, { flat: 0.4 }), armor, [0, 0, 0]);
      break;
    case 'demon':
      skull(1.05, 1.05);
      add(head, plate({ arc: 2.4, radius: (v) => 0.03 + 0.36 * Math.sin(Math.min(1, v * 1.2) * 1.57), drop: (v) => -0.56 + v * 0.46, ridge: 0.07, tip: 0.06 }), armor);
      pair(head, () => plate({ arc: 0.6, radius: (v) => 0.36 - 0.1 * v, drop: (v) => v * 0.5, tip: 0.18, ridge: 0.05 }), armor, [0, -0.14, 0], [0, 0.6, 0]);
      for (const x of [0.05, 0.13]) pair(head, () => tapered([[x, -0.3, 0.37], [x, -0.42, 0.39], [x * 0.9, -0.52, 0.35]], 0.022), glow, [0, 0, 0]);
      eyes(0.15, -0.04, 0.36, 1.75, 0.45);
      horns(1.5, 0.15, 1.15);
      pair(head, () => tapered([[0.3, 0.05, -0.05], [0.62, 0.02, -0.05], [0.85, 0.3, 0.1]], 0.09), plain, [0, 0, 0]);
      break;
    case 'skull':
      // Crâne de bouc : museau long, orbites creuses, épine centrale
      add(head, loft([[-0.74, 0.03, 0.04, 0.34], [-0.58, 0.09, 0.09, 0.3], [-0.3, 0.13, 0.15, 0.24], [-0.08, 0.23, 0.2, 0.12], [0.12, 0.29, 0.28, 0.02], [0.34, 0.22, 0.26, -0.03], [0.46, 0.02, 0.03, -0.06]], { keel: 0.35 }), ink(sharedOf(armor), { base: 0x0d0a14, light: 0x55496b, rim: look.rim, cracks: 0.35 }));
      eyes(0.15, 0.02, 0.31, 1.7, 0.42, 0.55);
      pair(head, () => tapered([[0.14, 0.12, 0.34], [0.26, 0.2, 0.26], [0.42, 0.3, 0.05]], 0.07, { flat: 0.6 }), plain, [0, 0, 0]);
      pair(head, () => tapered([[0.2, -0.14, 0.16], [0.3, -0.36, 0.14], [0.24, -0.66, 0.16]], 0.08, { flat: 0.4 }), plain, [0, 0, 0]);
      horns(1.35, 0.15);
      add(head, tapered([[0, 0.3, 0.16], [0, 0.9, 0.06], [0, 1.75, 0]], 0.06), plain);
      pair(head, () => tapered([[0.08, 0.32, 0.14], [0.13, 0.58, 0.08], [0.12, 0.86, 0.04]], 0.05), plain, [0, 0, 0]);
      break;
    case 'stone':
      add(head, loft([[-0.32, 0.24, 0.22, 0.08], [-0.1, 0.32, 0.32, 0.06], [0.16, 0.34, 0.34], [0.36, 0.22, 0.24, -0.04], [0.42, 0.04, 0.04]], { sides: 11, steps: 2, rough: 0.12 }), armor);
      add(head, plate({ arc: 1, radius: () => 0.38, drop: (v) => v * 0.16, tip: 0.05, ridge: 0.06 }), plain, [0, 0.17, 0.03], [0.2, 0, 0]);
      eyes(0.14, 0.0, 0.38, 1.25, 0.15, 0.3);
      break;
    case 'frost':
      skull(0.95);
      add(head, plate({ arc: 2.3, radius: (v) => 0.02 + 0.32 * Math.sin(Math.min(1, v * 1.2) * 1.57), drop: (v) => -0.52 + v * 0.44, ridge: 0.05, tip: 0.05 }), armor);
      pair(head, () => plate({ arc: 0.6, radius: (v) => 0.32 - 0.12 * v, drop: (v) => v * 0.42, tip: 0.04 }), plain, [0, -0.1, 0.02], [0, 0.6, 0]);
      eyes(0.13, -0.045, 0.31, 1.45);
      for (let i = -3; i <= 3; i++) add(head, loft([[0, 0.03, 0.03], [0.12, 0.055, 0.045], [0.75 - Math.abs(i) * 0.13, 0.004, 0.004]], { sides: 5, steps: 1 }), i % 2 ? plain : hot, [i * 0.085, 0.36 - Math.abs(i) * 0.035, 0.08], [-0.12, 0, -i * 0.17]);
      pair(head, () => tapered([[0.25, 0.02, 0], [0.55, 0.16, -0.12], [0.95, 0.42, -0.3]], 0.08, { flat: 0.35 }), plain, [0, 0, 0]);
      break;
    case 'spider':
      add(head, loft([[-0.4, 0.05, 0.06, 0.14], [-0.2, 0.19, 0.21, 0.08], [0.06, 0.26, 0.28, 0.02], [0.32, 0.24, 0.3, -0.08], [0.6, 0.12, 0.18, -0.25], [0.8, 0.01, 0.01, -0.4]], { keel: 0.12 }), armor);
      eyes(0.12, -0.03, 0.29, 1.3, 0.5);
      for (const [x, y, s] of [[0.07, 0.12, 0.6], [0.17, 0.13, 0.7], [0.12, 0.23, 0.45]] as const) eyes(x, y, 0.29 - y * 0.12, s, 0.7);
      pair(head, () => tapered([[0.08, -0.28, 0.22], [0.15, -0.46, 0.32], [0.06, -0.66, 0.3]], 0.06), plain, [0, 0, 0]);
      for (const i of [0, 1, 2]) pair(head, () => tapered([[0.15, 0.4 - i * 0.12, -0.12], [0.42 + i * 0.12, 0.85 - i * 0.2, -0.3], [0.5 + i * 0.25, 1.4 - i * 0.4, -0.2]], 0.07, { flat: 0.5 }), plain, [0, 0, 0]);
      break;
  }
}

/** Récupère les uniformes communs d'une matière déjà créée. */
const sharedOf = (material: THREE.Material): Shared => {
  const { uTime, uFlash, uDissolve } = (material as THREE.ShaderMaterial).uniforms;
  return { uTime, uFlash, uDissolve };
};
