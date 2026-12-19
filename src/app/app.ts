import { Component, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { distinctUntilChanged } from 'rxjs/operators';
import { Service } from './service/service';
import { StatistiquesComponent } from './statistiques/statistiques';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule,StatistiquesComponent],
  template: `<router-outlet />`
})
export class App implements OnInit {
  constructor(private service: Service) {}

  ngOnInit(): void {
    this.service.demarrerSurveillanceInactivite();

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