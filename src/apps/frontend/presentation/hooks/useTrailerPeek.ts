// Asomo temporal del bloque de información mientras corre un tráiler de fondo.
//
// Con el vídeo en marcha el logo y lo que lo rodea estorban, así que se ocultan.
// Ante un gesto del usuario se muestran unos segundos y vuelven a esconderse.
// El temporizador se refresca con cada gesto, de modo que mientras el usuario
// sigue interactuando el bloque no parpadea.

import { useCallback, useEffect, useRef, useState } from 'react';

const TRAILER_PEEK_HOLD_MS = 4000;

type PeekEvents = {
    /** Movimiento del ratón (escritorio/híbridos). */
    pointerMovement?: boolean;
    /** Inicio de un toque (táctil). */
    touchStart?: boolean;
    /** Cualquier pulsación, con dedo o ratón. */
    pointerDown?: boolean;
    /** Teclas de navegación. */
    keydown?: boolean;
};

export function useTrailerPeek(active: boolean, events: PeekEvents = {}) {
    const [visible, setVisible] = useState(false);
    const timer = useRef<number | null>(null);
    const {
        pointerMovement = false, touchStart = false, pointerDown = false, keydown = false
    } = events;

    const clear = useCallback(() => {
        if (timer.current !== null) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
    }, []);

    const reveal = useCallback(() => {
        if (!active) return;
        setVisible(true);
        clear();
        timer.current = window.setTimeout(() => {
            timer.current = null;
            setVisible(false);
        }, TRAILER_PEEK_HOLD_MS);
    }, [active, clear]);

    useEffect(() => {
        if (!active) {
            clear();
            setVisible(false);
            return;
        }

        // Lista declarativa add/remove: cualquier añadido futuro mantiene
        // simetría entre registro y cleanup sin ramas condicionales duplicadas.
        const onScroll = () => reveal();
        type L = { type: string; handler: EventListener; opts?: AddEventListenerOptions };
        const listeners: L[] = [{ type: 'scroll', handler: onScroll, opts: { passive: true } }];
        if (pointerMovement) listeners.push({ type: 'mousemove', handler: reveal });
        if (touchStart) listeners.push({ type: 'touchstart', handler: reveal, opts: { passive: true } });
        if (pointerDown) listeners.push({ type: 'pointerdown', handler: reveal, opts: { passive: true } });
        if (keydown) listeners.push({ type: 'keydown', handler: reveal });

        for (const { type, handler, opts } of listeners) window.addEventListener(type, handler, opts);

        return () => {
            for (const { type, handler } of listeners) window.removeEventListener(type, handler);
            clear();
        };
    }, [active, clear, keydown, pointerDown, pointerMovement, reveal, touchStart]);

    return { visible, reveal };
}
