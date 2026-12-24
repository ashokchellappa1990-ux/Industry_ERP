import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { LoaderService } from './core/services/loader.service';

@Component({ selector: 'app-blank', template: '' })
class BlankPage {}

@Component({ selector: 'app-other', template: '' })
class OtherPage {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: '', component: BlankPage },
          { path: 'other', component: OtherPage },
        ]),
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('shows the overlay loader while a route navigation is in flight, and hides it once it completes', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const loader = TestBed.inject(LoaderService);
    const router = TestBed.inject(Router);

    expect(loader.visible()).toBe(false);

    const navigation = router.navigateByUrl('/other');
    expect(loader.visible()).toBe(true);

    await navigation;
    expect(loader.visible()).toBe(false);
  });
});
