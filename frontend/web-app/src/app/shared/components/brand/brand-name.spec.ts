import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { PlatformService } from '../../../core/services/platform.service';
import { DEFAULT_APP_CONFIG, type AppConfiguration } from '../../models/app-config.model';
import { BrandNameComponent } from './brand-name';

function configWith(overrides: Partial<AppConfiguration['branding']>): AppConfiguration {
  return {
    ...DEFAULT_APP_CONFIG,
    branding: { ...DEFAULT_APP_CONFIG.branding, ...overrides },
  };
}

async function setup(config: AppConfiguration) {
  await TestBed.configureTestingModule({
    imports: [BrandNameComponent],
    providers: [{ provide: PlatformService, useValue: { getAppConfig: () => of(config) } }],
  }).compileComponents();

  const fixture = TestBed.createComponent(BrandNameComponent);
  fixture.detectChanges();
  return fixture;
}

describe('BrandNameComponent', () => {
  it('renders each wordmark segment with its configured text and colour', async () => {
    const config = configWith({
      wordmark: [
        { text: 'Rock', role: 'primary' },
        { text: 'To', role: 'secondary' },
        { text: 'Fort', role: 'accent' },
        { text: ' ERP', role: 'primary' },
      ],
      wordmarkColors: { primary: '#0752A0', secondary: '#119CB3', accent: '#F45116' },
    });
    const fixture = await setup(config);

    const spans = fixture.nativeElement.querySelectorAll('span') as NodeListOf<HTMLSpanElement>;
    expect(spans.length).toBe(4);
    expect(spans[0].textContent).toBe('Rock');
    expect(spans[0].style.color).toBe('rgb(7, 82, 160)');
    expect(spans[1].textContent).toBe('To');
    expect(spans[1].style.color).toBe('rgb(17, 156, 179)');
    expect(spans[2].textContent).toBe('Fort');
    expect(spans[2].style.color).toBe('rgb(244, 81, 22)');
    expect(spans[3].textContent).toBe(' ERP');
    expect(spans[3].style.color).toBe('rgb(7, 82, 160)');
  });

  it('omits the trailing "ERP" segment in compact mode', async () => {
    const config = configWith({
      wordmark: [
        { text: 'Rock', role: 'primary' },
        { text: 'To', role: 'secondary' },
        { text: 'Fort', role: 'accent' },
        { text: ' ERP', role: 'primary' },
      ],
    });
    const fixture = await setup(config);
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();

    const spans = fixture.nativeElement.querySelectorAll('span') as NodeListOf<HTMLSpanElement>;
    expect(spans.length).toBe(3);
    expect(Array.from(spans).map((span) => span.textContent)).toEqual(['Rock', 'To', 'Fort']);
  });
});
