import type { Show } from '../../domain/models';

/**
 * Temporada/episodio que anuncia el hero de la ficha de serie: lo que el
 * usuario está viendo o, si no hay nada a medias, el primer episodio. Una serie
 * sin temporadas (recién añadida, «próximamente») no debe reventar la ficha:
 * cae a T1 E1.
 */
export function showHeroTarget(show: Show): { seasonN: number; epN: number } {
    const cont = show.cont;
    if (cont) return { seasonN: cont.seasonN, epN: cont.epN };
    return { seasonN: show.seasons[0]?.n ?? 1, epN: 1 };
}
