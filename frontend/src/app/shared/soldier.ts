import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RankId } from '../core/models';

/** Silhouette de soldat de l'ombre : le casque s'orne avec le rang. */
@Component({
  selector: 'app-soldier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path class="smoke" d="M8 100C4 78 14 70 20 60 18 74 26 70 27 58l6 6 2-20 30 0 2 20 6-6c1 12 9 16 7 2 6 10 16 18 12 40z" />
      @if (plume()) { <path class="plume" d="M50 22C54 4 78 4 84 30 76 18 62 18 54 28z" /> }
      @if (horns()) { <path class="body" d="M37 34C24 30 22 16 28 6c1 12 8 16 15 20zM63 34C76 30 78 16 72 6c-1 12-8 16-15 20z" /> }
      <path class="body" d="M50 18 66 32 64 54 50 66 36 54 34 32z" />
      <path class="body" d="M18 100C18 78 30 70 42 64l8 8 8-8c12 6 24 14 24 36z" />
      <path class="eyes" d="M39 42 48 46 40 47zM61 42 52 46 60 47z" />
      <path class="crack" d="M50 74 46 82 53 87 49 100M34 80 38 88M66 80 62 88" />
    </svg>`,
  styles: `
    svg { width: 100%; display: block; overflow: visible }
    .smoke { fill: #5b2bc4; opacity: .35; filter: blur(3px) }
    .body { fill: #0c0618; stroke: #8a5cf0; stroke-width: 1 }
    .plume { fill: #7a1733; stroke: #c1375c; stroke-width: .6 }
    .eyes { fill: #f1e8ff; filter: drop-shadow(0 0 3px #b07cff) drop-shadow(0 0 6px #8b46ff) }
    .crack { fill: none; stroke: #b07cff; stroke-width: 1.2; filter: drop-shadow(0 0 3px #8b46ff) }
  `,
})
export class Soldier {
  readonly rank = input.required<RankId>();
  protected readonly horns = computed(() => 'CAS'.includes(this.rank()));
  protected readonly plume = computed(() => 'BAS'.includes(this.rank()));
}
