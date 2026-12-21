import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { retry, timer, throwError } from 'rxjs';

/**
 * ⏳ Réveil du serveur (Render offre gratuite).
 *
 * Après 15 minutes sans visite, le serveur s'endort et met jusqu'à ~2 minutes à redémarrer.
 * Pendant ce temps, les requêtes échouent (pas de réponse, 502, 503 ou 504).
 * Cet intercepteur réessaie automatiquement pendant ~2 min 30 au lieu d'afficher une erreur.
 *
 * Seules les lectures (GET) et le renouvellement de session sont réessayés :
 * un envoi (message, réservation…) n'est jamais rejoué deux fois.
 */
const ESSAIS_MAX = 10;
const DELAI_MS = 15000;

function serveurEndormi(err: unknown): boolean {
  return err instanceof HttpErrorResponse && (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504);
}

export const reveilServeurInterceptor: HttpInterceptorFn = (req, next) => {
  const rejouable = req.method === 'GET' || req.url.endsWith('/user/refresh-token');
  if (!rejouable) return next(req);

  return next(req).pipe(
    retry({
      count: ESSAIS_MAX,
      delay: (err, essai) => (serveurEndormi(err) ? timer(Math.min(DELAI_MS, 3000 * essai)) : throwError(() => err)),
    })
  );
};
