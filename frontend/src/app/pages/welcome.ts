import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { AudioFx } from '../core/audio';
import { GameStore } from '../core/game-store';
import { Icon, Logo } from '../shared/icon';
import { Modal } from '../shared/modal';

@Component({
  imports: [FormsModule, Icon, Logo, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="welcome">
      <div class="welcome-art" aria-hidden="true"></div>
      <p class="welcome-brand display"><app-logo /> English Leveling</p>
      <div class="welcome-copy">
        <h1 class="display"><span>Ton</span> <span class="lit">éveil</span> <span>commence !</span></h1>
        <p>Apprends les verbes anglais. Franchis les portails. Lève ton armée des ombres.</p>
        <button class="btn" type="button" (click)="open()">Commencer</button>
      </div>
      @if (asking()) {
        <dialog appModal class="window frame" aria-labelledby="awaken-title" (close)="asking.set(false)">
          <header class="window-head">
            <span class="window-icon frame"><app-icon name="info" /></span>
            <h2 id="awaken-title" class="frame display">Notification</h2>
          </header>
          <p class="window-text">[Tu remplis les conditions pour devenir <strong>Joueur</strong>. Acceptes-tu ?]</p>
          <form class="stack" (ngSubmit)="awaken()">
            <label for="name">Nom du chasseur</label>
            <input id="name" name="name" class="field" maxlength="20" autocomplete="nickname" required [(ngModel)]="name" autofocus />
            <button class="btn" type="submit" [disabled]="!name().trim() || busy()">Accepter</button>
            <button class="btn ghost" type="button" (click)="asking.set(false)">Refuser</button>
          </form>
        </dialog>
      }
    </main>
  `,
})
export class Welcome {
  private readonly api = inject(Api);
  private readonly store = inject(GameStore);
  private readonly router = inject(Router);
  private readonly audio = inject(AudioFx);
  protected readonly asking = signal(false);
  protected readonly busy = signal(false);
  protected readonly name = signal('');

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
