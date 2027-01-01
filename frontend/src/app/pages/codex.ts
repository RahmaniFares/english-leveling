import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { FORMS, RANKS, RankId, Tense, Verb, VerbTable } from '../core/models';
import { DrillGauge } from '../shared/drill-gauge';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');

@Component({
  imports: [DrillGauge, FormsModule, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page codex">
      <h1 class="display">Grimoire</h1>
      <div class="tabs" role="group" aria-label="Section">
        <button type="button" [attr.aria-pressed]="tab() === 'verbs'" (click)="tab.set('verbs')">Verbes</button>
        <button type="button" [attr.aria-pressed]="tab() === 'tenses'" (click)="tab.set('tenses')">Temps</button>
      </div>
      @if (tab() === 'verbs') {
        <div class="filters">
          <label class="search"><app-icon name="search" /><span class="sr-only">Chercher un verbe</span>
            <input class="field" type="search" placeholder="Chercher, en anglais ou en français" [(ngModel)]="query" /></label>
          <div class="rank-tabs small" role="group" aria-label="Filtrer par rang">
            @for (r of ranks; track r) { <button type="button" class="display" [attr.aria-pressed]="rank() === r" (click)="rank.set(rank() === r ? null : r)">{{ r }}</button> }
          </div>
        </div>
        <p class="muted">{{ found().length }} verbe{{ found().length > 1 ? 's' : '' }}</p>
        <ul class="verbs">
          @for (v of found(); track v.id) {
            <li><button class="card frame row" type="button" (click)="open(v)">
              <span><strong>{{ v.base }}</strong><small>{{ v.french.slice(0, 2).join(', ') }}</small></span>
              <span class="verb-forms">{{ v.past }}<br />{{ v.participle }}</span>
              <span class="pips" role="img" [attr.aria-label]="'Maîtrise ' + v.mastery + ' sur 5'">@for (n of five; track n) { <i [class.on]="n <= v.mastery"></i> }</span>
            </button></li>
          }
        </ul>
      } @else {
        <div class="stack tenses">
          @for (t of tenses(); track t.id) {
            <details class="card frame" [open]="t.id === tense()">
              <summary>
                <span class="tense-name"><strong>{{ t.name }}</strong><small>{{ t.nameFr }}</small></span>
                <app-drill-gauge [class.full]="t.drill.done === t.drill.total" [label]="'Jauge ' + t.name" [done]="t.drill.done" [total]="t.drill.total" />
                <b class="display">{{ t.rank }}</b>
              </summary>
              <p class="formula">{{ t.formula }}</p>
              <p>{{ t.usage }}</p>
              <p class="example"><span lang="en">{{ t.example }}</span><br /><small>{{ t.exampleFr }}</small></p>
              <p class="note">{{ t.tip }}</p>
              <div class="drill">
                @for (f of t.drill.forms; track f.form) {
                  <div><span>{{ forms[f.form] }}</span><app-drill-gauge [label]="forms[f.form]" [done]="f.done" [total]="f.total" /></div>
                }
                @if (t.drill.missed) { <p class="note">{{ t.drill.missed }} phrase{{ t.drill.missed > 1 ? 's ratées à refaire : elles reviennent' : ' ratée à refaire : elle revient' }} en priorité.</p> }
                @if (t.drill.done === t.drill.total) { <p class="note">Temps maîtrisé : toutes les phrases sont réussies.</p> }
                <button class="btn" type="button" [disabled]="starting()" (click)="train(t)">{{ t.drill.done === t.drill.total ? 'Réviser ce temps' : "S'entraîner sur ce temps" }}</button>
              </div>
            </details>
          }
        </div>
      }
      @if (selected(); as v) {
        <dialog appModal class="window frame wide" aria-labelledby="verb-title" (close)="selected.set(null)">
          <button class="window-close" type="button" aria-label="Fermer" (click)="selected.set(null)"><app-icon name="close" /></button>
          <h2 id="verb-title" class="display">to {{ v.base }}
            @if (audio.canSpeak) { <button class="icon-btn" type="button" aria-label="Écouter" (click)="audio.speak(v.base + ', ' + v.past.split(' / ')[0] + ', ' + v.participle.split(' / ')[0])"><app-icon name="sound" /></button> }
          </h2>
          <p>{{ v.french.join(', ') }}</p>
          <p class="formula">{{ v.base }} · {{ v.past }} · {{ v.participle }} · {{ v.gerund }}</p>
          <p class="example" lang="en">{{ v.example }}</p>
          @if (table(); as t) {
            @if (t.stative) { <p class="note">Verbe d'état : il ne s'emploie normalement pas aux temps en -ing.</p> }
            @for (row of t.tenses; track row.name) {
              <details class="tense-table"><summary><strong>{{ row.name }}</strong><small>{{ row.nameFr }}</small></summary>
                <ul lang="en">@for (line of row.lines; track line) { <li>{{ line }}</li> }<li class="alt">{{ row.negative }}</li><li class="alt">{{ row.question }}</li></ul>
              </details>
            }
          }
        </dialog>
      }
    </main>
  `,
})
export class Codex {
  private readonly api = inject(Api);
  private readonly store = inject(GameStore);
  protected readonly audio = inject(AudioFx);
  /** Temps à montrer déplié, au retour d'un entraînement (?tense=past-simple). */
  readonly tense = input<string>();
  protected readonly forms = FORMS;
  protected readonly starting = signal(false);
  protected readonly tab = signal<'verbs' | 'tenses'>('verbs');
  protected readonly verbs = signal<Verb[]>([]);
  protected readonly tenses = signal<Tense[]>([]);
  protected readonly query = signal('');
  protected readonly rank = signal<RankId | null>(null);
  protected readonly selected = signal<Verb | null>(null);
  protected readonly table = signal<VerbTable | null>(null);
  protected readonly ranks = RANKS;
  protected readonly five = [1, 2, 3, 4, 5];
  protected readonly found = computed(() => {
    const q = plain(this.query().trim());
    return this.verbs().filter((v) => (!this.rank() || v.rank === this.rank())
      && (!q || [v.base, v.past, v.participle, ...v.french].some((text) => plain(text).includes(q))));
  });

  constructor() {
    effect(() => { if (this.tense()) this.tab.set('tenses'); });
    Promise.all([this.api.verbs(), this.api.tenses()]).then(
      ([verbs, tenses]) => { this.verbs.set(verbs); this.tenses.set(tenses); },
      (e) => this.store.notify(errorMessage(e)));
  }

  protected async train(tense: Tense): Promise<void> {
    this.starting.set(true);
    await this.store.startBattle({ mode: 'drill', rank: tense.rank, tenseId: tense.id });
    this.starting.set(false);
  }

  protected async open(verb: Verb): Promise<void> {
    this.table.set(null);
    this.selected.set(verb);
    try {
      const table = await this.api.verbTable(verb.id);
      if (this.selected()?.id === verb.id) this.table.set(table);
    } catch (error) {
      this.store.notify(errorMessage(error));
    }
  }
}
