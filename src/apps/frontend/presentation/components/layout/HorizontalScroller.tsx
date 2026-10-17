// Carril horizontal compartido por todos los carruseles del frontend propio:
// filas de la home, capítulos, reparto, similares, sagas y colecciones.
//
// Todos hacían lo mismo —un `div` con `display: flex` y `overflow-x: auto`—
// con pequeñas variantes de `gap`, `padding` y scroll-snap, y dos de ellos
// repetían además las flechas de página. Aquí viven las dos cosas, así que un
// carril nuevo no vuelve a copiar el contenedor ni el estado de scroll.

import { useState, type CSSProperties, type ReactNode } from 'react';
import { useResponsive } from '../../theme/responsive';
import { useCarouselScroll } from '../collection/useCarouselScroll';
import { CarouselNavButton } from '../collection/CarouselNavButton';

type Props = {
    children: ReactNode;
    /** Separación entre elementos. */
    gap?: number | string;
    /**
     * Encaje al soltar. `always` lo hace también con ratón (capítulos);
     * `touch` solo en táctil, donde el gesto de arrastre lo necesita.
     */
    snap?: 'always' | 'touch';
    /** Flechas de página en escritorio, visibles al pasar el ratón. */
    arrows?: boolean;
    /** Eje vertical de las flechas; por defecto centradas. */
    arrowTop?: string;
    /** Estilos del contenedor que scrollea (padding, márgenes del carril…). */
    style?: CSSProperties;
    /** Clase del contenedor; algunas hojas de estilo la usan como gancho. */
    className?: string;
    /** Marca el carril como fila de la home (`data-jfp-row`). */
    rowAttr?: boolean;
    /** Dependencias que recalculan el estado de las flechas (p. ej. `[items]`). */
    deps?: unknown[];
};

export function HorizontalScroller({
    children,
    gap,
    snap,
    arrows = false,
    arrowTop,
    style,
    className,
    rowAttr = false,
    deps = []
}: Props) {
    const r = useResponsive();
    // Solo los carriles con flechas necesitan saber si pueden desplazarse.
    const { scrollContainerRef, canScrollLeft, canScrollRight, scrollByAmount } = useCarouselScroll(
        deps,
        arrows && !r.touch
    );
    const [hovered, setHovered] = useState(false);

    const scrollStyle: CSSProperties = {
        display: 'flex',
        gap: gap ?? (r.touch ? r.gap : 16),
        overflowX: 'auto',
        overflowY: 'hidden',
        scrollbarWidth: 'none',
        ...(snap === 'always' || (snap === 'touch' && r.touch) ?
            { scrollSnapType: 'x mandatory' } :
            {}),
        ...style
    };

    const lane = (
        <div
            ref={scrollContainerRef}
            className={className}
            // Lo usa el CSS de móvil para alinear los hijos del carril.
            {...(rowAttr ? { 'data-jfp-row': '' } : {})}
            style={scrollStyle}
        >
            {children}
        </div>
    );

    if (!arrows) return lane;

    return (
        <div
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            // El foco también revela las flechas: si no, un usuario de teclado
            // tabulaba a un botón con opacidad 0 sin verlo.
            onFocusCapture={() => setHovered(true)}
            onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setHovered(false);
                }
            }}
            style={{ position: 'relative', width: '100%' }}
        >
            {!r.touch && (
                <CarouselNavButton
                    direction='left'
                    onClick={() => scrollByAmount('left')}
                    enabled={canScrollLeft}
                    visible={hovered}
                    top={arrowTop}
                />
            )}
            {lane}
            {!r.touch && (
                <CarouselNavButton
                    direction='right'
                    onClick={() => scrollByAmount('right')}
                    enabled={canScrollRight}
                    visible={hovered}
                    top={arrowTop}
                />
            )}
        </div>
    );
}
