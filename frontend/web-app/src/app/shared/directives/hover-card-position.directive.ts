import { Directive, ElementRef, HostListener, inject } from '@angular/core';

/**
 * Keeps a row's `.org-list-table__hover-card` near the cursor instead of pinned to the row's
 * left edge, and renders it `position: fixed` (set in CSS) so it escapes the table's own
 * `overflow-y: auto` clipping. Position is clamped to the viewport so the card never runs off
 * either edge.
 */
@Directive({
  selector: '[appHoverCardPosition]',
  standalone: true,
})
export class HoverCardPositionDirective {
  private readonly host = inject(ElementRef<HTMLElement>);

  @HostListener('mouseenter', ['$event'])
  @HostListener('mousemove', ['$event'])
  onMouseMove(event: MouseEvent): void {
    this.position(event.clientX, event.clientY);
  }

  @HostListener('focusin')
  onFocusIn(): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    this.position(rect.left + 16, rect.bottom);
  }

  private position(x: number, y: number): void {
    const card = this.host.nativeElement.querySelector('.org-list-table__hover-card');
    if (!(card instanceof HTMLElement)) {
      return;
    }

    const offset = 16;
    const cardWidth = card.offsetWidth || 320;
    const cardHeight = card.offsetHeight || 160;

    let left = x + offset;
    let top = y + offset;

    if (left + cardWidth > window.innerWidth) {
      left = x - cardWidth - offset;
    }
    if (top + cardHeight > window.innerHeight) {
      top = y - cardHeight - offset;
    }

    left = Math.max(offset, Math.min(left, window.innerWidth - cardWidth - offset));
    top = Math.max(offset, Math.min(top, window.innerHeight - cardHeight - offset));

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }
}
