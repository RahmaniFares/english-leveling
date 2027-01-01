import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { GameStore } from '../core/game-store';
import { LEARNING, learn, tr } from '../core/lang';
import { Icon, Logo } from '../shared/icon';
import { LanguageChoice } from '../shared/language-choice';

@Component({
  imports: [FormsModule, Icon, LanguageChoice, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="login">
      <form class="window frame stack" aria-labelledby="login-title" (ngSubmit)="submit()">
        <app-logo />
        <h1 id="login-title" class="display">{{ creating() ? tr('Créer un compte', 'Create an account') : tr('Connexion', 'Sign in') }}</h1>
        <app-language-choice />
        <label for="email">Email</label>
        <input id="email" name="email" class="field" type="email" autocomplete="username" maxlength="254" required [(ngModel)]="email" />
        <label for="password">{{ creating() ? tr('Mot de passe (8 caractères au minimum)', 'Password (at least 8 characters)') : tr('Mot de passe', 'Password') }}</label>
        <div class="password">
          <input id="password" name="password" class="field" [type]="visible() ? 'text' : 'password'" [attr.autocomplete]="creating() ? 'new-password' : 'current-password'" required [(ngModel)]="password" />
          <button class="icon-btn" type="button" [attr.aria-pressed]="visible()" [attr.aria-label]="tr('Afficher le mot de passe', 'Show password')" (click)="visible.set(!visible())"><app-icon name="eye" /></button>
        </div>
        <p class="login-error" role="alert">{{ error() }}</p>
        <button class="btn" type="submit" [disabled]="busy()">{{ busy() ? tr('Un instant…', 'One moment…') : creating() ? tr('Créer mon compte', 'Create my account') : tr('Se connecter', 'Sign in') }}</button>
        <button class="btn ghost" type="button" [disabled]="busy()" (click)="toggle()">{{ creating() ? tr("J'ai déjà un compte", 'I already have an account') : tr('Créer un compte', 'Create an account') }}</button>
      </form>
    </main>
  `,
})
export class Login {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly store = inject(GameStore);
  private readonly router = inject(Router);
  protected readonly tr = tr;
  protected readonly creating = signal(false);
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly visible = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected toggle(): void {
    this.creating.update((on) => !on);
    this.error.set('');
  }

  protected async submit(): Promise<void> {
    const email = this.email().trim();
    if (this.busy() || !email || !this.password()) return;
    if (this.creating() && this.password().length < 8) return this.error.set(tr('Il faut au moins 8 caractères.', 'Use at least 8 characters.'));
    this.busy.set(true);
    this.error.set('');
    try {
      await (this.creating() ? this.auth.register(email, this.password()) : this.auth.login(email, this.password()));
      this.store.player.set(null);
      if (this.creating() || !(await this.returnToLast())) await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(errorMessage(error));
    }
    this.busy.set(false);
  }

  /** Nouvel appareil : on rouvre la langue jouée en dernier, sauf si l'autre vient d'être choisie ici. */
  private async returnToLast(): Promise<boolean> {
    if (sessionStorage.getItem('chosen')) return false;
    const played = await this.api.languages().catch(() => []);
    const last = played.filter((l) => l.started).sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? ''))[0];
    if (!last || last.id === LEARNING) return false;
    learn(last.id);
    return true;
  }
}
