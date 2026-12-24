import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { routes } from './app.routes';
import { AppTitleStrategy } from './core/navigation/app-title.strategy';
import { credentialsInterceptor } from './core/interceptors/credentials.interceptor';
import { PlatformService } from './core/services/platform.service';
import { ThemeService } from './core/services/theme.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([credentialsInterceptor])),
    { provide: TitleStrategy, useClass: AppTitleStrategy },
    // Applies the database-driven theme before the app's first render, so there is no flash of
    // the fallback colours. getAppConfig() is cached (shareReplay), so this is the only request -
    // everything else (BrandNameComponent, the login panel, the footer) replays this same value.
    provideAppInitializer(async () => {
      const platformService = inject(PlatformService);
      const themeService = inject(ThemeService);
      const config = await firstValueFrom(platformService.getAppConfig());
      themeService.apply(config.theme);
    }),
  ],
};
