import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { GameStore } from '../core/game-store';
import { Goal, Mode } from '../core/models';
import { HunterBar } from '../shared/hunter-bar';
import { Icon } from '../shared/icon';

@Component({
  imports: [RouterLink, HunterBar, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.player(); as p) {
      <main class="page home">
        <h1 class="sr-only">Quêtes</h1>
        <app-hunter-bar />
        @if (p.notice) {
          <section class="card frame notice" role="alert">
            <p>{{ p.notice }}</p>
            <button class="btn small" type="button" (click)="dismiss()">Compris</button>
          </section>
        }
        @if (store.unfinished(); as u) {
          <a class="card frame row notice-row" [routerLink]="u.url"><span><strong>{{ u.title }}</strong><small>Interrompu, reprends où tu en étais</small></span><span class="btn small">Reprendre</span></a>
        }
        @if (p.statPoints) {
          <a class="card frame row notice-row" routerLink="/profile"><span><strong>Points à répartir</strong><small>Plus d'XP, de PV, de temps ou d'indices</small></span><span class="count">[{{ p.statPoints }}]</span></a>
        }
        @if (p.giftReady || p.chests) {
          <a class="card frame row notice-row treasure" routerLink="/gifts"><app-icon name="gift" /><span><strong>{{ p.giftReady ? 'Ton cadeau du jour est arrivé' : p.chests > 1 ? p.chests + ' coffres à ouvrir' : 'Un coffre à ouvrir' }}</strong><small>{{ p.giftReady && p.chests ? 'Et ' + p.chests + ' coffre' + (p.chests > 1 ? 's' : '') + ' à ouvrir' : 'Or, objets et cartes à collectionner' }}</small></span><span class="btn small">Voir</span></a>
        }
        <section class="trials" aria-label="Épreuves">
          @for (t of trials; track t.mode) {
            <button class="card frame" type="button" [disabled]="busy()" (click)="start(t.mode)"><app-icon [name]="t.icon" /><strong>{{ t.name }}</strong><small>{{ t.detail }}</small></button>
          }
        </section>
        <div class="home-grid">
          <div class="stack-lg">
            <section>
              <button class="section-title" type="button" (click)="store.questOpen.set(true)">
                <h2 class="display">Quête du jour</h2><app-icon name="right" />
              </button>
              <button class="card frame row" type="button" (click)="store.questOpen.set(true)">
                <span><strong>{{ p.quest.name }}</strong><small>{{ p.quest.goals.length }} objectifs</small></span>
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
                      <span><strong>{{ goal.name }}</strong><small>Quête quotidienne</small></span>
                      <span class="count">[{{ goal.progress }} / {{ goal.target }}]</span>
                    </button>
                  }
                </div>
              </section>
            }
            @if (done().length) {
              <section>
                <h2 class="display">Terminé</h2>
                <div class="stack">
                  @for (goal of done(); track goal.id) {
                    <div class="card frame row faded">
                      <span><strong>{{ goal.name }}</strong><small>Quête quotidienne</small></span>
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
                <strong class="display">Un portail s'est ouvert</strong>
                <span>Rang {{ p.rank }}, choisis ton combat</span>
                <span class="btn small">Entrer</span>
              </span>
            </a>
            <a class="card frame row" routerLink="/courses">
              <span><strong>Objectif TOEIC</strong><small>Cours, écoute, lecture et tests blancs</small></span><app-icon name="right" />
            </a>
            <a class="card frame row" routerLink="/training/words">
              <span><strong>Mots du jour</strong><small>{{ p.dueWords ? 'Vocabulaire TOEIC à revoir' : 'Douze mots du TOEIC' }}</small></span>
              @if (p.dueWords) { <span class="count">[{{ p.dueWords }}]</span> } @else { <app-icon name="right" /> }
            </a>
            <section class="card frame exam">
              @if (p.exam.passed) {
                <strong>Tous les boss sont tombés</strong>
                <small>Tu es au sommet. Continue d'agrandir ton armée.</small>
              } @else {
                <span><strong>Examen de rang {{ p.exam.rank }}</strong><small>{{ p.exam.bossName }}{{ p.exam.nextRank ? ', pour passer rang ' + p.exam.nextRank : '' }}</small></span>
                @if (p.exam.available) {
                  <button class="btn small" type="button" [disabled]="busy()" (click)="start('boss')">Affronter</button>
                } @else {
                  <span class="count"><app-icon name="lock" /> Niveau {{ p.exam.requiredLevel }}</span>
                }
              }
            </section>
            @if (p.dueVerbs) {
              <button class="card frame row danger" type="button" [disabled]="busy()" (click)="start('review')">
                <span><strong>Révision des verbes</strong><small>À revoir avant de les oublier</small></span>
                <span class="count">[{{ p.dueVerbs }}]</span>
              </button>
            }
            <section>
              <h2 class="display">Sept jours</h2>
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
  protected readonly store = inject(GameStore);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly trials: { mode: Mode; name: string; detail: string; icon: string }[] = [
    { mode: 'arcade', name: 'Surprise', detail: 'Tout mélangé', icon: 'dice' },
    { mode: 'rush', name: 'Course', detail: '60 secondes', icon: 'bolt' },
    { mode: 'tower', name: 'Tour', detail: 'Sans fin', icon: 'tower' },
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
    if (localStorage.getItem('questSeen') === today || !this.store.player()) return;
    localStorage.setItem('questSeen', today);
    this.store.questOpen.set(true);
  }

  protected weekday = (date: string) => new Date(date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'narrow' });
  protected dismiss = () => this.store.update(() => this.api.dismissNotice());
  protected train = (goal: Goal) => goal.id === 'training' ? this.router.navigateByUrl('/courses') : this.start(goal.id === 'gates' ? 'mixed' : (goal.id as Mode));

  protected async start(mode: Mode): Promise<void> {
    this.busy.set(true);
    await this.store.startBattle({ mode, rank: this.store.player()!.rank, tenseId: null });
    this.busy.set(false);
  }
}
