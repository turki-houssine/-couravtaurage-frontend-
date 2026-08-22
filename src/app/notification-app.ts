export interface NotificationApp {
  
  id: number;
  titre?: string;
  message: string;
  type: string;
  dateCreation: string;
  lu: boolean;
  reservationId?: number;
  trajetId?: number;      // 👈 DOIT ÊTRE LÀ
  trajet?: any; 
}
