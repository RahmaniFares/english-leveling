import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { LEARNING, tr } from '../core/lang';
import { Lesson, UNIT_KINDS } from '../core/models';
import { Icon } from '../shared/icon';

@Component({
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page lesson">
      @if (lesson(); as l) {
        <a class="back" routerLink="/courses"><app-icon name="right" /> {{ tr('Cours de rang', 'Course, rank') }} {{ l.rank }}</a>
        <header><p class="kicker">{{ kinds[l.kind].label }}</p><h1 class="display">{{ l.title }}</h1><p>{{ l.intro }}</p></header>
        @for (point of l.points; track point.title) {
          <section class="card frame point">
            <h2>{{ point.title }}</h2><p>{{ point.text }}</p>
            @for (e of point.examples; track e.text) {
              <div class="sample"><span><span [attr.lang]="target">{{ e.text }}</span><small>{{ e.meaning }}</small></span>
                @if (audio.canSpeak) { <button class="icon-btn" type="button" [attr.aria-label]="tr('Écouter : ', 'Listen: ') + e.text" (click)="audio.speak(e.text)"><app-icon name="sound" /></button> }
              </div>
            }
          </section>
        }
        @if (l.words.length) {
          <ul class="words">
            @for (w of l.words; track w.text) {
              <li class="card frame sample"><span><strong [attr.lang]="target">{{ w.text }}</strong> <b>{{ w.meaning }}</b><small [attr.lang]="target">{{ w.example }}</small></span>
                @if (audio.canSpeak) { <button class="icon-btn" type="button" [attr.aria-label]="tr('Écouter : ', 'Listen: ') + w.text" (click)="audio.speak(w.text + '. ' + w.example)"><app-icon name="sound" /></button> }
              </li>
            }
          </ul>
        }
        @if (l.trap) { <p class="card frame danger"><strong>{{ tr('Le piège du TOEIC', 'Watch out') }}</strong><br />{{ l.trap }}</p> }
        @if (l.kind === 'exam') {
          <p class="card frame">{{ tr('Chronomètre, une seule écoute par enregistrement et aucune correction avant la fin. Il faut 70 % de bonnes réponses pour réussir.', 'Timed, each recording is played only once, and there is no correction before the end. You need 70% right answers to pass.') }}</p>
        }
        <div class="lesson-actions">
          <a class="btn" [routerLink]="['/training', l.id]">{{ l.kind === 'exam' ? tr('Commencer le test', 'Start the test') : tr("S'entraîner", 'Train') }}</a>
          @if (l.nextId) { <a class="btn ghost" [routerLink]="['/courses', l.nextId]">{{ tr('Unité suivante', 'Next unit') }}</a> }
        </div>
        @if (l.best !== null) { <p class="muted center">{{ tr('Meilleur résultat :', 'Best result:') }} {{ l.best }} %</p> }
      }
    </main>
  `,
})
export class LessonPage {
  protected readonly tr = tr;
  protected readonly target = LEARNING;
  readonly id = input.required<string>();
  private readonly api = inject(Api);
  private readonly store = inject(GameStore);
  private readonly router = inject(Router);
  protected readonly audio = inject(AudioFx);
  protected readonly kinds = UNIT_KINDS;
  protected readonly lesson = signal<Lesson | null>(null);

  constructor() {
    effect((onCleanup) => {
      const id = this.id();
      let stale = false;
      onCleanup(() => {
        stale = true;
        this.audio.stop();
      });
      this.api.lesson(id).then(
        (l) => {
          if (stale) return;
          this.store.courseRank.set(l.rank);
          this.lesson.set(l);
          scrollTo(0, 0);
        },
        (e) => {
          if (stale) return;
          this.store.notify(errorMessage(e));
          void this.router.navigateByUrl('/courses');
        });
    });
  }
}
