import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { AudioFx } from '../core/audio';
import { Auth } from '../core/auth';
import { GameStore } from '../core/game-store';
import { keyOf, learn, LEARNING, tr, type Learning } from '../core/lang';
import { Language, Mode, Skill } from '../core/models';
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
            <h1 class="display">{{ tr('Statut', 'Status') }}</h1>
            <app-model3d class="hunter-stage" model="hunter" [rank]="p.rank" [cue]="arrival"><img src="/art/hunter.webp" alt="" /></app-model3d>
            <div class="status-top">
              <strong class="status-level display">{{ p.level }}<small>{{ tr('Niveau', 'Level') }}</small></strong>
              <dl>
                <div><dt>{{ tr('Nom', 'Name') }}</dt><dd>{{ p.name }}</dd></div>
                <div><dt>{{ tr('Rang', 'Rank') }}</dt><dd>{{ p.rank }}</dd></div>
                <div><dt><label for="title">{{ tr('Titre', 'Title') }}</label></dt><dd>
                  @if (p.titles.length) {
                    <select id="title" class="field" (change)="equip($any($event.target).value)">
                      @for (t of p.titles; track t) { <option [value]="t" [selected]="t === p.title">{{ t }}</option> }
                    </select>
                  } @else { {{ tr('Aucun', 'None') }} }
                </dd></div>
              </dl>
            </div>
            <div class="bar" role="progressbar" [attr.aria-label]="tr('Expérience', 'Experience')" [attr.aria-valuenow]="p.xp" aria-valuemin="0" [attr.aria-valuemax]="p.xpNext"><i [style.transform]="'scaleX(' + p.xp / p.xpNext + ')'"></i></div>
            <small class="muted">{{ p.xp }} / {{ p.xpNext }} XP</small>
            <ul class="stats">
              @for (s of stats; track s.id) {
                <li [class.five]="p.statPoints >= 5"><span><strong>{{ s.name }}</strong><small>{{ s.effect }}</small></span><b>{{ p.stats[s.id] || 0 }}</b>
                  <button class="icon-btn" type="button" [disabled]="!p.statPoints || busy()" [attr.aria-label]="tr('Ajouter un point en ', 'Add one point to ') + s.name" (click)="spend(s.id, 1)"><app-icon name="plus" /></button>
                  @if (p.statPoints >= 5) { <button class="icon-btn" type="button" [disabled]="busy()" [attr.aria-label]="tr('Ajouter cinq points en ', 'Add five points to ') + s.name" (click)="spend(s.id, 5)">+5</button> }</li>
              }
            </ul>
            <p class="points">{{ tr('Points disponibles :', 'Points available:') }} <strong>{{ p.statPoints }}</strong></p>
          </section>
          <div class="stack-lg">
            <section class="languages"><h2 class="display">{{ tr("J'apprends", "I'm learning") }}</h2>
              <div class="stack">
                @for (l of languages(); track l.id) {
                  <button class="card frame row language" type="button" [class.current]="l.id === learning" [attr.aria-pressed]="l.id === learning" [disabled]="busy()" (click)="change(l.id)">
                    <b class="rank-badge display" aria-hidden="true">{{ l.started ? l.rank : '+' }}</b>
                    <span><strong>{{ l.id === 'en' ? tr('Anglais', 'English') : tr('Français', 'French') }}</strong><small>{{ l.started ? tr('Niveau', 'Level') + ' ' + l.level + ', ' + l.totalXp + ' XP' : tr('Pas encore commencé', 'Not started yet') }}</small></span>
                    @if (l.id === learning) { <span class="count"><app-icon name="check" /></span> } @else { <span class="btn small">{{ l.started ? tr('Reprendre', 'Resume') : tr('Commencer', 'Start') }}</span> }</button>
                }
              </div>
              <p class="muted">{{ tr("Niveau, XP, or et ombres sont séparés. Le français s'apprend avec l'interface en anglais.", 'Level, XP, gold and shadows are separate. English is learned with the interface in French.') }}</p></section>
            <section><h2 class="display">{{ tr('Bilan', 'Summary') }}</h2>
              <dl class="tiles">
                <div class="card frame"><dt>{{ tr('Bonnes réponses', 'Right answers') }}</dt><dd>{{ p.correct }}</dd></div>
                <div class="card frame"><dt>{{ tr('Précision', 'Accuracy') }}</dt><dd>{{ accuracy() }}</dd></div>
                <div class="card frame"><dt>{{ tr('Portails', 'Gates') }}</dt><dd>{{ p.gatesCleared }}</dd></div>
                <div class="card frame"><dt>Boss</dt><dd>{{ p.bossesDefeated }} / 6</dd></div>
                <div class="card frame"><dt>{{ tr('Ombres', 'Shadows') }}</dt><dd>{{ p.shadows }}</dd></div>
                <div class="card frame"><dt>{{ tr('Meilleure série', 'Best streak') }}</dt><dd>{{ p.bestStreak }} {{ tr('j', 'd') }}</dd></div>
              </dl></section>
            <section><h2 class="display">{{ tr('Compétences', 'Skills') }}</h2>
              @if (skills().length) {
                <ul class="stack">
                  @for (s of skills(); track s.id) {
                    <li><button class="card frame row" type="button" [disabled]="busy()" (click)="train(s)"><i class="fill" [style.transform]="'scaleX(' + s.correct / s.total + ')'"></i>
                      <span><strong>{{ s.name }}</strong><small>{{ s.correct }} / {{ s.total }}, {{ tr("touche pour t'entraîner", 'tap to train') }}</small></span><span class="count">{{ percent(s) }} %</span></button></li>
                  }
                </ul>
              } @else { <p class="card frame">{{ tr("Combats dans les portails : tes points faibles, temps par temps, s'afficheront ici.", 'Fight in the gates: your weak points, tense by tense, will show up here.') }}</p> }
            </section>
            <section><h2 class="display">{{ tr('Titres', 'Titles') }}</h2>
              <ul class="stack">
                @for (a of p.achievements; track a.id) {
                  <li class="card frame row" [class.faded]="!a.unlocked"><i class="fill" [style.transform]="'scaleX(' + a.progress / a.threshold + ')'"></i>
                    <span><strong>{{ a.title }}</strong><small>{{ a.description }}</small></span>
                    @if (a.unlocked) { <app-icon name="check" /> } @else { <span class="count">[{{ a.progress }} / {{ a.threshold }}]</span> }</li>
                }
              </ul></section>
            <section><h2 class="display">{{ tr('Réglages', 'Settings') }}</h2>
              <div class="stack">
                @if (audio.canSpeak) {
                  <button class="card frame row" type="button" (click)="audio.nextRate(); audio.speak(tr('The meeting starts at nine thirty.', 'Le train pour Lyon part à neuf heures trente.'))"><span><strong>{{ tr('Vitesse des voix', 'Voice speed') }}</strong><small>{{ tr('Touche pour changer et écouter', 'Tap to change and listen') }}</small></span><span class="count">{{ audio.rate().name }}</span></button>
                }
                <button class="card frame row" type="button" [attr.aria-pressed]="audio.enabled()" (click)="audio.toggle()"><span><strong>{{ tr('Effets sonores', 'Sound effects') }}</strong><small>{{ audio.enabled() ? tr('Activés', 'On') : tr('Coupés', 'Off') }}</small></span><app-icon [name]="audio.enabled() ? 'sound' : 'mute'" /></button>
                @if (auth.connected()) {
                  <button class="card frame row" type="button" (click)="openPassword()"><span><strong>{{ tr('Mot de passe', 'Password') }}</strong><small>{{ tr('Touche pour le changer', 'Tap to change it') }}</small></span></button>
                  <button class="card frame row" type="button" (click)="auth.logout()"><span><strong>{{ tr('Se déconnecter', 'Sign out') }}</strong><small>{{ tr('Sur cet appareil', 'On this device') }}</small></span></button>
                }
                <button class="card frame row danger" type="button" (click)="confirming.set(true)"><span><strong>{{ tr('Recommencer à zéro', 'Start over') }}</strong><small>{{ tr('Efface ta progression', 'Erases your progress in this language') }}</small></span></button>
              </div></section>
            <p class="credits">{{ tr('Modèles 3D :', '3D models:') }} <a href="https://sketchfab.com/3d-models/sung-jin-woo-solo-leveling-7a8915cd565249859f6cd27bec914f56" target="_blank" rel="noopener">Sung Jin-Woo</a> {{ tr('par', 'by') }} 4xp2,
              <a href="https://sketchfab.com/3d-models/igris-bosssolo-leveling-arsie-ec6c37cb8d31456ea7acaf1a443a73aa" target="_blank" rel="noopener">Igris</a> {{ tr('par', 'by') }} 20062020year,
              <a href="https://sketchfab.com/3d-models/solo-leveling-shadow-soldier-bellion-b59ab8e9fdc9478d9114341dd92b77b2" target="_blank" rel="noopener">Bellion</a> {{ tr('par', 'by') }} crazymagicknife,
              {{ tr('licence', 'licence') }} <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, {{ tr('modifiés (couleurs, poses, compression).', 'modified (colours, poses, compression).') }}</p>
          </div>
        </div>
        @if (changing()) {
          <dialog appModal class="window frame" aria-labelledby="password-title" (close)="changing.set(false)">
            <h2 id="password-title" class="display">{{ tr('Mot de passe', 'Password') }}</h2>
            <form class="stack" (ngSubmit)="changePassword()">
              <label for="current">{{ tr('Mot de passe actuel', 'Current password') }}</label>
              <input id="current" name="current" class="field" type="password" autocomplete="current-password" required [(ngModel)]="current" autofocus />
              <label for="next">{{ tr('Nouveau mot de passe (8 caractères au minimum)', 'New password (at least 8 characters)') }}</label>
              <input id="next" name="next" class="field" type="password" autocomplete="new-password" minlength="8" maxlength="72" required [(ngModel)]="next" />
              <p class="login-error" role="alert">{{ passwordError() }}</p>
              <button class="btn" type="submit" [disabled]="busy() || !current() || next().length < 8">{{ tr('Changer', 'Change') }}</button>
              <button class="btn ghost" type="button" (click)="changing.set(false)">{{ tr('Annuler', 'Cancel') }}</button>
            </form>
          </dialog>
        }
        @if (confirming()) {
          <dialog appModal class="window frame" aria-labelledby="reset-title" (close)="confirming.set(false)">
            <h2 id="reset-title" class="display">{{ tr('Tout effacer ?', 'Erase everything?') }}</h2>
            <p class="window-text">{{ tr('Niveau, or, titres et ombres seront perdus. Une copie de secours est gardée.', 'Level, gold, titles and shadows will be lost, for this language only. A backup copy is kept.') }}</p>
            <div class="stack"><button class="btn" type="button" (click)="confirming.set(false)">{{ tr('Garder ma progression', 'Keep my progress') }}</button>
              <button class="btn ghost" type="button" (click)="reset()">{{ tr('Tout effacer', 'Erase everything') }}</button></div>
          </dialog>
        }
      </main>
    }
  `,
})
export class Profile {
  protected readonly tr = tr;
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
    { id: 'strength', name: tr('Force', 'Strength'), effect: tr('+2 % d\'XP par point', '+2% XP per point') },
    { id: 'vitality', name: tr('Vitalité', 'Vitality'), effect: tr('+1 PV tous les 5 points', '+1 HP every 5 points') },
    { id: 'agility', name: tr('Agilité', 'Agility'), effect: tr('+0,5 s de chrono par point', '+0.5 s on the timer per point') },
    { id: 'intelligence', name: 'Intelligence', effect: tr('+1 indice tous les 4 points', '+1 hint every 4 points') },
    { id: 'perception', name: 'Perception', effect: tr('+3 % d\'or, meilleur butin', '+3% gold, better loot') },
  ];

  protected readonly learning = LEARNING;
  protected readonly languages = signal<Language[]>([]);

  constructor() {
    this.api.languages().then((l) => this.languages.set(l), () => {});
    void this.store.refresh();
  }

  protected change(language: Learning): void {
    if (language !== LEARNING) learn(language, '/home');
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
      this.store.notify(tr('Mot de passe changé. Tes autres appareils doivent se reconnecter.', 'Password changed. Your other devices must sign in again.'));
    } catch (error) {
      this.passwordError.set(errorMessage(error));
    }
    this.busy.set(false);
  }

  protected async reset(): Promise<void> {
    if (!(await this.store.update(() => this.api.reset()))) return;
    localStorage.removeItem(keyOf('questSeen'));
    await this.router.navigateByUrl('/');
  }
}
