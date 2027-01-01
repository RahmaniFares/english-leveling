import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { GameStore } from '../core/game-store';
import { Courses, UNIT_KINDS } from '../core/models';
import { Icon } from '../shared/icon';

@Component({
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page courses">
      <h1 class="display">Cours TOEIC</h1>
      @if (data(); as d) {
        <section class="toolbox" aria-label="Entraînements">
          <a class="card frame row" [class.boss]="!d.placed" [class.last]="d.placed" routerLink="/training/placement">
            <span><strong>Test de niveau</strong><small>{{ d.placed ? 'Pour refaire le point' : 'Commence ici : 24 questions pour trouver ton cours' }}</small></span><app-icon name="right" /></a>
          <a class="card frame row" routerLink="/training/words">
            <span><strong>Mots du jour</strong><small>{{ d.knownWords }} / {{ d.totalWords }} mots rencontrés</small></span>
            @if (d.dueWords) { <span class="count">[{{ d.dueWords }}]</span> } @else { <app-icon name="right" /> }</a>
          <a class="card frame row" routerLink="/training/simulation">
            <span><strong>Simulation TOEIC</strong><small>Un quart d'examen chronométré, tous niveaux</small></span><app-icon name="right" /></a>
        </section>
        @if (d.simulations.length) {
          <section><h2 class="display">Tes simulations</h2>
            <ul class="simulations">
              @for (s of d.simulations.slice(-5).reverse(); track $index) {
                <li class="card frame"><small>{{ day(s.date) }}</small>
                  <span>Écoute <b>{{ s.listening }} %</b></span><span>Lecture <b>{{ s.reading }} %</b></span></li>
              }
            </ul></section>
        }
        <div class="rank-tabs" role="group" aria-label="Niveau du cours">
          @for (c of d.courses; track c.rank) {
            <button type="button" class="display" [attr.aria-pressed]="c.rank === course()?.rank" [attr.aria-label]="'Rang ' + c.rank + ', ' + c.title" (click)="store.courseRank.set(c.rank)">{{ c.rank }}</button>
          }
        </div>
        @if (course(); as c) {
          <section class="course-head card frame">
            <div><h2 class="display">{{ c.title }}</h2><p>{{ c.intro }}</p></div>
            <p class="target"><small>Objectif TOEIC</small><strong class="display">{{ c.target }}</strong><small>{{ c.cefr }}</small></p>
            <div class="bar" role="progressbar" aria-label="Unités réussies" [attr.aria-valuenow]="c.done" aria-valuemin="0" [attr.aria-valuemax]="c.units.length"><i [style.transform]="'scaleX(' + c.done / c.units.length + ')'"></i></div>
            <small>{{ c.done }} / {{ c.units.length }} unités réussies</small>
          </section>
          @if (d.mistakes) {
            <a class="card frame row danger" routerLink="/training/review">
              <span><strong>Révision</strong><small>Tes erreurs, jusqu'à les réussir</small></span><span class="count">[{{ d.mistakes }}]</span>
            </a>
          }
          <ol class="units">
            @for (u of c.units; track u.id) {
              <li><a class="card frame row" [class.boss]="u.kind === 'exam'" [routerLink]="['/courses', u.id]">
                <app-icon [name]="kinds[u.kind].icon" />
                <span class="unit-name"><strong>{{ u.title }}</strong><small>{{ kinds[u.kind].label }}, {{ u.questions }} questions</small></span>
                @if (u.done) { <span class="count"><app-icon name="check" /><span class="sr-only">Réussi,</span> {{ u.best }} %</span> }
                @else if (u.best !== null) { <span class="count muted">{{ u.best }} %</span> }
              </a></li>
            }
          </ol>
        }
      }
    </main>
  `,
})
export class CoursesPage {
  protected readonly store = inject(GameStore);
  protected readonly kinds = UNIT_KINDS;
  protected day = (date: string) => new Date(date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  protected readonly data = signal<Courses | null>(null);
  protected readonly course = computed(() => this.data()?.courses.find((c) => c.rank === this.store.courseRank()));

  constructor() {
    inject(Api).courses().then(
      (d) => {
        if (!this.store.courseRank()) this.store.courseRank.set(d.suggested);
        this.data.set(d);
      },
      (e) => this.store.notify(errorMessage(e)));
  }
}
