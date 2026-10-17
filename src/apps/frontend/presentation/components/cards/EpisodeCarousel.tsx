// Carrusel horizontal con los capítulos de una temporada. Lo comparten la
// ficha de temporada (en táctil), la de serie cuando solo hay una temporada
// —donde el tab de "TEMPORADAS" no tendría nada que elegir— y la de episodio.
//
// Cada capítulo es una EpCard, que ya se encarga de lo importante: la miniatura
// solo se ve nítida si el capítulo está visto o a medias; los que no se han
// empezado van desenfocados y ampliados para no destripar nada.

import { memo, type CSSProperties } from 'react';

import { useResponsive } from '../../theme/responsive';
import { HorizontalScroller } from '../layout/HorizontalScroller';
import type { Show, Season } from '../../../domain/models';
import type { Navigate } from '../../../app/router';
import { EpCard } from './EpCard';

type Props = {
    show: Show;
    season: Season;
    navigate: Navigate;
    /** Estilos del contenedor: lo que necesite cada ficha (márgenes). */
    style?: CSSProperties;
    /** Capítulo abierto: se marca, pero el carril arranca por el primero. */
    activeN?: number;
};

export const EpisodeCarousel = memo(function EpisodeCarouselBase({ show, season, navigate, style, activeN }: Props) {
    const r = useResponsive();
    // En táctil manda el ancho del carrusel de la ficha de temporada; en
    // escritorio, el de las tarjetas 16:9 de la home. Ni una escala nueva.
    // En móvil se limita al viewport para no salirse de la pantalla.
    const width = r.touch ? (r.mobile ? 'min(282px, calc(100vw - 24px))' : 360) : 415;
    return (
        <HorizontalScroller
            snap='always'
            deps={[season.episodes]}
            // El respiro de abajo deja sitio a la sombra M3 de las tarjetas,
            // que si no la recorta el scroll.
            style={{ paddingBottom: 8, ...style }}
        >
            {season.episodes.map((ep) => {
                const active = ep.n === activeN;
                return (
                    <div
                        key={ep.n}
                        aria-current={active ? 'true' : undefined}
                        style={{ flex: '0 0 auto', width, scrollSnapAlign: 'start' }}
                    >
                        <EpCard
                            show={show} season={season} ep={ep} navigate={navigate}
                            active={active}
                        />
                    </div>
                );
            })}
        </HorizontalScroller>
    );
});
