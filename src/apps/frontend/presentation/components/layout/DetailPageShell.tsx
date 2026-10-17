import type { CSSProperties, ReactNode } from 'react';
import { DETAIL_PAGE_ATTR } from './detailSheet';

type Props = {
    hero: ReactNode;
    children: ReactNode;
    style?: CSSProperties;
};

/**
 * Contenedor raíz común para todas las páginas de detalle (Movie, Show, Season, Episode).
 * Aplica el fondo negro, el alto mínimo de 100vh y posicionamiento relativo.
 *
 * El fondo va DESPUÉS del `style` de la ficha para que ninguna pueda sustituirlo:
 * el panel de contenido es transparente y lo que se ve detrás es este negro. Con
 * el fondo adaptativo M3 (el color sacado del póster) asomaba una banda marrón
 * por la franja que el body reserva a la nav, cortando el negro del panel.
 */
export function DetailPageShell({ hero, children, style }: Props) {
    return (
        <div
            // Marca la ficha para que global.css pinte también el documento
            // (la franja de la nav se pinta con el fondo del body).
            {...{ [DETAIL_PAGE_ATTR]: '' }}
            style={{ position: 'relative', width: '100%', minHeight: '100vh', ...style, background: '#000' }}
        >
            {hero}
            {children}
        </div>
    );
}
