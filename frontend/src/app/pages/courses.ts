import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { GameStore } from '../core/game-store';
import { LEARNING, LOCALE, tr } from '../core/lang';
import { Courses, UNIT_KINDS } from '../core/models';
import { Icon } from '../shared/icon';

@Component({
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page courses">
      <h1 class="display">{{ tr('Cours TOEIC', 'TCF courses') }}</h1>
      @if (data(); as d) {
        <section class="toolbox" [attr.aria-label]="tr('Entraînements', 'Training')">
          <a class="card frame row" [class.boss]="!d.placed" [class.last]="d.placed" routerLink="/training/placement">
            <span><strong>{{ tr('Test de niveau', 'Placement test') }}</strong><small>{{ d.placed ? tr('Pour refaire le point', 'To see where you stand') : tr('Commence ici : 24 questions pour trouver ton cours', 'Start here: 24 questions to find your course') }}</small></span><app-icon name="right" /></a>
          <a class="card frame row" routerLink="/training/words">
            <span><strong>{{ tr('Mots du jour', 'Words of the day') }}</strong><small>{{ d.knownWords }} / {{ d.totalWords }} {{ tr('mots rencontrés', 'words met') }}</small></span>
            @if (d.dueWords) { <span class="count">[{{ d.dueWords }}]</span> } @else { <app-icon name="right" /> }</a>
          <a class="card frame row" routerLink="/training/simulation">
            <span><strong>{{ tr('Simulation TOEIC', 'TCF simulation') }}</strong><small>{{ tr("Un quart d'examen chronométré, tous niveaux", "A short timed exam, all levels") }}</small></span><app-icon name="right" /></a>
        </section>
        @if (d.simulations.length) {
          <section><h2 class="display">{{ tr('Tes simulations', 'Your simulations') }}</h2>
            <ul class="simulations">
              @for (s of d.simulations.slice(-5).reverse(); track $index) {
                <li class="card frame"><small>{{ day(s.date) }}</small>
                  <span>{{ tr('Écoute', 'Listening') }} <b>{{ s.listening }} %</b></span><span>{{ tr('Lecture', 'Reading') }} <b>{{ s.reading }} %</b></span></li>
              }
            </ul></section>
        }
        <div class="rank-tabs" role="group" [attr.aria-label]="tr('Niveau du cours', 'Course level')">
          @for (c of d.courses; track c.rank) {
            <button type="button" class="display" [attr.aria-pressed]="c.rank === course()?.rank" [attr.aria-label]="tr('Rang ', 'Rank ') + c.rank + ', ' + c.title" (click)="store.courseRank.set(c.rank)">{{ c.rank }}</button>
          }
        </div>
        @if (course(); as c) {
          <section class="course-head card frame">
            <div><h2 class="display">{{ c.title }}</h2><p>{{ c.intro }}</p></div>
            <p class="target"><small>{{ tr('Objectif TOEIC', 'TCF target') }}</small><strong class="display">{{ c.target }}</strong><small>{{ c.cefr }}</small></p>
            <div class="bar" role="progressbar" [attr.aria-label]="tr('Unités réussies', 'Units passed')" [attr.aria-valuenow]="c.done" aria-valuemin="0" [attr.aria-valuemax]="c.units.length"><i [style.transform]="'scaleX(' + c.done / c.units.length + ')'"></i></div>
            <small>{{ c.done }} / {{ c.units.length }} {{ tr('unités réussies', 'units passed') }}</small>
          </section>
          @if (d.mistakes) {
            <a class="card frame row danger" routerLink="/training/review">
              <span><strong>{{ tr('Révision', 'Review') }}</strong><small>{{ tr("Tes erreurs, jusqu'à les réussir", "Your mistakes, until you get them right") }}</small></span><span class="count">[{{ d.mistakes }}]</span>
            </a>
          }
          <ol class="units">
            @for (u of c.units; track u.id) {
              <li><a class="card frame row" [class.boss]="u.kind === 'exam'" [routerLink]="['/courses', u.id]">
                <app-icon [name]="kinds[u.kind].icon" />
                <span class="unit-name"><strong>{{ u.title }}</strong><small>{{ kinds[u.kind].label }}, {{ u.questions }} questions</small></span>
                @if (u.done) { <span class="count"><app-icon name="check" /><span class="sr-only">{{ tr('Réussi,', 'Passed,') }}</span> {{ u.best }} %</span> }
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
  protected readonly tr = tr;
  protected readonly target = LEARNING;
  protected readonly store = inject(GameStore);
  protected readonly kinds = UNIT_KINDS;
  protected day = (date: string) => new Date(date + 'T12:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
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
