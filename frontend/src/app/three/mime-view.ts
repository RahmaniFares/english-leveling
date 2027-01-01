import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';
import type { MimeStage } from './mime-stage';
import { tr } from '../core/lang';

/** Action animée en boucle. three.js n'est téléchargé qu'au premier affichage. */
@Component({
  selector: 'app-mime',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #host class="host" role="img" [attr.aria-label]="tr('Action animée à reconnaître', 'Animated action to recognise')"></div>
    @if (failed()) { <p class="note">L'animation ne peut pas s'afficher sur cet appareil. Utilise un indice.</p> }`,
  styles: `
    :host { position: relative; display: grid; place-items: center }
    .host { position: absolute; inset: 0 }
    .host ::ng-deep canvas { display: block; width: 100%; height: 100% }
  `,
})
export class MimeView {
  protected readonly tr = tr;
  readonly scene = input.required<string>();
  protected readonly failed = signal(false);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly stage = signal<MimeStage | null>(null);

  constructor() {
    let destroyed = false;
    inject(DestroyRef).onDestroy(() => {
      destroyed = true;
      this.stage()?.dispose();
    });
    afterNextRender(async () => {
      try {
        const { MimeStage } = await import('./mime-stage');
        if (!destroyed) this.stage.set(new MimeStage(this.host().nativeElement));
      } catch (error) {
        console.warn('Animation indisponible.', error);
        this.failed.set(true);
      }
    });
    effect(() => { if (this.stage()?.show(this.scene()) === false) this.failed.set(true); });
  }
}
