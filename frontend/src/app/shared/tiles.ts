import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

/** Mots ou lettres à toucher dans le bon ordre. Au clavier : taper les lettres, Retour arrière pour annuler. */
@Component({
  selector: 'app-tiles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <div class="tray frame" [class.letters]="letters()" aria-label="Ta réponse" role="group">
      @for (i of placed(); track i) {
        <button class="tile" type="button" [disabled]="locked()" [attr.aria-label]="'Retirer ' + tiles()[i]" (click)="remove(i)">{{ tiles()[i] }}</button>
      } @empty { <span class="muted">{{ letters() ? 'Touche les lettres' : 'Touche les mots' }}</span> }
    </div>
    <div class="pool" [class.letters]="letters()">
      @for (tile of tiles(); track $index; let i = $index) {
        <button class="tile" type="button" [class.used]="placed().includes(i)" [disabled]="locked() || placed().includes(i)" (click)="place(i)">{{ tile }}</button>
      }
    </div>
    @if (!locked()) { <button class="btn" type="button" [disabled]="busy() || placed().length < tiles().length" (click)="send()">Attaquer</button> }
  `,
})
export class Tiles {
  readonly tiles = input.required<string[]>();
  readonly letters = input(false);
  readonly locked = input(false);
  readonly busy = input(false);
  readonly answer = output<string>();
  readonly tapped = output<void>();
  protected readonly placed = signal<number[]>([]);
  private readonly text = computed(() => this.placed().map((i) => this.tiles()[i]).join(this.letters() ? '' : ' '));

  protected place(i: number): void {
    this.placed.update((p) => [...p, i]);
    this.tapped.emit();
  }

  protected remove(i: number): void {
    this.placed.update((p) => p.filter((x) => x !== i));
  }

  protected send(): void {
    if (!this.locked() && !this.busy() && this.placed().length === this.tiles().length) this.answer.emit(this.text());
  }

  protected onKey(event: KeyboardEvent): void {
    if (this.locked() || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (event.key === 'Backspace') this.placed.update((p) => p.slice(0, -1));
    // Entrée sur un bouton l'active déjà : on n'envoie pas deux fois.
    else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) this.send();
    else if (this.letters() && event.key.length === 1) {
      const i = this.tiles().findIndex((t, k) => t === event.key.toLowerCase() && !this.placed().includes(k));
      if (i >= 0) this.place(i);
    }
  }
}
