import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { Service } from './service/service';



@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule],
  template: `<router-outlet />`
})
export class App {
  constructor(private service: Service) {}

  ngOnInit(): void {
    this.service.demarrerSurveillanceInactivite();
  }
}