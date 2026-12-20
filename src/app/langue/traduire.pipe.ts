import { Pipe, PipeTransform, inject } from '@angular/core';
import { LangueService } from './langue.service';

/** Utilisation dans un template : {{ 'menu.accueil' | t }} */
@Pipe({ name: 't', standalone: true, pure: false })
export class TraduirePipe implements PipeTransform {
  private langue = inject(LangueService);

  transform(cle: string): string {
    return this.langue.t(cle);
  }
}
