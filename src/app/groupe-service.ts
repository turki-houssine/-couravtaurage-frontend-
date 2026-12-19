import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Groupe } from './groupe';
import { MessageGroupe } from './message-groupe';
import { Membre } from './membre';
import { environment } from '../environments/environment';
@Injectable({
  providedIn: 'root'
})
export class GroupeService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  private getAuthHeaders(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    return {
      headers: new HttpHeaders({
        'Authorization': `Bearer ${token}`
      })
    };
  }

  getGroupeByTrajet(trajetId: number): Observable<Groupe> {
    return this.http.get<Groupe>(
      `${this.apiUrl}/api/groupes/trajet/${trajetId}`,
      this.getAuthHeaders()
    );
  }

  getGroupesByUtilisateur(userId: number): Observable<Groupe[]> {
    return this.http.get<Groupe[]>(
      `${this.apiUrl}/api/groupes/utilisateur/${userId}`,
      this.getAuthHeaders()
    );
  }

  supprimerMembre(groupeId: number, utilisateurId: number, adminId: number): Observable<any> {
    return this.http.delete(
      `${this.apiUrl}/api/groupes/${groupeId}/membres/${utilisateurId}?adminId=${adminId}`,
      this.getAuthHeaders()
    );
  }

  // 👇 AJOUT — Chat de groupe
  getMessagesDuGroupe(groupeId: number): Observable<MessageGroupe[]> {
    return this.http.get<MessageGroupe[]>(
      `${this.apiUrl}/api/messages-groupe/groupe/${groupeId}`,
      this.getAuthHeaders()
    );
  }

  envoyerMessageGroupe(dto: { groupeId: number; auteurId: number; contenu: string; }): Observable<MessageGroupe> {
    return this.http.post<MessageGroupe>(
      `${this.apiUrl}/api/messages-groupe`,
      dto,
      this.getAuthHeaders()
    );
  }
}