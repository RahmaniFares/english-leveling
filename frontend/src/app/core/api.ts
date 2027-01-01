import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { tr } from './lang';
import { AnswerResult, Card, CardAnswer, CardChallenge, ChestId, Courses, GameEvent, Gifts, OpenedChest, QuizResult, Reward, Gate, Hint, Language, Lesson, Player, QuizState, ShopItem, StartRequest, Tense, Training, TrainingFeedback, TrainingResult, Verb, VerbTable } from './models';

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  player = () => this.get<Player>('player');
  awaken = (name: string) => this.post<Player>('player/awaken', { name });
  spendStat = (stat: string, count: number) => this.post<Player>('player/stats', { stat, count });
  equipTitle = (title: string) => this.post<Player>('player/title', { title });
  dismissNotice = () => this.post<Player>('player/notice/dismiss');
  reset = () => this.post<Player>('player/reset');

  languages = () => this.get<Language[]>('languages');

  gates = () => this.get<Gate[]>('gates');
  start = (request: StartRequest) => this.post<QuizState>('quiz/start', request);
  resume = (id: string) => this.get<QuizState>(`quiz/${id}`);
  answer = (id: string, index: number, answers: string[], timedOut: boolean) =>
    this.post<AnswerResult>(`quiz/${id}/answer`, { index, answers, timedOut });
  hint = (id: string) => this.post<Hint>(`quiz/${id}/hint`);
  potion = (id: string) => this.post<{ hp: number; potionsLeft: number }>(`quiz/${id}/potion`);
  retreat = (id: string) => this.post<{ result: QuizResult; events: GameEvent[] }>(`quiz/${id}/retreat`);
  abandon = (id: string) => this.post<void>(`quiz/${id}/abandon`);

  gifts = () => this.get<Gifts>('gifts');
  claimDaily = () => this.post<Reward>('gifts/daily');
  claimWeek = (days: number) => this.post<Reward>(`gifts/week/${days}`);
  buyChest = (id: ChestId) => this.post<Player>(`gifts/chests/${id}/buy`);
  openChest = (id: ChestId) => this.post<OpenedChest>(`gifts/chests/${id}/open`);
  cards = () => this.get<Card[]>('cards');
  cardChallenge = (after?: string) => this.get<CardChallenge>(`cards/challenge${after ? '?after=' + encodeURIComponent(after) : ''}`);
  answerCard = (cardId: string, answer: string) => this.post<CardAnswer>('cards/challenge', { cardId, answer });

  shop = () => this.get<ShopItem[]>('shop');
  buy = (itemId: string) => this.post<Player>('shop/buy', { itemId });
  useElixir = () => this.post<Player>('shop/elixir/use');

  verbs = () => this.get<Verb[]>('codex/verbs');
  verbTable = (id: string) => this.get<VerbTable>(`codex/verbs/${id}`);
  tenses = () => this.get<Tense[]>('codex/tenses');

  courses = () => this.get<Courses>('courses');
  lesson = (id: string) => this.get<Lesson>(`courses/units/${encodeURIComponent(id)}`);
  startTraining = (unitId: string) => this.post<Training>('training/start', { unitId });
  resumeTraining = (id: string) => this.get<Training>(`training/${id}`);
  answerTraining = (id: string, index: number, choice: number) => this.post<TrainingFeedback>(`training/${id}/answer`, { index, choice });
  finishTraining = (id: string) => this.post<TrainingResult>(`training/${id}/finish`);

  private get = <T>(path: string) => firstValueFrom(this.http.get<T>(`/api/${path}`));
  private post = <T>(path: string, body: unknown = {}) => firstValueFrom(this.http.post<T>(`/api/${path}`, body));
}

/** Le serveur n'a pas répondu : la même action peut être retentée. */
export const isConnectionError = (error: unknown) => error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 502);
export const isStatus = (error: unknown, status: number) => error instanceof HttpErrorResponse && error.status === status;

export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (isConnectionError(error)) return tr('Serveur injoignable. Réessaie dans un instant.', 'Server unreachable. Try again in a moment.');
    // Formulaire refusé : la première raison dit quoi corriger.
    const reasons = Object.values<string[]>(error.error?.errors ?? {});
    return reasons[0]?.[0] ?? error.error?.title ?? tr('Une erreur est survenue.', 'Something went wrong.');
  }
  return tr('Une erreur est survenue.', 'Something went wrong.');
}
