import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { Icon, Logo } from '../shared/icon';
import { LanguageChoice } from '../shared/language-choice';
import { Modal } from '../shared/modal';
import { APP_NAME, tr } from '../core/lang';

@Component({
  imports: [FormsModule, Icon, LanguageChoice, Logo, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="welcome">
      <div class="welcome-art" aria-hidden="true"></div>
      <p class="welcome-brand display"><app-logo /> {{ appName }}</p>
      <div class="welcome-copy">
        <h1 class="display"><span>{{ tr('Ton', 'Your') }}</span> <span class="lit">{{ tr('éveil', 'awakening') }}</span> <span>{{ tr('commence !', 'begins!') }}</span></h1>
        <p>{{ tr('Apprends les verbes anglais. Franchis les portails. Lève ton armée des ombres.', 'Learn French verbs. Enter the gates. Raise your army of shadows.') }}</p>
        <button class="btn" type="button" (click)="open()">{{ tr('Commencer', 'Start') }}</button>
        <app-language-choice />
      </div>
      @if (asking()) {
        <dialog appModal class="window frame" aria-labelledby="awaken-title" (close)="asking.set(false)">
          <header class="window-head">
            <span class="window-icon frame"><app-icon name="info" /></span>
            <h2 id="awaken-title" class="frame display">Notification</h2>
          </header>
          <p class="window-text">[{{ tr('Tu remplis les conditions pour devenir', 'You have met the conditions to become a') }} <strong>{{ tr('Joueur', 'Player') }}</strong>. {{ tr('Acceptes-tu ?', 'Do you accept?') }}]</p>
          <form class="stack" (ngSubmit)="awaken()">
            <label for="name">{{ tr('Nom du chasseur', 'Hunter name') }}</label>
            <input id="name" name="name" class="field" maxlength="20" autocomplete="nickname" required [(ngModel)]="name" autofocus />
            <button class="btn" type="submit" [disabled]="!name().trim() || busy()">{{ tr('Accepter', 'Accept') }}</button>
            <button class="btn ghost" type="button" (click)="asking.set(false)">{{ tr('Refuser', 'Decline') }}</button>
          </form>
        </dialog>
      }
    </main>
  `,
})
export class Welcome {
  protected readonly tr = tr;
  private readonly api = inject(Api);
  private readonly store = inject(GameStore);
  private readonly router = inject(Router);
  private readonly audio = inject(AudioFx);
  protected readonly asking = signal(false);
  protected readonly busy = signal(false);
  protected readonly name = signal('');

  protected readonly appName = APP_NAME;

  constructor() {
    // Seconde langue : le chasseur garde son nom, sauf s'il en choisit un autre.
    this.api.languages().then((all) => { if (!this.name()) this.name.set(all.find((l) => l.started)?.name ?? ''); }, () => {});
  }

  protected open(): void {
    this.audio.play('gate');
    this.asking.set(true);
  }

  protected async awaken(): Promise<void> {
    if (!this.name().trim() || this.busy()) return;
    this.busy.set(true);
    if (await this.store.update(() => this.api.awaken(this.name()))) {
      this.audio.play('level');
      await this.router.navigateByUrl('/home');
    }
    this.busy.set(false);
  }
}
