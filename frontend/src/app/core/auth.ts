import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { LEARNING, type Learning } from './lang';

interface Tokens { accessToken: string; refreshToken: string }

/** Connexion au compte. En local, sans base de données, le serveur ne demande rien et rien ici ne sert. */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly router = inject(Router);
  private refreshing?: Promise<boolean>;

  readonly connected = signal(!!this.tokens());

  accessToken = () => this.tokens()?.accessToken;

  login = (email: string, password: string) => this.request('login', { email, password });
  register = (email: string, password: string) => this.request('register', { email, password });
  changePassword = (currentPassword: string, newPassword: string) => this.request('change-password', { currentPassword, newPassword });

  async logout(): Promise<void> {
    const refreshToken = this.tokens()?.refreshToken;
    try {
      if (refreshToken && (await this.refresh())) await this.send('logout', { refreshToken: this.tokens()!.refreshToken });
    } catch { /* hors ligne : l'appareil oublie quand même la connexion */ }
    this.forget();
    // Rechargement complet : rien du compte ne reste en mémoire.
    location.assign('/login');
  }

  /** Demande un nouveau jeton. Une seule demande à la fois. Renvoie false s'il faut se reconnecter. */
  refresh(): Promise<boolean> {
    return (this.refreshing ??= this.renew().finally(() => (this.refreshing = undefined)));
  }

  askLogin(): void {
    this.forget();
    void this.router.navigateByUrl('/login');
  }

  private async renew(): Promise<boolean> {
    const refreshToken = this.tokens()?.refreshToken;
    if (!refreshToken) return false;
    const response = await this.send('refresh', { refreshToken });
    if (response.status === 401) return false;
    if (!response.ok) throw await failure(response);
    this.keep(await response.json());
    return true;
  }

  private async request(path: string, body: object): Promise<void> {
    let response = await this.send(path, body);
    if (response.status === 401 && !['login', 'register'].includes(path) && (await this.refresh())) response = await this.send(path, body);
    if (!response.ok) throw await failure(response);
    this.keep(await response.json());
  }

  private async send(path: string, body: object): Promise<Response> {
    const token = this.accessToken();
    try {
      return await fetch(`/api/auth/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Learning': LEARNING, ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify(body),
      });
    } catch {
      throw new HttpErrorResponse({ status: 0 });
    }
  }

  private tokens(): Tokens | null {
    try {
      return JSON.parse(localStorage.getItem('account') ?? 'null');
    } catch {
      return null;
    }
  }

  private keep(tokens: Tokens): void {
    localStorage.setItem('account', JSON.stringify(tokens));
    this.connected.set(true);
  }

  private forget(): void {
    localStorage.removeItem('account');
    this.connected.set(false);
  }
}

const failure = async (response: Response) =>
  new HttpErrorResponse({ status: response.status, error: await response.json().catch(() => null) });

/** Ajoute la langue apprise et le jeton ; s'il a expiré, le renouvelle et rejoue la requête. */
export const withAccount: HttpInterceptorFn = (request, next) => {
  const auth = inject(Auth);
  const signed = () => {
    const token = auth.accessToken();
    return request.clone({ setHeaders: { 'X-Learning': LEARNING, ...(token && { Authorization: `Bearer ${token}` }) } });
  };
  return next(signed()).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401) return throwError(() => error);
      return from(auth.refresh()).pipe(
        switchMap((renewed) => {
          if (renewed) return next(signed());
          auth.askLogin();
          return throwError(() => error);
        }),
      );
    }),
  );
};
