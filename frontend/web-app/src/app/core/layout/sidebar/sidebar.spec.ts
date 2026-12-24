import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { PermissionService } from '../../services/permission.service';
import { SidebarComponent } from './sidebar';

describe('SidebarComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        { provide: PermissionService, useValue: { can: () => true, waitUntilReady: () => Promise.resolve() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('starts with the "Tenant & Organization" group collapsed, hiding its nested link', async () => {
    const fixture = await setup();

    expect(fixture.nativeElement.querySelector('.app-sidebar__nav--nested')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Organization Setup');
  });

  it('expands the group and reveals "Organization Setup" when its toggle is clicked', async () => {
    const fixture = await setup();

    const groupToggle = fixture.nativeElement.querySelector('.app-sidebar__group-toggle') as HTMLButtonElement;
    groupToggle.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Organization Setup');
    const link = fixture.nativeElement.querySelector('.app-sidebar__link--nested') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/dashboard/organizations');

    groupToggle.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Organization Setup');
  });
});
