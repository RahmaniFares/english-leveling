import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameStore } from '../core/game-store';
import { Icon } from './icon';
import { tr } from '../core/lang';

/** Bandeau du joueur : rang, niveau, XP, série et or. */
@Component({
  selector: 'app-hunter-bar',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.player(); as p) {
      <div class="hunter">
        <a class="rank-badge display" routerLink="/profile" [attr.aria-label]="tr('Rang ', 'Rank ') + p.rank + tr(', voir ton statut', ', see your status')">{{ p.rank }}</a>
        <div class="hunter-main">
          <div class="hunter-line"><strong>{{ p.name }}</strong><span>{{ tr('Niv.', 'Lv.') }} {{ p.level }}</span></div>
          <div class="bar" role="progressbar" [attr.aria-label]="tr('Expérience', 'Experience')" [attr.aria-valuenow]="p.xp" aria-valuemin="0" [attr.aria-valuemax]="p.xpNext">
            <i [style.transform]="'scaleX(' + p.xp / p.xpNext + ')'"></i>
          </div>
          <small>{{ p.xp }} / {{ p.xpNext }} XP</small>
        </div>
        <a class="chip gift-chip" routerLink="/gifts" [class.ready]="p.giftReady || p.chests" [attr.aria-label]="tr('Récompenses', 'Rewards') + (p.giftReady ? tr(', cadeau du jour à prendre', ', daily gift to claim') : '') + (p.chests ? ', ' + p.chests + tr(' coffres à ouvrir', ' chests to open') : '')"><app-icon name="gift" />{{ p.chests || '' }}</a>
        <span class="chip" [attr.aria-label]="tr('Série de ', 'Streak: ') + p.streak + tr(' jours', ' days')"><app-icon name="flame" />{{ p.streak }}</span>
        <a class="chip gold" routerLink="/shop" [attr.aria-label]="p.gold + tr(' pièces d\\'or, ouvrir la boutique', ' gold, open the shop')"><app-icon name="coin" />{{ p.gold }}</a>
      </div>
    }
  `,
})
export class HunterBar {
  protected readonly tr = tr;
  protected readonly store = inject(GameStore);
}
