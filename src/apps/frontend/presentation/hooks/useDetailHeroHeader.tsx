// Orquestación compartida de la cabecera de las fichas de detalle (película,
// serie, episodio y temporada).
//
// Las cuatro repetían el mismo trabajo: leer la orientación, elegir entre
// póster y backdrop, montar el tráiler y su menú contextual, y calcular el
// bloque de 70% de alto que se usa en vertical cuando el hero lleva tráiler.
// Cada ficha conserva lo suyo —sus acciones, sus metadatos y su colocación—
// pero eso deja de estar copiado en cada página.

import { useEffect, type ComponentProps, type CSSProperties } from 'react';

import { HeroFrame, useHeroLayout, type HeroTweaks } from '../components/layout/DetailHero';
import { ScrollHint } from '../components/layout/ScrollHint';
import { useItemContextMenu } from '../components/controls/useItemContextMenu';
import { useHeroBackdrop, useMobilePortrait, useResponsive, useShortViewport } from '../theme/responsive';
import { DETAIL_SHEET_GAP, DETAIL_VIDEO_CONTENT_OVERLAP } from '../components/layout/detailSheet';
import { useHeroTrailer } from './useHeroTrailer';

export type DetailHeroTrailer = {
    id: string;
    hasTrailer?: boolean;
    localTrailerCount?: number;
};

type MenuOptions = Parameters<typeof useItemContextMenu>[0];

/**
 * Cuánto aguanta el tráiler pausado en vertical antes de soltarlo.
 *
 * El vistazo al logo es solo un respiro para saber qué se estaba viendo: si la
 * pausa se alarga, la ficha vuelve a su estado anterior al tráiler (imagen fija
 * y bloque completo) en vez de quedarse a medias.
 */
export const PAUSED_TRAILER_REVERT_MS = 5000;

function usePausedTrailerDismiss(paused: boolean, delayMs: number, dismiss: () => void) {
    useEffect(() => {
        if (!paused) return;
        const timer = setTimeout(dismiss, delayMs);
        return () => clearTimeout(timer);
    }, [paused, delayMs, dismiss]);
}

type Options = {
    /** Ajustes del hero elegidos por el usuario (posición, cantidad de info, scrim). */
    hero?: HeroTweaks;
    /** Carátulas del item. En vertical manda el póster; tumbado, el backdrop. */
    poster?: string;
    backdrop?: string;
    backdrops?: string[];
    /** Tráiler automático. Solo película y serie lo tienen. */
    trailer?: DetailHeroTrailer;
    /** Menú del clic derecho; cada ficha decide qué acciones lleva. */
    contextMenu: MenuOptions;
    /**
     * Alineación del bloque de texto en escritorio: `center` (película) o
     * `inline` (serie, que sigue la colocación elegida en los ajustes).
     */
    align?: 'center' | 'inline';
    /**
     * Patrón de vertical de las fichas: hero al 70% y backdrop al 65% con
     * scrim fuerte. La temporada lo apaga porque su hero no se encoge.
     */
    mobileFrame?: boolean;
    /** Alto del backdrop en vertical, cuando la ficha usa otro (episodio). */
    mobileBackdropHeight?: string;
    /** Texto del aviso de scroll; sin él la ficha monta su propio pie. */
    scrollHint?: string;
};

/**
 * Estado y props comunes de la cabecera de una ficha de detalle.
 *
 * Devuelve las banderas responsivas ya resueltas, los ajustes del hero, el
 * tráiler y el menú contextual, el estilo del bloque de texto y un `frameProps`
 * listo para esparcir en `HeroFrame`. Las diferencias de cada ficha se aplican
 * sobrescribiendo la prop concreta después del spread.
 */
export function useDetailHeroHeader({
    hero, poster, backdrop, backdrops, trailer: trailerTarget, contextMenu,
    align = 'center', mobileFrame = true, mobileBackdropHeight, scrollHint
}: Options) {
    const layout = useHeroLayout(hero);
    const r = useResponsive();
    const short = useShortViewport();
    // En vertical siempre el formato de móvil, aunque el ancho sea de escritorio.
    const isMobilePortrait = useMobilePortrait();

    const trailer = useHeroTrailer(trailerTarget);
    // Sin objetivo no hay tráiler aunque el VM compartido conserve estado de
    // otra pantalla: esta ficha no debe encogerse ni abrir el vídeo.
    const isTrailerActive = !!trailerTarget && trailer.isActive;
    const ctx = useItemContextMenu(contextMenu);

    // Con tráiler el bloque se va a la esquina solo en apaisado. En vertical
    // el hero se reparte como columna centrada (logo arriba, botón de play
    // flotante abajo) y el play flotante va siempre centrado: si el bloque
    // forzara alineación a la izquierda, el logo y ese botón no compartirían
    // eje y se leerían descuadrados. Sin tráiler: en portrait se centra
    // siempre; en landscape la serie respeta la colocación elegida.
    const left = (isTrailerActive && !isMobilePortrait)
        || (!isMobilePortrait && align === 'inline' && layout.inlineJustify === 'flex-start');

    // La elección de imagen va por proporción, no por orientación: en un
    // viewport casi cuadrado (tablet vertical) el backdrop 16:9 aún compone
    // bien y el póster vertical se queda demasiado estrecho; solo en pantallas
    // claramente alargadas (móviles en vertical) manda el póster.
    const useBackdropImage = useHeroBackdrop();
    const heroImage = useBackdropImage ? (backdrop || poster || '') : (poster || backdrop || '');

    // Con el tráiler en vertical el bloque se reduce al logo y la píldora de
    // reproducir (un vistazo para saber qué se estaba viendo) y se desvanece
    // mientras el vídeo corre. Al pausar vuelve a mostrarse, ya pequeño, sobre
    // el fundido del fotograma: no cabe entero encima sin taparlo, así que el
    // hero crece solo lo justo para dejarle sitio hasta la hoja.
    const trailerPortrait = isMobilePortrait && isTrailerActive;
    const pausedBelowVideo = trailerPortrait && trailer.isPaused;
    const hiddenByTrailer = trailerPortrait && !trailer.isPaused;

    // Pasada la pausa, se suelta el tráiler: la ficha vuelve al estado anterior
    // al primer play (imagen fija y bloque completo), no se queda a medias.
    const dismissTrailer = trailer.dismiss;
    usePausedTrailerDismiss(pausedBelowVideo, PAUSED_TRAILER_REVERT_MS, dismissTrailer);

    // En escritorio pausado también se descarta tras 8 s: el usuario pulsó pausa
    // (o el tráiler pausó solo) y no volvió a interactuar; la ficha regresa a
    // su imagen fija en vez de quedarse a medias indefinidamente.
    const pausedDesktop = !isMobilePortrait && isTrailerActive && trailer.isPaused;
    usePausedTrailerDismiss(pausedDesktop, 8000, dismissTrailer);

    const blockStyle: CSSProperties = {
        display: 'flex',
        flexDirection: 'column',
        alignItems: left ? 'flex-start' : 'center',
        textAlign: left ? 'left' : 'center',
        opacity: hiddenByTrailer ? 0 : 1,
        transform: hiddenByTrailer ? 'translateY(8px) scale(0.92)' : 'none',
        pointerEvents: hiddenByTrailer ? 'none' : 'auto',
        transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1), transform 550ms cubic-bezier(0.25, 1, 0.5, 1)',
        willChange: 'align-items, text-align, transform, opacity',
        // HeroFrame mide el bloque para saber cuánto tiene que crecer. Sin
        // esto, el flex lo encoge para que quepa en el fotograma y la medida
        // se queda corta.
        ...(trailerPortrait ? { flexShrink: 0 } : {})
    };

    // Si el tráiler arranca en vertical, el hero se encoge a 16:9 para que el
    // Sin tráiler: 75 % de alto (antes 70 %) para mostrar más backdrop y que el
    // bloque de contenido quede más abajo —con más imagen visible por encima— al
    // seguir anclado justo sobre el panel (que arranca al 48 % de pantalla).
    const portraitHeight = isTrailerActive && !pausedBelowVideo ?
        '75vw' :
        'calc(var(--jfp-viewport-h, 100vh) * 75 / 100)';
    const portraitBackdropHeight = isTrailerActive ? '75vw' : 'calc(var(--jfp-viewport-h, 100vh) * 0.70)';

    const mobile = mobileFrame && isMobilePortrait;

    const frameProps: Omit<ComponentProps<typeof HeroFrame>, 'nav' | 'children'> = {
        hero,
        pos: isTrailerActive ? (isMobilePortrait ? 'Inferior' : 'Esquina') : undefined,
        backdrop: heroImage,
        // Solo rotar la colección de backdrops cuando la imagen elegida es
        // backdrop: con póster vertical no cuadrarían las siguientes del ciclo.
        backdrops: useBackdropImage ? backdrops : undefined,
        onContextMenu: ctx.onContextMenu,
        trailerSource: trailer.source,
        trailerState: trailer.state,
        isMuted: trailer.isMuted,
        isPaused: trailer.isPaused,
        onError: trailer.onError,
        onToggleTrailer: trailerTarget ? trailer.togglePause : undefined,
        // Pausado, el alto depende del bloque: lo mide y lo aplica HeroFrame.
        height: mobile && !pausedBelowVideo ? portraitHeight : undefined,
        backdropHeight: mobile ? (mobileBackdropHeight ?? portraitBackdropHeight) : undefined,
        // Pausado, el fotograma se ve entero: el degradado del hero lo dejaría
        // casi todo negro por abajo y separaría el logo del vídeo.
        scrim: mobile ? 1 : undefined,
        // Pausado, el bloque se apoya encima del fundido del vídeo: el pad le
        // resta el solape al alto del fotograma y suma solo el pin de la hoja.
        pad: mobile ?
            (pausedBelowVideo ?
                `calc(${portraitBackdropHeight} - ${DETAIL_VIDEO_CONTENT_OVERLAP} + ${DETAIL_SHEET_GAP}px) 24px 0` :
                '0 24px 0') :
            undefined,
        pinContent: true,
        contentBelowVideo: pausedBelowVideo,
        footer: scrollHint ? (isMobilePortrait ? null : <ScrollHint label={scrollHint} />) : undefined
    } satisfies Omit<ComponentProps<typeof HeroFrame>, 'nav' | 'children'>;

    return {
        r,
        short,
        isMobilePortrait,
        minimal: layout.minimal,
        inlineJustify: layout.inlineJustify,
        /** El bloque va a la izquierda (tráiler activo o ajuste de la ficha). */
        left,
        heroImage,
        trailer,
        isTrailerActive,
        /** Clic derecho montado perezosamente; pinta `ctx.menu` dentro del hero. */
        ctx,
        blockStyle,
        frameProps,
        /** En vertical con tráiler: el bloque se reduce al logo y su play. */
        trailerPeek: trailerPortrait,
        /** El play anclado abajo solo aparece con el tráiler en vertical. */
        floatingPlayVisible: hiddenByTrailer,
        /** Pie del hero ya resuelto cuando la ficha pasa `scrollHint`. */
        footer: frameProps.footer
    };
}
