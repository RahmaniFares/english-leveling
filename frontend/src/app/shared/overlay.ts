import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { tr } from '../core/lang';
import { GameEvent } from '../core/models';
import { Icon } from './icon';
import { Modal } from './modal';
import { Soldier } from './soldier';
import { Cue, Model3d } from '../three/model3d';

/** Grandes annonces du Système : ombre extraite, niveau, rang, quête, titre. */
@Component({
  selector: 'app-overlay',
  imports: [Icon, Modal, Model3d, Soldier],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (e of [event()]; track e) {
      <dialog appModal class="announce" [class]="'announce-' + e.type" (cancel)="$event.preventDefault(); next()" (click)="next()" aria-live="assertive">
        @switch (e.type) {
          @case ('shadow') {
            <div class="arise-bg" aria-hidden="true"></div>
            <p class="arise display" aria-label="Arise">
              @for (letter of 'ARISE'.split(''); track $index) { <span [style.animation-delay.ms]="300 + $index * 130">{{ letter }}</span> }
            </p>
            <app-model3d class="arise-soldier" model="soldier" [rank]="e.rank!" [cue]="arise"><app-soldier [rank]="e.rank!" /></app-model3d>
            <div class="arise-name">
              <strong class="display">{{ e.title }}</strong>
              <span>{{ tr('Cette ombre rejoint ton armée', 'This shadow joins your army') }}</span>
              <small>{{ e.detail }}, {{ tr('ombre n°', 'shadow no.') }} {{ e.value }}</small>
            </div>
          }
          @case ('level-up') {
            <div class="rays" aria-hidden="true"></div>
            <p class="kicker">{{ tr('Niveau supérieur', 'Level up') }}</p>
            <strong class="big-number display">{{ e.value }}</strong>
            <p>{{ e.detail }}</p>
          }
          @case ('rank-up') {
            <div class="rays" aria-hidden="true"></div>
            <p class="kicker">{{ tr('Réévaluation terminée', 'Reassessment complete') }}</p>
            <strong class="rank-seal display">{{ e.rank }}</strong>
            <h2 class="display">{{ e.title }}</h2>
            <p>{{ e.detail }}</p>
          }
          @default {
            <section class="window frame inline">
              <header class="window-head">
                <span class="window-icon frame"><app-icon [name]="e.type === 'quest' ? 'check' : e.type === 'contract' ? 'scroll' : e.type === 'drill' ? 'book' : 'shield'" /></span>
                <h2 class="frame display">{{ e.type === 'quest' ? tr('Quête accomplie', 'Quest complete') : e.type === 'contract' ? tr('Contrat rempli', 'Contract complete') : e.type === 'drill' ? tr('Temps maîtrisé', 'Tense mastered') : tr('Titre obtenu', 'Title earned') }}</h2>
              </header>
              <p class="window-text"><strong>{{ e.title }}</strong></p>
              <p class="window-reward">{{ e.detail }}</p>
              @if (e.type === 'quest') { <p class="countdown">{{ tr('Série :', 'Streak:') }} {{ e.value }} {{ tr('jour', 'day') }}{{ e.value > 1 ? 's' : '' }}</p> }
            </section>
          }
        }
        <button class="btn announce-next" type="button" (click)="$event.stopPropagation(); next()">{{ tr('Continuer', 'Continue') }}</button>
      </dialog>
    }
  `,
})
export class Overlay {
  protected readonly tr = tr;
  readonly event = input.required<GameEvent>();
  private readonly store = inject(GameStore);
  private readonly audio = inject(AudioFx);
  protected readonly arise: Cue = { action: 'arise' };
  private shownAt = 0;

  constructor() {
    effect(() => {
      this.audio.play(this.event().type === 'shadow' ? 'arise' : 'level');
      this.shownAt = performance.now();
    });
  }

  protected next(): void {
    // Évite qu'un appui répété sur Entrée saute l'animation.
    if (performance.now() - this.shownAt > 500) this.store.nextEvent();
  }
}
