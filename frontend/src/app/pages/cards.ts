import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { LEARNING, tr } from '../core/lang';
import { Card, CardAnswer, CardChallenge, RARITIES } from '../core/models';
import { CardView } from '../shared/card-view';
import { HunterBar } from '../shared/hunter-bar';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';

@Component({
  imports: [CardView, HunterBar, Icon, Modal, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page cards">
      <app-hunter-bar />
      <a class="back" routerLink="/gifts"><app-icon name="right" /> {{ tr('Récompenses', 'Rewards') }}</a>
      <h1 class="display">Collection</h1>
      @if (cards().length) {
        <button class="card frame row" type="button" [disabled]="busy() || !due()" (click)="ask()">
          <app-icon name="cards" /><span><strong>{{ tr('Défi des cartes', 'Card challenge') }}</strong><small>{{ due() ? tr('Retrouve le sens pour ancrer tes cartes', 'Find the meaning to make your cards stick') : owned() ? tr('Rien à revoir : reviens demain', 'Nothing to review: come back tomorrow') : tr('Ouvre un coffre pour trouver ta première carte', 'Open a chest to find your first card') }}</small></span><span class="count">[{{ due() }}]</span>
        </button>
        @for (g of groups(); track g.id) {
          <section [class]="'rarity-' + g.id"><h2 class="display">{{ g.name }} <small>[{{ g.found }} / {{ g.cards.length }}]</small></h2>
            <div class="album">@for (c of g.cards; track c.id) { <app-card-view [card]="c" /> }</div></section>
        }
      }
      @if (challenge(); as q) {
        <dialog appModal class="window frame" [class]="'rarity-' + q.rarity" aria-labelledby="card-ask" (close)="stop()">
          <button class="window-close" type="button" [attr.aria-label]="tr('Fermer', 'Close')" (click)="stop()"><app-icon name="close" /></button>
          <p class="window-text muted">{{ tr('Que veut dire cette expression ?', 'What does this expression mean?') }}</p>
          <h2 id="card-ask" class="ask-card display" [attr.lang]="target">{{ q.text }}</h2>
          <div class="stack choices one">
            @for (choice of q.choices; track choice) {
              <button class="card frame" type="button" [disabled]="busy() || !!answer()" [class.right]="answer()?.card?.meaning === choice" [class.wrong]="answer() && !answer()!.correct && picked() === choice" (click)="reply(choice)"><span>{{ choice }}</span></button>
            }
          </div>
          @if (answer(); as a) {
            <p class="window-text" role="status"><strong>{{ a.correct ? '+' + a.xp + ' XP' : tr('Elle reviendra', 'It will come back') }}</strong><br /><span [attr.lang]="target">{{ a.card.example }}</span></p>
            <button class="btn" type="button" [disabled]="busy()" (click)="a.left ? ask(q.cardId) : stop()">{{ a.left ? tr('Suivante (', 'Next (') + a.left + ')' : tr('Terminer', 'Finish') }}</button>
          }
        </dialog>
      }
    </main>
  `,
})
export class CardsPage {
  protected readonly tr = tr;
  protected readonly target = LEARNING;
  private readonly api = inject(Api);
  private readonly store = inject(GameStore);
  private readonly audio = inject(AudioFx);
  protected readonly cards = signal<Card[]>([]);
  protected readonly busy = signal(false);
  protected readonly challenge = signal<CardChallenge | null>(null);
  protected readonly answer = signal<CardAnswer | null>(null);
  protected readonly picked = signal('');
  protected readonly due = computed(() => this.cards().filter((c) => c.due).length);
  protected readonly owned = computed(() => this.cards().some((c) => c.text));
  protected readonly groups = computed(() => [...RARITIES].reverse().map((r) => {
    const cards = this.cards().filter((c) => c.rarity === r.id).sort((a, b) => Number(!!b.text) - Number(!!a.text));
    return { ...r, cards, found: cards.filter((c) => c.text).length };
  }));

  constructor() {
    void this.run(async () => this.cards.set(await this.api.cards()));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
    } catch (error) {
      this.store.notify(errorMessage(error));
    }
    this.busy.set(false);
  }

  protected ask = (after?: string) => this.run(async () => {
    this.challenge.set(await this.api.cardChallenge(after));
    this.answer.set(null);
    this.audio.speak(this.challenge()!.text);
  });

  protected reply = (choice: string) => this.run(async () => {
    const answer = await this.api.answerCard(this.challenge()!.cardId, choice);
    this.picked.set(choice);
    this.answer.set(answer);
    this.audio.play(answer.correct ? 'hit' : 'miss');
    this.store.announce(answer.events);
  });

  protected stop(): void {
    this.challenge.set(null);
    this.answer.set(null);
    void this.run(async () => this.cards.set(await this.api.cards()));
    void this.store.refresh();
  }
}
