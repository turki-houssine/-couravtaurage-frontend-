import { Component, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { distinctUntilChanged } from 'rxjs/operators';
import { Service } from './service/service';
import { AppelUiComponent } from './appel-ui/appel-ui';
import { PartagePositionComponent } from './partage-position/partage-position';
import { InstallationAppComponent } from './installation-app/installation-app';
import { TempsReelService } from './temps-reel.service';
import { LangueService } from './langue/langue.service';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule, AppelUiComponent, PartagePositionComponent, InstallationAppComponent],
  // <app-appel-ui> : les appels entrants sonnent sur toutes les pages
  // <app-partage-position> : bandeau du conducteur qui partage sa position
  template: `<router-outlet /><app-appel-ui /><app-partage-position /><app-installation-app />`
})
export class App implements OnInit {
  // LangueService est créé dès le démarrage : la langue choisie (et le sens de lecture) s'applique tout de suite
  constructor(private service: Service, private tempsReel: TempsReelService, private langue: LangueService) {}

  ngOnInit(): void {
    this.service.demarrerSurveillanceInactivite();

    // Connexion temps réel (messages, appels) dès que l'utilisateur est connecté
    this.tempsReel.demarrer();

    // Une visite est enregistrée à chaque changement de vue
    this.service.activeView$
      .pipe(distinctUntilChanged())
      .subscribe(view => {
        this.service.enregistrerVuePage(view).subscribe({ error: () => {} });
      });
  }
  get estAdmin(): boolean {
    const r = localStorage.getItem('role');
    return r === 'ADMIN' || r === 'SUPER_ADMIN';
  }
}