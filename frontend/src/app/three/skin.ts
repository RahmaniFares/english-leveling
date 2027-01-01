import * as THREE from 'three';
import { NOISE, Shared } from './materials';

export interface SkinColors {
  /** Teinte de l'armure. */
  base: number;
  /** Énergie qui coule dans les fentes, et son intensité. */
  glow: number;
  power: number;
  rim: number;
  plume: number;
}

/**
 * - `igris` : le bleu de la texture devient l'énergie, le rouge devient le panache ;
 * - `bellion` : les zones claires deviennent l'énergie ;
 * - `natural` : couleurs d'origine ; `light` : lumière pure (yeux).
 */
export type SkinMode = 'igris' | 'bellion' | 'natural' | 'light';
const MODES: Record<SkinMode, number> = { igris: 0, bellion: 1, natural: 2, light: 3 };

const VERTEX = `
  #include <common>
  #include <skinning_pars_vertex>
  uniform float uTime, uWidth; uniform int uMode;
  varying vec2 vUv; varying vec3 vN, vView, vLocal;
  void main() {
    vUv = uv; vLocal = position;
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vN = normalize(normalMatrix * objectNormal);
    vec4 view = modelViewMatrix * vec4(transformed, 1.0);
    if (uMode == 1) {
      // Bellion n'a pas de squelette : sa respiration est une légère déformation.
      vec4 root = viewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float h = clamp((view.y - root.y) / 6.5, 0.0, 1.0);
      view.x += sin(uTime * 0.8) * h * h * 0.09;
      view.y += sin(uTime * 1.6) * smoothstep(0.35, 0.8, h) * 0.045;
      view.xyz += vN * sin(uTime * 1.6) * smoothstep(0.4, 0.7, h) * 0.012;
    }
    view.xyz += vN * uWidth;
    vView = view.xyz;
    gl_Position = projectionMatrix * view;
  }`;

interface SkinOptions { map: THREE.Texture; normalMap?: THREE.Texture | null; colors?: Partial<SkinColors> }

/** Matière des modèles importés : ombrage en aplats, recoloration, liseré lumineux, dégâts et désintégration. */
export function skin(shared: Shared, mode: SkinMode, { map, normalMap, colors = {} }: SkinOptions): THREE.ShaderMaterial {
  const { base = 0x4a3a78, glow = 0x9a4dff, power = 1, rim = 0x8a45ff, plume = 0xff1f3d } = colors;
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: normalMap ? { USE_BUMPS: 1 } : {},
    uniforms: {
      ...shared, uMode: { value: MODES[mode] }, uWidth: { value: 0 }, uMap: { value: map }, uNormal: { value: normalMap ?? null },
      uBase: { value: new THREE.Color(base) }, uGlow: { value: new THREE.Color(glow) },
      uRim: { value: new THREE.Color(rim) }, uPlume: { value: new THREE.Color(plume) },
      uPower: { value: power },
    },
    vertexShader: VERTEX,
    fragmentShader: `${NOISE}
      uniform sampler2D uMap, uNormal; uniform vec3 uBase, uGlow, uRim, uPlume; uniform float uPower, uTime, uFlash, uDissolve; uniform int uMode;
      varying vec2 vUv; varying vec3 vN, vView, vLocal;
      vec3 bumped(vec3 n) {
        #ifdef USE_BUMPS
          vec3 q0 = dFdx(vView), q1 = dFdy(vView); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
          vec3 a = cross(q1, n), b = cross(n, q0);
          vec3 t = a * s0.x + b * s1.x, u = a * s0.y + b * s1.y;
          float d = max(dot(t, t), dot(u, u));
          if (d <= 0.0) return n;
          vec3 m = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
          m.z = sqrt(max(0.05, 1.0 - dot(m.xy, m.xy)));
          return normalize(mat3(t * inversesqrt(d), u * inversesqrt(d), n) * vec3(m.x, -m.y, m.z));
        #else
          return n;
        #endif
      }
      void main() {
        float burn = 1.0;
        if (uDissolve > 0.001) {
          burn = fbm(vView * 1.7) * 1.25 - uDissolve * 1.3;
          if (burn < 0.0) discard;
        }
        vec3 tex = texture2D(uMap, vUv).rgb;
        if (uMode == 3) { gl_FragColor = vec4(uGlow * uPower, 1.0); return; }
        vec3 n = bumped(normalize(gl_FrontFacing ? vN : -vN));
        vec3 eye = normalize(-vView);
        float key = dot(n, normalize(vec3(0.45, 0.75, 0.55)));
        // Deux aplats adoucis : ombre et lumière, comme dans l'animé.
        float lit = mix(0.42, 1.0, smoothstep(-0.05, 0.22, key)) + 0.25 * smoothstep(0.62, 0.7, key);
        float edge = 1.0 - max(0.0, dot(n, eye));
        float spec = smoothstep(0.55, 0.75, pow(max(0.0, dot(n, normalize(eye + vec3(0.45, 0.75, 0.55)))), 28.0));
        float pulse = 0.88 + 0.12 * sin(uTime * 2.2 + vLocal.y * 3.0);
        vec3 shown = sqrt(tex); // valeurs perçues, pour reconnaître les zones de la texture
        float lum = dot(shown, vec3(0.3, 0.55, 0.15));
        vec3 color;
        if (uMode == 0) {
          float blue = clamp((max(shown.b, shown.g) - shown.r - 0.07) * 4.2, 0.0, 1.0);
          float red = clamp((shown.r - max(shown.g, shown.b) - 0.12) * 4.0, 0.0, 1.0);
          vec3 metal = (uBase * 0.55 + 0.004) * (0.06 + lum * lum * 9.0) * lit + (uBase + 0.03) * spec * 0.35;
          color = mix(metal, uPlume * (0.15 + shown.r) * lit, red);
          color = mix(color, uGlow * (0.35 + lum * 2.2) * uPower * pulse, blue * 0.92);
        } else if (uMode == 1) {
          float hot = smoothstep(0.42, 0.86, lum);
          color = (uBase * 0.7 + 0.004) * (0.05 + lum * lum * 5.5) * mix(0.75, 1.0, lit);
          color = mix(color, uGlow * (0.55 + lum * 0.75) * uPower * pulse, hot);
          color += vec3(0.55) * smoothstep(0.88, 1.0, lum) * uPower * 0.5;
        } else {
          color = tex * lit * 1.12 + spec * 0.06;
        }
        color += uRim * pow(edge, 2.6) * (uMode == 2 ? 0.55 : 0.8) * smoothstep(-0.6, 0.5, key + 0.3);
        if (uDissolve > 0.001) color += (uRim * 2.0 + 0.6) * smoothstep(0.14, 0.0, burn);
        gl_FragColor = vec4(color + (uRim + 0.35) * uFlash * 0.8, 1.0);
      }`,
  });
}

/** Contour lumineux d'un modèle importé, animé avec lui. */
export function skinOutline(shared: Shared, mode: SkinMode, color: number, width = 0.02): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { ...shared, uMode: { value: MODES[mode] }, uWidth: { value: width }, uColor: { value: new THREE.Color(color) } },
    vertexShader: VERTEX,
    fragmentShader: `${NOISE} uniform vec3 uColor; uniform float uDissolve, uFlash; varying vec3 vView;
      void main() {
        if (uDissolve > 0.001 && fbm(vView * 1.7) * 1.25 < uDissolve * 1.3) discard;
        gl_FragColor = vec4(uColor * (1.0 + uFlash), 1.0);
      }`,
  });
}
