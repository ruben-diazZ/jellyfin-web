import type { ReactNode } from 'react';
import globalize from 'lib/globalize';
import { T } from '../../theme/tokens';
import { HorizontalScroller } from './HorizontalScroller';

type FilmographyRowProps<TItem> = {
    title: string;
    items: TItem[];
    watchedCount: number;
    renderCard: (item: TItem) => ReactNode;
    marginBottom?: number;
};

/**
 * Fila horizontal de filmografía (Películas o Series) en la ficha de persona.
 * Incluye cabecera con contador de vistas y carrusel deslizable con scroll táctil.
 *
 * El carril se delega en `HorizontalScroller`, que ya resuelve scroll-snap,
 * flechas de página y sin-scrollbar de forma uniforme con el resto de carruseles
 * de la app (home, episodios, reparto…). Antes reimplementaba el contenedor
 * flex a mano, invitando a divergencias.
 */
export function FilmographyRow<TItem extends { id: string }>({
    title,
    items,
    watchedCount,
    renderCard,
    marginBottom = 40
}: FilmographyRowProps<TItem>) {
    if (items.length === 0) return null;
    return (
        <div style={{ marginBottom }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 20 }}>
                <h2 style={{ fontFamily: T.ui, fontSize: 22, fontWeight: 700, margin: 0 }}>{title}</h2>
                <span style={{ fontSize: 14, color: T.dim, fontFamily: T.ui }}>
                    {globalize.translate('ValueWatchedOfTotal', watchedCount, items.length)}
                </span>
            </div>
            <HorizontalScroller gap={16} snap='touch' style={{ paddingBottom: 12 }} deps={[items]}>
                {items.map((item) => (
                    <div key={item.id} style={{ width: 170, flexShrink: 0 }}>
                        {renderCard(item)}
                    </div>
                ))}
            </HorizontalScroller>
        </div>
    );
}
