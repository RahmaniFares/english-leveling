import * as THREE from 'three';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Halo lumineux (bloom) qui conserve la transparence du canvas, contrairement à celui de three.js. */
export class Glow {
  private readonly scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  private readonly blurs = [4, 4, 12, 12].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly view = new THREE.Scene().add(this.quad);
  private readonly camera = new THREE.Camera();
  private readonly blur = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { tMap: { value: null as THREE.Texture | null }, uStep: { value: new THREE.Vector2() }, uCut: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: `uniform sampler2D tMap; uniform vec2 uStep; uniform float uCut; varying vec2 vUv;
      void main() {
        vec3 sum = vec3(0.0); float total = 0.0;
        for (int i = -5; i <= 5; i++) {
          float w = exp(-float(i * i) / 10.0);
          vec3 c = min(texture2D(tMap, vUv + uStep * float(i)).rgb, 3.0);
          float level = max(c.r, max(c.g, c.b));
          sum += c * mix(1.0, smoothstep(0.55, 1.1, level), uCut) * w; total += w;
        }
        gl_FragColor = vec4(sum / total, 1.0);
      }`,
  });
  private readonly mix = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { tScene: { value: this.scene.texture }, tNear: { value: this.blurs[1].texture }, tFar: { value: this.blurs[3].texture } },
    vertexShader: VERTEX,
    fragmentShader: `uniform sampler2D tScene, tNear, tFar; varying vec2 vUv;
      void main() {
        vec4 base = texture2D(tScene, vUv);
        vec3 halo = texture2D(tNear, vUv).rgb * 0.42 + texture2D(tFar, vUv).rgb * 0.36;
        float alpha = clamp(base.a + max(halo.r, max(halo.g, halo.b)), 0.0, 1.0);
        vec3 color = (base.rgb + halo) / max(alpha, 0.001);
        gl_FragColor = vec4(min(color, 1.0), alpha);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= alpha;
      }`,
  });

  resize(width: number, height: number): void {
    this.scene.setSize(width, height);
    this.blurs.forEach((target, i) => {
      const scale = i < 2 ? 3 : 10;
      target.setSize(Math.ceil(width / scale), Math.ceil(height / scale));
    });
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    renderer.setRenderTarget(this.scene);
    renderer.clear();
    renderer.render(scene, camera);
    this.quad.material = this.blur;
    this.pass(renderer, this.scene, this.blurs[0], 1, 0, 1);
    this.pass(renderer, this.blurs[0], this.blurs[1], 0, 1, 0);
    this.pass(renderer, this.blurs[1], this.blurs[2], 1, 0, 0);
    this.pass(renderer, this.blurs[2], this.blurs[3], 0, 1, 0);
    this.quad.material = this.mix;
    renderer.setRenderTarget(null);
    renderer.render(this.view, this.camera);
  }

  dispose(): void {
    [this.scene, ...this.blurs, this.blur, this.mix, this.quad.geometry].forEach((resource) => resource.dispose());
  }

  private pass(renderer: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number, cut: number): void {
    this.blur.uniforms['tMap'].value = from.texture;
    this.blur.uniforms['uStep'].value.set(x / to.width, y / to.height);
    this.blur.uniforms['uCut'].value = cut;
    renderer.setRenderTarget(to);
    renderer.render(this.view, this.camera);
  }
}
