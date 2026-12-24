import { TestBed } from '@angular/core/testing';
import { LoaderService } from './loader.service';

describe('LoaderService', () => {
  let service: LoaderService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LoaderService);
  });

  it('is not visible until something shows it', () => {
    expect(service.visible()).toBe(false);
  });

  it('becomes visible after show()', () => {
    service.show();
    expect(service.visible()).toBe(true);
  });

  it('stays visible until every show() has a matching hide()', () => {
    service.show();
    service.show();
    service.hide();
    expect(service.visible()).toBe(true);

    service.hide();
    expect(service.visible()).toBe(false);
  });

  it('never goes negative when hide() is called without a matching show()', () => {
    service.hide();
    service.show();
    expect(service.visible()).toBe(true);

    service.hide();
    expect(service.visible()).toBe(false);
  });
});
