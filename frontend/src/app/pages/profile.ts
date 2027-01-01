import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { Auth } from '../core/auth';
import { GameStore } from '../core/game-store';
import { Mode, Skill } from '../core/models';
import { Icon } from '../shared/icon';
import { Modal } from '../shared/modal';
import { Cue, Model3d } from '../three/model3d';

@Component({
  imports: [FormsModule, Icon, Modal, Model3d],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.player(); as p) {
      <main class="page profile">
        <div class="profile-grid">
          <section class="status frame">
            <h1 class="display">Statut</h1>
            <app-model3d class="hunter-stage" model="hunter" [rank]="p.rank" [cue]="arrival"><img src="/art/hunter.webp" alt="" /></app-model3d>
            <div class="status-top">
              <strong class="status-level display">{{ p.level }}<small>Niveau</small></strong>
              <dl>
                <div><dt>Nom</dt><dd>{{ p.name }}</dd></div>
                <div><dt>Rang</dt><dd>{{ p.rank }}</dd></div>
                <div><dt><label for="title">Titre</label></dt><dd>
                  @if (p.titles.length) {
                    <select id="title" class="field" (change)="equip($any($event.target).value)">
                      @for (t of p.titles; track t) { <option [value]="t" [selected]="t === p.title">{{ t }}</option> }
                    </select>
                  } @else { Aucun }
                </dd></div>
              </dl>
            </div>
            <div class="bar" role="progressbar" aria-label="Expérience" [attr.aria-valuenow]="p.xp" aria-valuemin="0" [attr.aria-valuemax]="p.xpNext"><i [style.transform]="'scaleX(' + p.xp / p.xpNext + ')'"></i></div>
            <small class="muted">{{ p.xp }} / {{ p.xpNext }} XP</small>
            <ul class="stats">
              @for (s of stats; track s.id) {
                <li [class.five]="p.statPoints >= 5"><span><strong>{{ s.name }}</strong><small>{{ s.effect }}</small></span><b>{{ p.stats[s.id] || 0 }}</b>
                  <button class="icon-btn" type="button" [disabled]="!p.statPoints || busy()" [attr.aria-label]="'Ajouter un point en ' + s.name" (click)="spend(s.id, 1)"><app-icon name="plus" /></button>
                  @if (p.statPoints >= 5) { <button class="icon-btn" type="button" [disabled]="busy()" [attr.aria-label]="'Ajouter cinq points en ' + s.name" (click)="spend(s.id, 5)">+5</button> }</li>
              }
            </ul>
            <p class="points">Points disponibles : <strong>{{ p.statPoints }}</strong></p>
          </section>
          <div class="stack-lg">
            <section><h2 class="display">Bilan</h2>
              <dl class="tiles">
                <div class="card frame"><dt>Bonnes réponses</dt><dd>{{ p.correct }}</dd></div>
                <div class="card frame"><dt>Précision</dt><dd>{{ accuracy() }}</dd></div>
                <div class="card frame"><dt>Portails</dt><dd>{{ p.gatesCleared }}</dd></div>
                <div class="card frame"><dt>Boss</dt><dd>{{ p.bossesDefeated }} / 6</dd></div>
                <div class="card frame"><dt>Ombres</dt><dd>{{ p.shadows }}</dd></div>
                <div class="card frame"><dt>Meilleure série</dt><dd>{{ p.bestStreak }} j</dd></div>
              </dl></section>
            <section><h2 class="display">Compétences</h2>
              @if (skills().length) {
                <ul class="stack">
                  @for (s of skills(); track s.id) {
                    <li><button class="card frame row" type="button" [disabled]="busy()" (click)="train(s)"><i class="fill" [style.transform]="'scaleX(' + s.correct / s.total + ')'"></i>
                      <span><strong>{{ s.name }}</strong><small>{{ s.correct }} / {{ s.total }}, touche pour t'entraîner</small></span><span class="count">{{ percent(s) }} %</span></button></li>
                  }
                </ul>
              } @else { <p class="card frame">Combats dans les portails : tes points faibles, temps par temps, s'afficheront ici.</p> }
            </section>
            <section><h2 class="display">Titres</h2>
              <ul class="stack">
                @for (a of p.achievements; track a.id) {
                  <li class="card frame row" [class.faded]="!a.unlocked"><i class="fill" [style.transform]="'scaleX(' + a.progress / a.threshold + ')'"></i>
                    <span><strong>{{ a.title }}</strong><small>{{ a.description }}</small></span>
                    @if (a.unlocked) { <app-icon name="check" /> } @else { <span class="count">[{{ a.progress }} / {{ a.threshold }}]</span> }</li>
                }
              </ul></section>
            <section><h2 class="display">Réglages</h2>
              <div class="stack">
                @if (audio.canSpeak) {
                  <button class="card frame row" type="button" (click)="audio.nextRate(); audio.speak('The meeting starts at nine thirty.')"><span><strong>Vitesse des voix</strong><small>Touche pour changer et écouter</small></span><span class="count">{{ audio.rate().name }}</span></button>
                }
                <button class="card frame row" type="button" [attr.aria-pressed]="audio.enabled()" (click)="audio.toggle()"><span><strong>Effets sonores</strong><small>{{ audio.enabled() ? 'Activés' : 'Coupés' }}</small></span><app-icon [name]="audio.enabled() ? 'sound' : 'mute'" /></button>
                @if (auth.connected()) {
                  <button class="card frame row" type="button" (click)="openPassword()"><span><strong>Mot de passe</strong><small>Touche pour le changer</small></span></button>
                  <button class="card frame row" type="button" (click)="auth.logout()"><span><strong>Se déconnecter</strong><small>Sur cet appareil</small></span></button>
                }
                <button class="card frame row danger" type="button" (click)="confirming.set(true)"><span><strong>Recommencer à zéro</strong><small>Efface ta progression</small></span></button>
              </div></section>
            <p class="credits">Modèles 3D : <a href="https://sketchfab.com/3d-models/sung-jin-woo-solo-leveling-7a8915cd565249859f6cd27bec914f56" target="_blank" rel="noopener">Sung Jin-Woo</a> par 4xp2,
              <a href="https://sketchfab.com/3d-models/igris-bosssolo-leveling-arsie-ec6c37cb8d31456ea7acaf1a443a73aa" target="_blank" rel="noopener">Igris</a> par 20062020year,
              <a href="https://sketchfab.com/3d-models/solo-leveling-shadow-soldier-bellion-b59ab8e9fdc9478d9114341dd92b77b2" target="_blank" rel="noopener">Bellion</a> par crazymagicknife,
              licence <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, modifiés (couleurs, poses, compression).</p>
          </div>
        </div>
        @if (changing()) {
          <dialog appModal class="window frame" aria-labelledby="password-title" (close)="changing.set(false)">
            <h2 id="password-title" class="display">Mot de passe</h2>
            <form class="stack" (ngSubmit)="changePassword()">
              <label for="current">Mot de passe actuel</label>
              <input id="current" name="current" class="field" type="password" autocomplete="current-password" required [(ngModel)]="current" autofocus />
              <label for="next">Nouveau mot de passe (8 caractères au minimum)</label>
              <input id="next" name="next" class="field" type="password" autocomplete="new-password" minlength="8" maxlength="72" required [(ngModel)]="next" />
              <p class="login-error" role="alert">{{ passwordError() }}</p>
              <button class="btn" type="submit" [disabled]="busy() || !current() || next().length < 8">Changer</button>
              <button class="btn ghost" type="button" (click)="changing.set(false)">Annuler</button>
            </form>
          </dialog>
        }
        @if (confirming()) {
          <dialog appModal class="window frame" aria-labelledby="reset-title" (close)="confirming.set(false)">
            <h2 id="reset-title" class="display">Tout effacer ?</h2>
            <p class="window-text">Niveau, or, titres et ombres seront perdus. Une copie de secours est gardée.</p>
            <div class="stack"><button class="btn" type="button" (click)="confirming.set(false)">Garder ma progression</button>
              <button class="btn ghost" type="button" (click)="reset()">Tout effacer</button></div>
          </dialog>
        }
      </main>
    }
  `,
})
export class Profile {
  protected readonly store = inject(GameStore);
  protected readonly audio = inject(AudioFx);
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);
  protected readonly changing = signal(false);
  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly passwordError = signal('');
  protected readonly accuracy = computed(() => {
    const p = this.store.player()!;
    const total = p.correct + p.wrong;
    return total ? Math.round((100 * p.correct) / total) + ' %' : '–';
  });
  /** Les compétences déjà travaillées, la plus faible d'abord. */
  protected readonly skills = computed(() => (this.store.player()?.skills ?? []).filter((s) => s.total).sort((a, b) => a.correct / a.total - b.correct / b.total));
  protected readonly arrival: Cue = { action: 'arise' };
  protected readonly stats = [
    { id: 'strength', name: 'Force', effect: '+2 % d\'XP par point' },
    { id: 'vitality', name: 'Vitalité', effect: '+1 PV tous les 5 points' },
    { id: 'agility', name: 'Agilité', effect: '+0,5 s de chrono par point' },
    { id: 'intelligence', name: 'Intelligence', effect: '+1 indice tous les 4 points' },
    { id: 'perception', name: 'Perception', effect: '+3 % d\'or, meilleur butin' },
  ];

  constructor() {
    void this.store.refresh();
  }

  protected equip = (title: string) => this.store.update(() => this.api.equipTitle(title));

  protected percent = (s: Skill) => Math.round((100 * s.correct) / s.total);

  protected async train(skill: Skill): Promise<void> {
    this.busy.set(true);
    await this.store.startBattle({ mode: skill.tenseId ? 'conjugation' : (skill.id as Mode), rank: this.store.player()!.rank, tenseId: skill.tenseId });
    this.busy.set(false);
  }

  protected async spend(stat: string, count: number): Promise<void> {
    this.busy.set(true);
    if (await this.store.update(() => this.api.spendStat(stat, count))) this.audio.play('hit');
    this.busy.set(false);
  }

  protected openPassword(): void {
    this.current.set('');
    this.next.set('');
    this.passwordError.set('');
    this.changing.set(true);
  }

  protected async changePassword(): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.changePassword(this.current(), this.next());
      this.changing.set(false);
      this.store.notify('Mot de passe changé. Tes autres appareils doivent se reconnecter.');
    } catch (error) {
      this.passwordError.set(errorMessage(error));
    }
    this.busy.set(false);
  }

  protected async reset(): Promise<void> {
    if (!(await this.store.update(() => this.api.reset()))) return;
    localStorage.removeItem('questSeen');
    await this.router.navigateByUrl('/');
  }
}
