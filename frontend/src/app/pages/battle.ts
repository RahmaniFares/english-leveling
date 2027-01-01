import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, errorMessage, isConnectionError, isStatus } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { citation, keyOf, LEARNING, NATIVE, tr } from '../core/lang';
import { AnswerResult, CHESTS, Drill, FORMS, GameEvent, Question, QuizState } from '../core/models';
import { Accents } from '../shared/accents';
import { DrillGauge } from '../shared/drill-gauge';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';
import { Pairs } from '../shared/pairs';
import { Tiles } from '../shared/tiles';
import { MimeView } from '../three/mime-view';
import { Cue, Model3d } from '../three/model3d';

@Component({
  imports: [Accents, DrillGauge, FormsModule, Icon, MimeView, Modal, Model3d, Pairs, RouterLink, Tiles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (state(); as s) {
      <main class="battle" [class.boss-fight]="s.bossName" [class.shake]="feedback() && !feedback()!.correct">
        <h1 class="sr-only">{{ s.bossName ?? s.gateName }}</h1>
        <header class="battle-top">
          <button class="icon-btn" type="button" [attr.aria-label]="tr('Quitter le combat', 'Leave the fight')" (click)="leave()"><app-icon name="close" /></button>
          @if (s.bossName) {
            <div class="boss-bar">
              <div class="hunter-line"><strong>{{ s.bossName }}</strong><span>{{ bossHp() }} / {{ s.bossMaxHp }}</span></div>
              <div class="bar red" role="progressbar" [attr.aria-label]="tr('PV du boss', 'Boss HP')" [attr.aria-valuenow]="bossHp()" aria-valuemin="0" [attr.aria-valuemax]="s.bossMaxHp">
                <i [style.transform]="'scaleX(' + bossHp() / s.bossMaxHp + ')'"></i>
              </div>
            </div>
          } @else if (s.endless) {
            @if (s.mode === 'rush') {
              <div class="timer race" [class.urgent]="raceLeft() < 10" role="timer"><i [style.transform]="'scaleX(' + raceLeft() / 60 + ')'"></i><span>{{ ceil(raceLeft()) }}</span></div>
            } @else { <strong class="floor display">{{ tr('Étage', 'Floor') }} {{ score() + 1 }}</strong> }
            <span class="count">{{ s.mode === 'rush' ? score() + ' pts' : '' }} @if (s.best) { <small>{{ tr('Record', 'Best') }} {{ s.best }}</small> }</span>
          } @else {
            <div class="bar" role="progressbar" [attr.aria-label]="tr('Progression', 'Progress')" [attr.aria-valuenow]="answered()" aria-valuemin="0" [attr.aria-valuemax]="s.total">
              <i [style.transform]="'scaleX(' + answered() / s.total + ')'"></i>
            </div>
            <span class="count">{{ result() ? s.total : question().index + 1 }} / {{ s.total }}</span>
          }
        </header>
        <div class="battle-status">
          @if (drill(); as d) { @if (!result()) { <app-drill-gauge class="drill-live" [label]="tr('Jauge ', 'Gauge: ') + s.gateName" [done]="d.done" [total]="d.total" /> } }
          @else {
          <span class="hearts" role="img" [attr.aria-label]="hp() + tr(' points de vie sur ', ' health points out of ') + s.maxHp">
            @for (h of hearts(); track $index) { <i [class.lost]="!h"></i> }
          </span>
          }
          @if (s.doubleXp) { <span class="chip">XP ×2</span> }
          @if (combo() > 1) { @for (c of [combo()]; track c) { <span class="combo display" [class.hot]="c >= 5">Combo ×{{ c }}</span> } }
        </div>

        @if (s.bossName && !(result() && result()!.success)) {
          <app-model3d class="boss-stage" model="boss" [rank]="s.rank" [cue]="cue()" />
        }
        @if (!result()) {
          @for (q of [question()]; track q.index) {
            <section class="question" [class.golden]="q.golden">
              @if (q.golden) { <p class="golden-tag"><app-icon name="coin" /> {{ tr('Question dorée, XP triplée', 'Golden question, triple XP') }}</p> }
              @if (q.seconds) {
                <div class="timer" [class.urgent]="timeLeft() < 5" role="timer">
                  <i [style.transform]="'scaleX(' + timeLeft() / q.seconds + ')'"></i><span>{{ ceil(timeLeft()) }}</span>
                </div>
              }
              <div class="prompt-box">
                <p class="instruction">{{ q.instruction }}</p>
                @if (q.scene) { <app-mime class="mime" [scene]="q.scene" /> } @else {
                <p class="prompt display" [class.sentence]="q.speech || q.type === 'tense' || q.type === 'proof' || q.type === 'order' || q.type === 'pairs'" [attr.lang]="spoken(q) || q.type === 'tense' ? target : native">{{ q.prompt }}</p>
                }
                @if (q.speech) {
                  <div class="tools">
                    <button class="btn small" type="button" (click)="listen()"><app-icon name="sound" /> {{ tr('Réécouter', 'Listen again') }}</button>
                    <button class="chip" type="button" (click)="audio.nextRate(); listen()">{{ tr('Vitesse', 'Speed:') }} {{ audio.rate().name }}</button>
                  </div>
                } @else if (audio.canSpeak && spoken(q)) {
                  <button class="icon-btn speak" type="button" [attr.aria-label]="tr('Écouter ', 'Listen to ') + q.prompt" (click)="audio.speak(q.prompt)"><app-icon name="sound" /></button>
                }
                <span class="pips" role="img" [attr.aria-label]="tr('Maîtrise ', 'Mastery ') + q.mastery + tr(' sur 5', ' out of 5')">@for (n of five; track n) { <i [class.on]="n <= q.mastery"></i> }</span>
                @if (feedback()) { <svg class="slash" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true"><path d="M10 180 390 20" /></svg> }
              </div>
              @if (q.tenseName) {
                <div class="tense frame">
                  <strong>{{ q.tenseName }}</strong><small>{{ q.tenseLocalName }}</small>
                  <span class="tags"><b>{{ q.subject }}</b><b [class.accent]="q.form !== 'affirmative'">{{ forms[q.form!] }}</b></span>
                  @if (q.formula) { <em>{{ q.formula }}</em> }
                </div>
              }
              @if (q.input === 'choice') {
                <div class="choices" [class.long]="q.type === 'proof'">
                  @for (choice of q.choices; track choice; let i = $index) {
                    <button class="card frame" type="button" [disabled]="busy() || !!feedback() || removed().includes(choice)"
                      [class.right]="feedback() && isRight(choice)" [class.wrong]="feedback() && !feedback()!.correct && picked() === choice"
                      [class.removed]="removed().includes(choice)" (click)="submit([choice])"><kbd>{{ i + 1 }}</kbd><span>{{ choice }}</span></button>
                  }
                </div>
              } @else if (q.input === 'pairs') {
                <app-pairs [left]="q.left" [right]="q.choices" [busy]="busy()" [expected]="feedback()?.expected ?? null" (tapped)="audio.play('tap')" (answer)="submit($event)" />
              } @else if (q.input === 'order' || q.input === 'letters') {
                <app-tiles [tiles]="q.choices" [letters]="q.input === 'letters'" [locked]="!!feedback()" [busy]="busy()" (tapped)="audio.play('tap')" (answer)="submit([$event])" />
              } @else {
                <form class="answer" (ngSubmit)="submitText()">
                  @if (q.input === 'forms') {
                    <div class="two">
                      <label>{{ tr('Prétérit', 'Present (je)') }}<input #field class="field" name="first" [(ngModel)]="first" [readonly]="!!feedback()" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" [attr.lang]="target" enterkeyhint="next" /></label>
                      <label>{{ tr('Participe passé', 'Past participle') }}<input class="field" name="second" [(ngModel)]="second" [readonly]="!!feedback()" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" [attr.lang]="target" enterkeyhint="go" /></label>
                    </div>
                  } @else {
                    <input #field class="field" name="first" [(ngModel)]="first" [readonly]="!!feedback()" [attr.aria-label]="tr('Ta réponse', 'Your answer')" [placeholder]="placeholder()"
                      autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" />
                  }
                  @if (!feedback() && q.type !== 'en-fr') { <app-accents /> }
                  @if (!feedback()) { <button class="btn" type="submit" [disabled]="busy()">{{ tr('Attaquer', 'Attack') }}</button> }
                </form>
              }
              @if (hintText()) { <p class="hint" role="status">{{ hintText() }}</p> }
              @if (!feedback() && !drill()) {
                <div class="tools">
                  <button class="chip" type="button" [disabled]="!hints() || busy() || hintUsed()" (click)="useHint()"><app-icon name="scroll" /> {{ tr('Indice', 'Hint') }} {{ hints() }}</button>
                  <button class="chip" type="button" [disabled]="!potions() || hp() === s.maxHp || busy()" (click)="usePotion()"><app-icon name="potion" /> Potion {{ potions() }}</button>
                </div>
              }
            </section>
          }
          @if (feedback() && s.mode === 'rush') {
            <p class="quick" [class.bad]="!feedback()!.correct" role="status">{{ feedback()!.correct ? '+' + feedback()!.xpGained + ' XP' : feedback()!.verb + ' = ' + feedback()!.meaning }}</p>
          } @else if (feedback(); as f) {
            <section class="feedback frame" [class.bad]="!f.correct" role="status">
              <div class="feedback-head">
                <strong class="display">{{ f.correct ? (question().golden ? tr('Coup doré !', 'Golden hit!') : f.critical ? tr('Coup critique !', 'Critical hit!') : tr('Touché !', 'Hit!')) : (f.note ?? tr('Raté', 'Missed')) }}</strong>
                @if (f.correct) { <span class="xp-pop">+{{ f.xpGained }} XP</span> }
              </div>
              @if (!f.correct && given()) { <p class="note">{{ tr('Ta réponse :', 'Your answer:') }} <s>{{ given() }}</s></p> }
              @if (!f.correct) { <p class="expected">{{ f.expected.join('  ·  ') }}</p> }
              @if (f.explanation; as e) {
                @if (e.mistake || e.rules.length) {
                  <div class="why">
                    <h2>{{ tr('Pourquoi ?', 'Why?') }}</h2>
                    @if (e.mistake) { <p class="why-mistake">{{ e.mistake }}</p> }
                    @if (e.rules.length) { <ul>@for (rule of e.rules; track rule) { <li>{{ rule }}</li> }</ul> }
                  </div>
                }
              }
              @if (f.correct && f.note) { <p class="note">{{ f.note }}</p> }
              <p><b>{{ citation(f.verb) }}</b>{{ tr(' :', ':') }} {{ f.meaning }}</p>
              @if (f.tenseExample; as t) {
                <div class="why">
                  <h2>{{ t.tense }} <small>{{ t.tenseFr }}</small></h2>
                  <p class="example" [attr.lang]="target"><span>{{ t.before }}<b>{{ t.verb }}</b>{{ t.after }}</span>
                    @if (audio.canSpeak) { <button class="icon-btn" type="button" [attr.aria-label]="tr('Écouter l\\'exemple', 'Listen to the example')" (click)="audio.speak(t.before + t.verb + t.after)"><app-icon name="sound" /></button> }
                  </p>
                </div>
              } @else {
              <p class="example" [attr.lang]="target">{{ f.example }}
                @if (audio.canSpeak) { <button class="icon-btn" type="button" [attr.aria-label]="tr('Écouter l\\'exemple', 'Listen to the example')" (click)="audio.speak(f.example)"><app-icon name="sound" /></button> }
              </p>
              }
              <button #next class="btn" type="button" (click)="advance()">{{ f.result ? tr('Voir le résultat', 'See the result') : tr('Continuer', 'Continue') }}</button>
            </section>
          }
        } @else if (result()) {
          @let r = result()!;
          <section class="result">
            <p class="kicker">{{ s.bossName ?? s.gateName }}</p>
            <h2 class="display">{{ s.mode === 'tower' ? tr('Étage ', 'Floor ') + r.correctCount : s.mode === 'rush' ? r.correctCount + ' points' : drill() ? tr('Série terminée', 'Set finished') : r.success ? (s.bossName ? tr('Boss vaincu', 'Boss defeated') : tr('Portail fermé', 'Gate closed')) : tr('Tu es tombé', 'You have fallen') }}</h2>
            @if (r.record) { <p class="record">{{ tr('Nouveau record !', 'New record!') }}</p> }
            @else if (drill(); as d) {
              <app-drill-gauge class="drill-live" [label]="tr('Jauge ', 'Gauge: ') + s.gateName" [done]="d.done" [total]="d.total" />
              <p>{{ d.done === d.total ? tr('Tu as écrit toutes les phrases de ce temps.', 'You have written every sentence of this tense.') : d.missed ? tr('Les phrases ratées reviendront jusqu\\'à ce que tu les réussisses.', 'Missed sentences will come back until you get them right.') : r.mistakes.length ? tr('Tu as corrigé toutes tes erreurs.', 'You corrected all your mistakes.') : tr('Aucune faute : la jauge avance.', 'No mistakes: the gauge moves up.') }}</p>
            }
            @else { <p>{{ s.endless ? tr('Ton record : ', 'Your best: ') + s.best : r.success ? tr('Le Système reconnaît ta victoire.', 'The System acknowledges your victory.') : tr('L\\'XP gagnée est conservée. Relève-toi.', 'You keep the XP you earned. Get back up.') }}</p> }
            <dl class="tiles">
              <div class="card frame"><dt>XP</dt><dd>+{{ r.xpTotal }}</dd></div>
              <div class="card frame"><dt>{{ tr('Or', 'Gold') }}</dt><dd>+{{ r.gold }}</dd></div>
              <div class="card frame"><dt>{{ tr('Réussite', 'Score') }}</dt><dd>{{ r.correctCount }} / {{ r.answered }}</dd></div>
              <div class="card frame"><dt>{{ tr('Combo max', 'Best combo') }}</dt><dd>×{{ r.bestCombo }}</dd></div>
            </dl>
            @if (r.lootName) { <p class="loot card frame"><app-icon name="elixir" /> {{ tr('Butin :', 'Loot:') }} <strong>{{ r.lootName }}</strong></p> }
            @if (r.chests.length) {
              <a class="card frame row chest-won" routerLink="/gifts"><app-icon name="chest" /><span><strong>{{ r.chests.length > 1 ? r.chests.length + tr(' coffres gagnés', ' chests won') : chests[r.chests[0]].name }}</strong><small>{{ tr('À ouvrir dans les récompenses', 'Open it in your rewards') }}</small></span><span class="btn small">{{ tr('Ouvrir', 'Open') }}</span></a>
            }
            @if (minutes() >= 30) { <p class="card frame rest">{{ tr('Tu joues depuis', 'You have been playing for') }} {{ minutes() }} minutes. {{ tr("Une pause de dix minutes aide ta mémoire à garder ce que tu viens d'apprendre : tes coffres et ta série t'attendent.", 'A ten-minute break helps your memory keep what you have just learned: your chests and your streak will wait.') }}</p> }
            @if (r.mistakes.length) {
              <div class="mistakes">
                <h3 class="display">{{ tr('À retenir', 'To remember') }}</h3>
                <ul class="stack">
                  @for (m of r.mistakes; track $index) {
                    <li class="card frame"><small>{{ m.prompt }}</small><span><s>{{ m.given || tr('sans réponse', 'no answer') }}</s> <strong>{{ m.expected }}</strong></span></li>
                  }
                </ul>
              </div>
            }
            <div class="result-actions">
              <button class="btn" type="button" [disabled]="busy()" (click)="again()">{{ drill() ? tr('Série suivante', 'Next set') : tr('Rejouer', 'Play again') }}</button>
              <button class="btn ghost" type="button" (click)="quit(drill() ? home() : '/home')">{{ drill() ? tr('Retour au Grimoire', 'Back to the Grimoire') : tr('Retour aux quêtes', 'Back to quests') }}</button>
            </div>
          </section>
        }
        @if (confirming()) {
          <dialog appModal class="window frame" aria-labelledby="leave-title" (close)="confirming.set(false)">
            <h2 id="leave-title" class="display">{{ s.endless || drill() ? tr("S'arrêter là ?", 'Stop here?') : tr('Fuir le combat ?', 'Flee the fight?') }}</h2>
            <p class="window-text">{{ s.endless ? tr('Tu gardes ton score, ton or et tes coffres.', 'You keep your score, your gold and your chests.') : drill() ? tr('Ta jauge et ton XP sont déjà enregistrées.', 'Your gauge and your XP are already saved.') : tr("L'XP déjà gagnée est conservée, mais pas la récompense du portail.", 'You keep the XP you have earned, but not the gate reward.') }}</p>
            <div class="stack">
              <button class="btn" type="button" (click)="confirming.set(false)">{{ tr('Rester', 'Stay') }}</button>
              <button class="btn ghost" type="button" (click)="s.endless ? retreat() : quit(home())">{{ s.endless ? tr('Repartir avec le butin', 'Leave with the loot') : drill() ? tr('Arrêter', 'Stop') : tr('Fuir', 'Flee') }}</button>
            </div>
          </dialog>
        }
      </main>
    }
  `,
})
export class Battle {
  protected readonly tr = tr;
  protected readonly target = LEARNING;
  private readonly api = inject(Api);
  private readonly store = inject(GameStore);
  private readonly router = inject(Router);
  protected readonly audio = inject(AudioFx);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly nextButton = viewChild<ElementRef<HTMLButtonElement>>('next');

  protected readonly state = signal<QuizState | null>(null);
  protected readonly question = signal<Question>(null!);
  protected readonly feedback = signal<AnswerResult | null>(null);
  protected readonly result = signal<AnswerResult['result']>(null);
  protected readonly hp = signal(0);
  protected readonly bossHp = signal(0);
  protected readonly combo = signal(0);
  protected readonly hints = signal(0);
  protected readonly potions = signal(0);
  protected readonly answered = signal(0);
  protected readonly timeLeft = signal(0);
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);
  protected readonly picked = signal('');
  protected readonly cue = signal<Cue | null>(null);
  protected readonly given = signal('');
  protected readonly removed = signal<string[]>([]);
  protected readonly hintText = signal('');
  protected readonly hintUsed = signal(false);
  protected readonly first = signal('');
  protected readonly second = signal('');
  protected readonly hearts = computed(() => Array.from({ length: this.state()?.maxHp ?? 0 }, (_, i) => i < this.hp()));
  protected readonly ready = computed(() => !!this.first().trim() && (this.question().input !== 'forms' || !!this.second().trim()));
  protected readonly placeholder = computed(() => {
    const q = this.question();
    if (q.type === 'dictation') return tr('Le mot entendu…', 'The word you heard…');
    if (q.type !== 'conjugation') return q.type === 'en-fr' ? tr('En français…', 'In English…') : tr('En anglais…', 'In French…');
    return q.form === 'interrogative' ? tr(`Question complète avec « ${q.subject} »`, `Full question with “${q.subject}”`) : `${q.subject} …`;
  });
  protected readonly drill = signal<Drill | null>(null);
  /** Page d'où vient ce combat. */
  protected readonly home = computed(() => this.state()?.mode === 'drill' ? `/codex?tense=${this.state()!.tenseId}` : '/gates');
  protected readonly forms = FORMS;
  protected readonly native = NATIVE;
  protected readonly citation = citation;
  protected readonly chests = CHESTS;
  /** Bonnes réponses, qui font le score de la course et les étages de la tour. */
  protected readonly score = signal(0);
  protected readonly raceLeft = signal(0);
  protected readonly minutes = signal(0);
  protected readonly five = [1, 2, 3, 4, 5];
  protected readonly ceil = Math.ceil;

  private timer?: ReturnType<typeof setInterval>;
  private race?: ReturnType<typeof setInterval>;
  private quick?: ReturnType<typeof setTimeout>;
  private pending: GameEvent[] = [];

  constructor() {
    this.begin(this.store.battle()!);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(this.timer);
      clearInterval(this.race);
      clearTimeout(this.quick);
      this.audio.stop();
      localStorage.removeItem(keyOf('battle'));
      // Sortie par le bouton « retour » du navigateur en plein combat.
      if (this.state() && !this.result()) this.api.abandon(this.state()!.sessionId).catch(() => {});
      this.store.battle.set(null);
    });
    afterRenderEffect(() => {
      const target = this.feedback() ? this.nextButton() : this.field();
      this.question();
      if (!this.store.events().length) untracked(() => target?.nativeElement.focus({ preventScroll: true }));
    });
  }

  private begin(state: QuizState): void {
    this.state.set(state);
    this.hp.set(state.hp);
    this.bossHp.set(state.bossHp);
    this.hints.set(state.hints);
    this.potions.set(state.potions);
    this.cue.set({ action: 'arise' });
    this.combo.set(state.combo);
    this.answered.set(state.answered);
    this.score.set(state.score);
    this.drill.set(state.drill);
    this.startRace(state.secondsLeft);
    this.result.set(null);
    this.pending = [];
    this.show(state.question);
  }

  /** Verbes et phrases de la langue apprise dont l'écoute ne donne pas la réponse. */
  protected spoken = (q: Question) => ['en-fr', 'conjugation', 'irregular'].includes(q.type);

  private startRace(seconds: number): void {
    clearInterval(this.race);
    if (!seconds) return;
    const deadline = performance.now() + seconds * 1000;
    this.raceLeft.set(seconds);
    this.race = setInterval(() => {
      this.raceLeft.set(Math.max(0, (deadline - performance.now()) / 1000));
      if (this.raceLeft() === 0) void this.submit([], true);
    }, 100);
  }

  private show(question: Question): void {
    this.question.set(question);
    this.feedback.set(null);
    this.first.set('');
    this.second.set('');
    this.picked.set('');
    this.removed.set([]);
    this.hintText.set('');
    this.hintUsed.set(false);
    clearInterval(this.timer);
    if (question.speech) this.listen();
    if (!question.seconds) return;
    let deadline = performance.now() + question.seconds * 1000;
    this.timeLeft.set(question.seconds);
    this.timer = setInterval(() => {
      // Une grande annonce couvre la question : le chrono attend.
      if (this.store.events().length) deadline += 100;
      this.timeLeft.set(Math.max(0, (deadline - performance.now()) / 1000));
      if (this.timeLeft() === 0 && !this.busy()) void this.submit([], true);
    }, 100);
  }

  protected isRight = (choice: string) => this.feedback()!.correct
    ? this.picked() === choice
    : this.feedback()!.expected[0].split(/, | \/ /).includes(choice);

  protected submitText(): void {
    if (this.ready()) void this.submit(this.question().input === 'forms' ? [this.first(), this.second()] : [this.first()]);
  }

  protected async submit(answers: string[], timedOut = false): Promise<void> {
    if (this.busy() || this.feedback() || this.result()) return;
    this.busy.set(true);
    clearInterval(this.timer);
    this.picked.set(answers[0] ?? '');
    this.given.set(answers.join(' / '));
    try {
      const answer = await this.api.answer(this.state()!.sessionId, this.question().index, answers, timedOut);
      this.confirming.set(false);
      this.feedback.set(answer);
      this.hp.set(answer.hp);
      this.bossHp.set(answer.bossHp);
      this.combo.set(answer.combo);
      this.drill.set(answer.drill);
      this.answered.update((n) => n + 1);
      if (answer.correct) this.score.update((n) => n + 1);
      this.audio.play(!answer.correct ? 'miss' : this.question().golden ? 'gold' : answer.critical ? 'critical' : 'hit');
      if (!answer.correct) navigator.vibrate?.(80);
      // Le verbe est entendu pendant que l'action tourne encore : l'image et le son se retiennent ensemble.
      if (this.question().scene) setTimeout(() => { if (this.feedback() === answer) this.audio.speak(citation(answer.verb)); }, 600);
      this.cue.set({ action: answer.result?.success ? 'die' : !answer.correct ? 'attack' : answer.critical ? 'critical' : 'hit' });
      // En pleine course, aucune annonce ne doit couvrir l'écran.
      const racing = this.state()!.mode === 'rush';
      this.pending.push(...answer.events.filter((e) => racing || e.type !== 'shadow'));
      if (racing) {
        if (answer.result) return this.advance();
        this.quick = setTimeout(() => this.advance(), answer.correct ? 350 : 1600);
      }
      const shadows = racing ? [] : answer.events.filter((e) => e.type === 'shadow');
      if (shadows.length) setTimeout(() => this.store.announce(shadows), 650);
    } catch (error) {
      this.store.notify(isConnectionError(error) ? tr('Connexion coupée : ton combat est gardé, renvoie ta réponse.', 'Connection lost: your fight is saved, send your answer again.')
        : isStatus(error, 409) ? tr('Ta réponse était bien arrivée : on continue.', "Your answer had arrived: let's go on.") : errorMessage(error));
      // 409 : la réponse était arrivée, seul le retour s'est perdu. On reprend à la question suivante.
      if (isStatus(error, 409)) await this.sync();
      else if (!isConnectionError(error)) this.quit('/gates');
    } finally {
      this.busy.set(false);
    }
  }

  private async sync(): Promise<void> {
    try {
      this.begin(await this.api.resume(this.state()!.sessionId));
    } catch (error) {
      this.store.notify(errorMessage(error));
      this.quit('/gates');
    }
  }

  protected listen(): void {
    this.audio.speak(this.question().speech!, true);
    this.field()?.nativeElement.focus();
  }

  protected advance(): void {
    const answer = this.feedback();
    if (!answer) return;
    if (answer.next) return this.show(answer.next);
    this.finish(answer.result!);
  }

  private finish(result: NonNullable<AnswerResult['result']>): void {
    clearInterval(this.timer);
    clearInterval(this.race);
    clearTimeout(this.quick);
    this.audio.stop();
    this.result.set(result);
    this.feedback.set(null);
    this.minutes.set(this.store.minutesPlayed());
    this.audio.play(result.success || result.record ? 'win' : 'lose');
    const events = this.pending;
    this.pending = [];
    setTimeout(() => this.store.announce(events), 900);
    void this.store.refresh();
  }

  protected async retreat(): Promise<void> {
    this.busy.set(true);
    try {
      const { result, events } = await this.api.retreat(this.state()!.sessionId);
      this.pending.push(...events);
      this.confirming.set(false);
      this.finish(result);
    } catch (error) {
      this.store.notify(errorMessage(error));
      if (!isConnectionError(error)) this.quit('/gates');
    }
    this.busy.set(false);
  }

  protected async useHint(): Promise<void> {
    this.busy.set(true);
    try {
      const hint = await this.api.hint(this.state()!.sessionId);
      this.hints.set(hint.hintsLeft);
      this.removed.set(hint.removedChoices);
      this.hintText.set(hint.text);
      this.hintUsed.set(true);
    } catch (error) {
      this.store.notify(errorMessage(error));
    }
    this.busy.set(false);
    this.field()?.nativeElement.focus();
  }

  protected async usePotion(): Promise<void> {
    this.busy.set(true);
    try {
      const potion = await this.api.potion(this.state()!.sessionId);
      this.hp.set(potion.hp);
      this.potions.set(potion.potionsLeft);
      this.audio.play('win');
    } catch (error) {
      this.store.notify(errorMessage(error));
    }
    this.busy.set(false);
    this.field()?.nativeElement.focus();
  }

  protected leave(): void {
    if (this.result()) this.quit(this.home());
    else this.confirming.set(true);
  }

  protected quit(url: string): void {
    this.store.announce(this.pending);
    this.pending = [];
    void this.store.refresh();
    void this.router.navigateByUrl(url);
  }

  protected async again(): Promise<void> {
    this.busy.set(true);
    try {
      const state = await this.api.start(this.store.request()!);
      this.store.battle.set(state);
      localStorage.setItem(keyOf('battle'), state.sessionId);
      this.begin(state);
    } catch (error) {
      this.store.notify(errorMessage(error));
      this.quit('/gates');
    }
    this.busy.set(false);
  }

  protected onKey(event: KeyboardEvent): void {
    const q = this.question();
    if (event.repeat || event.ctrlKey || event.metaKey || q.input !== 'choice' || this.confirming() || this.store.events().length) return;
    const choice = q.choices[Number(event.key) - 1];
    if (choice && !this.removed().includes(choice)) void this.submit([choice]);
  }
}
