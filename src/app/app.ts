import { Component, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { distinctUntilChanged } from 'rxjs/operators';
import { Service } from './service/service';
import { AppelUiComponent } from './appel-ui/appel-ui';
import { TempsReelService } from './temps-reel.service';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule, AppelUiComponent],
  // <app-appel-ui> : les appels entrants sonnent sur toutes les pages
  template: `<router-outlet /><app-appel-ui />`
})
export class App implements OnInit {
  constructor(private service: Service, private tempsReel: TempsReelService) {}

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