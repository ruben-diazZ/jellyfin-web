// Las piezas que se repiten en las cuatro fichas (serie, temporada, episodio
// y película): el estado de carga, el cuerpo bajo el hero, la rejilla de dos
// columnas, las cabeceras y la tabla de datos.
//
// Ninguna decide contenido: cada ficha sigue diciendo qué enseña y en qué
// orden. Lo que dejan de repetir son los cuatro bloques de estilo idénticos
// que había copiados en cada una.

import globalize from 'lib/globalize';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { prefersReducedMotion } from 'utils/motion';

import { C, T } from '../../theme/tokens';
import { useResponsive } from '../../theme/responsive';
import { useScrollY } from '../../../domain/bridge/useScrollY';
import type { Navigate } from '../../../app/router';
import { cleanGenres } from '../../../domain/genres';
import {
    DETAIL_HERO_BLOCK_EVENT, DETAIL_HERO_BLOCK_VAR, DETAIL_SHEET_ATTR, DETAIL_SHEET_BODY_ATTR,
    DETAIL_SHEET_GAP, DETAIL_TOP_MARGIN, HERO_SPACER_ATTR,
    detailSheetFitMaxHeight, detailSheetRest, detailSheetTop
} from './detailSheet';

const FULL_SCREEN: CSSProperties = {
    minHeight: '100vh', background: '#000', fontFamily: T.ui,
    display: 'flex', alignItems: 'center', justifyContent: 'center'
};

/**
 * La ficha todavía no tiene datos que pintar: o falló la carga, o sigue en
 * marcha. Ocupa la pantalla entera porque sustituye al hero.
 */
export function DetailStatus({ error }: { error?: string | null }) {
    if (error) {
        return (
            <section style={{ ...FULL_SCREEN, color: '#ff6b6b', padding: 24 }}>
                {error}
            </section>
        );
    }
    return (
        <section style={{
            ...FULL_SCREEN, color: T.dim,
            fontSize: 13, letterSpacing: 3, textTransform: 'uppercase'
        }}>
            {globalize.translate('Loading')}
        </section>
    );
}

/** Duración del cambio de alto de la hoja al cambiar de pestaña. */
const SHEET_HEIGHT_MS = 320;

/**
 * Margen antes de aceptar que la hoja encoja.
 *
 * Entrar en una pestaña que aún carga deja el contenido a medias (a veces en
 * cero) y al llegar los datos crece: sin esta espera la hoja bajaba hasta ese
 * hueco y volvía a subir. Esperar un poco los encogimientos y aplicar los
 * crecimientos al momento da la vuelta al baile: desde donde está, sube.
 */
const SHEET_SHRINK_DELAY_MS = 220;

/** Curva del cambio de alto: arranca decidida y se posa, sin rebote. */
function easeOut(k: number): number {
    return 1 - (1 - k) ** 3;
}

/**
 * Todo lo que va bajo el hero de una ficha.
 *
 * La banda fija va del tope de siempre (`detailSheetTop`, media pantalla) al
 * borde inferior de la ventana; dentro, la hoja visible se ancla abajo y mide
 * lo que mide su contenido. Así una pestaña con pocas filas acaba pegada al
 * borde inferior en vez de dejar una franja vacía, y una larga crece por encima
 * del tope de la banda hasta llenar la pantalla, para que se vea entera; solo
 * si aun así no cabe se desplaza por dentro. El bloque del hero la acompaña
 * pegado encima.
 *
 * El recorrido es el alto de la propia hoja: nace justo por debajo de la
 * ventana y sube con el scroll hasta apoyarse en el borde. Si el hero no llena
 * la pantalla (en vertical ocupa el 70 %), la hoja ocupa ese hueco y ya se ve
 * —pestañas incluidas— sin deslizar nada, con su borde superior justo en el del
 * hero: si el tráiler lo encoge a 16:9, la hoja sube con él y la lista queda
 * pegada a los botones. El track del flujo se dimensiona para dejar exactamente
 * el scroll que falta (ni uno de más).
 *
 * El alto de la hoja va en píxeles (no en `auto`) para poder animarlo: cambiar
 * de pestaña cambia lo que mide el contenido, y con el alto animado el canto de
 * arriba se desliza en vez de dar un salto.
 */
export function DetailBody({ children }: { children: ReactNode }) {
    const r = useResponsive();
    const y = useScrollY();
    const bandRef = useRef<HTMLElement>(null);
    const sheetRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const isTouchRef = useRef(r.touch);
    isTouchRef.current = r.touch;
    // Alto de la hoja, que es también su recorrido. `null` hasta medir: sin
    // ese dato no se sabe cuánto bajarla y se colocaría a media pantalla.
    const [travel, setTravel] = useState<number | null>(null);
    const [trackHeight, setTrackHeight] = useState(0);
    // Hueco que el hero deja por debajo ahora mismo. Sigue al hero: al arrancar
    // el tráiler encoge a 16:9 y el hueco crece, y la hoja tiene que subir con
    // él (si se queda con el de antes, aparece una franja negra enorme entre el
    // vídeo y la lista).
    const [rest, setRest] = useState(0);
    // El mismo hueco en un ref: `measure` lo lee sin cambiar de identidad, que
    // si no cada paso de la transición del hero reconstruiría sus observers.
    const restRef = useRef(0);
    restRef.current = rest;
    const previousHeight = useRef<number | null>(null);
    // Alto ya aplicado a la hoja, también a mitad de un cambio: es el punto
    // del que arranca la siguiente animación.
    const shownTravel = useRef<number | null>(null);
    const frame = useRef<number | null>(null);
    const shrinkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const shrinkTarget = useRef<number | null>(null);
    const measureRef = useRef<() => void>(() => {});

    /** Anula un encogimiento en espera. */
    const stopShrink = useCallback(() => {
        if (shrinkTimer.current !== null) clearTimeout(shrinkTimer.current);
        shrinkTimer.current = null;
        shrinkTarget.current = null;
    }, []);

    /** Lleva la hoja de `from` a `next` fotograma a fotograma. */
    const startTween = useCallback((from: number, next: number) => {
        if (frame.current !== null) cancelAnimationFrame(frame.current);
        let start: number | null = null;
        const step = (now: number) => {
            start ??= now;
            const k = Math.min(1, (now - start) / SHEET_HEIGHT_MS);
            const value = k < 1 ? from + (next - from) * easeOut(k) : next;
            shownTravel.current = value;
            setTravel(value);
            if (k < 1) {
                frame.current = requestAnimationFrame(step);
                return;
            }
            frame.current = null;
            // Al posarse se vuelve a medir: el track solo crece mientras dura
            // el cambio, y así encoge hasta el alto real que ha quedado.
            measureRef.current();
        };
        frame.current = requestAnimationFrame(step);
    }, []);

    /**
     * Lleva el alto de la hoja hasta `next` y dice si hay un cambio en marcha.
     *
     * La primera medida, y los retoques de menos de un píxel, se aplican de
     * golpe: no hay nada que animar, y animar la medición inicial movería la
     * página sin que el usuario hubiera hecho nada. Los crecimientos se animan
     * en el acto desde el alto actual; los encogimientos esperan un momento,
     * porque muchas veces son el contenido de una pestaña que todavía carga.
     */
    const moveTravel = useCallback((next: number): boolean => {
        const from = shownTravel.current;
        if (from === null || from <= 0 || Math.abs(next - from) < 1 || prefersReducedMotion()) {
            stopShrink();
            shownTravel.current = next;
            setTravel(next);
            return false;
        }
        if (next < from) {
            // Se queda el último objetivo: si el contenido sigue encogiendo, no
            // se reinicia la espera, solo se corrige a dónde hay que llegar.
            shrinkTarget.current = next;
            if (shrinkTimer.current === null) {
                shrinkTimer.current = setTimeout(() => {
                    shrinkTimer.current = null;
                    const target = shrinkTarget.current;
                    shrinkTarget.current = null;
                    if (target === null) return;
                    startTween(shownTravel.current ?? target, target);
                }, SHEET_SHRINK_DELAY_MS);
            }
            return true;
        }
        stopShrink();
        startTween(from, next);
        return true;
    }, [startTween, stopShrink]);

    const measure = useCallback(() => {
        // A mitad de un cambio de alto, lo que mide el ResizeObserver es el
        // propio cambio, no el contenido.
        if (frame.current !== null) return;
        const sheet = sheetRef.current;
        const track = trackRef.current;
        if (!sheet || !track) return;
        // Alto natural del contenido: se mide con la hoja en `auto`, porque en
        // reposo lleva el alto en línea (es lo que permite animarlo).
        const applied = sheet.style.height;
        sheet.style.height = '';
        const height = sheet.getBoundingClientRect().height;
        sheet.style.height = applied;
        // Alto real de la ventana de scroll: es lo que decide cuánto
        // documento hay que dejar por debajo. `clientHeight` es el que usa
        // el navegador para el tope de scroll; `innerHeight` de respaldo
        // (jsdom no lo calcula).
        const viewport = document.documentElement.clientHeight || window.innerHeight;
        // Dónde nace el track en el documento (justo bajo el hero). El
        // documento tiene que sobresalir `viewport + height` para que el
        // scroll disponible sea exactamente el recorrido de la hoja.
        const trackTop = track.getBoundingClientRect().top + window.scrollY;
        // El `padding-bottom` que global.css pone al body para la nav M3
        // también suma scroll: se descuenta para no dejar recorrido muerto.
        const navGap = Number.parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
        // Solo hace falta scroll para la parte que no asoma ya: con el hero en
        // vertical, la hoja entra en pantalla desde el principio.
        const peek = Math.min(restRef.current, height);
        // En touch: ampliar el track para que el scroll de ventana cubra también
        // el contenido que no cabe en la hoja visible, evitando un segundo scroll
        // interno. Se calcula igual que detailSheetFitMaxHeight pero en números.
        let contentOverflow = 0;
        if (isTouchRef.current) {
            const heroBlockH = Number.parseFloat(
                getComputedStyle(document.documentElement).getPropertyValue(DETAIL_HERO_BLOCK_VAR)
            ) || 0;
            const visibleH = Math.max(
                restRef.current,
                viewport - heroBlockH - DETAIL_TOP_MARGIN - DETAIL_SHEET_GAP
            );
            contentOverflow = Math.max(0, height - visibleH);
        }
        const needed = Math.max(0, height - peek + viewport - trackTop - navGap) + contentOverflow;
        const animating = moveTravel(height);
        // Mientras dura el cambio el track solo crece: encogerlo de golpe
        // recortaría el scroll a mitad del recorrido y la hoja se despegaría.
        setTrackHeight((prev) => (animating ? Math.max(prev, needed) : needed));
    }, [moveTravel]);

    useEffect(() => {
        measureRef.current = measure;
    }, [measure]);

    // Lo que el hero deja libre por debajo es lo que la hoja asoma de entrada y,
    // además, el sitio desde el que empieza: su borde superior cae justo en el
    // borde inferior del hero, así la lista queda pegada al vídeo o al bloque de
    // botones. El hero es fijo y su espaciador lleva su alto, así que se mide de
    // ahí en vez de repetir en cada ficha cuánto ocupa (70 % en vertical, entero
    // en horizontal). Se observa el espaciador porque el alto cambia con
    // transición al arrancar el tráiler: el observer avisa en cada paso y la
    // hoja sube acompañándolo en vez de dar un salto al final.
    useLayoutEffect(() => {
        const read = () => setRest(detailSheetRest());
        read();
        window.addEventListener('resize', read);
        const spacer = document.querySelector<HTMLElement>(`[${HERO_SPACER_ATTR}]`);
        const ro = typeof ResizeObserver === 'undefined' || !spacer ? null : new ResizeObserver(read);
        if (ro && spacer) ro.observe(spacer);
        return () => {
            window.removeEventListener('resize', read);
            ro?.disconnect();
        };
    }, [r.touch]);

    // El hueco decide desde dónde arranca la hoja y cuánto track hace falta:
    // cuando cambia, se vuelve a medir.
    useLayoutEffect(() => {
        measure();
    }, [rest, measure]);

    useLayoutEffect(() => {
        measure();
        window.addEventListener('resize', measure);
        // Respaldo por si no hay ResizeObserver: el hero encoge con transición
        // al arrancar el tráiler y el track tiene que volver a dimensionarse.
        const onTransitionEnd = (e: TransitionEvent) => {
            if (e.propertyName === 'height') measure();
        };
        window.addEventListener('transitionend', onTransitionEnd);
        // Se observa la caja del CONTENIDO, no la de la hoja: la hoja lleva el
        // alto en píxeles, así que al cambiar de pestaña su caja no se mueve y
        // el observer no se enteraría. La del contenido sí cambia, y es la
        // señal de que hay que volver a medir (y volver a pegarla abajo).
        const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        if (ro && contentRef.current) ro.observe(contentRef.current);
        // El alto del bloque del hero lo mide el hero y avisa por aquí: cambia
        // al cargar el logo o al desplegar la sinopsis, y con él el tope de la
        // hoja. Sin volver a medir, la hoja se quedaría con el alto de antes.
        window.addEventListener(DETAIL_HERO_BLOCK_EVENT, measure);
        return () => {
            if (frame.current !== null) cancelAnimationFrame(frame.current);
            stopShrink();
            window.removeEventListener('resize', measure);
            window.removeEventListener('transitionend', onTransitionEnd);
            window.removeEventListener(DETAIL_HERO_BLOCK_EVENT, measure);
            ro?.disconnect();
        };
    }, [measure, r.touch, stopShrink]);

    // Cambiar de pestaña cambia el alto de la hoja. Si ya estaba apoyada, se
    // compensa el scroll para que siga clavada: si no, al crecer asomaría
    // cortada por abajo y habría que volver a subirla a mano. El primer
    // `0 → alto` es solo la medición inicial y no debe mover la página.
    //
    // Se compara el alto de la CAJA (`rest` incluido), no el del contenido: con
    // el tráiler la hoja está estirada hasta el borde del hero y el contenido
    // crece dentro de ese hueco sin que nada se mueva en pantalla.
    useLayoutEffect(() => {
        const height = travel === null ? null : Math.max(travel, rest);
        const previous = previousHeight.current;
        previousHeight.current = height;
        if (previous === null || previous <= 0 || height === null || height <= previous) return;
        // Estirada hasta el hueco del hero: el crecimiento se lo come el hueco.
        if (previous <= rest) return;
        // Apoyada de verdad (aunque el hero le haya dejado hueco de entrada): si
        // ya está arriba del todo, crece hacia arriba y no hay nada que mover.
        if (window.scrollY < previous - rest - 0.5) return;
        window.scrollBy(0, height - previous);
        // El render calculó el desfase con el scroll de antes de compensar (el
        // hook lo lee con un fotograma de retardo): se corrige aquí, antes de
        // pintar, o la hoja tiembla en cada paso del cambio de alto.
        const band = bandRef.current;
        if (band) {
            band.style.transform = `translateY(${Math.max(0, height - rest - window.scrollY)}px)`;
        }
    }, [travel, rest]);

    const offset = travel === null ? 0 : Math.max(0, travel - rest - y);
    // Mientras cambia el alto, el render mira un scroll que aún no se ha
    // compensado (el hook lo lee en el fotograma siguiente): el desfase es de
    // un paso de la animación y no debe sacar la hoja de "apoyada", o su
    // scroll interno se reiniciaría en cada fotograma.
    const expanded = travel !== null && travel > 0 && (offset < 0.5 || frame.current !== null);
    // En touch: el scroll de ventana continúa desplazando el contenido por dentro
    // de la hoja (vía transform) en vez de habilitar un segundo scroll interno.
    const expandedAt = travel !== null ? Math.max(0, travel - rest) : 0;
    const contentScroll = r.touch ? Math.max(0, y - expandedAt) : 0;

    // Al volver a bajar la hoja, su scroll interno se queda donde estaba y el
    // contenido aparecería a mitad. Se devuelve arriba con la hoja.
    // En touch no hay scroll interno (el contenido se mueve con transform), solo aplica en desktop.
    useLayoutEffect(() => {
        if (r.touch) return;
        const sheet = sheetRef.current;
        if (!expanded && sheet && sheet.scrollTop !== 0) sheet.scrollTop = 0;
    }, [expanded, r.touch]);

    return (
        <>
            <section
                ref={bandRef}
                // El hero lo localiza con este atributo para saber dónde acaba
                // de subir el bloque pegado (ver `detailContentPin`).
                {...{ [DETAIL_SHEET_ATTR]: '' }}
                style={{
                    position: 'fixed',
                    left: r.touch ? 'var(--jfp-nav-left, 0px)' : 0,
                    right: 0,
                    top: detailSheetTop(r.touch),
                    // Hasta el borde real de la ventana, no hasta `52vh`: en
                    // móvil la barra del navegador cambia el alto visible y la
                    // hoja tiene que seguir pegada abajo.
                    bottom: 0,
                    transform: `translateY(${offset}px)`,
                    willChange: 'transform',
                    zIndex: 2,
                    // La banda solo coloca: la hoja va abajo y el hueco de
                    // arriba deja ver el fondo del hero.
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    pointerEvents: 'none'
                }}
            >
                <div
                    ref={sheetRef}
                    {...{ [DETAIL_SHEET_BODY_ATTR]: '' }}
                    style={{
                        // Mide su contenido y puede crecer por encima de la
                        // banda hasta llenar la pantalla, pero nunca por encima
                        // del bloque del hero: su borde lo partiría por la
                        // mitad (ver `detailSheetFitMaxHeight`). Lo que no cabe
                        // bajo el bloque se desplaza por dentro.
                        height: travel === null ? 'auto' : `${Math.max(travel, rest)}px`,
                        maxHeight: detailSheetFitMaxHeight(r.touch, rest),
                        // La banda solo coloca: sin esto, una hoja más alta
                        // que ella se encogería hasta su alto (el `flex-shrink`
                        // por defecto) en vez de sobresalir por arriba.
                        flexShrink: 0,
                        // Sin fondo: la imagen del hero (y su degradado) se ve
                        // tal cual detrás del contenido. El panel no oscurece
                        // nada; el único negro es el del propio hero.
                        background: 'transparent',
                        color: C.fg,
                        padding: r.touch ?
                            `24px ${r.pagePad}px calc(var(--jfp-nav-bottom, 0px) + 24px)` :
                            '32px 56px 28px',
                        fontFamily: T.ui,
                        // Desktop: scroll interno cuando la hoja está expandida.
                        // Touch: siempre oculto; el contenido se desplaza via
                        // transform con el scroll de ventana (un único scroll).
                        overflowY: (!r.touch && expanded) ? 'auto' : 'hidden',
                        overflowX: 'hidden',
                        pointerEvents: 'auto'
                    }}
                >
                    {/* Caja del contenido: es lo que se observa para saber
                        cuándo cambia de alto (ver el `ResizeObserver`). En touch,
                        el transform desplaza el contenido sin scroll interno. */}
                    <div
                        ref={contentRef}
                        style={contentScroll > 0 ? { transform: `translateY(${-contentScroll}px)` } : undefined}
                    >{children}</div>
                </div>
            </section>
            <div
                ref={trackRef}
                aria-hidden
                style={{ height: trackHeight, pointerEvents: 'none' }}
            />
        </>
    );
}

/**
 * Sinopsis a la izquierda, datos a la derecha.
 *
 * minmax(0,…) evita el grid blowout: sin él el track 1fr no baja del
 * min-content del reparto y la rejilla desborda el viewport. En touch la
 * ficha es de una sola columna (spec 4.3).
 */
export function DetailColumns({ children }: { children: ReactNode }) {
    const r = useResponsive();
    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: r.touch ? 'minmax(0, 1fr)' : 'minmax(0, 1.6fr) minmax(0, 1fr)',
            gap: r.touch ? 36 : 64
        }}>
            {children}
        </div>
    );
}

/** Rótulo pequeño en versales que encabeza cada bloque de la ficha. */
export function SectionLabel({ children }: { children: ReactNode }) {
    return (
        <div style={{
            fontSize: 10, letterSpacing: 4, textTransform: 'uppercase',
            color: T.dim, marginBottom: 18
        }}>
            {children}
        </div>
    );
}

/**
 * Fila de pestañas de la ficha (estilo Disney+): los rótulos en una sola línea
 * y, debajo, el contenido de la pestaña activa. Sustituye a las secciones
 * apiladas, que ocupaban una pantalla entera por bloque.
 */
export type DetailTab = { id: string; label: string; content: ReactNode };

export function DetailTabs({ tabs }: { tabs: DetailTab[] }) {
    const r = useResponsive();
    const [active, setActive] = useState(tabs[0]?.id);
    const current = tabs.find((t) => t.id === active) ?? tabs[0];

    // Si la pestaña activa desaparece (el reparto o los episodios llegan
    // después y cambian los tabs), se vuelve a la primera en vez de quedarse
    // apuntando a un id que ya no existe.
    useEffect(() => {
        if (active != null && tabs.some((t) => t.id === active)) return;
        setActive(tabs[0]?.id);
    }, [active, tabs]);

    return (
        <div>
            <div
                role='tablist'
                style={{
                    display: 'flex', gap: r.touch ? 24 : 36, overflowX: 'auto',
                    borderBottom: `1px solid ${C.hairline}`,
                    marginBottom: r.touch ? 24 : 34, scrollbarWidth: 'none'
                }}
            >
                {tabs.map((t) => {
                    const isActive = t.id === current?.id;
                    return (
                        <button
                            key={t.id}
                            role='tab'
                            type='button'
                            aria-selected={isActive}
                            onClick={() => setActive(t.id)}
                            style={{
                                background: 'none', border: 'none', cursor: 'pointer',
                                padding: '0 0 14px', whiteSpace: 'nowrap',
                                fontFamily: T.ui, fontSize: r.touch ? 12 : 13,
                                letterSpacing: 1.4, textTransform: 'uppercase',
                                color: isActive ? T.fg : T.dim,
                                boxShadow: isActive ? `inset 0 -2px 0 ${T.fg}` : 'none',
                                transition: 'color .2s'
                            }}
                        >
                            {t.label}
                        </button>
                    );
                })}
            </div>
            {/* El contenido entra con un fundido corto mientras la hoja
                ajusta su alto; la `key` reinicia la animación en cada cambio. */}
            <div role='tabpanel' key={current?.id} className='jfp-tab-in'>
                {current?.content}
            </div>
        </div>
    );
}

/** Cabecera de una sección grande de la ficha (temporadas, episodios, sagas). */
export function DetailHeading({
    title, marginBottom, onTitleClick, children
}: {
    title: string;
    marginBottom: number;
    /** Acción opcional al pulsar el título (ej: enlace a la colección). */
    onTitleClick?: () => void;
    /** Lo que va a la derecha del título: un recuento, un selector… */
    children?: ReactNode;
}) {
    const titleNode = onTitleClick ? (
        <button
            type='button'
            onClick={onTitleClick}
            style={{
                all: 'unset',
                cursor: 'pointer',
                fontFamily: T.ui,
                fontSize: 30,
                fontWeight: 300,
                margin: 0,
                transition: 'opacity .2s ease'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.75')}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
        >
            {title}
        </button>
    ) : (
        <h3 style={{
            fontFamily: T.ui, fontSize: 30, fontWeight: 300, margin: 0
        }}>
            {title}
        </h3>
    );

    return (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginBottom, flexWrap: 'wrap' }}>
            {titleNode}
            {children}
        </div>
    );
}

/**
 * Tabla etiqueta → valor de la columna de datos.
 *
 * En táctil la etiqueta ocupa menos (120px de 360 son un tercio de la
 * pantalla) y el valor va en `minmax(0,…)`: con `1fr` a secas el mínimo es el
 * min-content del valor, y una fecha larga o un `1080p · HEVC · SDR` sacaban
 * la tabla fuera de la pantalla en vez de partirse en varias líneas.
 */
export function DetailTable({ children }: { children: ReactNode }) {
    const r = useResponsive();
    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: r.touch ? 'minmax(88px, auto) minmax(0, 1fr)' : '120px minmax(0, 1fr)',
            rowGap: 14, columnGap: r.touch ? 14 : 18, fontSize: 13
        }}>
            {children}
        </div>
    );
}

/** Una fila de `DetailTable`: son dos celdas, no un elemento contenedor. */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
    return (
        <>
            <span style={{ color: T.dim }}>{label}</span>
            <span>{children}</span>
        </>
    );
}

/** Los géneros del item como enlaces a su listado, separados por comas. */
export function GenreLinks({
    genres,
    navigate
}: {
    genres: string[];
    navigate: Navigate;
}) {
    const cleanList = cleanGenres(genres);
    return (
        <>
            {cleanList.map((label, i) => {
                return (
                    <span key={label}>
                        <button
                            onClick={() => navigate({ page: 'genre', genre: label })}
                            style={{
                                background: 'none', border: 'none', padding: 0,
                                font: 'inherit', color: 'inherit', cursor: 'pointer',
                                textDecoration: 'underline dotted', textUnderlineOffset: 3
                            }}
                        >{label}</button>
                        {i < cleanList.length - 1 && ', '}
                    </span>
                );
            })}
        </>
    );
}
