import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter, map } from 'rxjs';
import { GameStore } from './core/game-store';
import { Aura } from './shared/aura';
import { Icon, Logo } from './shared/icon';
import { Overlay } from './shared/overlay';
import { QuestInfo } from './shared/quest-info';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Aura, Icon, Logo, Overlay, QuestInfo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-aura />
    @if (store.offline()) {
      <main class="offline">
        <app-logo />
        <h1>Connexion perdue</h1>
        <p>Le serveur du Système ne répond pas. En ligne, il met parfois une minute à se réveiller ; sur ton PC, vérifie qu'il est lancé.</p>
        <button class="btn" type="button" (click)="retry()">Réessayer</button>
      </main>
    } @else {
      <div class="shell" [class.with-nav]="showNav()">
        @if (showNav()) {
          <nav class="nav frame" aria-label="Navigation principale">
            <a class="brand" routerLink="/home"><app-logo /><span class="display">English<br />Leveling</span></a>
            @for (link of links; track link.path) {
              <a class="nav-link" [class.desktop]="link.desktop" [routerLink]="link.path" routerLinkActive="active" ariaCurrentWhenActive="page">
                <app-icon [name]="link.icon" /><span>{{ link.label }}</span>
                @if (link.path === '/gifts' && (store.player()?.giftReady || store.player()?.chests)) { <i class="dot"><span class="sr-only">, récompenses à prendre</span></i> }
                @if (link.path === '/profile' && store.player()?.statPoints) { <i class="dot"><span class="sr-only">, points à répartir</span></i> }
              </a>
            }
          </nav>
        }
        <router-outlet />
      </div>
    }
    @if (store.questOpen()) { <app-quest-info /> }
    @if (store.events()[0]; as event) { <app-overlay [event]="event" /> }
    <div class="toast-zone" role="status">
      @if (store.toast(); as message) { <div class="toast frame">{{ message }}</div> }
    </div>
  `,
})
export class App {
  protected readonly store = inject(GameStore);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map((e) => e.urlAfterRedirects)),
    { initialValue: '/' },
  );
  protected readonly showNav = computed(() => this.url() !== '/' && !/^\/(battle|training|login)/.test(this.url()));
  protected readonly links = [
    { path: '/home', label: 'Quêtes', icon: 'home', desktop: false },
    { path: '/gates', label: 'Portails', icon: 'gate', desktop: false },
    { path: '/courses', label: 'Cours', icon: 'scroll', desktop: false },
    { path: '/shadows', label: 'Ombres', icon: 'shadow', desktop: false },
    { path: '/codex', label: 'Grimoire', icon: 'book', desktop: false },
    { path: '/gifts', label: 'Récompenses', icon: 'gift', desktop: true },
    { path: '/shop', label: 'Boutique', icon: 'shop', desktop: true },
    { path: '/profile', label: 'Statut', icon: 'user', desktop: false },
  ];

  constructor() {
    // Nouvelle version installée : on recharge, sauf en plein combat ou entraînement.
    inject(SwUpdate).versionUpdates
      .pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'))
      .subscribe(() => {
        if (!this.store.battle() && !this.url().startsWith('/training')) location.reload();
      });
  }

  protected async retry(): Promise<void> {
    await this.store.refresh();
    if (!this.store.offline()) await this.router.navigateByUrl(this.store.player()?.name ? '/home' : '/');
  }
}
