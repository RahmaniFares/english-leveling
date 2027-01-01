import * as THREE from 'three';

export type Vec = [number, number, number];

function build(positions: number[], bend: number[], index: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('bend', new THREE.Float32BufferAttribute(bend, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Section d'un volume : hauteur, demi-largeur, demi-profondeur, décalage en profondeur et en largeur. */
export type Ring = [y: number, rx: number, rz: number, z?: number, x?: number];

/** Volume organique tendu entre des sections elliptiques. `keel` pince l'avant en arête, comme une armure. */
export function loft(rings: Ring[], { keel = 0, sides = 24, steps = 5, rough = 0 } = {}): THREE.BufferGeometry {
  const positions: number[] = [], bend: number[] = [], index: number[] = [];
  const last = rings.length - 1;
  const rows = last * steps;
  for (let j = 0; j <= rows; j++) {
    const at = Math.min(last - 1, Math.floor(j / steps));
    const t = j / steps - at;
    const value = (k: number) => {
      const r = (i: number) => rings[Math.max(0, Math.min(last, i))][k] ?? 0;
      return spline(r(at - 1), r(at), r(at + 1), r(at + 2), t);
    };
    const [y, rx, rz, cz, cx] = [value(0), Math.max(0.002, value(1)), Math.max(0.002, value(2)), value(3), value(4)];
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      const front = Math.max(0, Math.cos(angle));
      const lump = rough ? 1 + rough * (Math.sin(i * 2.7 + y * 9) * 0.5 + Math.sin(i * 1.3 - y * 15) * 0.5) : 1;
      positions.push(cx + Math.sin(angle) * rx * lump, y, cz + Math.cos(angle) * rz * lump * (1 + keel * Math.pow(front, 8)));
      bend.push(0);
      if (j < rows) {
        const a = j * sides + i, b = j * sides + ((i + 1) % sides);
        index.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
  }
  for (const row of [0, rows]) {
    const center = positions.length / 3;
    const start = row * sides;
    let [x, y, z] = [0, 0, 0];
    for (let i = 0; i < sides; i++) { x += positions[(start + i) * 3]; y += positions[(start + i) * 3 + 1]; z += positions[(start + i) * 3 + 2]; }
    positions.push(x / sides, y / sides, z / sides);
    bend.push(0);
    for (let i = 0; i < sides; i++) {
      const a = start + i, b = start + ((i + 1) % sides);
      if (row === 0) index.push(center, a, b); else index.push(center, b, a);
    }
  }
  const geometry = build(positions, bend, index);
  // Les anneaux peuvent être donnés de bas en haut : on garde toujours l'extérieur vers l'extérieur.
  if (rings[last][0] > rings[0][0]) flip(geometry);
  return geometry;
}

export function flip(geometry: THREE.BufferGeometry): void {
  const index = geometry.index!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 2));
    index.setX(i + 2, a);
  }
  geometry.computeVertexNormals();
}

export interface PlateShape {
  /** Demi-angle couvert autour de l'axe vertical. */
  arc: number;
  /** Rayon et descente le long de la plaque, de 0 (haut) à 1 (bas). */
  radius: (v: number) => number;
  drop: (v: number) => number;
  width?: (v: number) => number;
  /** Longueur de la pointe centrale, arête centrale, dentelure du bord. */
  tip?: number; ridge?: number; jag?: number; thick?: number;
}

/** Plaque d'armure bombée, à bord pointu, avec une vraie épaisseur. */
export function plate({ arc, radius, drop, width = () => 1, tip = 0, ridge = 0, jag = 0, thick = 0.045 }: PlateShape): THREE.BufferGeometry {
  const nu = 18, nv = 9, row = nu + 1, side = row * (nv + 1);
  const positions: number[] = [], bend: number[] = [], index: number[] = [];
  for (const inner of [0, 1]) {
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const v = j / nv, u = (i / nu) * 2 - 1, middle = 1 - Math.abs(u);
      const angle = u * arc * width(v);
      const taper = 1 - Math.pow(Math.max(v, Math.abs(u)), 6) * 0.8;
      const r = radius(v) + ridge * middle * middle - inner * thick * taper;
      const teeth = jag * Math.abs((((u + 1) * 3.5) % 1) - 0.5) * 2 * Math.pow(v, 4);
      positions.push(Math.sin(angle) * r, -drop(v) - (tip * middle + teeth) * v * v, Math.cos(angle) * r);
      bend.push(0);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = inner * side + j * row + i, b = a + 1, c = a + row, d = c + 1;
      if (inner) index.push(a, b, c, b, d, c); else index.push(a, c, b, b, c, d);
    }
  }
  const edge = (a: number, b: number) => index.push(a, b, a + side, b, b + side, a + side);
  for (let i = 0; i < nu; i++) { edge(i, i + 1); edge(nv * row + i + 1, nv * row + i); }
  for (let j = 0; j < nv; j++) { edge((j + 1) * row, j * row); edge(j * row + nu, (j + 1) * row + nu); }
  return build(positions, bend, index);
}

/** Tube effilé : cornes, griffes, mèches, filaments. `sway` : la pointe ondule avec le temps. */
export function tapered(points: Vec[], radius: number, { sides = 8, steps = 18, sway = 0, flat = 1, swell = 0 } = {}): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(steps);
  const positions: number[] = [], bend: number[] = [], index: number[] = [];
  const at = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, at);
    const r = radius * Math.max(0.01, Math.pow(1 - t, 0.75) + swell * Math.sin(t * Math.PI));
    for (let j = 0; j < sides; j++) {
      const angle = (j / sides) * Math.PI * 2;
      const n = Math.cos(angle) * r, b = Math.sin(angle) * r * flat;
      const N = frames.normals[i], B = frames.binormals[i];
      positions.push(at.x + N.x * n + B.x * b, at.y + N.y * n + B.y * b, at.z + N.z * n + B.z * b);
      bend.push(sway * t * t);
      if (i < steps) {
        const a = i * sides + j, c = i * sides + ((j + 1) % sides);
        index.push(a, c, a + sides, c, c + sides, a + sides);
      }
    }
  }
  return build(positions, bend, index);
}

/** Forme plate extrudée et biseautée (lames, ailes, yeux). */
export function blade(outline: [number, number][], depth: number, bevel = 0.02): THREE.BufferGeometry {
  const extruded = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))),
    { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
  extruded.translate(0, 0, -depth / 2);
  const position = extruded.attributes['position'];
  return build(Array.from(position.array), new Array(position.count).fill(0), Array.from({ length: position.count }, (_, i) => i));
}

/** Tissu suspendu, bords déchirés gérés par le shader ; il ondule de plus en plus vers le bas. */
export function cloth(width: number, length: number, { arc = 0.5, flare = 0.6, radius = 1, sway = 1 } = {}): THREE.BufferGeometry {
  const nu = 28, nv = 22;
  const positions: number[] = [], bend: number[] = [], index: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, u = (i / nu) * 2 - 1;
    const angle = u * arc;
    const spread = 1 + flare * v;
    const fold = Math.sin(u * 13) * 0.07 * v + Math.sin(u * 7 + 1) * 0.06 * v;
    positions.push((Math.sin(angle) / Math.sin(arc)) * width * spread, -v * length, -(Math.cos(angle) * radius + fold + v * v * 0.4));
    bend.push(v * v * sway);
    if (i < nu && j < nv) {
      const a = j * (nu + 1) + i;
      index.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
    }
  }
  return build(positions, bend, index);
}
