// The texts of PlaceFilters.

import { pluralGrouped } from '../../../../shared/lib/plural';

export const placeFiltersStrings = {
  regions: 'Regiones',
  sources: 'Fuente de las imágenes',
  stations: (n: number, total: number) =>
    n === total
      ? pluralGrouped(total, 'estación', 'estaciones')
      : `${n.toLocaleString('es-CL')} de ${pluralGrouped(total, 'estación', 'estaciones')}`,
} as const;
