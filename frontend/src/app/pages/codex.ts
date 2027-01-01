import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { citation, FRENCH, LEARNING, tr } from '../core/lang';
import { FORMS, RANKS, RankId, Tense, Verb, VerbTable } from '../core/models';
import { DrillGauge } from '../shared/drill-gauge';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';

const plain = (text: string) => text.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/\p{Mn}/gu, '');

@Component({
  imports: [DrillGauge, FormsModule, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page codex">
      <h1 class="display">Grimoire</h1>
      <div class="tabs" role="group" aria-label="Section">
        <button type="button" [attr.aria-pressed]="tab() === 'verbs'" (click)="tab.set('verbs')">{{ tr('Verbes', 'Verbs') }}</button>
        <button type="button" [attr.aria-pressed]="tab() === 'tenses'" (click)="tab.set('tenses')">{{ tr('Temps', 'Tenses') }}</button>
      </div>
      @if (tab() === 'verbs') {
        <div class="filters">
          <label class="search"><app-icon name="search" /><span class="sr-only">{{ tr('Chercher un verbe', 'Search for a verb') }}</span>
            <input class="field" type="search" [placeholder]="tr('Chercher, en anglais ou en français', 'Search, in French or in English')" [(ngModel)]="query" /></label>
          <div class="rank-tabs small" role="group" [attr.aria-label]="tr('Filtrer par rang', 'Filter by rank')">
            @for (r of ranks; track r) { <button type="button" class="display" [attr.aria-pressed]="rank() === r" (click)="rank.set(rank() === r ? null : r)">{{ r }}</button> }
          </div>
        </div>
        <p class="muted">{{ found().length }} {{ tr('verbe', 'verb') }}{{ found().length === 1 ? '' : 's' }}</p>
        <ul class="verbs">
          @for (v of found(); track v.id) {
            <li><button class="card frame row" type="button" (click)="open(v)">
              <span><strong>{{ v.base }}</strong><small>{{ v.meanings.slice(0, 2).join(', ') }}</small></span>
              <span class="verb-forms">{{ v.past }}<br />{{ v.participle }}</span>
              <span class="pips" role="img" [attr.aria-label]="tr('Maîtrise ', 'Mastery ') + v.mastery + tr(' sur 5', ' out of 5')">@for (n of five; track n) { <i [class.on]="n <= v.mastery"></i> }</span>
            </button></li>
          }
        </ul>
      } @else {
        <div class="stack tenses">
          @for (t of tenses(); track t.id) {
            <details class="card frame" [open]="t.id === tense()">
              <summary>
                <span class="tense-name"><strong>{{ t.name }}</strong><small>{{ t.localName }}</small></span>
                <app-drill-gauge [class.full]="t.drill.done === t.drill.total" [label]="tr('Jauge ', 'Gauge: ') + t.name" [done]="t.drill.done" [total]="t.drill.total" />
                <b class="display">{{ t.rank }}</b>
              </summary>
              <p class="formula">{{ t.formula }}</p>
              <p>{{ t.usage }}</p>
              <p class="example"><span [attr.lang]="target">{{ t.example }}</span><br /><small>{{ t.exampleMeaning }}</small></p>
              <p class="note">{{ t.tip }}</p>
              <div class="drill">
                @for (f of t.drill.forms; track f.form) {
                  <div><span>{{ forms[f.form] }}</span><app-drill-gauge [label]="forms[f.form]" [done]="f.done" [total]="f.total" /></div>
                }
                @if (t.drill.missed) { <p class="note">{{ t.drill.missed }} {{ t.drill.missed > 1 ? tr('phrases ratées à refaire : elles reviennent en priorité.', 'missed sentences to redo: they come back first.') : tr('phrase ratée à refaire : elle revient en priorité.', 'missed sentence to redo: it comes back first.') }}</p> }
                @if (t.drill.done === t.drill.total) { <p class="note">{{ tr('Temps maîtrisé : toutes les phrases sont réussies.', 'Tense mastered: every sentence is right.') }}</p> }
                <button class="btn" type="button" [disabled]="starting()" (click)="train(t)">{{ t.drill.done === t.drill.total ? tr('Réviser ce temps', 'Review this tense') : tr("S'entraîner sur ce temps", 'Train this tense') }}</button>
              </div>
            </details>
          }
        </div>
      }
      @if (selected(); as v) {
        <dialog appModal class="window frame wide" aria-labelledby="verb-title" (close)="selected.set(null)">
          <button class="window-close" type="button" [attr.aria-label]="tr('Fermer', 'Close')" (click)="selected.set(null)"><app-icon name="close" /></button>
          <h2 id="verb-title" class="display">{{ citation(v.base) }}
            @if (audio.canSpeak) { <button class="icon-btn" type="button" [attr.aria-label]="tr('Écouter', 'Listen')" (click)="audio.speak(threeForms(v))"><app-icon name="sound" /></button> }
          </h2>
          <p>{{ v.meanings.join(', ') }}</p>
          <p class="formula">{{ v.base }} · {{ v.past }} · {{ v.participle }} · {{ v.gerund }}</p>
          <p class="example" [attr.lang]="target">{{ v.example }}</p>
          @if (table(); as t) {
            @if (t.stative) { <p class="note">{{ tr("Verbe d'état : il ne s'emploie normalement pas aux temps en -ing.", "State verb: it describes a situation, so its past is often in the imparfait.") }}</p> }
            @for (row of t.tenses; track row.name) {
              <details class="tense-table"><summary><strong>{{ row.name }}</strong><small>{{ row.localName }}</small></summary>
                <ul [attr.lang]="target">@for (line of row.lines; track line) { <li>{{ line }}</li> }<li class="alt">{{ row.negative }}</li>@if (row.question) { <li class="alt">{{ row.question }}</li> }</ul>
              </details>
            }
          }
        </dialog>
      }
    </main>
  `,
})
export class Codex {
  protected readonly tr = tr;
  protected readonly target = LEARNING;
  private readonly api = inject(Api);
  private readonly store = inject(GameStore);
  protected readonly audio = inject(AudioFx);
  /** Temps à montrer déplié, au retour d'un entraînement (?tense=past-simple). */
  readonly tense = input<string>();
  protected readonly forms = FORMS;
  protected readonly citation = citation;
  protected threeForms = (v: Verb) => FRENCH ? citation(v.base) : [v.base, v.past.split(' / ')[0], v.participle.split(' / ')[0]].join(', ');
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
      && (!q || [v.base, v.past, v.participle, ...v.meanings].some((text) => plain(text).includes(q))));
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
