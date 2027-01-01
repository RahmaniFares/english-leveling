import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Jauge « 34 / 615 ». Le compte affiché reste exact, même quand la barre est encore trop courte pour se voir. */
@Component({
  selector: 'app-drill-gauge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="bar" role="progressbar" [attr.aria-label]="label()" [attr.aria-valuenow]="done()" aria-valuemin="0" [attr.aria-valuemax]="total()">
      <i [style.transform]="'scaleX(' + share() + ')'"></i>
    </span>
    <small>{{ done() }} / {{ total() }}</small>
  `,
})
export class DrillGauge {
  readonly label = input.required<string>();
  readonly done = input.required<number>();
  readonly total = input.required<number>();
  protected readonly share = computed(() => this.done() / Math.max(1, this.total()));
}
