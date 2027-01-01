import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { AudioFx } from '../core/audio';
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
    @if (c.english) {
      <div class="tcg frame">
        <strong class="display" lang="en">{{ c.english }}</strong><span>{{ c.french }}</span><p lang="en">{{ c.example }}</p>
        <footer><span class="pips" role="img" [attr.aria-label]="'Maîtrise ' + c.mastery + ' sur 5'">@for (n of five; track n) { <i [class.on]="n <= c.mastery"></i> }</span>
          @if (audio.canSpeak) { <button class="icon-btn" type="button" [attr.aria-label]="'Écouter ' + c.english" (click)="audio.speak(c.english + '. ' + c.example)"><app-icon name="sound" /></button> }</footer>
      </div>
    } @else { <div class="tcg frame sealed" aria-label="Carte à trouver" role="img"><app-icon name="lock" /></div> }
  `,
})
export class CardView {
  readonly card = input.required<Card>();
  protected readonly audio = inject(AudioFx);
  protected readonly five = [1, 2, 3, 4, 5];
}
