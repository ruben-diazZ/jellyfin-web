// Hook compartido de scroll para carruseles horizontales.
// Centraliza la detección de scroll (can-left / can-right) y la navegación
// programática que se repetía textualmente en CollectionCardCarousel y
// SubCollectionsCarousel.

import { useEffect, useRef, useState } from 'react';
import { scrollBehavior } from 'utils/motion';

type CarouselScrollState = {
    scrollContainerRef: React.RefObject<HTMLDivElement>;
    canScrollLeft: boolean;
    canScrollRight: boolean;
    scrollByAmount: (direction: 'left' | 'right') => void;
};

/**
 * Estado de scroll del carrusel: detecta si se puede ir a izquierda/derecha
 * y ofrece `scrollByAmount` para la navegación por flechas.
 *
 * @param deps — lista de dependencias que, al cambiar, recalculan el scroll
 *   (típicamente `[items]`).
 * @param enabled — si es `false` no se suscriben listeners. Los carriles sin
 *   flechas no necesitan saber si pueden desplazarse; antes todos instalaban
 *   un listener de scroll y otro de resize para nada.
 */
export function useCarouselScroll(deps: unknown[] = [], enabled = true): CarouselScrollState {
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    const checkScrollButtons = () => {
        const el = scrollContainerRef.current;
        if (!el) return;
        setCanScrollLeft(el.scrollLeft > 10);
        setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 10);
    };

    useEffect(() => {
        if (!enabled) {
            setCanScrollLeft(false);
            setCanScrollRight(false);
            return;
        }
        checkScrollButtons();
        const el = scrollContainerRef.current;
        if (!el) return;
        el.addEventListener('scroll', checkScrollButtons, { passive: true });
        window.addEventListener('resize', checkScrollButtons);
        return () => {
            el.removeEventListener('scroll', checkScrollButtons);
            window.removeEventListener('resize', checkScrollButtons);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, ...deps]);

    const scrollByAmount = (direction: 'left' | 'right') => {
        const el = scrollContainerRef.current;
        if (!enabled || !el) return;
        const amount = (el.clientWidth * 0.75) * (direction === 'left' ? -1 : 1);
        el.scrollBy({ left: amount, behavior: scrollBehavior() });
    };

    return { scrollContainerRef, canScrollLeft, canScrollRight, scrollByAmount };
}
