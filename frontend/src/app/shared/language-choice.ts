import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LEARNING, learn, tr } from '../core/lang';

/** Choix de la langue à apprendre, avant d'avoir un profil. Chaque bouton parle la langue de celui qu'il concerne. */
@Component({
  selector: 'app-language-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabs language-choice" role="group" [attr.aria-label]="tr('Langue à apprendre', 'Language to learn')">
      <button type="button" lang="fr" [attr.aria-pressed]="learning === 'en'" (click)="choose('en')">J'apprends l'anglais</button>
      <button type="button" lang="en" [attr.aria-pressed]="learning === 'fr'" (click)="choose('fr')">I'm learning French</button>
    </div>
  `,
})
export class LanguageChoice {
  protected readonly tr = tr;
  protected readonly learning = LEARNING;

  protected choose(language: 'en' | 'fr'): void {
    if (language !== LEARNING) learn(language, location.pathname);
  }
}
