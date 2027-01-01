import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/** Ouvre un <dialog> en mode modal dès son affichage (focus piégé et touche Échap gérés par le navigateur). */
@Directive({ selector: 'dialog[appModal]' })
export class Modal {
  constructor() {
    const dialog = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;
    afterNextRender(() => dialog.showModal());
  }
}
