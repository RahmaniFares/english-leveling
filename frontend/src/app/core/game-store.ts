import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api, errorMessage, isConnectionError, isStatus } from './api';
import { AudioFx } from './audio';
import { keyOf } from './lang';
import { GameEvent, Player, QuizState, RankId, StartRequest, Training } from './models';

/** État partagé : joueur, combat en cours, messages du Système. */
@Injectable({ providedIn: 'root' })
export class GameStore {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly audio = inject(AudioFx);

  readonly player = signal<Player | null>(null);
  readonly battle = signal<QuizState | null>(null);
  readonly request = signal<StartRequest | null>(null);
  readonly offline = signal(false);
  /** Le serveur demande de se connecter. */
  readonly signedOut = signal(false);
  readonly toast = signal<string | null>(null);
  /** File d'attente des grandes animations (ombre, niveau, rang...). */
  readonly events = signal<GameEvent[]>([]);
  readonly questOpen = signal(false);
  /** Cours affiché en dernier. */
  readonly courseRank = signal<RankId | null>(null);

  /** Combat ou entraînement interrompu (page rechargée, application fermée), à proposer sur l'accueil. */
  readonly unfinished = signal<{ title: string; url: string } | null>(null);

  private playingSince = 0;
  private lastPlay = 0;

  /** Minutes jouées sans vraie pause (dix minutes d'arrêt remettent le compteur à zéro). */
  minutesPlayed(): number {
    const now = Date.now();
    if (now - this.lastPlay > 600_000) this.playingSince = now;
    this.lastPlay = now;
    return Math.floor((now - this.playingSince) / 60_000);
  }

  private toastTimer?: ReturnType<typeof setTimeout>;

  async ensure(): Promise<Player | null> {
    if (!this.player()) await this.refresh();
    return this.player();
  }

  async refresh(): Promise<void> {
    try {
      this.player.set(await this.api.player());
      this.offline.set(false);
      this.signedOut.set(false);
    } catch (error) {
      if (isStatus(error, 401)) {
        this.offline.set(false);
        this.signedOut.set(true);
        return;
      }
      if (!this.player()) this.offline.set(true);
      this.notify(errorMessage(error));
    }
  }

  /** Exécute une action qui renvoie le joueur à jour. Renvoie false en cas d'échec. */
  async update(action: () => Promise<Player>): Promise<boolean> {
    try {
      this.player.set(await action());
      return true;
    } catch (error) {
      this.notify(errorMessage(error));
      return false;
    }
  }

  async startBattle(choice: StartRequest): Promise<boolean> {
    const request = { ...choice, audio: this.audio.canHear() };
    try {
      const state = await this.api.start(request);
      this.minutesPlayed();
      this.battle.set(state);
      this.request.set(request);
      localStorage.setItem(keyOf('battle'), state.sessionId);
      await this.router.navigateByUrl('/battle');
      return true;
    } catch (error) {
      this.notify(errorMessage(error));
      return false;
    }
  }

  /** Retrouve le combat en cours après un rechargement de la page. */
  async resumeBattle(): Promise<boolean> {
    const state = await this.stored('battle', (id) => this.api.resume(id));
    if (!state) return false;
    this.battle.set(state);
    this.request.set({ mode: state.mode, rank: state.rank, tenseId: state.tenseId, audio: this.audio.canHear() });
    return true;
  }

  /** Entraînement interrompu, s'il correspond à cette unité. */
  async resumeTraining(unitId?: string): Promise<Training | null> {
    const session = await this.stored('training', (id) => this.api.resumeTraining(id));
    return !unitId || session?.unitId === unitId ? session : null;
  }

  async findUnfinished(): Promise<void> {
    this.unfinished.set(null);
    const battle = await this.stored('battle', (id) => this.api.resume(id));
    const training = battle ? null : await this.resumeTraining();
    this.unfinished.set(battle ? { title: battle.bossName ?? battle.gateName, url: '/battle' }
      : training ? { title: training.title, url: `/training/${training.unitId}` } : null);
  }

  /** Session dont l'identifiant est gardé sur l'appareil. Oubliée si le serveur ne la connaît plus. */
  private async stored<T>(key: 'battle' | 'training', load: (id: string) => Promise<T>): Promise<T | null> {
    const id = localStorage.getItem(keyOf(key));
    if (!id) return null;
    try {
      return await load(id);
    } catch (error) {
      if (!isConnectionError(error)) localStorage.removeItem(keyOf(key));
      return null;
    }
  }

  /** Plusieurs niveaux gagnés d'un coup ne donnent qu'une seule animation. */
  announce(events: GameEvent[]): void {
    const lastLevel = events.filter((e) => e.type === 'level-up').at(-1);
    const kept = events.filter((e) => e.type !== 'level-up' || e === lastLevel);
    if (kept.length) this.events.update((queue) => [...queue, ...kept]);
  }

  nextEvent(): void {
    this.events.update((queue) => queue.slice(1));
  }

  notify(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3500);
  }
}
