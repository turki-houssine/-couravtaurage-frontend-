import { ApplicationConfig, isDevMode } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';

// Dates en français (« jeu. 24 déc. ») quand on le demande au pipe date avec 'fr'
registerLocaleData(localeFr);
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes'; // Importe tes routes ici
import { jwtInterceptor } from './jwt-interceptor'; 
import { reveilServeurInterceptor } from './reveil-serveur-interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    // ⏳ Réessaie les lectures pendant que le serveur Render se réveille
    provideHttpClient(withInterceptors([reveilServeurInterceptor])),
    // PWA : service worker (cache de l'app + notifications push), seulement en production
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000'
    })
  ]
};