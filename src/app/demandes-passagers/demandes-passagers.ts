import { ChangeDetectorRef, Component, EventEmitter, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Service } from '../service/service';

/** 🙋 Côté conducteur : les trajets que des passagers cherchent. */
@Component({
  selector: 'app-demandes-passagers',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './demandes-passagers.html',
  styleUrl: './demandes-passagers.css',
})
export class DemandesPassagersComponent implements OnInit {
  @Output() proposer = new EventEmitter<any>();

  demandes: any[] = [];
  toutVoir = false;

  constructor(private service: Service, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    if (!localStorage.getItem('token')) return;
    this.service.getDemandesTrajet().subscribe({
      next: (d) => {
        this.demandes = d ?? [];
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  get affichees(): any[] {
    return this.toutVoir ? this.demandes : this.demandes.slice(0, 3);
  }
}
