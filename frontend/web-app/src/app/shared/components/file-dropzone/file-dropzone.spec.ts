import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { FileDropzoneComponent } from './file-dropzone';

describe('FileDropzoneComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [FileDropzoneComponent] }).compileComponents();
    const fixture = TestBed.createComponent(FileDropzoneComponent);
    fixture.detectChanges();
    return fixture;
  }

  function fakeFile(name = 'logo.png', type = 'image/png'): File {
    return new File([new Uint8Array(10)], name, { type });
  }

  it('shows no preview cluster until a file is chosen', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.querySelector('.app-dropzone__preview')).toBeNull();
  });

  it('emits the chosen file when selected through the hidden file input', async () => {
    const fixture = await setup();
    const emitted = vi.fn();
    fixture.componentInstance.fileSelected.subscribe(emitted);

    const input = fixture.nativeElement.querySelector('.app-dropzone__input') as HTMLInputElement;
    const file = fakeFile();
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));

    expect(emitted).toHaveBeenCalledWith(file);
  });

  it('emits the dropped file and clears the dragging state', async () => {
    const fixture = await setup();
    const emitted = vi.fn();
    fixture.componentInstance.fileSelected.subscribe(emitted);

    const zone = fixture.nativeElement.querySelector('.app-dropzone') as HTMLElement;
    const file = fakeFile();
    const dropEvent = new Event('drop', { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(dropEvent, 'dataTransfer', { value: { files: [file] } });
    zone.dispatchEvent(dropEvent);
    fixture.detectChanges();

    expect(emitted).toHaveBeenCalledWith(file);
    expect(fixture.componentInstance['dragging']()).toBe(false);
  });

  it('renders the preview, file name and formatted size once a file is set, and emits removed on delete', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('previewUrl', 'blob:mock');
    fixture.componentRef.setInput('fileName', 'rtf-logo.png');
    fixture.componentRef.setInput('fileSize', 131072);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-dropzone__file-name').textContent).toBe('rtf-logo.png');
    expect(fixture.nativeElement.querySelector('.app-dropzone__file-size').textContent).toBe('(128 KB)');

    const removed = vi.fn();
    fixture.componentInstance.removed.subscribe(removed);
    (fixture.nativeElement.querySelector('.app-dropzone__action--danger') as HTMLButtonElement).click();

    expect(removed).toHaveBeenCalled();
  });

  it('shows the validation error message when set', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('error', 'Logo must be at most 5 MB');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-field__error').textContent).toContain('Logo must be at most 5 MB');
  });
});
