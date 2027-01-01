import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { tr } from '../core/lang';
import { CHESTS, ChestInfo, Contract, Gifts, OpenedChest, RARITIES } from '../core/models';
import { CardView } from '../shared/card-view';
import { HunterBar } from '../shared/hunter-bar';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';
import { Cue, Model3d } from '../three/model3d';

/** Temps d'ouverture du couvercle avant de montrer le contenu. */
const REVEAL = 1100;

@Component({
  imports: [CardView, HunterBar, Icon, Modal, Model3d, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page gifts">
      <app-hunter-bar />
      <h1 class="display">{{ tr('Récompenses', 'Rewards') }}</h1>
      @if (gifts(); as g) {
        <section>
          <h2 class="display">{{ tr('Cadeau du jour', 'Daily gift') }}</h2>
          <ol class="calendar">
            @for (d of g.calendar; track d.day) {
              <li class="card frame" [class.claimed]="d.claimed" [class.today]="d.today && !d.claimed">
                <small>{{ tr('Jour', 'Day') }} {{ d.day }}</small><app-icon [name]="d.claimed ? 'check' : d.icon" /><span>{{ d.label }}</span>
              </li>
            }
          </ol>
          @if (g.giftReady) { <button class="btn" type="button" [disabled]="busy()" (click)="claimDaily()">{{ tr('Prendre le cadeau', 'Claim the gift') }}</button> }
          <p class="muted">{{ g.giftReady ? tr('Un jour manqué ne fait rien perdre : tu reprends à la case suivante.', 'A missed day costs nothing: you carry on from the next square.') : tr('Déjà pris. Le prochain arrive demain.', 'Already claimed. The next one comes tomorrow.') }}</p>
        </section>

        <section>
          <h2 class="display">{{ tr('Coffres', 'Chests') }}</h2>
          <ul class="chests">
            @for (c of g.chests; track c.id) {
              <li class="card frame chest" [class]="'chest-' + c.id">
                <app-icon name="chest" /><strong>{{ c.name }}</strong><span class="count">[{{ c.owned }}]</span>
                <small>{{ c.contents }}</small>
                <details><summary>{{ tr('Chances de carte', 'Card odds') }}</summary>
                  <ul>@for (r of rarities; track r.id) { @if (c.odds[r.id]) { <li [class]="'rarity-' + r.id"><span>{{ r.name }}</span><b>{{ c.odds[r.id] }} %</b></li> } }</ul></details>
                <div class="item-actions">
                  <button class="btn small" type="button" [disabled]="busy() || !c.owned" (click)="choose(c)">{{ tr('Ouvrir', 'Open') }}</button>
                  <button class="btn small ghost" type="button" [disabled]="busy() || (store.player()?.gold ?? 0) < c.price" [attr.aria-label]="tr('Acheter ', 'Buy ') + c.name + tr(' pour ', ' for ') + c.price + tr(' pièces d\\'or', ' gold')" (click)="buy(c)"><app-icon name="coin" /> {{ c.price }}</button>
                </div>
              </li>
            }
          </ul>
          <a class="card frame row" routerLink="/cards"><app-icon name="cards" /><span><strong>{{ tr('Collection de cartes', 'Card collection') }}</strong><small>{{ g.dueCards ? g.dueCards + tr(' à revoir', ' to review') : tr('Expressions anglaises utiles', 'Useful French expressions') }}</small></span><span class="count">[{{ g.cards }} / {{ g.totalCards }}]</span></a>
        </section>

        <div class="home-grid">
          <section>
            <h2 class="display">{{ tr('Contrats du jour', 'Daily contracts') }}</h2>
            <div class="stack">
              @for (c of g.contracts; track c.id) {
                <button class="card frame row" type="button" [class.faded]="c.done" [disabled]="busy() || c.done" (click)="play(c)">
                  <i class="fill" [style.transform]="'scaleX(' + c.progress / c.target + ')'"></i>
                  <span><strong>{{ c.name }}</strong><small>{{ c.done ? tr('Rempli', 'Completed') : chests[c.chest].name }}</small></span><span class="count">[{{ c.progress }} / {{ c.target }}]</span>
                </button>
              }
            </div>
          </section>
          <section>
            <h2 class="display">{{ tr('Cette semaine', 'This week') }}</h2>
            <div class="stack">
              @for (w of g.week; track w.days) {
                <div class="card frame row" [class.faded]="w.claimed"><i class="fill" [style.transform]="'scaleX(' + min(1, g.activeDays / w.days) + ')'"></i>
                  <span><strong>{{ w.days }} {{ tr('jours joués', 'days played') }}</strong><small>{{ chests[w.chest].name }}</small></span>
                  @if (w.ready && !w.claimed) { <button class="btn small" type="button" [disabled]="busy()" (click)="claimWeek(w.days)">{{ tr('Prendre', 'Claim') }}</button> }
                  @else { <span class="count">[{{ min(w.days, g.activeDays) }} / {{ w.days }}]</span> }
                </div>
              }
            </div>
          </section>
        </div>
      }
      @if (current(); as c) {
        <dialog appModal class="announce opening" [class]="'chest-' + c.id" aria-labelledby="chest-title" (cancel)="$event.preventDefault(); close()">
          <h2 id="chest-title" class="display">{{ c.name }}</h2>
          <app-model3d class="chest-stage" [class.small]="content()" model="chest" [rank]="c.rank" [cue]="cue()"><app-icon name="chest" /></app-model3d>
          @if (content(); as o) {
            <app-card-view class="reveal" [card]="o.card" />
            <p class="card-state">{{ o.isNew ? tr('Nouvelle carte !', 'New card!') : tr('Déjà dans ta collection : +', 'Already in your collection: +') + o.refund + tr(' or', ' gold') }}</p>
            <p class="loot-line"><span><app-icon name="coin" /> +{{ o.gold }}</span>@for (item of o.items; track $index) { <span><app-icon name="elixir" /> {{ item }}</span> }</p>
            <div class="tools">
              @if (left(c) > 0) { <button class="btn" type="button" [disabled]="busy()" (click)="choose(c)">{{ tr('Ouvrir le suivant', 'Open the next one') }} ({{ left(c) }})</button> }
              <button class="btn" [class.ghost]="left(c) > 0" type="button" (click)="close()">{{ tr('Continuer', 'Continue') }}</button>
            </div>
          } @else {
            <button class="btn" type="button" [disabled]="busy()" (click)="open(c)">{{ tr('Ouvrir', 'Open') }}</button>
          }
        </dialog>
      }
    </main>
  `,
})
export class GiftsPage {
  protected readonly tr = tr;
  protected readonly store = inject(GameStore);
  private readonly api = inject(Api);
  private readonly audio = inject(AudioFx);
  protected readonly gifts = signal<Gifts | null>(null);
  protected readonly busy = signal(false);
  protected readonly current = signal<ChestInfo | null>(null);
  protected readonly content = signal<OpenedChest | null>(null);
  protected readonly cue = signal<Cue | null>(null);
  protected readonly chests = CHESTS;
  protected readonly rarities = RARITIES;
  protected readonly min = Math.min;

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.gifts.set(await this.api.gifts());
    } catch (error) {
      this.store.notify(errorMessage(error));
    }
    await this.store.refresh();
  }

  /** Exécute une action, puis recharge la page de récompenses. */
  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
    } catch (error) {
      this.store.notify(errorMessage(error));
    }
    await this.load();
    this.busy.set(false);
  }

  protected claimDaily = () => this.run(async () => {
    const reward = await this.api.claimDaily();
    this.audio.play('win');
    this.store.notify(tr('Reçu : ', 'Received: ') + reward.label);
  });

  protected claimWeek = (days: number) => this.run(async () => {
    const reward = await this.api.claimWeek(days);
    this.audio.play('win');
    this.store.notify(tr('Reçu : ', 'Received: ') + reward.label);
  });

  protected buy = (chest: ChestInfo) => this.run(async () => {
    await this.api.buyChest(chest.id);
    this.audio.play('win');
  });

  protected left = (chest: ChestInfo) => this.gifts()?.chests.find((c) => c.id === chest.id)?.owned ?? 0;

  protected choose(chest: ChestInfo): void {
    // Un nouvel objet : la scène repart d'un coffre fermé.
    this.current.set(null);
    this.content.set(null);
    this.cue.set({ action: 'arise' });
    setTimeout(() => this.current.set(chest));
  }

  protected open = (chest: ChestInfo) => this.run(async () => {
    const content = await this.api.openChest(chest.id);
    this.cue.set({ action: 'open' });
    this.audio.play('chest');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise((resolve) => setTimeout(resolve, REVEAL));
    this.content.set(content);
    this.audio.speak(content.card.text!);
  });

  protected close(): void {
    if (this.busy() && !this.content()) return;
    const events = this.content()?.events ?? [];
    this.current.set(null);
    this.content.set(null);
    this.store.announce(events);
  }

  protected async play(contract: Contract): Promise<void> {
    this.busy.set(true);
    await this.store.startBattle({ mode: contract.mode, rank: this.store.player()!.rank, tenseId: null });
    this.busy.set(false);
  }
}
