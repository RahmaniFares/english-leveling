import * as THREE from 'three';
import { RankId } from '../core/models';
import { Glow } from './glow';
import { flame } from './materials';
import { Actor } from './rig';
import { discard, summon } from './stage';

/** Taille de rendu d'une vignette ; le CSS l'adapte à la carte. */
export const ICON = { width: 320, height: 300 };
/** Poses différentes, pour que deux soldats de même rang ne soient pas des copies. */
const POSES = 3;
const FRAME = 1 / 30;
const LENGTH = 1.4;

export interface Icon {
  canvas: HTMLCanvasElement;
  rank: RankId;
  pose: number;
  visible: boolean;
  /** Survolée ou choisie : elle a sa propre image et se tourne lentement. */
  active: boolean;
  /** Début de l'invocation en cours. */
  start?: number;
  drawn?: boolean;
  onReady(): void;
}

/**
 * Toutes les vignettes 3D partagent un seul contexte WebGL (les navigateurs en limitent le nombre).
 * Chaque image est calculée une fois, puis recopiée dans les cartes visibles qui la montrent.
 */
class Barracks {
  private readonly renderer = new THREE.WebGLRenderer({ alpha: true });
  private readonly glow = new Glow();
  private readonly scene = new THREE.Scene();
  private readonly pivot = new THREE.Group();
  private readonly camera = new THREE.PerspectiveCamera(30, ICON.width / ICON.height, 0.1, 100);
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly actors = new Map<RankId, Actor | 'loading'>();
  private readonly icons = new Set<Icon>();
  private last = 0;
  private wait = FRAME;
  private closed = false;

  constructor() {
    this.renderer.setClearColor(0, 0);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(ICON.width, ICON.height, false);
    this.glow.resize(ICON.width, ICON.height);
    this.scene.add(this.pivot);
    this.renderer.setAnimationLoop((now) => this.tick(now / 1000));
  }

  add(icon: Icon): void { this.icons.add(icon); }

  remove(icon: Icon): void {
    this.icons.delete(icon);
    if (!this.icons.size) this.close();
  }

  private close(): void {
    this.closed = true;
    barracks = undefined;
    this.renderer.setAnimationLoop(null);
    this.pivot.clear();
    for (const actor of this.actors.values()) if (actor !== 'loading') discard(actor);
    this.glow.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private actor(rank: RankId): Actor | undefined {
    const known = this.actors.get(rank);
    if (known) return known === 'loading' ? undefined : known;
    this.actors.set(rank, 'loading');
    summon('soldier', rank, { smoke: false, fire: 0 }).then((actor) => {
      if (this.closed) return discard(actor);
      // Tous les Igris à la même taille : le visage reste au même endroit d'un rang à l'autre.
      actor.group.scale.setScalar(actor.height ? 6 / actor.height : 1);
      actor.embers.material.uniforms['uSize'].value = ICON.height * 0.4;
      // Aura violette : une flamme large et profonde, qui laisse le visage lisible.
      const big = 'AS'.includes(rank);
      const aura = flame(actor.shared!, 0x7a2cff, 1, big ? 6.4 : 4.4, big ? 5 : 4.2, 1.2, 0, 0.3);
      aura.position.y = big ? 2.6 : 2.7;
      actor.group.add(aura);
      this.actors.set(rank, actor);
    });
    return undefined;
  }

  private tick(now: number): void {
    const gap = now - this.last;
    if (gap < this.wait - 0.004 || this.renderer.getContext().isContextLost()) return;
    // Appareil lent : moins d'images par seconde (10 au minimum) plutôt qu'une page qui saccade.
    if (gap < 0.5) this.wait = Math.min(0.1, Math.max(FRAME, this.wait + (gap > this.wait * 1.5 ? 0.004 : -0.001)));
    this.last = now;

    const shared = new Map<string, Icon[]>();
    for (const icon of this.icons) {
      if (!icon.visible || (this.calm && icon.drawn)) continue;
      const own = !this.calm && (icon.active || icon.start !== undefined);
      const key = own ? `${shared.size}!` : `${icon.rank}${icon.pose % POSES}`;
      shared.set(key, [...(shared.get(key) ?? []), icon]);
    }
    for (const group of shared.values()) this.draw(group, now);
  }

  private draw(group: Icon[], now: number): void {
    const [icon] = group;
    const actor = this.actor(icon.rank);
    if (!actor) return;
    const pose = icon.pose % POSES;
    const time = this.calm ? 2 : now + pose * 7.3;
    let rise = 1;
    if (icon.start !== undefined) {
      icon.start ||= now;
      const progress = this.calm ? 1 : Math.min(1, (now - icon.start) / LENGTH);
      rise = 1 - Math.pow(1 - progress, 3);
      if (progress === 1) icon.start = undefined;
    }
    actor.animate(time);
    if (actor.shared) actor.shared.uDissolve.value = 1 - rise;
    actor.embers.material.uniforms['uBurst'].value = 1 - rise;
    this.pivot.clear();
    this.pivot.add(actor.group);
    this.pivot.position.y = -1.6 * (1 - rise);
    this.pivot.rotation.y = (pose - 1) * 0.3 + (this.calm ? 0 : Math.sin(time * (icon.active ? 1.1 : 0.55)) * (icon.active ? 0.4 : 0.16));

    const bellion = 'AS'.includes(icon.rank);
    const [half, center] = bellion ? [1.6, 5.15] : [1, 4.86];
    this.camera.position.set(0, center + 0.15, half / Math.tan((this.camera.fov * Math.PI) / 360));
    this.camera.lookAt(0, center, 0);
    this.glow.render(this.renderer, this.scene, this.camera);

    for (const { canvas } of group) {
      const paper = canvas.getContext('2d')!;
      paper.clearRect(0, 0, ICON.width, ICON.height);
      paper.drawImage(this.renderer.domElement, 0, 0);
    }
    for (const shown of group) if (!shown.drawn) { shown.drawn = true; shown.onReady(); }
  }
}

let barracks: Barracks | undefined;

/** Affiche une vignette ; renvoie de quoi la retirer. Lève une erreur sans WebGL. */
export function enlist(icon: Icon): () => void {
  const home = (barracks ??= new Barracks());
  home.add(icon);
  return () => home.remove(icon);
}
