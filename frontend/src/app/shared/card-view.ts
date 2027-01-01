import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { AudioFx } from '../core/audio';
import { LEARNING, tr } from '../core/lang';
import { Card } from '../core/models';
import { Icon } from './icon';

/** Carte d'expression ; un verso scellé tant qu'elle n'est pas trouvée. */
@Component({
  selector: 'app-card-view',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': "'rarity-' + card().rarity" },
  template: `
    @let c = card();
    @if (c.text) {
      <div class="tcg frame">
        <strong class="display" [attr.lang]="target">{{ c.text }}</strong><span>{{ c.meaning }}</span><p [attr.lang]="target">{{ c.example }}</p>
        <footer><span class="pips" role="img" [attr.aria-label]="tr('Maîtrise ', 'Mastery ') + c.mastery + tr(' sur 5', ' out of 5')">@for (n of five; track n) { <i [class.on]="n <= c.mastery"></i> }</span>
          @if (audio.canSpeak) { <button class="icon-btn" type="button" [attr.aria-label]="tr('Écouter ', 'Listen to ') + c.text" (click)="audio.speak(c.text + '. ' + c.example)"><app-icon name="sound" /></button> }</footer>
      </div>
    } @else { <div class="tcg frame sealed" [attr.aria-label]="tr('Carte à trouver', 'Card to find')" role="img"><app-icon name="lock" /></div> }
  `,
})
export class CardView {
  protected readonly tr = tr;
  protected readonly target = LEARNING;
  readonly card = input.required<Card>();
  protected readonly audio = inject(AudioFx);
  protected readonly five = [1, 2, 3, 4, 5];
}
