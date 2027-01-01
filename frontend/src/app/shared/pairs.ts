import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { LEARNING, tr } from '../core/lang';

/** Quatre verbes à relier à leur sens. Toucher une paire formée la défait ; la dernière paire envoie la réponse. */
@Component({
  selector: 'app-pairs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pairs">
      <div class="stack" role="group" [attr.aria-label]="tr('Verbes', 'Verbs')">
        @for (word of left(); track word; let i = $index) {
          <button class="card frame" type="button" [attr.lang]="target" [disabled]="busy() || !!expected()" [attr.aria-pressed]="active() === i" [class]="tone(i)" (click)="pickLeft(i)">
            <span>{{ word }}</span>@if (links()[i] !== null) { <b>{{ i + 1 }}</b> }
          </button>
        }
      </div>
      <div class="stack" role="group" [attr.aria-label]="tr('Sens', 'Meanings')">
        @for (word of right(); track word) {
          <button class="card frame" type="button" [disabled]="busy() || !!expected()" [class]="owner(word) >= 0 ? tone(owner(word)) : ''" (click)="pickRight(word)">
            <span>{{ word }}</span>@if (owner(word) >= 0) { <b>{{ owner(word) + 1 }}</b> }
          </button>
        }
      </div>
    </div>
  `,
})
export class Pairs {
  protected readonly tr = tr;
  protected readonly target = LEARNING;
  readonly left = input.required<string[]>();
  readonly right = input.required<string[]>();
  readonly busy = input(false);
  /** Bonnes paires (« give = donner »), une fois la réponse connue. */
  readonly expected = input<string[] | null>(null);
  readonly answer = output<string[]>();
  readonly tapped = output<string>();
  protected readonly active = signal(0);
  private readonly chosen = signal<Record<number, string>>({});
  protected readonly links = computed(() => this.left().map((_, i) => this.chosen()[i] ?? null));

  protected owner = (word: string) => this.links().indexOf(word);

  protected tone(i: number): string {
    const link = this.links()[i];
    const expected = this.expected();
    if (link === null) return '';
    if (!expected) return 'linked';
    return expected.includes(`${this.left()[i]} = ${link}`) ? 'right' : 'wrong';
  }

  protected pickLeft(i: number): void {
    this.chosen.update(({ [i]: _, ...rest }) => rest);
    this.active.set(i);
    this.tapped.emit(this.left()[i]);
  }

  protected pickRight(word: string): void {
    const owner = this.owner(word);
    if (owner >= 0) return this.pickLeft(owner);
    this.chosen.update((c) => ({ ...c, [this.active()]: word }));
    const missing = this.links().findIndex((link) => link === null);
    if (missing >= 0) this.active.set(missing);
    else this.answer.emit(this.links() as string[]);
  }
}
