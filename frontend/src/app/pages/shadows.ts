import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { RANKS, Verb } from '../core/models';
import { HunterBar } from '../shared/hunter-bar';
import { Soldier } from '../shared/soldier';
import { SoldierIcon } from '../shared/soldier-icon';
import { Cue, Model3d } from '../three/model3d';

@Component({
  imports: [RouterLink, HunterBar, Model3d, Soldier, SoldierIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page shadows">
      <app-hunter-bar />
      <header class="army frame">
        <div><h1 class="display">Armée des ombres</h1>
          <p>Réussis un verbe jusqu'à 5 points de maîtrise : son ombre te rejoint.</p>
          <strong class="count">[{{ army().length }} / {{ verbs().length }}]</strong></div>
        @if (shown(); as v) {
          <figure class="viewer">
            <app-model3d model="soldier" [rank]="v.rank" [cue]="cue()"><app-soldier [rank]="v.rank" /></app-model3d>
            <figcaption><strong class="display">{{ v.base }}</strong><small>{{ v.soldier }}, {{ v.french[0] }}</small></figcaption>
          </figure>
        }
      </header>
      @if (army().length) {
        <ul class="soldiers">
          @for (v of army(); track v.id) {
            <li><button class="soldier frame" type="button" [attr.aria-pressed]="shown()?.id === v.id" (click)="select(v)" (pointerenter)="hovered.set(v.id)" (pointerleave)="hovered.set(null)" [attr.aria-label]="v.base + ', ' + v.french[0] + ', invoquer et écouter'">
              <app-soldier-icon [rank]="v.rank" [pose]="$index" [active]="shown()?.id === v.id || hovered() === v.id" [cue]="shown()?.id === v.id ? cue() : null" /><strong>{{ v.base }}</strong><span>{{ v.french[0] }}</span><small>{{ v.soldier }}</small>
            </button></li>
          }
        </ul>
      } @else if (loaded()) {
        <section class="card frame empty"><strong>Aucune ombre pour l'instant</strong>
          <p>Combats dans les portails : cinq bonnes réponses sur un même verbe suffisent.</p>
          <a class="btn small" routerLink="/gates">Aller aux portails</a></section>
      }
      @if (almost().length) {
        <section><h2 class="display">Bientôt à toi</h2>
          <ul class="stack two-cols">
            @for (v of almost(); track v.id) {
              <li class="card frame row"><span><strong>{{ v.base }}</strong><small>{{ v.french[0] }}</small></span><span class="count">[{{ v.mastery }} / 5]</span></li>
            }
          </ul></section>
      }
    </main>
  `,
})
export class Shadows {
  protected readonly audio = inject(AudioFx);
  protected readonly verbs = signal<Verb[]>([]);
  protected readonly loaded = computed(() => this.verbs().length > 0);
  protected readonly army = computed(() =>
    this.verbs().filter((v) => v.extracted).sort((a, b) => RANKS.indexOf(b.rank) - RANKS.indexOf(a.rank)));
  private readonly selected = signal<Verb | null>(null);
  protected readonly shown = computed(() => this.selected() ?? this.army()[0]);
  protected readonly hovered = signal<string | null>(null);
  protected readonly cue = signal<Cue>({ action: 'arise' });
  protected readonly almost = computed(() =>
    this.verbs().filter((v) => !v.extracted && v.mastery >= 2).sort((a, b) => b.mastery - a.mastery).slice(0, 10));

  protected select(verb: Verb): void {
    this.selected.set(verb);
    this.cue.set({ action: 'arise' });
    this.audio.speak('to ' + verb.base);
    scrollTo({ top: 0, behavior: 'smooth' });
  }

  constructor() {
    const store = inject(GameStore);
    inject(Api).verbs().then((v) => this.verbs.set(v), (e) => store.notify(errorMessage(e)));
  }
}
