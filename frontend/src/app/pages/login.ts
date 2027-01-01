import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { GameStore } from '../core/game-store';
import { Logo } from '../shared/icon';

@Component({
  imports: [FormsModule, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="login">
      <form class="window frame stack" aria-labelledby="login-title" (ngSubmit)="login()">
        <app-logo />
        <h1 id="login-title" class="display">Connexion</h1>
        <label for="email">Email</label>
        <input id="email" name="email" class="field" type="email" autocomplete="username" required [(ngModel)]="email" />
        <label for="password">Mot de passe</label>
        <input id="password" name="password" class="field" type="password" autocomplete="current-password" required [(ngModel)]="password" />
        <p class="login-error" role="alert">{{ error() }}</p>
        <button class="btn" type="submit" [disabled]="busy()">{{ busy() ? 'Connexion…' : 'Se connecter' }}</button>
      </form>
    </main>
  `,
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly store = inject(GameStore);
  private readonly router = inject(Router);
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected async login(): Promise<void> {
    if (this.busy() || !this.email().trim() || !this.password()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.login(this.email().trim(), this.password());
      this.store.player.set(null);
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(errorMessage(error));
    }
    this.busy.set(false);
  }
}
