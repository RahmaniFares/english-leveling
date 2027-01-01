import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { GameStore } from '../core/game-store';
import { Icon } from './icon';
import { Modal } from './modal';

@Component({
  selector: 'app-quest-info',
  imports: [Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog appModal class="window frame" aria-labelledby="quest-title" (close)="close()" (click)="backdrop($event)">
      <button class="window-close" type="button" aria-label="Fermer" (click)="close()"><app-icon name="close" /></button>
      <header class="window-head">
        <span class="window-icon frame"><app-icon name="info" /></span>
        <h2 id="quest-title" class="frame display">Infos de quête</h2>
      </header>
      @if (quest(); as q) {
        <p class="window-text">[Quête quotidienne : <strong>{{ q.name }}</strong> {{ q.completed ? 'est accompli.' : 'est arrivé.' }}]</p>
        <h3 class="goal-title display">Objectif</h3>
        <ul class="goal-list">
          @for (goal of q.goals; track goal.id) {
            <li [class.done]="goal.progress >= goal.target">
              <span>{{ goal.name }}</span>
              <span class="count">[{{ goal.progress }} / {{ goal.target }}]</span>
              <span class="box" aria-hidden="true">@if (goal.progress >= goal.target) { <app-icon name="check" /> }</span>
            </li>
          }
        </ul>
        <p class="window-reward">Récompense : +{{ q.rewardXp }} XP, +{{ q.rewardGold }} or, +{{ q.rewardStatPoints }} points, 1 objet, 1 coffre de mana</p>
        @if (!q.completed) {
          <p class="window-text warn">ATTENTION : si la quête n'est pas terminée avant minuit, ta série retombe à zéro.</p>
          <p class="countdown" aria-label="Temps restant">{{ clock() }}</p>
        }
      }
    </dialog>
  `,
})
export class QuestInfo {
  private readonly store = inject(GameStore);
  protected readonly quest = computed(() => this.store.player()?.quest);
  private readonly openedAt = Date.now();
  private readonly now = signal(Date.now());
  protected readonly clock = computed(() => {
    const left = Math.max(0, (this.quest()?.secondsLeft ?? 0) - Math.floor((this.now() - this.openedAt) / 1000));
    return [left / 3600, (left / 60) % 60, left % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(' : ');
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected close(): void {
    this.store.questOpen.set(false);
  }

  protected backdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }
}
