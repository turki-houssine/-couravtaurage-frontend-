import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('token');

  // 1. Ajouter le token s'il existe
  if (token) {
    req = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    });
  }

  // 2. Gérer la requête et intercepter les erreurs
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 || error.status === 403) {
        // On récupère le Router uniquement au moment de l'erreur
        // pour éviter le blocage au démarrage de l'application
        const router = inject(Router); 

        localStorage.removeItem('token');
        localStorage.removeItem('email');
        
        router.navigate(['/login']);
      }
      return throwError(() => error);
    })
  );
};