import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Service } from '../service/service'; // adapte le chemin réel

interface CookiePreferences {
  anonymousId: string;
  essential: boolean;
  analytics: boolean;
  marketing: boolean;
}

@Component({
  selector: 'app-cookies',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './cookies.html',
  styleUrls: ['./cookies.css']
})
export class CookiesComponent implements OnInit {

  prefs: CookiePreferences = {
    anonymousId: '',
    essential: true,
    analytics: false,
    marketing: false
  };

  constructor(
    private service: Service,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.prefs.anonymousId = this.getOrCreateAnonymousId();
    this.chargerPreferences();
  }

  private getOrCreateAnonymousId(): string {
    let id = localStorage.getItem('cookie_anonymous_id');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('cookie_anonymous_id', id);
    }
    return id;
  }

  private chargerPreferences(): void {
    this.service.getCookiePreferences(this.prefs.anonymousId).subscribe({
      next: (data) => {
        if (data) {
          this.prefs = { ...this.prefs, ...data, anonymousId: this.prefs.anonymousId };
        }
        this.cdr.detectChanges();
      },
      error: () => this.cdr.detectChanges()
    });
  }

  toggleAnalytics(): void {
    this.prefs.analytics = !this.prefs.analytics;
    this.sauvegarder();
  }

  toggleMarketing(): void {
    this.prefs.marketing = !this.prefs.marketing;
    this.sauvegarder();
  }

  toutAccepter(): void {
    this.prefs.analytics = true;
    this.prefs.marketing = true;
    this.sauvegarder();
  }

  toutRefuser(): void {
    this.prefs.analytics = false;
    this.prefs.marketing = false;
    this.sauvegarder();
  }

  private sauvegarder(): void {
    this.service.saveCookiePreferences(this.prefs).subscribe({
      next: () => this.cdr.detectChanges(),
      error: () => this.cdr.detectChanges()
    });
  }

  retour(): void {
    this.router.navigate(['/']); // ou this.service.activeView$.next('accueil') si tu utilises ton pattern activeView
  }
}