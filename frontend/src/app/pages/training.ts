import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api, errorMessage, isConnectionError, isStatus } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { AudioLine, TOEIC_PARTS, Training, TrainingFeedback, TrainingGroup, TrainingQuestion, TrainingResult } from '../core/models';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';

/** Un écran : une question seule, ou un document (texte, enregistrement) avec toutes ses questions. */
interface Screen { group: TrainingGroup; questions: TrainingQuestion[]; audio: AudioLine[] }
interface Reply extends TrainingFeedback { choice: number }

const LETTERS = ['A', 'B', 'C', 'D'];
const isListening = (part: number) => part >= 1 && part <= 4;

@Component({
  imports: [RouterLink, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <main class="battle training">
      @if (session(); as s) {
        <h1 class="sr-only">{{ s.title }}</h1>
        @if (result(); as r) {
          <section class="result">
            <p class="kicker">{{ s.title }}</p>
            <h2 class="display">{{ verdict().title }}</h2>
            <p>{{ verdict().text }}</p>
            <dl class="tiles">
              <div class="card frame"><dt>Réussite</dt><dd>{{ r.percent }} %</dd></div>
              <div class="card frame"><dt>Réponses justes</dt><dd>{{ r.correct }} / {{ r.total }}</dd></div>
              <div class="card frame"><dt>XP</dt><dd>+{{ r.xp }}</dd></div>
              <div class="card frame"><dt>Or</dt><dd>+{{ r.gold }}</dd></div>
            </dl>
            @if (r.parts.length > 1) {
              <ul class="stack parts">
                @for (p of r.parts; track p.part) {
                  <li class="card frame row"><i class="fill" [style.transform]="'scaleX(' + p.correct / p.total + ')'"></i><span><strong>{{ partName(p.part) }}</strong></span><span class="count">{{ p.correct }} / {{ p.total }}</span></li>
                }
              </ul>
            }
            @if (r.corrections.length) {
              <div class="mistakes">
                <h3 class="display">Corrections</h3>
                <ul class="stack">
                  @for (c of r.corrections; track $index) {
                    <li class="card frame"><small>{{ partName(c.part) }}</small><span lang="en">{{ c.prompt }}</span><br />
                      <s>{{ c.given ?? 'sans réponse' }}</s> <strong>{{ c.expected }}</strong><p class="note">{{ c.why }}</p></li>
                  }
                </ul>
              </div>
            }
            <div class="result-actions">
              @if (r.passed && nextId()) { <a class="btn" [routerLink]="['/courses', nextId()]">Unité suivante</a> }
              @if (r.suggested; as rank) { <a class="btn" routerLink="/courses" (click)="store.courseRank.set(rank)">Voir le cours de rang {{ rank }}</a> }
              @else if (r.unitId !== 'review') { <button class="btn" [class.ghost]="r.passed && nextId()" type="button" [disabled]="busy()" (click)="begin(id(), true)">{{ r.unitId === 'words' ? 'Encore des mots' : 'Recommencer' }}</button> }
              <a class="btn ghost" routerLink="/courses">Retour aux cours</a>
            </div>
          </section>
        } @else if (screen()) {
          <header class="battle-top">
            <button class="icon-btn" type="button" aria-label="Quitter l'entraînement" (click)="confirming.set(true)"><app-icon name="close" /></button>
            <div class="bar" role="progressbar" aria-label="Questions répondues" [attr.aria-valuenow]="answered()" aria-valuemin="0" [attr.aria-valuemax]="s.total"><i [style.transform]="'scaleX(' + answered() / s.total + ')'"></i></div>
            @if (exam()) { <span class="count" role="timer" [class.urgent]="timeLeft() < 60"><app-icon name="flame" /> {{ clock() }}</span> }
            @else { <span class="count">{{ answered() }} / {{ s.total }}</span> }
          </header>
          @for (page of [screen()!]; track page) {
            <section class="question sheet" [class.split]="page.group.passage">
              <div class="document">
                <p class="instruction">{{ partName(page.group.part) }}</p>
                @if (page.audio.length) {
                  <button class="btn listen" type="button" [class.ghost]="playing()" [disabled]="exam() && heard()" (click)="listen()">
                    <app-icon [name]="playing() ? 'close' : 'sound'" />
                    {{ playing() ? (exam() ? 'Écoute en cours' : 'Arrêter') : !heard() ? 'Écouter' : exam() ? 'Déjà écouté' : 'Réécouter' }}
                  </button>
                  @if (!exam()) { <button class="chip center-chip" type="button" [disabled]="playing()" (click)="audio.nextRate()">Vitesse {{ audio.rate().name }}</button> }
                  @if (!heard() && !silent()) { <p class="note center">{{ page.group.part === 2 ? 'Écoute la question et les trois réponses.' : "Lis d'abord les questions, puis écoute." }}</p> }
                  @if (silent()) { <p class="note center">La voix n'est pas disponible sur cet appareil : voici le texte.</p> }
                  @if (page.group.part !== 2 && (silent() || (!exam() && complete()))) {
                    <div class="passage frame" lang="en">@for (line of page.audio; track $index) { <p>@if (page.audio.length > 1) { <b>{{ line.voice === 'M' ? 'Man' : 'Woman' }}: </b> }{{ line.text }}</p> }</div>
                  }
                }
                @if (page.group.passage) { <div class="passage frame" lang="en">{{ page.group.passage }}</div> }
              </div>
              <div class="stack-lg">
                @for (q of page.questions; track q.index) {
                  @let reply = replies()[q.index];
                  @let hidden = page.group.part === 2 && !silent() && (exam() || !reply);
                  <div class="item" role="group" [attr.aria-label]="'Question ' + (q.index + 1)">
                    @if (!hidden) { <p class="ask" [class.big]="page.group.part === 0">{{ q.prompt }}</p> }
                    <div class="choices" [class.letters]="hidden">
                      @for (choice of q.choices; track $index; let i = $index) {
                        <button class="card frame" type="button" [disabled]="!exam() && !!reply" [attr.aria-pressed]="reply?.choice === i"
                          [class.right]="reply?.right === i" [class.wrong]="reply?.correct === false && reply?.choice === i" [class.picked]="exam() && reply?.choice === i"
                          (click)="choose(q, i)"><b class="letter">{{ letters[i] }}</b>@if (!hidden) { <span>{{ choice }}</span> }</button>
                      }
                    </div>
                    @if (reply?.why) { <div class="why" role="status"><p><b>{{ reply.correct ? 'Exact.' : 'Pourquoi ?' }}</b> {{ reply.why }}</p></div> }
                  </div>
                }
              </div>
            </section>
          }
          <footer class="sheet-actions">
            @if (canGoBack()) { <button class="btn ghost" type="button" [disabled]="busy()" (click)="move(-1)">Précédent</button> }
            <button #next class="btn" type="button" [disabled]="busy() || (!exam() && !complete())" (click)="move(1)">{{ last() ? 'Voir le résultat' : 'Continuer' }}</button>
          </footer>
        }
        @if (confirming()) {
          <dialog appModal class="window frame" aria-labelledby="leave-title" (close)="confirming.set(false)">
            <h2 id="leave-title" class="display">Arrêter ici ?</h2>
            <p class="window-text">Cet entraînement ne sera pas compté.</p>
            <div class="stack">
              <button class="btn" type="button" (click)="confirming.set(false)">Continuer</button>
              <a class="btn ghost" routerLink="/courses" (click)="forget()">Quitter</a>
            </div>
          </dialog>
        }
      }
    </main>
  `,
})
export class TrainingPage {
  /** Identifiant d'unité, ou « review ». */
  readonly id = input.required<string>();
  private readonly api = inject(Api);
  protected readonly store = inject(GameStore);
  private readonly router = inject(Router);
  protected readonly audio = inject(AudioFx);
  private readonly nextButton = viewChild<ElementRef<HTMLButtonElement>>('next');

  protected readonly session = signal<Training | null>(null);
  protected readonly result = signal<TrainingResult | null>(null);
  protected readonly nextId = signal<string | null>(null);
  protected readonly replies = signal<Record<number, Reply | undefined>>({});
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);
  protected readonly timeLeft = signal(0);
  protected readonly playing = signal(false);
  /** Aucune voix sur l'appareil : on affiche le texte à lire. */
  protected readonly silent = signal(!this.audio.canSpeak);
  private readonly position = signal(0);
  private readonly heardScreens = signal<number[]>([]);
  protected readonly letters = LETTERS;

  private readonly screens = computed<Screen[]>(() => (this.session()?.groups ?? []).flatMap((group) => {
    if ([3, 4, 6, 7].includes(group.part)) return [{ group, questions: group.questions, audio: group.audio }];
    return group.questions.map((q) => ({
      group, questions: [q],
      audio: group.part === 2 ? [{ voice: 'W' as const, text: q.prompt }, ...q.choices.map((c, i) => ({ voice: 'M' as const, text: `${LETTERS[i]}. ${c}` }))] : [],
    }));
  }));
  protected readonly screen = computed(() => this.screens()[this.position()] as Screen | undefined);
  protected readonly exam = computed(() => this.session()?.kind === 'exam');
  protected readonly last = computed(() => this.position() === this.screens().length - 1);
  protected readonly heard = computed(() => this.heardScreens().includes(this.position()));
  protected readonly answered = computed(() => Object.keys(this.replies()).length);
  protected readonly complete = computed(() => !!this.screen()?.questions.every((q) => this.replies()[q.index]));
  /** Comme à l'examen : on peut revenir en arrière dans la lecture, pas dans l'écoute. */
  protected readonly canGoBack = computed(() => {
    const before = this.screens()[this.position() - 1];
    return this.exam() && !!before && !isListening(before.group.part);
  });
  protected readonly clock = computed(() => `${Math.floor(this.timeLeft() / 60)}:${String(this.timeLeft() % 60).padStart(2, '0')}`);
  protected readonly verdict = computed(() => {
    const r = this.result()!;
    if (r.suggested) return { title: `Rang ${r.suggested}`, text: `C'est au cours de rang ${r.suggested} que tu apprendras le plus vite.` };
    if (r.unitId === 'simulation') return { title: 'Simulation terminée', text: 'Ton score est gardé dans la page Cours, pour suivre tes progrès.' };
    if (r.unitId === 'words') return { title: 'Mots révisés', text: 'Un mot su revient de plus en plus tard. Un mot raté revient dès la prochaine série.' };
    if (r.passed) return { title: r.kind === 'exam' ? 'Test réussi' : 'Unité réussie', text: 'Le Système reconnaît tes progrès.' };
    return { title: 'Pas encore', text: 'Il faut 70 %. Relis les corrections, puis recommence.' };
  });
  private timer?: ReturnType<typeof setInterval>;
  private destroyed = false;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.begin(id));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearInterval(this.timer);
      this.audio.stop();
    });
    // Question seule corrigée : Entrée suffit pour continuer.
    afterRenderEffect(() => {
      if (!this.exam() && this.complete() && this.screen()?.questions.length === 1) this.nextButton()?.nativeElement.focus({ preventScroll: true });
    });
  }

  protected partName = (part: number) => (part ? `Partie ${part} : ` : '') + TOEIC_PARTS[part];

  /** Reprend l'entraînement interrompu de cette unité, ou en commence un nouveau. */
  protected async begin(id: string, fresh = false): Promise<void> {
    this.busy.set(true);
    try {
      const session = (fresh ? null : await this.store.resumeTraining(id)) ?? (await this.api.startTraining(id));
      if (this.destroyed) return;
      localStorage.setItem('training', session.sessionId);
      this.restore(session);
      this.heardScreens.set([]);
      this.result.set(null);
      const next = this.screens().findIndex((s) => s.questions.some((q) => !this.replies()[q.index]));
      this.position.set(next < 0 ? this.screens().length - 1 : next);
      scrollTo(0, 0);
      clearInterval(this.timer);
      if (session.seconds) this.countdown(session.seconds);
    } catch (error) {
      this.fail(error);
    }
    this.busy.set(false);
  }

  private restore(session: Training): void {
    this.session.set(session);
    this.replies.set(Object.fromEntries(session.answers.map((a) => [a.index, { ...a.feedback, choice: a.choice }])));
  }

  protected forget(): void {
    localStorage.removeItem('training');
  }

  private countdown(seconds: number): void {
    const deadline = Date.now() + seconds * 1000;
    this.timeLeft.set(seconds);
    this.timer = setInterval(() => {
      this.timeLeft.set(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
      if (this.timeLeft() || this.busy()) return;
      this.store.notify('Temps écoulé.');
      void this.finish();
    }, 500);
  }

  protected listen(): void {
    if (this.playing()) {
      // Au test, l'enregistrement ne s'arrête pas et ne se rejoue pas.
      if (!this.exam()) {
        this.audio.stop();
        this.playing.set(false);
      }
      return;
    }
    const position = this.position();
    this.playing.set(true);
    this.audio.speakLines(this.screen()!.audio, this.exam(), (ok) => {
      if (this.destroyed || position !== this.position()) return;
      this.playing.set(false);
      if (!ok) this.silent.set(true);
    });
    this.heardScreens.update((list) => [...list, position]);
  }

  protected async choose(question: TrainingQuestion, choice: number): Promise<void> {
    if (this.busy() || (!this.exam() && this.replies()[question.index])) return;
    this.busy.set(true);
    try {
      const feedback = await this.api.answerTraining(this.session()!.sessionId, question.index, choice);
      this.replies.update((all) => ({ ...all, [question.index]: { ...feedback, choice } }));
      this.audio.play(feedback.correct === null ? 'tap' : feedback.correct ? 'hit' : 'miss');
    } catch (error) {
      // 409 : la réponse était arrivée, seule la correction s'est perdue.
      if (isStatus(error, 409)) await this.api.resumeTraining(this.session()!.sessionId).then((s) => this.restore(s), (e) => this.fail(e));
      else this.fail(error);
    }
    this.busy.set(false);
  }

  protected move(step: 1 | -1): void {
    if (step === 1 && this.last()) return void this.finish();
    this.audio.stop();
    this.playing.set(false);
    this.position.update((p) => p + step);
    scrollTo(0, 0);
  }

  private async finish(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    clearInterval(this.timer);
    this.audio.stop();
    this.playing.set(false);
    this.confirming.set(false);
    try {
      const result = await this.api.finishTraining(this.session()!.sessionId);
      this.forget();
      const unit = ['review', 'words', 'placement', 'simulation'].includes(result.unitId) ? null : await this.api.lesson(result.unitId).catch(() => null);
      this.nextId.set(unit?.nextId ?? null);
      this.result.set(result);
      this.audio.play(result.passed ? 'win' : 'lose');
      scrollTo(0, 0);
      setTimeout(() => this.store.announce(result.events), 900);
      void this.store.refresh();
    } catch (error) {
      this.fail(error);
    }
    this.busy.set(false);
  }

  private fail(error: unknown): void {
    if (this.destroyed) return;
    // Coupure réseau : rien n'est perdu, l'entraînement attend sur le serveur.
    if (this.session() && isConnectionError(error)) return this.store.notify('Connexion coupée : tes réponses sont gardées, réessaie.');
    if (!isConnectionError(error)) this.forget();
    this.store.notify(errorMessage(error));
    void this.router.navigateByUrl('/courses');
  }

  protected onKey(event: KeyboardEvent): void {
    const screen = this.screen();
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || this.result() || this.confirming() || screen?.questions.length !== 1) return;
    const key = event.key.toUpperCase();
    const choice = LETTERS.includes(key) ? LETTERS.indexOf(key) : Number(key) - 1;
    if (screen.questions[0].choices[choice] !== undefined) void this.choose(screen.questions[0], choice);
  }
}
