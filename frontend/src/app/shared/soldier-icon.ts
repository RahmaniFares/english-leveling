import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';
import { RankId } from '../core/models';
import type { Icon } from '../three/barracks';
import { Soldier } from './soldier';

/** Buste 3D animé d'une ombre, dans son aura. La silhouette 2D reste affichée tant que la 3D n'est pas prête. */
@Component({
  selector: 'app-soldier-icon',
  imports: [Soldier],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas width="320" height="300" [class.ready]="ready()" aria-hidden="true"></canvas>
    @if (!ready()) { <app-soldier [rank]="rank()" /> }`,
  styles: `
    :host { position: relative; display: grid; place-items: center; width: 100%; max-width: 190px; aspect-ratio: 320 / 300; pointer-events: none }
    :host::before { content: ''; position: absolute; inset: 0 -8%; background: radial-gradient(closest-side, rgb(150 80 255 / 0.5), rgb(110 50 230 / 0.2) 60%, transparent); animation: breathe 3.2s ease-in-out infinite alternate }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity 0.5s; mask: linear-gradient(transparent, #000 22%, #000 78%, transparent), linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent); mask-composite: intersect }
    canvas.ready { opacity: 1 }
    app-soldier { position: relative; width: 62% }
    @keyframes breathe { from { opacity: 0.6; transform: scale(0.94) } to { opacity: 1; transform: scale(1.06) } }
    @media (prefers-reduced-motion: reduce) { :host::before { animation: none } }
  `,
})
export class SoldierIcon {
  readonly rank = input.required<RankId>();
  readonly pose = input(0);
  readonly active = input(false);
  /** Change de valeur à chaque invocation. */
  readonly cue = input<object | null>(null);
  protected readonly ready = signal(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private icon?: Icon;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let leave: (() => void) | undefined;
    let observer: IntersectionObserver | undefined;
    let destroyed = false;
    inject(DestroyRef).onDestroy(() => {
      destroyed = true;
      observer?.disconnect();
      leave?.();
    });
    afterNextRender(async () => {
      try {
        const { enlist } = await import('../three/barracks');
        if (destroyed) return;
        const icon: Icon = { canvas: this.canvas().nativeElement, rank: this.rank(), pose: this.pose(), active: this.active(), visible: false, onReady: () => this.ready.set(true) };
        leave = enlist(icon);
        this.icon = icon;
        observer = new IntersectionObserver((entries) => (icon.visible = entries[entries.length - 1].isIntersecting), { rootMargin: '80px' });
        observer.observe(host);
      } catch (error) {
        console.warn('Vignette 3D indisponible, affichage 2D.', error);
      }
    });
    effect(() => {
      const active = this.active();
      if (this.icon) this.icon.active = active;
    });
    effect(() => {
      if (this.cue() && this.icon) this.icon.start = 0;
    });
  }
}
