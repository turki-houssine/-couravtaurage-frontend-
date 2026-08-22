export interface PageResponse<T> {
    content: T[];
    totalElements: number;
    totalPages: number;
    number: number;      // page actuelle
    size: number;         // taille de page
  }