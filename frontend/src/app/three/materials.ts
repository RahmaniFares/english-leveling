import * as THREE from 'three';

export const NOISE = `
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 hash3(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.1 + 3.7; a *= 0.5; } return v; }`;

const SWAY = `
  attribute float bend; uniform float uTime;
  vec3 swayed(vec3 p) {
    p.x += (sin(uTime * 1.5 + p.y * 1.7 + p.z) + 0.5 * sin(uTime * 2.7 + p.y * 3.1)) * bend * 0.16;
    p.z += cos(uTime * 1.2 + p.y * 1.3 + p.x) * bend * 0.18;
    return p;
  }`;

/** Horloge, dégâts et désintégration : communs à toutes les matières d'un personnage. */
export interface Shared {
  uTime: { value: number };
  uFlash: { value: number };
  uDissolve: { value: number };
}

export interface InkOptions {
  base: number;
  light: number;
  rim: number;
  /** Densité des fissures d'énergie (0 : aucune). */
  cracks?: number;
  /** Bord inférieur déchiré (tissus) : hauteur locale du bas, longueur de la déchirure. */
  torn?: [number, number];
  shine?: number;
}

/** Matière « encre » : noir presque pur, ombrage en aplats façon manhwa, liseré violet et fissures lumineuses. */
export function ink(shared: Shared, { base, light, rim, cracks = 0, torn = [-1e4, 1], shine = 1 }: InkOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...shared,
      uBase: { value: new THREE.Color(base) }, uLight: { value: new THREE.Color(light) }, uRim: { value: new THREE.Color(rim) },
      uCracks: { value: cracks }, uTorn: { value: new THREE.Vector2(...torn) }, uShine: { value: shine },
    },
    vertexShader: `${SWAY}
      varying vec3 vNormal2, vView, vLocal;
      void main() {
        vLocal = position;
        vNormal2 = normalize(normalMatrix * normal);
        vec4 view = modelViewMatrix * vec4(swayed(position), 1.0);
        vView = -view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `${NOISE}
      uniform vec3 uBase, uLight, uRim; uniform float uTime, uFlash, uDissolve, uCracks, uShine; uniform vec2 uTorn;
      varying vec3 vNormal2, vView, vLocal;
      void main() {
        float shred = noise(vec3(vLocal.x * 6.0, vLocal.y * 1.1, 2.0)) * 0.7 + noise(vec3(vLocal.x * 17.0, vLocal.y * 2.0, 5.0)) * 0.3;
        float hem = (vLocal.y - uTorn.x) / uTorn.y - shred;
        if (hem < 0.0) discard;
        float burn = fbm(vLocal * 5.0) * 1.25 - uDissolve * 1.3;
        if (uDissolve > 0.001 && burn < 0.0) discard;

        vec3 N = normalize(vNormal2) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 V = normalize(vView);
        float facing = clamp(dot(N, V), 0.0, 1.0);
        float key = dot(N, normalize(vec3(0.45, 0.8, 0.55)));
        // Deux aplats nets, comme un encrage.
        vec3 color = uBase + uLight * (0.45 * smoothstep(-0.05, 0.02, key) + 0.55 * smoothstep(0.5, 0.56, key));
        float gloss = smoothstep(0.955, 0.975, dot(N, normalize(normalize(vec3(0.45, 0.8, 0.55)) + V)));
        color += uLight * gloss * 1.6 * uShine;
        // Lumière rasante venant de derrière, à gauche et à droite.
        float side = max(smoothstep(0.1, 0.75, dot(N, vec3(-0.86, 0.35, -0.2))), smoothstep(0.1, 0.75, dot(N, vec3(0.86, 0.35, -0.2))));
        color += uRim * smoothstep(0.52, 0.7, 1.0 - facing) * (0.12 + 1.15 * side);
        if (uCracks > 0.0) {
          vec3 p = vLocal * vec3(2.3, 1.7, 2.3) + 11.0;
          vec3 warp = vec3(noise(p * 1.7), noise(p * 1.7 + 9.0), noise(p * 1.7 + 17.0)) - 0.5;
          vec3 q = p + warp * 0.9, cell = floor(q), f = fract(q);
          float first = 9.0, second = 9.0;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
            vec3 g = vec3(float(x), float(y), float(z));
            vec3 d = g + hash3(cell + g) - f; float l = dot(d, d);
            if (l < first) { second = first; first = l; } else if (l < second) second = l;
          }
          float gap = sqrt(second) - sqrt(first);
          float zone = smoothstep(0.7 - uCracks * 0.16, 0.82 - uCracks * 0.16, noise(p * 0.75 + 4.0));
          float pulse = 0.75 + 0.35 * sin(uTime * 2.3 + vLocal.y * 3.0);
          color += (uRim * 1.7 + 0.16) * smoothstep(0.04, 0.012, gap) * zone * pulse;
          color += uRim * smoothstep(0.2, 0.0, gap) * zone * 0.22 * pulse;
        }
        color += uRim * smoothstep(0.12, 0.0, hem) * step(-1e3, uTorn.x) * 0.9;
        if (uDissolve > 0.001) color += (uRim * 2.0 + 0.6) * smoothstep(0.14, 0.0, burn);
        gl_FragColor = vec4(color + (uRim + 0.35) * uFlash, 1.0);
      }`,
  });
}

/** Coque extérieure retournée : trace le contour lumineux autour de chaque pièce. */
export function outline(shared: Shared, color: number, width = 0.014): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uWidth: { value: width } },
    vertexShader: `${SWAY} uniform float uWidth; varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(swayed(position) + normalize(normal) * uWidth, 1.0);
      }`,
    fragmentShader: `${NOISE} uniform vec3 uColor; uniform float uDissolve, uFlash; varying vec3 vLocal;
      void main() {
        if (uDissolve > 0.001 && fbm(vLocal * 5.0) * 1.25 < uDissolve * 1.3) discard;
        gl_FragColor = vec4(uColor * (1.0 + uFlash), 1.0);
      }`,
  });
}

/** Lumière pure (yeux, noyau) : assez intense pour déclencher le halo. */
export function light(shared: Shared, color: number, power = 1.8): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...shared, uColor: { value: new THREE.Color(color).multiplyScalar(power) } },
    vertexShader: `${SWAY} void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(swayed(position), 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uDissolve; void main() { if (uDissolve > 0.75) discard; gl_FragColor = vec4(uColor, 1.0); }`,
  });
}

/**
 * Flamme d'ombre dessinée sur un panneau toujours face caméra.
 * `hot` = 0 : fumée noire à bord violet derrière le corps ; 1 : brasier blanc-violet.
 * `pale` : blancheur du cœur du brasier (0 : couleur pure).
 */
export function flame(shared: Shared, color: number, hot: number, width: number, height: number, back: number, mist = 0, pale = 1): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uHot: { value: hot }, uMist: { value: mist }, uPale: { value: pale }, uSize: { value: new THREE.Vector2(width, height) }, uBack: { value: back } },
    vertexShader: `uniform vec2 uSize; uniform float uBack; varying vec2 vUv;
      void main() {
        vUv = vec2(uv.x * 2.0 - 1.0, uv.y);
        vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        center.xy += vec2(vUv.x * uSize.x * 0.5, uv.y * uSize.y); center.z -= uBack;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `${NOISE} uniform vec3 uColor; uniform float uTime, uHot, uMist, uPale, uDissolve; uniform vec2 uSize; varying vec2 vUv;
      void main() {
        vec2 p = vec2(vUv.x * uSize.x, vUv.y * uSize.y) * mix(0.75, 1.15, uHot);
        float t = uTime * mix(0.9, 1.5, uHot);
        float bendX = (noise(vec3(p.x * 0.8, p.y * 1.1 - t, 3.0)) - 0.5) * 1.3;
        float n = fbm(vec3(p.x * 1.5 + bendX, p.y * 0.85 - t * 1.2, t * 0.25));
        float licks = noise(vec3(p.x * 4.0 + bendX * 2.0, p.y * 1.5 - t * 2.0, 8.0));
        float body = 1.0 - abs(vUv.x) / mix(0.95, 0.35, pow(vUv.y, 1.4));
        float d = body * mix(0.85, 1.25, uHot) + (n - 0.5) * mix(1.7, 1.35, uHot) + (licks - 0.5) * 0.5 - vUv.y * mix(0.5, 0.6, uHot);
        d *= smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.8, abs(vUv.x)) * smoothstep(1.0, 0.82, vUv.y);
        if (uMist > 0.0) {
          float fog = fbm(vec3(p.x * 0.7 + uTime * 0.12, p.y * 1.1 - uTime * 0.15, uTime * 0.1));
          float veil = smoothstep(1.0, 0.2, abs(vUv.x)) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
          gl_FragColor = vec4(mix(uColor * 0.12, uColor * 0.5, fog), veil * smoothstep(0.2, 0.75, fog) * uMist * (1.0 - uDissolve));
          return;
        }
        float mask = smoothstep(0.13, 0.17, d);
        float rim = mask * (1.0 - smoothstep(0.17, 0.27, d));
        vec3 dark = vec3(0.008, 0.002, 0.022) + uColor * rim * 0.95 + uColor * 0.05;
        // Brasier en aplats : violet sombre, violet, lilas, cœur pâle par langues.
        float h = d + (licks - 0.5) * 0.35;
        vec3 fire = mix(uColor * 0.3, uColor * 0.8, smoothstep(0.24, 0.27, h));
        fire = mix(fire, mix(uColor, vec3(1.0, 0.75, 1.0), 0.32 * uPale), smoothstep(0.48, 0.52, h));
        fire = mix(fire, mix(uColor, vec3(1.0, 0.85, 1.0), 0.68 * uPale), smoothstep(0.76, 0.8, h));
        fire = mix(fire, vec3(1.0, 0.92, 1.0), smoothstep(1.05, 1.1, h) * uPale);
        gl_FragColor = vec4(mix(dark, fire, uHot), mask * mix(0.8, 0.95, uHot) * (1.0 - uDissolve));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/** Braises additives qui montent autour d'un personnage, ou tournoient vers un portail. */
export function createEmbers(count: number, color: number, spread: number, height: number, swirl: boolean): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const seeds = new Float32Array(count * 3).map(() => Math.random());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uSize: { value: 1 }, uBurst: { value: 0 } },
    vertexShader: `
      uniform float uTime, uSize, uBurst; varying float vAlpha;
      void main() {
        float life = fract(position.y + uTime * (0.1 + 0.2 * position.z));
        float angle = position.x * 6.283 + uTime * 0.5;
        ${swirl
          ? `float r = ${spread.toFixed(2)} * (1.15 - life); vec3 p = vec3(cos(angle + life * 5.0) * r, sin(angle + life * 5.0) * r, (1.0 - life) * 1.6 * position.z);`
          : `float r = ${spread.toFixed(2)} * (0.35 + 0.65 * position.z) * (1.0 - life * 0.45 + uBurst * 1.5); vec3 p = vec3(cos(angle) * r, life * ${height.toFixed(2)}, sin(angle) * r);`}
        vAlpha = sin(life * 3.1416);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (0.35 + position.x) * (1.0 + uBurst) / -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vAlpha;
      void main() {
        vec2 c = abs(gl_PointCoord - 0.5);
        float shape = smoothstep(0.5, 0.0, c.x * 1.6 + c.y);
        gl_FragColor = vec4(uColor * 1.6, shape * shape * vAlpha * 0.8);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}
