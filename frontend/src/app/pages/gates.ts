import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { tr } from '../core/lang';
import { Gate, Mode, RankId } from '../core/models';
import { HunterBar } from '../shared/hunter-bar';
import { Icon } from '../shared/icon';
import { Cue, Model3d } from '../three/model3d';

const HELP: Record<RankId, string> = {
  E: tr('Choix multiples, formule affichée, sans chrono.', 'Multiple choice, formula shown, no timer.'),
  D: tr('Choix et réponses écrites, premières négations.', 'Choices and typed answers, first negatives.'),
  C: tr('Surtout écrit. Questions et négations, plus de formule.', 'Mostly typed. Questions and negatives, no more formula.'),
  B: tr('Tout est écrit. Conditionnel et plus-que-parfait.', 'Everything is typed. Conditional and pluperfect.'),
  A: tr('Verbes rares, temps composés, chrono serré.', 'Rare verbs, compound tenses, tight timer.'),
  S: tr('Les 14 temps, les verbes les plus durs, aucune pitié.', 'All 14 tenses, the hardest verbs, no mercy.'),
};

@Component({
  imports: [HunterBar, Icon, Model3d],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page gates">
      <app-hunter-bar />
      <h1 class="display">{{ tr('Portails', 'Gates') }}</h1>
      @if (gate(); as g) {
        <div class="rank-tabs" role="group" [attr.aria-label]="tr('Difficulté', 'Difficulty')">
          @for (item of gates(); track item.rank) {
            <button type="button" class="display" [class.locked]="!item.unlocked" [attr.aria-pressed]="item.rank === g.rank"
              [attr.aria-label]="item.label + (item.unlocked ? '' : tr(', scellé', ', sealed'))" (click)="select(item.rank)">{{ item.rank }}</button>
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
              <li>{{ g.seconds ? g.seconds + ' s' : tr('Sans chrono', 'No timer') }}</li>
              <li>{{ g.xp }} {{ tr('XP par coup', 'XP per hit') }}</li>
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
                <summary class="card frame row"><span><strong>{{ tr('Choisir un exercice', 'Choose an exercise') }}</strong><small>{{ modes().length }} {{ tr("façons de t'entraîner", 'ways to train') }}</small></span><app-icon name="right" /></summary>
                <div class="stack">
              @for (mode of modes(); track mode.id) {
                <button class="card frame row" type="button" [disabled]="busy()" (click)="enter(mode.id)">
                  <span><strong>{{ mode.name }}</strong><small>{{ mode.detail }}</small></span><app-icon name="right" />
                </button>
              }
                </div>
              </details>
              <div class="card frame conj">
                <span><strong>{{ tr('Conjugaison', 'Conjugation') }}</strong><small>{{ tr('Un verbe, un temps : écris la bonne forme', 'One verb, one tense: write the right form') }}</small></span>
                <label class="sr-only" for="tense">{{ tr('Temps à travailler', 'Tense to practise') }}</label>
                <select id="tense" class="field" [value]="tense()" (change)="tense.set($any($event.target).value)">
                  <option value="">{{ tr('Tous les temps du rang', 'Every tense of this rank') }}</option>
                  @for (t of g.tenses; track t.id) { <option [value]="t.id">{{ t.name }} ({{ t.localName }})</option> }
                </select>
                <button class="btn small" type="button" [disabled]="busy()" (click)="enter('conjugation')">{{ tr('Entrer', 'Enter') }}</button>
              </div>
              <button class="card frame row boss" type="button" [disabled]="busy() || !g.bossAvailable" (click)="enter('boss')">
                <span><strong>{{ g.bossName }}</strong><small>Boss, {{ g.bossHp }} {{ tr('PV', 'HP') }}{{ g.bossDefeated ? tr(', déjà vaincu', ', already defeated') : '' }}</small></span>
                @if (g.bossAvailable) { <app-icon name="swords" /> } @else { <span class="count"><app-icon name="lock" /> {{ tr('Niveau', 'Level') }} {{ g.bossLevel }}</span> }
              </button>
            </section>
          } @else {
            <section class="card frame sealed-note">
              <app-icon name="lock" />
              <strong>{{ tr('Portail scellé', 'Sealed gate') }}</strong>
              <p>{{ tr('Bats', 'Defeat') }} {{ tr('«', '“') }}{{ previousBoss() }}{{ tr('»', '”') }} {{ tr('pour atteindre le rang', 'to reach rank') }} {{ g.rank }}.</p>
            </section>
          }
        </div>
      }
    </main>
  `,
})
export class Gates {
  protected readonly tr = tr;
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
    { id: 'mime', name: 'Mime', detail: tr('Regarde l\'action animée, trouve le verbe anglais', 'Watch the animated action, find the French verb'), icon: 'eye' },
    { id: 'arcade', name: tr('Donjon surprise', 'Surprise dungeon'), detail: tr('Tous les exercices mélangés, jamais deux fois le même de suite', 'Every exercise mixed, never the same one twice in a row'), icon: 'dice' },
    { id: 'rush', name: tr('Course contre la montre', 'Race against the clock'), detail: tr('60 secondes, un maximum de points', '60 seconds, as many points as you can'), icon: 'bolt' },
    { id: 'tower', name: tr('Tour infinie', 'Endless tower'), detail: tr('De plus en plus dure, un coffre tous les 10 étages', 'Harder and harder, a chest every 10 floors'), icon: 'tower' },
  ];
  protected readonly modes = computed<{ id: Mode; name: string; detail: string }[]>(() => [
    { id: 'en-fr', name: tr('Anglais → Français', 'French → English'), detail: tr('Le verbe anglais apparaît, donne son sens', 'The French verb appears, give its meaning') },
    { id: 'fr-en', name: tr('Français → Anglais', 'English → French'), detail: tr('Retrouve le verbe anglais', 'Find the French verb') },
    { id: 'mixed', name: tr('Mélange', 'Mix'), detail: tr('Les deux sens, au hasard', 'Both directions, at random') },
    { id: 'pairs', name: tr('Paires', 'Pairs'), detail: tr('Relie quatre verbes à leur sens', 'Match four verbs with their meanings') },
    { id: 'letters', name: tr('Lettres mêlées', 'Scrambled letters'), detail: tr('Reforme le verbe anglais, sans clavier', 'Rebuild the French verb, no keyboard needed') },
    { id: 'order', name: tr('Phrase en désordre', 'Scrambled sentence'), detail: tr('Remets les mots à leur place', 'Put the words back in place') },
    { id: 'truth', name: tr('Vrai ou faux', 'True or false'), detail: tr('Une traduction, une seconde pour décider', 'One translation, one second to decide') },
    { id: 'tense', name: tr('Quel temps ?', 'Which tense?'), detail: tr('Lis la phrase, reconnais le temps', 'Read the sentence, recognise the tense') },
    { id: 'proof', name: tr('Phrase correcte', 'Correct sentence'), detail: tr('Repère la bonne phrase parmi les fautes classiques', 'Spot the right sentence among classic mistakes') },
    { id: 'irregular', name: tr('Verbes irréguliers', 'Irregular verbs'), detail: tr('Prétérit et participe passé', 'Present with “je” and past participle') },
    ...(this.audio.canHear() ? [{ id: 'dictation' as const, name: tr('Dictée', 'Dictation'), detail: tr('Écoute la phrase, écris le verbe que tu entends', 'Listen to the sentence, write the verb you hear') },
      { id: 'listen' as const, name: tr('Écoute éclair', 'Quick listening'), detail: tr('Entends le verbe, choisis son sens', 'Hear the verb, choose its meaning') }] : []),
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
