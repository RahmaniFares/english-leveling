import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameStore } from '../core/game-store';
import { Icon } from './icon';

/** Bandeau du joueur : rang, niveau, XP, série et or. */
@Component({
  selector: 'app-hunter-bar',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.player(); as p) {
      <div class="hunter">
        <a class="rank-badge display" routerLink="/profile" [attr.aria-label]="'Rang ' + p.rank + ', voir ton statut'">{{ p.rank }}</a>
        <div class="hunter-main">
          <div class="hunter-line"><strong>{{ p.name }}</strong><span>Niv. {{ p.level }}</span></div>
          <div class="bar" role="progressbar" aria-label="Expérience" [attr.aria-valuenow]="p.xp" aria-valuemin="0" [attr.aria-valuemax]="p.xpNext">
            <i [style.transform]="'scaleX(' + p.xp / p.xpNext + ')'"></i>
          </div>
          <small>{{ p.xp }} / {{ p.xpNext }} XP</small>
        </div>
        <a class="chip gift-chip" routerLink="/gifts" [class.ready]="p.giftReady || p.chests" [attr.aria-label]="'Récompenses' + (p.giftReady ? ', cadeau du jour à prendre' : '') + (p.chests ? ', ' + p.chests + ' coffres à ouvrir' : '')"><app-icon name="gift" />{{ p.chests || '' }}</a>
        <span class="chip" [attr.aria-label]="'Série de ' + p.streak + ' jours'"><app-icon name="flame" />{{ p.streak }}</span>
        <a class="chip gold" routerLink="/shop" [attr.aria-label]="p.gold + ' pièces d\\'or, ouvrir la boutique'"><app-icon name="coin" />{{ p.gold }}</a>
      </div>
    }
  `,
})
export class HunterBar {
  protected readonly store = inject(GameStore);
}
