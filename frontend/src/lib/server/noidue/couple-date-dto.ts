// « Le vostre date » : une ligne de la table vers le contrat JSON de l'app.
import type { CoupleDate } from '@prisma/client';
import type { CoupleDateDTO } from './types';

export function toCoupleDateDTO(d: CoupleDate): CoupleDateDTO {
  return { id: d.id, title: d.title, monthDay: d.monthDay, year: d.year };
}
