import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { ShopItem } from '../core/models';
import { HunterBar } from '../shared/hunter-bar';
import { Icon } from '../shared/icon';

@Component({
  imports: [HunterBar, Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.player(); as p) {
      <main class="page shop">
        <app-hunter-bar />
        <h1 class="display">Boutique du Système</h1>
        <ul class="items">
          @for (item of items(); track item.id) {
            <li class="card frame item">
              <span class="item-icon"><app-icon [name]="item.icon" /></span>
              <strong>{{ item.name }}</strong><p>{{ item.description }}</p>
              <small>En ta possession : {{ p.inventory[item.id] || 0 }}</small>
              <div class="item-actions">
                <button class="btn small" type="button" [disabled]="busy() || p.gold < item.price" [attr.aria-label]="'Acheter ' + item.name + ' pour ' + item.price + ' pièces d\\'or'" (click)="buy(item)"><app-icon name="coin" /> {{ item.price }}</button>
                @if (item.id === 'elixir') {
                  <button class="btn small ghost" type="button" [disabled]="busy() || p.doubleXpArmed || !p.inventory['elixir']" (click)="drink()">{{ p.doubleXpArmed ? 'Actif' : 'Boire' }}</button>
                }
              </div>
            </li>
          }
        </ul>
        <a class="card frame row" routerLink="/gifts"><app-icon name="chest" /><span><strong>Coffres</strong><small>Une carte à collectionner dans chacun, à partir de 150 or</small></span><app-icon name="right" /></a>
        <p class="muted">L'or se gagne en fermant des portails, avec la quête du jour et les titres.</p>
      </main>
    }
  `,
})
export class Shop {
  protected readonly store = inject(GameStore);
  private readonly api = inject(Api);
  private readonly audio = inject(AudioFx);
  protected readonly items = signal<ShopItem[]>([]);
  protected readonly busy = signal(false);

  constructor() {
    this.api.shop().then((i) => this.items.set(i), (e) => this.store.notify(errorMessage(e)));
  }

  protected async buy(item: ShopItem): Promise<void> {
    this.busy.set(true);
    if (await this.store.update(() => this.api.buy(item.id))) this.audio.play('win');
    this.busy.set(false);
  }

  protected async drink(): Promise<void> {
    this.busy.set(true);
    if (await this.store.update(() => this.api.useElixir())) {
      this.audio.play('level');
      this.store.notify('Élixir actif : XP doublée au prochain portail.');
    }
    this.busy.set(false);
  }
}
