import * as THREE from 'three';
import { RankId } from '../core/models';
import { Glow } from './glow';
import { Effects, createFigure } from './figures';
import { createHunter } from './hunter';
import { createChest } from './chest';
import { createPortal } from './portal';
import { Actor } from './rig';
import { createWarrior } from './warrior';

export type StageModel = 'portal' | 'chest' | 'soldier' | 'boss' | 'hunter';
export type StageAction = 'arise' | 'hit' | 'critical' | 'attack' | 'die' | 'enter' | 'open';

const LENGTH: Record<StageAction, number> = { arise: 2.2, hit: 0.5, critical: 0.75, attack: 0.7, die: 2, enter: 0.6, open: 1.3 };
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

/** Libère la mémoire vidéo d'un personnage (les fichiers restent en cache et seront renvoyés au besoin). */
export function discard(actor: Actor): void {
  actor.group.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
    object.geometry.dispose();
    const material = object.material as THREE.ShaderMaterial;
    for (const uniform of Object.values(material.uniforms ?? {})) if (uniform.value instanceof THREE.Texture) uniform.value.dispose();
    material.dispose();
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
  });
}

/** Charge un personnage ; fichier 3D introuvable ou hors ligne : il est construit par code. */
export function summon(kind: 'soldier' | 'boss' | 'hunter', rank: RankId, effects?: Effects): Promise<Actor> {
  return createFigure(kind, rank, effects).catch((error) => {
    console.warn('Modèle 3D indisponible.', error);
    return kind === 'hunter' ? createHunter() : createWarrior(rank, kind === 'boss');
  });
}

/** Une scène WebGL : un seul modèle, sa caméra, ses lumières et ses animations. */
export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  private readonly pivot = new THREE.Group();
  private readonly observer: ResizeObserver;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly timer = new THREE.Timer();
  private readonly listeners = new AbortController();
  private readonly glow = new Glow();
  private actor?: Actor;
  private kind: StageModel = 'soldier';
  private action?: { name: StageAction; start: number };
  private time = 0;
  private yaw = 0;
  private drag = 0;
  private distance = 12;
  private centerY = 3;
  private quality = Math.min(devicePixelRatio, 2);
  private slow = 0;
  private request = 0;

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true });
    host.appendChild(this.renderer.domElement);
    this.renderer.setClearColor(0, 0);
    this.scene.add(this.pivot);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    const signal = this.listeners.signal;
    addEventListener('pointermove', (e) => {
      if (e.buttons && this.drag) this.yaw += e.movementX * 0.012;
    }, { signal });
    host.addEventListener('pointerdown', () => (this.drag = 1), { signal });
    addEventListener('pointerup', () => (this.drag = 0), { signal });
    addEventListener('pointercancel', () => (this.drag = 0), { signal });
    this.renderer.setAnimationLoop((now) => this.tick(now));
  }

  show(kind: StageModel, rank: RankId, sealed = false): void {
    this.clear();
    this.kind = kind;
    this.yaw = 0;
    this.action = undefined;
    const request = ++this.request;
    if (kind === 'portal') return this.enter(createPortal(rank, sealed));
    if (kind === 'chest') return this.enter(createChest(rank));
    summon(kind, rank).then((actor) => {
      if (request === this.request) this.enter(actor);
      else discard(actor);
    });
  }

  private enter(actor: Actor): void {
    this.actor = actor;
    this.pivot.add(actor.group);
    // Une apparition demandée pendant le chargement commence maintenant.
    if (this.action) this.action.start = this.time;
    this.resize();
  }

  play(name: StageAction): void {
    this.action = { name, start: this.time };
  }

  dispose(): void {
    this.request++;
    this.renderer.setAnimationLoop(null);
    this.listeners.abort();
    this.observer.disconnect();
    this.clear();
    this.glow.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private clear(): void {
    if (this.actor) discard(this.actor);
    this.pivot.clear();
    this.actor = undefined;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setPixelRatio(this.quality);
    this.renderer.setSize(width, height);
    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.glow.resize(buffer.x, buffer.y);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // Cadre large et bas (mobile) : on cadre le buste plutôt qu'un corps entier minuscule.
    const bust = this.kind !== 'portal' && this.kind !== 'chest' && this.camera.aspect > 1.3;
    const [half, wide, center] = this.kind === 'portal' ? [3.3, 3.3, 0]
      : this.kind === 'chest' ? [2.3, 2.3, 1.5]
      : this.kind === 'hunter' ? (bust ? [1.75, 1.8, 5.05] : [3.6, 1.5, 3.35])
      : this.kind === 'boss' ? (bust ? [2.35, 3, 5.15] : [4.8, 3.1, 4.2])
      : bust ? [2.1, 2.4, 5.1] : [4.1, 2.3, 3.7];
    this.centerY = center;
    this.distance = Math.max(half, wide / this.camera.aspect) / Math.tan((this.camera.fov * Math.PI) / 360);
    this.actor?.embers.material.uniforms['uSize'] && (this.actor.embers.material.uniforms['uSize'].value = this.renderer.getPixelRatio() * height * 0.34);
  }

  private tick(now: number): void {
    this.timer.update(now);
    const delta = this.timer.getDelta();
    this.time += Math.min(0.25, delta);
    this.adapt(delta);
    this.actor?.animate(this.calm ? 0 : this.time);
    this.pivot.position.set(0, 0, 0);
    this.pivot.rotation.set(0, this.kind === 'portal' ? Math.sin(this.time * 0.5) * 0.22 : this.yaw + (this.calm ? 0 : Math.sin(this.time * 0.45) * 0.3), 0);
    this.camera.position.set(0, this.centerY, this.distance);
    this.runAction();
    this.camera.lookAt(0, this.centerY, 0);
    this.glow.render(this.renderer, this.scene, this.camera);
  }

  /** Baisse la résolution si l'appareil ne tient pas environ 35 images par seconde. */
  private adapt(delta: number): void {
    if (delta > 0.5) return; // onglet resté en arrière-plan
    this.slow = Math.max(0, this.slow + (delta > 0.028 ? 1 : -1));
    if (this.slow < 45 || this.quality <= 0.75) return;
    this.quality = Math.max(0.75, this.quality * 0.75);
    this.slow = 0;
    this.resize();
  }

  private runAction(): void {
    const skin = this.actor?.shared;
    if (skin) skin.uFlash.value = 0;
    if (!this.action || !this.actor) return;
    const { name, start } = this.action;
    const progress = Math.min(1, (this.time - start) / LENGTH[name]);
    const wave = Math.sin(progress * Math.PI);
    if (!this.calm) this.actor.act?.(name, progress);
    if (name === 'enter') {
      this.camera.position.z = this.distance * (1 - 0.85 * progress * progress);
    } else if (skin && name !== 'open') {
      if (name === 'arise') {
        skin.uDissolve.value = 1 - easeOut(progress);
        if (!this.calm) this.pivot.position.y = -2.6 * (1 - easeOut(progress));
      } else if (name === 'die') {
        skin.uDissolve.value = progress;
        skin.uFlash.value = (1 - progress) * 0.8;
      } else if (name === 'attack') {
        if (!this.calm) this.pivot.position.set(0, -wave * 0.35, wave * this.distance * 0.32);
      } else {
        const force = name === 'critical' ? 1.7 : 1;
        skin.uFlash.value = (1 - progress) * force;
        if (!this.calm) {
          this.pivot.position.set(Math.sin(progress * 38) * 0.16 * (1 - progress) * force, 0, -wave * 0.9 * force);
          this.pivot.rotation.x = -wave * 0.12 * force;
        }
      }
    }
    // « die » et « enter » restent sur leur dernière image.
    if (progress === 1 && name !== 'die' && name !== 'enter') this.action = undefined;
  }
}
