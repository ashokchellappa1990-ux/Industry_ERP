import { TestBed } from '@angular/core/testing';
import { AppLoaderComponent } from './app-loader';

describe('AppLoaderComponent', () => {
  function create() {
    const fixture = TestBed.createComponent(AppLoaderComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the three-dot progress animation by default, without the overlay class', () => {
    const fixture = create();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelectorAll('.app-loader__progress span').length).toBe(3);
    expect(root.querySelector('.app-loader--overlay')).toBeFalsy();
  });

  it('applies the overlay class in overlay mode', () => {
    const fixture = create();
    fixture.componentRef.setInput('overlay', true);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('.app-loader--overlay')).toBeTruthy();
    expect(root.querySelectorAll('.app-loader__progress span').length).toBe(3);
  });

  it('shows the label text when provided', () => {
    const fixture = create();
    fixture.componentRef.setInput('label', 'Loading branches...');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('.app-loader__label')?.textContent).toContain('Loading branches...');
  });

  it('applies the requested size class', () => {
    const fixture = create();
    fixture.componentRef.setInput('size', 'small');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('.app-loader--small')).toBeTruthy();
  });

  it('exposes an accessible status role with a sensible default label', () => {
    const fixture = create();
    const root: HTMLElement = fixture.nativeElement;
    const status = root.querySelector('[role="status"]');

    expect(status?.getAttribute('aria-label')).toBe('Loading');
  });
});
