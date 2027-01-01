import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { GameStore } from './core/game-store';

/** Tant que le joueur n'est pas éveillé, tout mène à l'écran d'accueil. */
const awakened: CanActivateFn = async () => {
  const router = inject(Router);
  const store = inject(GameStore);
  const player = await store.ensure();
  return player?.name ? true : router.parseUrl(store.signedOut() ? '/login' : '/');
};

const notAwakened: CanActivateFn = async () => {
  const router = inject(Router);
  const store = inject(GameStore);
  const player = await store.ensure();
  return player?.name ? router.parseUrl('/home') : store.signedOut() ? router.parseUrl('/login') : true;
};

const inBattle: CanActivateFn = async () => {
  const router = inject(Router);
  const store = inject(GameStore);
  return store.battle() || (await store.resumeBattle()) ? true : router.parseUrl('/gates');
};

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [notAwakened], loadComponent: () => import('./pages/welcome').then((m) => m.Welcome) },
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  {
    path: '',
    canActivate: [awakened],
    children: [
      { path: 'home', loadComponent: () => import('./pages/home').then((m) => m.Home) },
      { path: 'gates', loadComponent: () => import('./pages/gates').then((m) => m.Gates) },
      { path: 'battle', canActivate: [inBattle], loadComponent: () => import('./pages/battle').then((m) => m.Battle) },
      { path: 'courses', loadComponent: () => import('./pages/courses').then((m) => m.CoursesPage) },
      { path: 'courses/:id', loadComponent: () => import('./pages/lesson').then((m) => m.LessonPage) },
      { path: 'training/:id', loadComponent: () => import('./pages/training').then((m) => m.TrainingPage) },
      { path: 'shadows', loadComponent: () => import('./pages/shadows').then((m) => m.Shadows) },
      { path: 'codex', loadComponent: () => import('./pages/codex').then((m) => m.Codex) },
      { path: 'shop', loadComponent: () => import('./pages/shop').then((m) => m.Shop) },
      { path: 'gifts', loadComponent: () => import('./pages/gifts').then((m) => m.GiftsPage) },
      { path: 'cards', loadComponent: () => import('./pages/cards').then((m) => m.CardsPage) },
      { path: 'profile', loadComponent: () => import('./pages/profile').then((m) => m.Profile) },
    ],
  },
  { path: '**', redirectTo: '' },
];
