import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { PageHeaderComponent } from './page-header';

@Component({
  selector: 'app-test-host',
  imports: [PageHeaderComponent],
  template: `
    <app-page-header
      title="Organization Setup"
      description="Tell us about your organization."
      [breadcrumbs]="[{ label: 'Dashboard', route: '/dashboard' }, { label: 'Organization Setup' }]"
    >
      <svg page-header-icon></svg>
    </app-page-header>
  `,
})
class TestHostComponent {}

describe('PageHeaderComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the breadcrumb trail, linking every item except the last', async () => {
    const fixture = await setup();
    const items = fixture.nativeElement.querySelectorAll('.app-page-header__breadcrumb li');

    expect(items.length).toBe(2);
    expect(items[0].querySelector('a')?.textContent).toBe('Dashboard');
    expect(items[1].querySelector('a')).toBeNull();
    expect(items[1].querySelector('[aria-current="page"]')?.textContent).toBe('Organization Setup');
  });

  it('renders the title and description, with the projected icon', async () => {
    const fixture = await setup();

    expect(fixture.nativeElement.querySelector('.app-page-header__title').textContent).toBe('Organization Setup');
    expect(fixture.nativeElement.querySelector('.app-page-header__description').textContent).toBe('Tell us about your organization.');
    expect(fixture.nativeElement.querySelector('.app-page-header__icon svg')).not.toBeNull();
  });
});
