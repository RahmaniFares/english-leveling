import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const PATHS: Record<string, string> = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  gate: 'M12 2c5 3 7 7 7 11s-2 7-7 9c-5-2-7-5-7-9s2-8 7-11zM12 7c2 2 3 4 3 6s-1 4-3 5c-2-1-3-3-3-5s1-4 3-6z',
  shadow: 'M5 21c0-5 1-8 2-10L6 4l4 3h4l4-3-1 7c1 2 2 5 2 10M9.5 12l1.5 1M14.5 12 13 13',
  book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  shop: 'M5 8h14l1 13H4zM9 8c0-3 1-5 3-5s3 2 3 5',
  close: 'M6 6l12 12M18 6 6 18',
  right: 'M9 5l7 7-7 7',
  check: 'M5 12.5 10 18 19 6',
  info: 'M4 4h16v16H4zM12 11v5M12 7.6v.4',
  sound: 'M4 9v6h4l5 4V5L8 9zM16 9c1.5 2 1.5 4 0 6M18.5 6.5c3 3.500 3 7.500 0 11',
  mute: 'M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  potion: 'M9 3h6M10 3v5l-4 8c-1 3 0 5 3 5h6c3 0 4-2 3-5l-4-8V3M7.500 14h9',
  scroll: 'M6 4h11v13a3 3 0 0 0 3 3H8a3 3 0 0 1-3-3v-1h9M9 8h5M9 12h5',
  elixir: 'M12 3l6 7-6 11L6 10zM6 10h12M12 3v18',
  shield: 'M12 3l8 3v6c0 5-3 8-8 9-5-1-8-4-8-9V6zM9 12l2 2 4-4',
  flame: 'M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-6 1-10z',
  coin: 'M12 3l7 9-7 9-7-9zM12 8l3 4-3 4-3-4z',
  swords: 'M4 4l11 11M20 4 9 15M13 17l4-4M7 13l4 4M16 16l4 4M8 16l-4 4',
  gift: 'M4 9h16v4H4zM6 13h12v8H6zM12 9v12M12 9C9 9 7 7.500 7.500 5.500S11 4 12 9M12 9c3 0 5-1.500 4.500-3.500S13 4 12 9',
  chest: 'M4 11c0-4 2-6 5-6h6c3 0 5 2 5 6v9H4zM4 12h6M14 12h6M10 10h4v5h-4z',
  cards: 'M8 3h12v15H8zM8 6H4v15h12v-3M12 8h4M12 12h4',
  tower: 'M7 21V8L6 7V3h3v2h2V3h2v2h2V3h3v4l-1 1v13zM10.500 21v-5h3v5M12 10v2',
  bolt: 'M13 2 5 14h6l-1 8 9-13h-6z',
  dice: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M12 7v.4M7.500 13v.4M16.500 15v.4',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
};

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="path()" /></svg>`,
  styles: `
    :host { display: inline-flex; width: 1.25em; height: 1.25em; flex: none }
    svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: square; stroke-linejoin: miter }
  `,
})
export class Icon {
  readonly name = input.required<string>();
  protected readonly path = computed(() => PATHS[this.name()] ?? '');
}

@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 12 34 7 23 20l17 3L14 42l9-15-15-2 8-6z" /></svg>`,
  styles: `
    :host { display: inline-flex; width: 1.5em; height: 1.5em; flex: none }
    svg { width: 100%; height: 100%; fill: var(--lilac); filter: drop-shadow(0 0 6px rgb(160 110 255 / 0.8)) }
  `,
})
export class Logo {}
