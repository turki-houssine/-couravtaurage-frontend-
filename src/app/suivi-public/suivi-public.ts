import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { SuiviCarteComponent } from '../suivi-carte/suivi-carte';

/** Page ouverte par un proche avec le lien de suivi (/suivi/:jeton), sans compte. */
@Component({
  selector: 'app-suivi-public',
  standalone: true,
  imports: [CommonModule, SuiviCarteComponent],
  template: `<app-suivi-carte [jeton]="jeton" [enFenetre]="false"></app-suivi-carte>`,
})
export class SuiviPublicComponent {
  jeton: string;

  constructor(route: ActivatedRoute) {
    this.jeton = route.snapshot.paramMap.get('jeton') ?? '';
  }
}
