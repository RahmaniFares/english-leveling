import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { GameStore } from '../core/game-store';
import { keyOf, LOCALE, tr } from '../core/lang';
import { Goal, Mode } from '../core/models';
import { HunterBar } from '../shared/hunter-bar';
import { Icon } from '../shared/icon';

@Component({
  imports: [RouterLink, HunterBar, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.player(); as p) {
      <main class="page home">
        <h1 class="sr-only">{{ tr('Quêtes', 'Quests') }}</h1>
        <app-hunter-bar />
        @if (p.notice) {
          <section class="card frame notice" role="alert">
            <p>{{ p.notice }}</p>
            <button class="btn small" type="button" (click)="dismiss()">{{ tr('Compris', 'Got it') }}</button>
          </section>
        }
        @if (store.unfinished(); as u) {
          <a class="card frame row notice-row" [routerLink]="u.url"><span><strong>{{ u.title }}</strong><small>{{ tr('Interrompu, reprends où tu en étais', 'Interrupted: pick up where you left off') }}</small></span><span class="btn small">{{ tr('Reprendre', 'Resume') }}</span></a>
        }
        @if (p.statPoints) {
          <a class="card frame row notice-row" routerLink="/profile"><span><strong>{{ tr('Points à répartir', 'Points to spend') }}</strong><small>{{ tr("Plus d'XP, de PV, de temps ou d'indices", "More XP, HP, time or hints") }}</small></span><span class="count">[{{ p.statPoints }}]</span></a>
        }
        @if (p.giftReady || p.chests) {
          <a class="card frame row notice-row treasure" routerLink="/gifts"><app-icon name="gift" /><span><strong>{{ p.giftReady ? tr('Ton cadeau du jour est arrivé', 'Your daily gift is here') : p.chests > 1 ? p.chests + tr(' coffres à ouvrir', ' chests to open') : tr('Un coffre à ouvrir', 'A chest to open') }}</strong><small>{{ p.giftReady && p.chests ? tr('Et ', 'And ') + p.chests + tr(' coffre', ' chest') + (p.chests > 1 ? 's' : '') + tr(' à ouvrir', ' to open') : tr('Or, objets et cartes à collectionner', 'Gold, items and cards to collect') }}</small></span><span class="btn small">{{ tr('Voir', 'View') }}</span></a>
        }
        <section class="trials" [attr.aria-label]="tr('Épreuves', 'Trials')">
          @for (t of trials; track t.mode) {
            <button class="card frame" type="button" [disabled]="busy()" (click)="start(t.mode)"><app-icon [name]="t.icon" /><strong>{{ t.name }}</strong><small>{{ t.detail }}</small></button>
          }
        </section>
        <div class="home-grid">
          <div class="stack-lg">
            <section>
              <button class="section-title" type="button" (click)="store.questOpen.set(true)">
                <h2 class="display">{{ tr('Quête du jour', 'Daily quest') }}</h2><app-icon name="right" />
              </button>
              <button class="card frame row" type="button" (click)="store.questOpen.set(true)">
                <span><strong>{{ p.quest.name }}</strong><small>{{ p.quest.goals.length }} {{ tr('objectifs', 'goals') }}</small></span>
                <span class="count">[{{ done().length }} / {{ p.quest.goals.length }}]</span>
              </button>
            </section>
            @if (todo().length) {
              <section>
                <h2 class="display">Plan</h2>
                <div class="stack">
                  @for (goal of todo(); track goal.id) {
                    <button class="card frame row" type="button" [disabled]="busy()" (click)="train(goal)">
                      <i class="fill" [style.transform]="'scaleX(' + goal.progress / goal.target + ')'"></i>
                      <span><strong>{{ goal.name }}</strong><small>{{ tr('Quête quotidienne', 'Daily quest') }}</small></span>
                      <span class="count">[{{ goal.progress }} / {{ goal.target }}]</span>
                    </button>
                  }
                </div>
              </section>
            }
            @if (done().length) {
              <section>
                <h2 class="display">{{ tr('Terminé', 'Done') }}</h2>
                <div class="stack">
                  @for (goal of done(); track goal.id) {
                    <div class="card frame row faded">
                      <span><strong>{{ goal.name }}</strong><small>{{ tr('Quête quotidienne', 'Daily quest') }}</small></span>
                      <span class="count">[{{ goal.target }} / {{ goal.target }}]</span>
                    </div>
                  }
                </div>
              </section>
            }
          </div>
          <div class="stack-lg">
            <a class="hero-card frame" routerLink="/gates">
              <span class="hero-copy">
                <strong class="display">{{ tr("Un portail s'est ouvert", "A gate has opened") }}</strong>
                <span>{{ tr('Rang', 'Rank') }} {{ p.rank }}, {{ tr('choisis ton combat', 'choose your fight') }}</span>
                <span class="btn small">{{ tr('Entrer', 'Enter') }}</span>
              </span>
            </a>
            <a class="card frame row" routerLink="/courses">
              <span><strong>{{ tr('Objectif TOEIC', 'Aim for the TCF') }}</strong><small>{{ tr('Cours, écoute, lecture et tests blancs', 'Lessons, listening, reading and mock tests') }}</small></span><app-icon name="right" />
            </a>
            <a class="card frame row" routerLink="/training/words">
              <span><strong>{{ tr('Mots du jour', 'Words of the day') }}</strong><small>{{ p.dueWords ? tr('Vocabulaire TOEIC à revoir', 'Vocabulary to review') : tr('Douze mots du TOEIC', 'Twelve words for the TCF') }}</small></span>
              @if (p.dueWords) { <span class="count">[{{ p.dueWords }}]</span> } @else { <app-icon name="right" /> }
            </a>
            <section class="card frame exam">
              @if (p.exam.passed) {
                <strong>{{ tr('Tous les boss sont tombés', 'Every boss has fallen') }}</strong>
                <small>{{ tr("Tu es au sommet. Continue d'agrandir ton armée.", "You are at the top. Keep growing your army.") }}</small>
              } @else {
                <span><strong>{{ tr('Examen de rang', 'Exam for rank') }} {{ p.exam.rank }}</strong><small>{{ p.exam.bossName }}{{ p.exam.nextRank ? tr(', pour passer rang ', ', to reach rank ') + p.exam.nextRank : '' }}</small></span>
                @if (p.exam.available) {
                  <button class="btn small" type="button" [disabled]="busy()" (click)="start('boss')">{{ tr('Affronter', 'Fight') }}</button>
                } @else {
                  <span class="count"><app-icon name="lock" /> {{ tr('Niveau', 'Level') }} {{ p.exam.requiredLevel }}</span>
                }
              }
            </section>
            @if (p.dueVerbs) {
              <button class="card frame row danger" type="button" [disabled]="busy()" (click)="start('review')">
                <span><strong>{{ tr('Révision des verbes', 'Verb review') }}</strong><small>{{ tr('À revoir avant de les oublier', 'See them again before you forget') }}</small></span>
                <span class="count">[{{ p.dueVerbs }}]</span>
              </button>
            }
            <section>
              <h2 class="display">{{ tr('Sept jours', 'Seven days') }}</h2>
              <ol class="week">
                @for (day of p.week; track day.date) {
                  <li [class.on]="day.xp"><span>{{ weekday(day.date) }}</span><strong>{{ day.xp || '–' }}</strong><small>XP</small></li>
                }
              </ol>
            </section>
          </div>
        </div>
      </main>
    }
  `,
})
export class Home {
  protected readonly tr = tr;
  protected readonly store = inject(GameStore);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly trials: { mode: Mode; name: string; detail: string; icon: string }[] = [
    { mode: 'arcade', name: 'Surprise', detail: tr('Tout mélangé', 'All mixed'), icon: 'dice' },
    { mode: 'rush', name: tr('Course', 'Race'), detail: tr('60 secondes', '60 seconds'), icon: 'bolt' },
    { mode: 'tower', name: tr('Tour', 'Tower'), detail: tr('Sans fin', 'Endless'), icon: 'tower' },
  ];
  private readonly goals = computed(() => this.store.player()?.quest.goals ?? []);
  protected readonly todo = computed(() => this.goals().filter((g) => g.progress < g.target));
  protected readonly done = computed(() => this.goals().filter((g) => g.progress >= g.target));

  constructor() {
    void this.arrive();
  }

  /** Comme dans le Système : la quête s'affiche toute seule à la première visite du jour. */
  private async arrive(): Promise<void> {
    void this.store.findUnfinished();
    await this.store.refresh();
    const today = new Date().toDateString();
    if (localStorage.getItem(keyOf('questSeen')) === today || !this.store.player()) return;
    localStorage.setItem(keyOf('questSeen'), today);
    this.store.questOpen.set(true);
  }

  protected weekday = (date: string) => new Date(date + 'T12:00').toLocaleDateString(LOCALE, { weekday: 'narrow' });
  protected dismiss = () => this.store.update(() => this.api.dismissNotice());
  protected train = (goal: Goal) => goal.id === 'training' ? this.router.navigateByUrl('/courses') : this.start(goal.id === 'gates' ? 'mixed' : (goal.id as Mode));

  protected async start(mode: Mode): Promise<void> {
    this.busy.set(true);
    await this.store.startBattle({ mode, rank: this.store.player()!.rank, tenseId: null });
    this.busy.set(false);
  }
}
