import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';
import { RankId } from '../core/models';
import type { Stage, StageAction, StageModel } from './stage';

export interface Cue { action: StageAction }

/**
 * Modèle 3D interactif. three.js n'est téléchargé qu'au premier affichage ;
 * le contenu projeté (version 2D) reste visible si WebGL n'est pas disponible.
 */
@Component({
  selector: 'app-model3d',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #host class="host" [class.fade]="model() !== 'portal' && model() !== 'chest'" aria-hidden="true"></div>@if (failed()) { <ng-content /> }`,
  styles: `
    :host { position: relative; display: block }
    .host { position: absolute; inset: 0; touch-action: pan-y; cursor: grab }
    .host:active { cursor: grabbing }
    .fade { mask: linear-gradient(#000 72%, transparent) }
    .host ::ng-deep canvas { display: block; animation: appear 0.6s }
  `,
})
export class Model3d {
  readonly model = input.required<StageModel>();
  readonly rank = input.required<RankId>();
  readonly sealed = input(false);
  /** Chaque nouvel objet déclenche une animation. */
  readonly cue = input<Cue | null>(null);
  protected readonly failed = signal(false);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly stage = signal<Stage | null>(null);

  constructor() {
    let destroyed = false;
    inject(DestroyRef).onDestroy(() => {
      destroyed = true;
      this.stage()?.dispose();
    });
    afterNextRender(async () => {
      try {
        const { Stage } = await import('./stage');
        if (!destroyed) this.stage.set(new Stage(this.host().nativeElement));
      } catch (error) {
        console.warn('3D indisponible, affichage 2D.', error);
        this.failed.set(true);
      }
    });
    effect(() => this.stage()?.show(this.model(), this.rank(), this.sealed()));
    effect(() => {
      const cue = this.cue();
      if (cue) this.stage()?.play(cue.action);
    });
  }
}
