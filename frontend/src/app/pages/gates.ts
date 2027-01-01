import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { Gate, Mode, RankId } from '../core/models';
import { HunterBar } from '../shared/hunter-bar';
import { Icon } from '../shared/icon';
import { Cue, Model3d } from '../three/model3d';

const HELP: Record<RankId, string> = {
  E: 'Choix multiples, formule affichée, sans chrono.',
  D: 'Choix et réponses écrites, premières négations.',
  C: 'Surtout écrit. Questions et négations, plus de formule.',
  B: 'Tout est écrit. Conditionnel et plus-que-parfait.',
  A: 'Verbes rares, temps composés, chrono serré.',
  S: 'Les 14 temps, les verbes les plus durs, aucune pitié.',
};

@Component({
  imports: [HunterBar, Icon, Model3d],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page gates">
      <app-hunter-bar />
      <h1 class="display">Portails</h1>
      @if (gate(); as g) {
        <div class="rank-tabs" role="group" aria-label="Difficulté">
          @for (item of gates(); track item.rank) {
            <button type="button" class="display" [class.locked]="!item.unlocked" [attr.aria-pressed]="item.rank === g.rank"
              [attr.aria-label]="item.label + (item.unlocked ? '' : ', scellé')" (click)="select(item.rank)">{{ item.rank }}</button>
          }
        </div>
        <div class="gate-grid">
          <section class="portal-box" [class.entering]="busy()">
            <div class="gate-stage" aria-hidden="true">
              <app-model3d model="portal" [rank]="g.rank" [sealed]="!g.unlocked" [cue]="busy() ? enterCue : null">
                <div class="portal" [class.sealed]="!g.unlocked" [style.--speed]="speeds[g.rank]"><i></i><i></i><i></i></div>
              </app-model3d>
              <b class="display">{{ g.rank }}</b>
            </div>
            <h2 class="display">{{ g.gateName }}</h2>
            <p>{{ help[g.rank] }}</p>
            <ul class="facts">
              <li>{{ g.questions }} questions</li>
              <li>{{ g.seconds ? g.seconds + ' s' : 'Sans chrono' }}</li>
              <li>{{ g.xp }} XP par coup</li>
            </ul>
          </section>
          @if (g.unlocked) {
            <section class="stack">
              @for (mode of special; track mode.id) {
                <button class="card frame row special" type="button" [disabled]="busy()" (click)="enter(mode.id)">
                  <app-icon [name]="mode.icon" /><span><strong>{{ mode.name }}</strong><small>{{ mode.detail }}</small></span><app-icon name="right" />
                </button>
              }
              <details class="exercises">
                <summary class="card frame row"><span><strong>Choisir un exercice</strong><small>{{ modes().length }} façons de t'entraîner</small></span><app-icon name="right" /></summary>
                <div class="stack">
              @for (mode of modes(); track mode.id) {
                <button class="card frame row" type="button" [disabled]="busy()" (click)="enter(mode.id)">
                  <span><strong>{{ mode.name }}</strong><small>{{ mode.detail }}</small></span><app-icon name="right" />
                </button>
              }
                </div>
              </details>
              <div class="card frame conj">
                <span><strong>Conjugaison</strong><small>Un verbe, un temps : écris la bonne forme</small></span>
                <label class="sr-only" for="tense">Temps à travailler</label>
                <select id="tense" class="field" [value]="tense()" (change)="tense.set($any($event.target).value)">
                  <option value="">Tous les temps du rang</option>
                  @for (t of g.tenses; track t.id) { <option [value]="t.id">{{ t.name }} ({{ t.nameFr }})</option> }
                </select>
                <button class="btn small" type="button" [disabled]="busy()" (click)="enter('conjugation')">Entrer</button>
              </div>
              <button class="card frame row boss" type="button" [disabled]="busy() || !g.bossAvailable" (click)="enter('boss')">
                <span><strong>{{ g.bossName }}</strong><small>Boss, {{ g.bossHp }} PV{{ g.bossDefeated ? ', déjà vaincu' : '' }}</small></span>
                @if (g.bossAvailable) { <app-icon name="swords" /> } @else { <span class="count"><app-icon name="lock" /> Niveau {{ g.bossLevel }}</span> }
              </button>
            </section>
          } @else {
            <section class="card frame sealed-note">
              <app-icon name="lock" />
              <strong>Portail scellé</strong>
              <p>Bats « {{ previousBoss() }} » pour atteindre le rang {{ g.rank }}.</p>
            </section>
          }
        </div>
      }
    </main>
  `,
})
export class Gates {
  private readonly api = inject(Api);
  private readonly store = inject(GameStore);
  private readonly audio = inject(AudioFx);
  protected readonly gates = signal<Gate[]>([]);
  protected readonly rank = signal<RankId>(this.store.player()?.rank ?? 'E');
  protected readonly gate = computed(() => this.gates().find((g) => g.rank === this.rank()));
  protected readonly previousBoss = computed(() => this.gates()[this.gates().findIndex((g) => g.rank === this.rank()) - 1]?.bossName);
  protected readonly tense = signal('');
  protected readonly busy = signal(false);
  protected readonly enterCue: Cue = { action: 'enter' };
  protected readonly help = HELP;
  protected readonly speeds: Record<RankId, string> = { E: '14s', D: '12s', C: '10s', B: '8s', A: '6s', S: '4s' };
  protected readonly special: { id: Mode; name: string; detail: string; icon: string }[] = [
    { id: 'mime', name: 'Mime', detail: 'Regarde l\'action animée, trouve le verbe anglais', icon: 'eye' },
    { id: 'arcade', name: 'Donjon surprise', detail: 'Tous les exercices mélangés, jamais deux fois le même de suite', icon: 'dice' },
    { id: 'rush', name: 'Course contre la montre', detail: '60 secondes, un maximum de points', icon: 'bolt' },
    { id: 'tower', name: 'Tour infinie', detail: 'De plus en plus dure, un coffre tous les 10 étages', icon: 'tower' },
  ];
  protected readonly modes = computed<{ id: Mode; name: string; detail: string }[]>(() => [
    { id: 'en-fr', name: 'Anglais → Français', detail: 'Le verbe anglais apparaît, donne son sens' },
    { id: 'fr-en', name: 'Français → Anglais', detail: 'Retrouve le verbe anglais' },
    { id: 'mixed', name: 'Mélange', detail: 'Les deux sens, au hasard' },
    { id: 'pairs', name: 'Paires', detail: 'Relie quatre verbes à leur sens' },
    { id: 'letters', name: 'Lettres mêlées', detail: 'Reforme le verbe anglais, sans clavier' },
    { id: 'order', name: 'Phrase en désordre', detail: 'Remets les mots à leur place' },
    { id: 'truth', name: 'Vrai ou faux', detail: 'Une traduction, une seconde pour décider' },
    { id: 'tense', name: 'Quel temps ?', detail: 'Lis la phrase, reconnais le temps' },
    { id: 'proof', name: 'Phrase correcte', detail: 'Repère la bonne phrase parmi les fautes classiques' },
    { id: 'irregular', name: 'Verbes irréguliers', detail: 'Prétérit et participe passé' },
    ...(this.audio.hasEnglish() ? [{ id: 'dictation' as const, name: 'Dictée', detail: 'Écoute la phrase, écris le verbe que tu entends' },
      { id: 'listen' as const, name: 'Écoute éclair', detail: 'Entends le verbe, choisis son sens' }] : []),
  ]);

  constructor() {
    this.api.gates().then((g) => this.gates.set(g), (e) => this.store.notify(errorMessage(e)));
  }

  protected select(rank: RankId): void {
    this.audio.play('tap');
    this.rank.set(rank);
    this.tense.set('');
  }

  protected async enter(mode: Mode): Promise<void> {
    this.busy.set(true);
    this.audio.play('gate');
    await new Promise((resolve) => setTimeout(resolve, 550));
    await this.store.startBattle({ mode, rank: this.rank(), tenseId: mode === 'conjugation' && this.tense() ? this.tense() : null });
    this.busy.set(false);
  }
}
