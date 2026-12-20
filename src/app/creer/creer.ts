import { Component, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Service } from '../service/service';
import { Utilisateur } from '../utilisateur';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-creer',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './creer.html',
  styleUrls: ['./creer.css']
})
export class Creer {
  showNotifVerification = false;
  emailCree = '';
  creerForm: FormGroup;
  message = '';
  isError = false;

  photoSelectionnee: File | null = null;
  photoPreviewUrl: string | ArrayBuffer | null = null;

  // 🎁 Code du parrain (rempli automatiquement depuis le lien)
  codeParrain = '';

  // 🆕 notification pilule après création de compte
 
  constructor(
    private fb: FormBuilder,
    private authService: Service,
    private router: Router,
    private cdr: ChangeDetectorRef, // 🆕
    private route: ActivatedRoute
  ) {
    // 🎁 Lien de parrainage : /register?parrain=CODE
    const code = this.route.snapshot.queryParamMap.get('parrain');
    if (code) this.codeParrain = code.toUpperCase();

    this.creerForm = this.fb.group({
      nom: ['', Validators.required],
      prenom: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      motDePasse: ['', Validators.required],
      telephone: ['', Validators.required],
      dateNaissance: [''],
      genre: [''],
      ville: [''],
      adresse: [''],
      bio: [''],
      accepteMusique: [true],
      accepteAnimaux: [true],
      accepteFumeur: [false]
    });
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const fichier = input.files[0];

      if (!fichier.type.startsWith('image/')) {
        this.message = 'Le fichier doit être une image';
        this.isError = true;
        return;
      }
      if (fichier.size > 5 * 1024 * 1024) {
        this.message = 'La photo ne doit pas dépasser 5 Mo';
        this.isError = true;
        return;
      }

      this.photoSelectionnee = fichier;
      this.isError = false;
      this.message = '';

      const reader = new FileReader();
      reader.onload = () => this.photoPreviewUrl = reader.result;
      reader.readAsDataURL(fichier);
    }
  }

  retirerPhoto(): void {
    this.photoSelectionnee = null;
    this.photoPreviewUrl = null;
  }

  onSubmit(): void {
    if (this.creerForm.invalid) {
      this.message = 'Veuillez remplir tous les champs correctement';
      this.isError = true;
      return;
    }

    this.showNotifVerification = false;

    const raw = this.creerForm.value;
    const user: Utilisateur = {
      ...raw,
      dateNaissance: raw.dateNaissance || null,
      genre: raw.genre || null,
      ville: raw.ville || null,
      adresse: raw.adresse || null,
      bio: raw.bio || null,
      codeParrain: this.codeParrain.trim() || undefined,
    };

    this.authService.creerCompte(user).subscribe({
      next: (res: Utilisateur) => {
        if (this.photoSelectionnee && res.id) {
          this.authService.uploaderPhotoProfil(res.id, this.photoSelectionnee).subscribe({
            next: () => this.finaliserInscription(res.email),
            error: (err) => {
              console.error('Erreur upload photo:', err);
              this.finaliserInscription(res.email);
            }
          });
        } else {
          this.finaliserInscription(res.email);
        }
      },
      error: (err: HttpErrorResponse) => {
        console.error(err.error);
        this.message = err.error?.message || 'Erreur lors de la création du compte';
        this.isError = true;
        this.cdr.detectChanges(); // 🆕
      }
    });
  }

  private finaliserInscription(email: string): void {
    this.router.navigate(['/verification-attente'], { queryParams: { email } });
  }
  fermerNotif(): void {
    this.showNotifVerification = false;
  }
}