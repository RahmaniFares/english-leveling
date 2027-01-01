import * as THREE from 'three';
import { RANKS, RankId } from '../core/models';
import { createEmbers, ink } from './materials';
import { Actor, add, bake, bone, createShared } from './rig';
import { loft } from './shapes';

/** Portail : vortex en shader, anneau d'éclats de roche et braises aspirées. Plus agité quand le rang monte. */
export function createPortal(rank: RankId, sealed: boolean): Actor {
  const power = RANKS.indexOf(rank);
  const group = new THREE.Group();
  const shared = createShared();
  const rock = ink(shared, { base: 0x05030b, light: 0x1c1236, rim: sealed ? 0x3a3348 : 0x8a45ff, cracks: sealed ? 0 : 0.8 });

  const vortex = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uPower: { value: sealed ? 0.25 : 1 }, uTwist: { value: 3 + power * 0.9 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime, uPower, uTwist; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
      void main() {
        float r = length(vUv);
        float spin = uTwist * (1.0 - r) + uTime * 0.7;
        vec2 p = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * vUv;
        float n = fbm(p * 3.2 + uTime * 0.12);
        float veins = pow(1.0 - abs(2.0 * fbm(p * 4.5 - uTime * 0.2) - 1.0), 5.0);
        float ring = smoothstep(0.45, 0.88, r);
        vec3 color = mix(vec3(0.03, 0.008, 0.09), vec3(0.42, 0.14, 0.95), n * (0.45 + ring));
        color += vec3(0.75, 0.55, 1.0) * veins * (0.25 + ring) + vec3(0.9, 0.8, 1.0) * pow(ring, 4.0) * n * 1.3;
        float edge = 1.0 - smoothstep(0.82 + 0.16 * n, 0.9 + 0.16 * n, r);
        float grey = dot(color, vec3(0.33));
        gl_FragColor = vec4(pow(mix(vec3(grey), color, uPower) * (0.35 + 0.65 * uPower) * 0.88, vec3(2.2)), edge);
      }`,
  });
  add(group, new THREE.CircleGeometry(2.7, 64), vortex);

  // Éclats répartis sur quatre couches qui flottent séparément
  const layers = [0, 1, 2, 3].map(() => bone(group, [0, 0, 0]));
  const count = 34 + power * 5;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const radius = 2.4 + Math.random() * 0.25;
    const length = 0.45 + Math.random() * (0.5 + power * 0.08);
    add(layers[i % 4], loft([[-0.25, 0.02, 0.02], [0, 0.15, 0.12], [length * 0.4, 0.11, 0.09], [length, 0.004, 0.004]], { sides: 5, steps: 1 }), rock,
      [Math.cos(angle) * radius, Math.sin(angle) * radius, (Math.random() - 0.5) * 0.4], [(Math.random() - 0.5) * 0.6, Math.random() * 3, angle - Math.PI / 2 + (Math.random() - 0.5) * 0.8]);
  }
  bake(group, shared, new Map([[rock, sealed ? 0x2a2438 : 0x6a2be0]]));
  const embers = createEmbers(sealed ? 40 : 160 + power * 40, 0xa875ff, 3.3, 0, true);
  group.add(embers);

  return {
    group, embers,
    animate(time: number) {
      const speed = sealed ? 0.15 : 1 + power * 0.22;
      vortex.uniforms['uTime'].value = time * speed;
      shared.uTime.value = time;
      layers.forEach((layer, i) => {
        layer.rotation.z = -time * 0.05 * speed * (i % 2 ? 0.7 : 1);
        layer.position.z = Math.sin(time * 1.1 + i * 1.6) * 0.14;
      });
      embers.material.uniforms['uTime'].value = time * speed;
    },
  };
}
