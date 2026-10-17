// ¿La serie tiene una única temporada con capítulos cargados? Entonces no hay
// nada que elegir: la ficha enseña los capítulos directamente en vez de una
// tarjeta de temporada que llevaría a otra pantalla a ver lo mismo.

import type { Show, Season } from '../../domain/models';

export function singleSeason(show: Show | null | undefined): Season | null {
    if (!show || show.seasons.length !== 1) return null;
    const [season] = show.seasons;
    return season.episodes.length > 0 ? season : null;
}
