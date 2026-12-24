import { ChangeDetectionStrategy, Component, ElementRef, input, output, signal, viewChild } from '@angular/core';

// A reusable drag-and-drop file picker - e.g. the Organization Logo field. Purely presentational:
// it reports the chosen File (from a drop or the file browser) and renders whatever preview/error
// state the caller passes in; all validation and upload logic stays with the caller.
@Component({
  selector: 'app-file-dropzone',
  templateUrl: './file-dropzone.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileDropzoneComponent {
  readonly accept = input<string>('');
  readonly hint = input<string>('');
  readonly previewUrl = input<string | null>(null);
  readonly fileName = input<string | null>(null);
  readonly fileSize = input<number | null>(null);
  readonly error = input<string | null>(null);

  readonly fileSelected = output<File>();
  readonly removed = output<void>();

  protected readonly dragging = signal(false);

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  protected formattedSize(bytes: number | null): string {
    if (bytes === null) {
      return '';
    }
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    const kb = bytes / 1024;
    if (kb < 1024) {
      return `${Math.round(kb)} KB`;
    }
    return `${(kb / 1024).toFixed(1)} MB`;
  }

  protected openBrowser(): void {
    this.fileInput().nativeElement.click();
  }

  protected onInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (file) {
      this.fileSelected.emit(file);
    }
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDragLeave(): void {
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      this.fileSelected.emit(file);
    }
  }

  protected onRemove(event: Event): void {
    event.stopPropagation();
    this.removed.emit();
  }
}
