import { Injectable, computed, signal } from '@angular/core';

// A simple reference-counted "is anything in flight" flag. Several independent things (a route
// transition, a manual page action) can all want the full-screen overlay up at once; the overlay
// should only disappear once every one of them has called hide().
@Injectable({ providedIn: 'root' })
export class LoaderService {
  private readonly activeCount = signal(0);

  readonly visible = computed(() => this.activeCount() > 0);

  show(): void {
    this.activeCount.update((count) => count + 1);
  }

  hide(): void {
    this.activeCount.update((count) => Math.max(0, count - 1));
  }
}
