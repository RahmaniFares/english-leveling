import { ChangeDetectionStrategy, Component, ElementRef, inject } from '@angular/core';
import { FRENCH } from '../core/lang';

/** Lettres françaises absentes des claviers anglais. Le champ garde le curseur, et le clavier du téléphone reste ouvert. */
@Component({
  selector: 'app-accents',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shown) {
      <div class="accents" role="group" aria-label="French letters">
        @for (letter of letters; track letter) {
          <button class="chip" type="button" lang="fr" (mousedown)="$event.preventDefault()" (click)="type(letter)">{{ letter }}</button>
        }
      </div>
    }
  `,
})
export class Accents {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly shown = FRENCH;
  protected readonly letters = [...'éèêàâçùûîïôœ'];

  protected type(letter: string): void {
    const active = document.activeElement;
    const field = active instanceof HTMLInputElement ? active : this.host.closest('form')?.querySelector('input');
    if (!field || field.readOnly) return;
    field.focus();
    field.setRangeText(letter, field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
