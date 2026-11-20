// Piezas compartidas por el hero de la ficha de serie y el de la de
// película. Las dos fichas no son el mismo hero —cambian tamaños de logo,
// tipografía del título y qué metadatos se enseñan— pero el marco (alto,
// backdrop, degradado, colocación del bloque de texto), la fila de géneros y
// el bloque logo-o-título estaban copiados literalmente en las dos páginas.

import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import globalize from 'lib/globalize';
import { T, HERO_POS, HERO_SCRIM, type HeroPosKey, type HeroScrimKey } from '../../theme/tokens';
import { Ic } from '../../theme/icons';
import { useResponsive, useShortViewport } from '../../theme/responsive';
import { Backdrop } from './Backdrop';
import { NAV_BOTTOM_VAR, NAV_LEFT_VAR } from '../nav/navMetrics';
import type { Navigate } from '../../../app/router';
import { cleanGenres } from '../../../domain/genres';
import { MediaBadges } from '../media/MediaBadges';
import type { TrailerSource, HeroTrailerState } from '../../../domain/viewModels/HeroTrailerViewModel';
import { HeroTrailerVideo } from '../home/HeroTrailerVideo';

import { useHomeScrollTransition } from '../../hooks/useHomeScrollTransition';
import {
    DETAIL_HERO_BLOCK_EVENT, DETAIL_HERO_BLOCK_VAR, DETAIL_SHEET_BODY_ATTR,
    DETAIL_SHEET_GAP, DETAIL_SHEET_TOP_RATIO,
    DETAIL_VIDEO_CONTENT_OVERLAP, HERO_SPACER_ATTR,
    detailContentPin, detailContentTopLimit, detailHeroClip, detailNavGivesWay
} from './detailSheet';

/**
 * Alto del hero de ficha: la pantalla entera, igual que el de la portada. Lo
 * de debajo (sinopsis, reparto, datos) aparece al desplazar.
 *
 * En táctil se mide sobre `--jfp-viewport-h` (global.css) y no en `svh`
 * directo: donde no exista la unidad, la variable ya trae `100vh` de respaldo.
 * Un `svh` suelto sería una declaración inválida, el alto se quedaría en
 * `auto` y —con el contenido en absoluto— el hero colapsaría a cero.
 */
export function heroHeight(touch: boolean): string {
    return touch ? 'var(--jfp-viewport-h, 100vh)' : '100vh';
}

export type HeroTweaks = {
    heroPos?: HeroPosKey;
    heroInfo?: 'Mínima' | 'Completa';
    heroScrim?: HeroScrimKey;
};

/**
 * Borde inferior de la franja de la nav cuando todavía no se puede medir: los
 * 22px de relleno de arriba, los 24 del logo y otros 22 abajo en escritorio; la
 * barra slim del móvil (12 + 21 + 12) en táctil. En cuanto la nav está montada
 * manda su caja real, que ya trae el safe-area de la pantalla.
 */
const NAV_BAND = { desktop: 68, touch: 45 };

/** Borde inferior en pantalla de la nav, o `null` si aún no está montada. */
function navBottomEdge(wrap: HTMLElement | null): number | null {
    const nav = wrap?.querySelector<HTMLElement>('[data-jfp-nav]');
    if (!nav) return null;
    const rect = nav.getBoundingClientRect();
    return rect.height > 0 ? rect.bottom : null;
}

/** Los tres ajustes del hero ya resueltos a valores concretos. */
export function useHeroLayout(hero?: HeroTweaks) {
    const pos = HERO_POS[hero?.heroPos ?? 'Esquina'];
    return {
        pos,
        minimal: hero?.heroInfo === 'Mínima',
        scrim: HERO_SCRIM[hero?.heroScrim ?? 'Media'],
        // Con el texto pegado a la esquina, lo que va encima y debajo del
        // título se alinea con él en vez de centrarse.
        inlineJustify: pos.justify === 'flex-end' && pos.align === 'flex-start' ?
            'flex-start' :
            'center'
    };
}

type FrameProps = {
    hero?: HeroTweaks;
    /** Imagen principal y rotación de fondos. */
    backdrop: string;
    backdrops?: string[];
    /** La barra de navegación va dentro del hero, sobre el backdrop. */
    nav: ReactNode;
    children: ReactNode;
    /**
     * Contenido dentro del hero pero fuera del bloque de texto, que se coloca
     * respecto al hero entero y no respecto al título (el aviso de scroll).
     */
    footer?: ReactNode;
    /**
     * Colocación fija. La usan las fichas que no exponen los ajustes del hero
     * (temporada y episodio); en las demás manda lo que haya elegido el
     * usuario en `hero`.
     */
    pos?: HeroPosKey;
    /** Relleno de escritorio, cuando la ficha no quiere el de su colocación. */
    pad?: string;
    /**
     * Opacidad del degradado inferior. A 0 se quita: la ficha de temporada ya
     * oscurece el fondo entero y encima lleva un número gigante que no
     * necesita más contraste.
     */
    scrim?: number;
    /**
     * Fondo prestado —la ficha de temporada enseña la imagen de la serie— que
     * se desenfoca y oscurece para que se lea como textura y no como la
     * imagen de lo que estás mirando.
     */
    blurred?: boolean;
    /**
     * Clic derecho sobre el hero. Lo usa la ficha de una colección, cuyo hero
     * va sin un solo botón encima: el menú de la imagen se abre desde aquí.
     */
    onContextMenu?: (e: MouseEvent) => void;
    trailerSource?: TrailerSource | null;
    trailerState?: HeroTrailerState;
    isMuted?: boolean;
    isPaused?: boolean;
    onError?: (err?: unknown) => void;
    /** Clic sobre el hero: pausa o reanuda el trailer. */
    onToggleTrailer?: () => void;
    /**
     * Ficha de detalle: en vez de desvanecerse con el scroll, el bloque del
     * hero sube pegado al panel de contenido (ver `DetailBody`) y se queda
     * justo encima de él. El backdrop sí se funde.
     */
    pinContent?: boolean;
    /**
     * En vertical con el tráiler pausado: el bloque va debajo del fotograma y
     * el hero crece lo necesario para alojarlo en vez de pintarlo encima.
     */
    contentBelowVideo?: boolean;
    /** Alto personalizado para el hero (por defecto 100vh) */
    height?: string;
    /** Alto personalizado para la imagen de fondo (por defecto 100%) */
    backdropHeight?: string;
};

/**
 * Marco del hero: fijo en el fondo a pantalla completa con transición fluida
 * de opacidad y desvanecimiento progresivo hacia el contenido inferior.
 */
export function HeroFrame({
    hero, backdrop, backdrops, nav, children, footer, pos, pad, scrim, blurred,
    onContextMenu, trailerSource, trailerState = 'idle', isMuted = true, isPaused = false,
    onError, onToggleTrailer, pinContent, contentBelowVideo, height, backdropHeight
}: FrameProps) {
    const layout = useHeroLayout(hero);
    const place = pos ? HERO_POS[pos] : layout.pos;
    const scrimAlpha = scrim ?? layout.scrim;
    const r = useResponsive();
    const short = useShortViewport();
    const trans = useHomeScrollTransition();
    const contentRef = useRef<HTMLDivElement>(null);
    const spacerRef = useRef<HTMLDivElement>(null);
    const heroRef = useRef<HTMLElement>(null);
    const fadeRef = useRef<HTMLDivElement>(null);
    const navRef = useRef<HTMLDivElement>(null);
    // La nav apartada se lleva en estado —y no solo en el DOM— porque su
    // opacidad la pinta React en cada render; el valor espejo en un ref evita
    // que el bucle de fotogramas la vuelva a cambiar nada más cambiarla.
    const [navAway, setNavAway] = useState(false);
    const navAwayRef = useRef(false);
    // Estado del pin que ya está escrito en el DOM, para no tocar estilos que no
    // cambian: `applyPin` corre cuando hay cambios o animaciones.
    const appliedPin = useRef({ pin: Number.NaN, clip: Number.NaN, fade: Number.NaN, blockH: Number.NaN, sheetTop: Number.NaN, blur: 0, restSheetTop: 0, lastInnerH: 0 });
    const backdropContainerRef = useRef<HTMLDivElement>(null);
    // Ref para leer trailerState dentro de applyPin sin añadirlo como dependencia.
    const trailerStateRef = useRef(trailerState);
    trailerStateRef.current = trailerState;
    const sheetEl = useRef<HTMLElement | null>(null);
    // Hijos del bloque que ocupan sitio en el flujo. Se recuerdan porque
    // `getComputedStyle` fuerza un recálculo de estilos y esto va por fotograma.
    const flowChildren = useRef<HTMLElement[]>([]);
    const flowChildrenCount = useRef(-1);
    // Alto del bloque cuando se apoya sobre el fotograma. `applyPin` ya lo mide
    // cada fotograma; aquí solo se guarda para que el hero crezca con él.
    const [belowVideoBlockH, setBelowVideoBlockH] = useState(0);
    const belowVideoBlockHRef = useRef(0);

    // El bloque se mide también mientras está oculto tras el tráiler: así, al
    // pausar, el hero ya sabe cuánto tiene que crecer y no da un salto en dos
    // pasos (primero al alto base, luego al medido).
    const resolvedHeight = contentBelowVideo ?
        `calc(${backdropHeight ?? '56.25vw'} - ${DETAIL_VIDEO_CONTENT_OVERLAP} + ${belowVideoBlockH + DETAIL_SHEET_GAP}px)` :
        (height ?? heroHeight(r.touch));

    /**
     * Pega el bloque del hero al borde REAL de la hoja.
     *
     * Sin estado y sin cuentas propias: se lee dónde ha quedado la hoja
     * (`getBoundingClientRect`) y cuánto mide el bloque, y se escribe el
     * `translateY` directamente en el DOM. Predecir ese borde —alto de la banda
     * menos alto de la hoja, `svh` contra `clientHeight`, el estiramiento de la
     * hoja, la animación de su alto— dejaba huecos de decenas de píxeles en
     * cuanto una de las dos cuentas no coincidía con lo que pinta el navegador,
     * y entonces los textos del hero se veían a través del panel, encima de las
     * pestañas y de las carátulas.
     */
    const applyPin = useCallback(() => {
        if (!pinContent) return;
        const content = contentRef.current;
        const heroEl = heroRef.current;
        if (!content || !heroEl) return;
        // La hoja se busca una vez y se recuerda; se vuelve a buscar si el nodo
        // salió del documento (cambio de ficha).
        let sheet = sheetEl.current;
        if (!sheet?.isConnected) {
            sheet = document.querySelector<HTMLElement>(`[${DETAIL_SHEET_BODY_ATTR}]`);
            sheetEl.current = sheet;
            // La hoja nueva no lleva la variable del bloque que escribió la
            // anterior: se vuelve a publicar aunque el alto no haya cambiado.
            appliedPin.current.blockH = Number.NaN;
        }
        if (!sheet) return;

        // El bloque puede ser un solo div (película, serie, episodio) o varios
        // hermanos (temporada), y lo que se mide es su borde común: el más bajo.
        // Los hijos en absoluto —el play flotante, los menús— no participan en
        // el flujo y se quedan fuera. La lista solo se recalcula cuando cambia
        // el número de hijos, que es cuando puede aparecer o irse uno de ellos
        // (el menú contextual se monta en diferido).
        const kids = content.children;
        if (kids.length !== flowChildrenCount.current) {
            flowChildrenCount.current = kids.length;
            flowChildren.current = Array.from(kids).filter((child): child is HTMLElement => {
                if (!(child instanceof HTMLElement)) return false;
                const position = getComputedStyle(child).position;
                return position !== 'absolute' && position !== 'fixed';
            });
        }
        let contentTop = Number.POSITIVE_INFINITY;
        let contentBottom = 0;
        for (const child of flowChildren.current) {
            contentTop = Math.min(contentTop, child.offsetTop);
            contentBottom = Math.max(contentBottom, child.offsetTop + child.offsetHeight);
        }

        // El bloque se coloca respecto a la capa, que ocupa el hero entero; el
        // hero, fijo, es quien marca dónde cae eso en pantalla.
        const heroRect = heroEl.getBoundingClientRect();

        // La hoja descuenta el alto del bloque de su tope (ver
        // `detailSheetFitMaxHeight`). Se publica ANTES de medirla para que el
        // alto de este mismo fotograma ya lo tenga en cuenta; si se publicara
        // después, la hoja seguiría un fotograma por detrás y su borde podría
        // partir el bloque justo al cargar el logo.
        const blockHeight = contentBottom > 0 ? Math.ceil(contentBottom - contentTop) : 0;
        const applied = appliedPin.current;
        let changed = false;
        if (blockHeight > 0 && blockHeight !== belowVideoBlockHRef.current) {
            belowVideoBlockHRef.current = blockHeight;
            setBelowVideoBlockH(blockHeight);
            changed = true;
        }
        if (blockHeight !== applied.blockH) {
            if (blockHeight > 0) sheet.style.setProperty(DETAIL_HERO_BLOCK_VAR, `${blockHeight}px`);
            else sheet.style.removeProperty(DETAIL_HERO_BLOCK_VAR);
            applied.blockH = blockHeight;
            window.dispatchEvent(new Event(DETAIL_HERO_BLOCK_EVENT));
            changed = true;
        }

        const sheetScreenTop = sheet.getBoundingClientRect().top;
        if (sheetScreenTop !== applied.sheetTop) {
            applied.sheetTop = sheetScreenTop;
            changed = true;
        }

        // Sin bloque en el flujo todavía (primer fotograma) no hay nada que
        // colocar: se suelta el pin en vez de dejar el de la medida anterior.
        // El tope superior es el que impide que los géneros —lo primero del
        // bloque— se pierdan por arriba cuando la hoja sube más de la cuenta.
        const pin = contentBottom > 0 ?
            detailContentTopLimit({
                pin: detailContentPin({
                    sheetScreenTop,
                    contentBottom: heroRect.top + contentBottom
                }),
                blockTop: heroRect.top + contentTop
            }) :
            0;

        // Red de seguridad: si la medida llegara un fotograma tarde, el texto se
        // recorta en el borde de la hoja en vez de pintarse encima.
        const clip = contentBottom > 0 ? detailHeroClip({
            heroBottom: heroRect.bottom,
            heroHeight: heroRect.height,
            sheetScreenTop,
            pin
        }) : 0;

        if (pin !== applied.pin) {
            // Primera vez que se encuentra la hoja: animar en vez de saltar.
            // Sin animación el contenido aparece "subido" de golpe; con ella se
            // asienta igual que cuando el tráiler pasa de pequeño a grande.
            if (Number.isNaN(applied.pin)) {
                content.style.transition = 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)';
                setTimeout(() => {
                    if (content.isConnected) content.style.transition = '';
                }, 480);
            }
            content.style.transform = pin === 0 ? '' : `translateY(${pin}px)`;
            applied.pin = pin;
            changed = true;
        }
        if (clip !== applied.clip) {
            content.style.clipPath = clip > 0 ? `inset(0 0 ${clip}px 0)` : '';
            applied.clip = clip;
            changed = true;
        }

        // El degradado acaba justo en el borde de la hoja: si acabara más abajo
        // se vería una línea recta donde la imagen (a medias) toca el panel, y
        // si acabara antes, el borde del panel quedaría sin fundir.
        const fade = Math.max(1, sheetScreenTop);
        if (fade !== applied.fade && fadeRef.current) {
            fadeRef.current.style.backgroundImage = detailFade(fade);
            applied.fade = fade;
            changed = true;
        }

        // Desenfoque progresivo del backdrop conforme el panel sube: solo en
        // táctil (en escritorio el panel no "sube" de la misma manera). El
        // progreso va de 0 (panel en reposo al 48 %) a 1 (panel en lo alto de la
        // pantalla), dando un máximo de 10 px de blur que el navegador compone en
        // GPU. Se aplica al contenedor del backdrop, no al del contenido, para
        // que el título y los botones del hero sigan nítidos.
        if (r.touch && backdropContainerRef.current) {
            const trailerActive = trailerStateRef.current !== 'idle';
            // La posición de reposo se lee del CSS del panel (el valor real de
            // `svh * 0.54`), no de `window.innerHeight * ratio`: en iOS Safari
            // la barra de dirección puede ocultarse y `innerHeight` crece por
            // encima de `svh`, dando un blur falso aunque el panel no se haya
            // movido. Se recalcula solo cuando cambia el alto del viewport.
            if (applied.lastInnerH !== window.innerHeight) {
                const cssTop = Number.parseFloat(getComputedStyle(sheet).top);
                applied.restSheetTop = Number.isFinite(cssTop) && cssTop > 0 ? cssTop : 0;
                applied.lastInnerH = window.innerHeight;
            }
            const restTop = applied.restSheetTop > 0 ? applied.restSheetTop : sheetScreenTop;
            const traveled = Math.max(0, restTop - sheetScreenTop);
            const progress = restTop > 0 ? Math.min(1, traveled / restTop) : 0;
            // Con tráiler activo no se difumina el backdrop: el vídeo tiene que
            // verse nítido. Si venía con blur aplicado, se limpia.
            const newBlur = trailerActive ? 0 : Math.round(progress * 100) / 10;
            if (Math.abs(newBlur - applied.blur) > 0.05) {
                backdropContainerRef.current.style.filter =
                    newBlur > 0.1 ? `blur(${newBlur}px)` : '';
                applied.blur = newBlur;
                changed = true;
            }
        }

        // La nav cede su franja si el bloque la invade: pasa cuando la hoja
        // crece (una pestaña con mucho contenido) o sube al deslizar, y el logo
        // acaba justo debajo de la marca y los iconos, pisándose. Se mide, no se
        // predice: el borde real de la nav y los del bloque, que varían con el
        // safe-area y con el logo cargado.
        if (contentBottom > 0) {
            const navBottom = navBottomEdge(navRef.current)
                ?? (r.touch ? NAV_BAND.touch : NAV_BAND.desktop);
            const away = detailNavGivesWay({
                blockTop: heroRect.top + contentTop + pin,
                // Lo que la hoja ya tapa no cuenta: cuando el bloque queda
                // entero detrás del panel, la nav vuelve aunque el tope lo
                // mantenga pegado al borde superior.
                blockBottom: Math.min(
                    heroRect.top + contentBottom + pin,
                    sheetScreenTop
                ),
                navBottom,
                hidden: navAwayRef.current
            });
            if (away !== navAwayRef.current) {
                navAwayRef.current = away;
                setNavAway(away);
                changed = true;
            }
        }
        return changed;
    }, [pinContent, r.touch]);

    // Reaplicar cuando el scroll entra como estado: es el camino del mismo
    // fotograma y con él el bloque no se separa de la hoja al deslizar.
    useLayoutEffect(() => {
        applyPin();
    }, [applyPin, trans.scrollY]);

    /**
     * El scroll no es la única cosa que mueve la hoja, y las demás no avisan.
     *
     * `DetailBody` anima el alto de la hoja (cambio de pestaña, contenido que
     * carga) y escribe a mano el `transform` de la banda; el hero encoge con
     * transición al arrancar el tráiler; el logo crece cuando llega la imagen; y
     * en móvil el navegador mueve el viewport al esconder la barra de
     * direcciones. Todo eso deja la hoja en otro sitio sin `scroll` de por medio.
     *
     * Para no mantener un bucle continuo de 60-120 FPS que drene batería en reposo,
     * se ejecuta un bucle reactivo: se activa ante eventos (scroll, resize, transitions,
     * mutaciones en la hoja) y corre hasta que la posición se estabiliza durante
     * varios fotogramas consecutivos antes de pausarse.
     */
    useLayoutEffect(() => {
        if (!pinContent) return;

        let rafId = 0;
        let idleFrames = 0;
        const MAX_IDLE_FRAMES = 30; // ~0.5s de fotogramas estables tras cesar el movimiento

        const tick = () => {
            rafId = 0;
            const changed = applyPin();
            if (changed) {
                idleFrames = 0;
            } else {
                idleFrames++;
            }
            if (idleFrames < MAX_IDLE_FRAMES) {
                rafId = requestAnimationFrame(tick);
            }
        };

        const wakeUp = () => {
            idleFrames = 0;
            if (!rafId) {
                rafId = requestAnimationFrame(tick);
            }
        };

        applyPin();
        wakeUp();

        window.addEventListener('scroll', wakeUp, { passive: true });
        window.addEventListener('resize', wakeUp, { passive: true });
        window.visualViewport?.addEventListener('resize', wakeUp);
        window.visualViewport?.addEventListener('scroll', wakeUp);
        document.addEventListener('transitionrun', wakeUp, { passive: true });
        document.addEventListener('transitionstart', wakeUp, { passive: true });
        document.addEventListener('animationstart', wakeUp, { passive: true });
        window.addEventListener(DETAIL_HERO_BLOCK_EVENT, wakeUp);

        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(wakeUp);
            if (heroRef.current) ro.observe(heroRef.current);
            if (contentRef.current) ro.observe(contentRef.current);
            const sheet = document.querySelector<HTMLElement>(`[${DETAIL_SHEET_BODY_ATTR}]`);
            if (sheet) ro.observe(sheet);
        }

        let mo: MutationObserver | null = null;
        if (typeof MutationObserver !== 'undefined') {
            mo = new MutationObserver(wakeUp);
            const sheet = document.querySelector<HTMLElement>(`[${DETAIL_SHEET_BODY_ATTR}]`);
            if (sheet) {
                mo.observe(sheet, {
                    attributes: true,
                    childList: true,
                    subtree: true,
                    attributeFilter: ['style', 'class']
                });
            }
        }

        return () => {
            if (rafId) cancelAnimationFrame(rafId);
            window.removeEventListener('scroll', wakeUp);
            window.removeEventListener('resize', wakeUp);
            window.visualViewport?.removeEventListener('resize', wakeUp);
            window.visualViewport?.removeEventListener('scroll', wakeUp);
            document.removeEventListener('transitionrun', wakeUp);
            document.removeEventListener('transitionstart', wakeUp);
            document.removeEventListener('animationstart', wakeUp);
            window.removeEventListener(DETAIL_HERO_BLOCK_EVENT, wakeUp);
            ro?.disconnect();
            mo?.disconnect();
        };
    }, [applyPin, pinContent, r.touch, resolvedHeight]);

    // Apartada también para el teclado: invisible no debe poder enfocarse.
    useLayoutEffect(() => {
        navRef.current?.toggleAttribute('inert', navAway);
    }, [navAway]);

    // Clic sobre el hero (fuera de sus botones): pausa/reanuda el trailer o lo
    // vuelve a arrancar si ya se había descartado.
    const onHeroClick = (e: MouseEvent) => {
        if ((e.target as HTMLElement).closest('button, a, [data-jfp-nav]')) return;
        onToggleTrailer?.();
    };

    return (
        <>
            <div
                ref={navRef}
                aria-hidden={navAway || undefined}
                style={{
                    // Ocultar cabecera al iniciar el tráiler para ser más minimalista.
                    // Reaparece gradualmente a medida que el usuario hace scroll.
                    // Y se aparta del todo cuando el bloque de la ficha, pegado al
                    // panel, se mete en su franja (ver `applyPin`): es preferible
                    // perderla un momento a que el logo del título y la marca se
                    // pisen y los clics de la nav queden debajo del logo.
                    opacity: navAway ? 0 : ((trailerState === 'transitioning' || trailerState === 'playing') && r.touch ? Math.min(1, trans.scrollY / 50) : 1),
                    pointerEvents: navAway || ((trailerState === 'transitioning' || trailerState === 'playing') && r.touch && trans.scrollY < 20) ? 'none' : 'auto',
                    transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1)',
                    willChange: 'opacity',
                    zIndex: 50,
                    position: 'relative'
                }}
            >
                {nav}
            </div>
            <section
                ref={heroRef}
                onContextMenu={onContextMenu}
                onClick={onToggleTrailer ? onHeroClick : undefined}
                style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: resolvedHeight,
                    // A sangre en táctil: el body reserva el safe-area lateral
                    // y aquí se devuelve para que el fondo del hero llegue al
                    // borde; la IMAGEN se recorta al área útil desde Backdrop,
                    // alineada con el contenido. El lado derecho no se toca:
                    // nada desborda.
                    marginLeft: r.touch ? `calc(-1 * var(${NAV_LEFT_VAR}, 0px))` : undefined,
                    width: r.touch ? `calc(100% + var(${NAV_LEFT_VAR}, 0px))` : '100%',
                    overflow: 'hidden',
                    background: '#000',
                    zIndex: 1,
                    // Con el bloque pegado, el hero se queda encendido: lo que
                    // se funde a negro es el degradado de más abajo, no la
                    // sección entera (que se llevaría logo y botones por delante).
                    opacity: pinContent ? 1 : trans.heroBackdropOpacity,
                    pointerEvents: trans.heroInteractive ? 'auto' : 'none',
                    transition: 'height 500ms cubic-bezier(0.25, 1, 0.5, 1)',
                    willChange: 'opacity, height'
                }}
            >
                <div
                    ref={backdropContainerRef}
                    style={{
                        position: 'absolute', top: 0, left: 0, right: 0, height: backdropHeight ?? '100%', overflow: 'hidden',
                        transition: 'height 500ms cubic-bezier(0.25, 1, 0.5, 1)',
                        willChange: 'height, filter'
                    }}
                >
                    <Backdrop src={backdrop} srcs={backdrops} sharp blurred={blurred} bottomFade={false} />

                    {trailerSource && trailerState !== 'idle' && (
                        <HeroTrailerVideo
                            source={trailerSource}
                            isMuted={isMuted}
                            isPaused={isPaused}
                            onError={onError ?? (() => {})}
                        />
                    )}

                    {scrimAlpha > 0 && (
                        <div style={{
                            position: 'absolute', inset: 0, pointerEvents: 'none',
                            // Degradado más agresivo si hay backdropHeight (para fundir con el negro del resto del hero)
                            background: backdropHeight ?
                                'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.12) 45%, rgba(0,0,0,0.60) 72%, rgba(0,0,0,0.92) 90%, #000 100%)' :
                                `linear-gradient(to top, rgba(0,0,0,${scrimAlpha}) 0%, rgba(0,0,0,${(scrimAlpha * 0.45).toFixed(2)}) 24%, transparent 56%)`
                        }} />
                    )}
                </div>

                {/* Ficha de detalle: el fondo no se apaga, se funde. Varias
                    capas de negro que acaban justo en el borde del panel, de
                    modo que la imagen sigue viéndose arriba y el paso al
                    contenido no tiene borde. El degradado lo escribe `applyPin`
                    con el borde ya medido de la hoja. */}
                {pinContent && (
                    <div
                        ref={fadeRef}
                        aria-hidden
                        style={{
                            position: 'absolute', inset: 0,
                            pointerEvents: 'none'
                        }}
                    />
                )}

                {/* jfp-hero-content: en táctil impide que los hijos encojan. Un
                    flex en columna reparte el recorte entre todos cuando no cabe
                    el bloque, y encoger la CAJA de un texto no encoge el texto:
                    se salía y se pintaba encima del vecino (título sobre título en
                    la ficha de episodio). Sin pin prefiere desbordar por arriba,
                    que el degradado disimula; pegado a la hoja, el tope superior
                    del pin es quien impide que se corten los géneros. */}
                <div
                    ref={contentRef}
                    className='jfp-hero-content'
                    style={{
                        position: 'absolute', inset: 0,
                        // Ahora el hero ocupa la pantalla entera, así que la
                        // píldora de navegación flota sobre su parte de abajo: el
                        // bloque de texto le deja su hueco.
                        padding: pad !== undefined ? pad : (r.touch ?
                            'calc(56px + env(safe-area-inset-top, 0px))'
                                + ` calc(${r.pagePad + 4}px + env(safe-area-inset-right, 0px))`
                                + ` calc(var(${NAV_BOTTOM_VAR}, 24px) + ${short ? 8 : 20}px)`
                                + ` calc(${r.pagePad + 4}px + var(${NAV_LEFT_VAR}, 0px))` :
                            place.pad),
                        display: 'flex', flexDirection: 'column',
                        alignItems: place.align, justifyContent: place.justify,
                        textAlign: place.text,
                        // Pegado al panel, el bloque no se desvanece: sube con
                        // él y se queda justo encima (ver `applyPin`). El
                        // `translateY` lo escribe ese efecto con la hoja ya
                        // medida; aquí no se predice.
                        opacity: pinContent ? 1 : trans.heroContentOpacity,
                        transform: !pinContent && trans.heroContentTranslateY ?
                            `translateY(${trans.heroContentTranslateY}px)` :
                            undefined,
                        // La sección se queda sin eventos al hacer scroll, pero
                        // el bloque sigue visible y sus botones deben responder:
                        // un hijo con `auto` vuelve a recibirlos.
                        pointerEvents: pinContent ? 'auto' : (trans.heroInteractive ? 'auto' : 'none'),
                        willChange: 'opacity, transform'
                    }}
                >
                    {children}
                </div>
                {footer && (
                    <div style={{
                        opacity: trans.scrollHintOpacity,
                        pointerEvents: trans.scrollHintOpacity > 0.05 ? 'auto' : 'none',
                        willChange: 'opacity'
                    }}>
                        {footer}
                    </div>
                )}
            </section>
            {/* Espaciador en el flujo del documento para reservar el alto de pantalla del hero */}
            <div
                ref={spacerRef}
                {...{ [HERO_SPACER_ATTR]: '' }}
                style={{ height: resolvedHeight, transition: 'height 500ms cubic-bezier(0.25, 1, 0.5, 1)', pointerEvents: 'none' }}
            />
        </>
    );
}

/**
 * Capas del fundido de las fichas.
 *
 * Un solo degradado no llega: para acabar a un negro parejo justo en el borde
 * de la hoja tendría que caer de golpe en el último tramo. Se apilan dos capas,
 * una que quita color a la imagen en todo el recorrido y otra que remata el
 * último tramo; compuestas, la curva sube sin codo y sin escalón.
 *
 * El final no es negro puro a propósito: la hoja del contenido es translúcida
 * y lo que se ve a través suyo es este fondo. Un `#000` aquí dejaría la hoja
 * negra del todo y volvería el salto que se quiere evitar.
 */
function detailFade(end: number): string {
    return [
        `linear-gradient(to bottom, rgba(0,0,0,0) 0px, rgba(0,0,0,0.16) ${end * 0.45}px, rgba(0,0,0,0.34) ${end * 0.75}px, rgba(0,0,0,0.5) ${end}px)`,
        `linear-gradient(to bottom, rgba(0,0,0,0) ${end * 0.4}px, rgba(0,0,0,0.16) ${end * 0.68}px, rgba(0,0,0,0.3) ${end * 0.88}px, rgba(0,0,0,0.36) ${end}px)`
    ].join(', ');
}

type GenresProps = {
    genres: string[];
    navigate: Navigate;
    fontSize: number;
    marginBottom: number;
    justifyContent: string;
    /** En portrait mobile: mostrar solo los géneros que caben en una línea. */
    singleRow?: boolean;
};

/** Géneros del item, cada uno navegable a su listado. */
export function HeroGenres({ genres, navigate, fontSize, marginBottom, justifyContent, singleRow }: GenresProps) {
    const cleanList = cleanGenres(genres);
    return (
        <div style={{
            fontFamily: T.ui, fontSize, letterSpacing: 4, textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.7)', marginBottom,
            display: 'flex', gap: 10,
            // flex-wrap: wrap + max-height de una línea: el navegador empuja
            // los géneros que no caben a la línea 2, y overflow: hidden los
            // esconde. Ningún JS necesario.
            flexWrap: 'wrap',
            justifyContent,
            maxHeight: singleRow ? '1.5em' : undefined,
            overflow: singleRow ? 'hidden' : undefined,
        }}>
            {cleanList.map((g, i) => (
                <span key={g} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                        onClick={(e) => { e.stopPropagation(); navigate({ page: 'genre', genre: g }); }}
                        style={{
                            background: 'none', border: 'none', padding: 0,
                            font: 'inherit', color: 'inherit',
                            letterSpacing: 'inherit', textTransform: 'inherit',
                            cursor: 'pointer'
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = '#fff')}
                        onMouseLeave={(e) => (e.currentTarget.style.color = '')}
                    >
                        {g}
                    </button>
                    {i < cleanList.length - 1 && <span style={{ opacity: 0.5 }}>·</span>}
                </span>
            ))}
        </div>
    );
}

type TitleProps = {
    logo?: string | null;
    title: string;
    /** Series y películas usan escalas distintas: la ficha manda la suya. */
    logoMaxWidth: string | number;
    logoMaxHeight: string | number;
    logoShadow: string;
    fontSize: string;
    letterSpacing: number;
    /** El título de película equilibra líneas; el de serie no. */
    balance?: boolean;
    /** Alineación del logo (útil si la caja es mayor que la imagen) o del texto fallback */
    align?: 'center' | 'left';
};

/** El logo del item si lo tiene; si no, su título en grande. */
export function HeroTitle({
    logo, title, logoMaxWidth, logoMaxHeight, logoShadow, fontSize, letterSpacing, balance, align = 'center'
}: TitleProps) {
    if (logo) {
        return (
            <img
                src={logo}
                alt={title}
                decoding='async'
                style={{
                    maxWidth: logoMaxWidth, maxHeight: logoMaxHeight,
                    width: 'auto', height: 'auto',
                    filter: `drop-shadow(0 4px 60px ${logoShadow})`,
                    objectFit: 'contain',
                    objectPosition: align === 'left' ? 'left center' : 'center',
                    transition: 'all 550ms cubic-bezier(0.25, 1, 0.5, 1)'
                }}
            />
        );
    }
    return (
        <h1 style={{
            fontFamily: T.ui, fontSize, lineHeight: 0.92,
            margin: 0, fontWeight: 250, letterSpacing,
            textShadow: '0 4px 60px rgba(0,0,0,0.6)',
            textAlign: align,
            transition: 'all 550ms cubic-bezier(0.25, 1, 0.5, 1)',
            ...(balance ? { textWrap: 'balance' as const } : {})
        }}>
            {title}
        </h1>
    );
}

type SynopsisProps = {
    /** Sinopsis del item: unas líneas bajo el logo, en vez de los badges técnicos. */
    text?: string | null;
    /** Mismo tope de ancho que el logo, para que el texto se lea alineado con él. */
    maxWidth: number | string;
    /** Alineación heredada del bloque: centrada en película, izquierda en serie. */
    align?: 'center' | 'left';
    fontSize?: number;
    marginTop?: number;
    /** Líneas visibles antes de plegar. */
    maxLines?: number;
    color?: string;
};

/**
 * Sinopsis breve en el hero de la ficha: dos líneas justificadas al ancho del
 * logo y, al final de la segunda, unos puntos suspensivos que la despliegan
 * entera. Sustituye a los badges técnicos (SDR, MPEG4…), que se mudaron a la
 * tabla de detalles de abajo.
 */
export function HeroSynopsis({
    text, maxWidth, align = 'center', fontSize, marginTop = 18, maxLines = 2,
    color = 'rgba(255,255,255,0.72)'
}: SynopsisProps) {
    const r = useResponsive();
    const [expanded, setExpanded] = useState(false);
    const [overflowing, setOverflowing] = useState(false);
    const ref = useRef<HTMLParagraphElement>(null);
    const fs = fontSize ?? (r.touch ? 13 : 14);
    const lineHeight = 1.5;
    // Hueco reservado a la derecha del texto para los puntos: sin esto, la
    // última palabra de la segunda línea queda debajo y se lee a medias.
    const ellipsisSpace = 28;

    // Se mide el texto plegado: el recorte es por `max-height`, así que el
    // `scrollHeight` real delata si hay más de las líneas visibles. Va en un
    // layout effect para que el hueco de los puntos no baile tras el primer
    // pintado.
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || expanded) return;
        const measure = () => setOverflowing(el.scrollHeight - el.clientHeight > 1);
        measure();
        // Sin ResizeObserver (navegadores viejos) o al girar el móvil, el
        // resize de ventana basta para recalcular.
        if (typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', measure);
            return () => window.removeEventListener('resize', measure);
        }
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [text, expanded, maxWidth, fs]);

    if (!text) return null;

    return (
        <div style={{
            position: 'relative',
            width: maxWidth,
            maxWidth: '100%',
            marginTop,
            textAlign: align
        }}>
            <p
                ref={ref}
                style={{
                    fontFamily: T.ui,
                    fontSize: fs,
                    lineHeight,
                    margin: 0,
                    color,
                    textAlign: 'justify',
                    // El texto nunca invade el hueco de los puntos: cuando hay
                    // que recortar, las líneas justificadas acaban antes y el `…`
                    // ocupa ese margen (el bloque sigue midiendo como el logo).
                    paddingRight: overflowing ? ellipsisSpace : 0,
                    // La línea que se corta es una línea interior del párrafo,
                    // así que va justificada de borde a borde; con el hueco
                    // reservado, los puntos caen justo después de ella. El tope
                    // del desplegado evita que una sinopsis enorme empuje el
                    // título fuera del hero: a partir de ahí, se desplaza.
                    maxHeight: expanded ? 'min(36vh, 40em)' : `${maxLines * lineHeight}em`,
                    overflow: expanded ? 'auto' : 'hidden',
                    overscrollBehavior: 'contain',
                    transition: 'max-height 480ms cubic-bezier(0.25, 1, 0.5, 1)',
                    willChange: 'max-height'
                }}
            >
                {text}
            </p>

            {overflowing && (
                <button
                    type='button'
                    onClick={() => setExpanded((v) => !v)}
                    aria-expanded={expanded}
                    aria-label={globalize.translate(expanded ? 'ShowLess' : 'ShowMore')}
                    style={expanded ? {
                        // Desplegada, el control baja a una línea propia,
                        // alineado con el texto y sin taparlo.
                        marginTop: 6,
                        display: 'inline-block',
                        background: 'none', border: 'none', padding: 0,
                        fontFamily: T.ui, fontSize: 11, letterSpacing: 2,
                        textTransform: 'uppercase',
                        color: 'rgba(255,255,255,0.55)',
                        cursor: 'pointer'
                    } : {
                        position: 'absolute', right: 0, bottom: 0,
                        // Ocupa exactamente el hueco que el párrafo le reserva.
                        width: ellipsisSpace,
                        border: 'none', padding: '4px 0 2px', textAlign: 'center',
                        fontFamily: T.ui, fontSize: fs + 3, lineHeight: 1,
                        letterSpacing: 1,
                        color: 'rgba(255,255,255,0.9)',
                        textShadow: '0 1px 10px rgba(0,0,0,0.85)',
                        background: 'none',
                        cursor: 'pointer'
                    }}
                >
                    {expanded ? globalize.translate('ShowLess') : '…'}
                </button>
            )}
        </div>
    );
}

type HeroMetaProps = {
    /** Elementos principales como año, duración o recuento de temporadas */
    items: (ReactNode | undefined | null | false)[];
    /** Clasificación por edad (ej. '16', 'TP') */
    ageRating?: string;
    /** Puntuación IMDb */
    imdbRating?: number;
    /** Badges técnicos en línea */
    badges?: string[];
    /** Tamaño de los badges técnicos */
    badgeSize?: 'sm' | 'md';
    /** Alineación del bloque */
    align?: 'center' | 'left';
    marginTop?: number | string;
    color?: string;
};

/** Metadatos del hero: año, duración/temporadas, edad, IMDb y badges técnicos. */
export function HeroMeta({
    items, ageRating, imdbRating, badges, badgeSize = 'md', align = 'center', marginTop, color
}: HeroMetaProps) {
    const r = useResponsive();
    const short = useShortViewport();
    const isCenter = align === 'center';

    const renderedItems: ReactNode[] = [];
    items.filter((it): it is ReactNode => it !== undefined && it !== null && it !== false && it !== '').forEach((item, idx) => {
        if (idx > 0) {
            renderedItems.push(<Ic.Dot key={`dot-${idx}`} />);
        }
        renderedItems.push(<span key={`item-${idx}`}>{item}</span>);
    });

    if (ageRating) {
        if (renderedItems.length > 0) {
            renderedItems.push(<Ic.Dot key='dot-age' />);
        }
        renderedItems.push(
            <span
                key='age'
                style={{
                    border: '1px solid rgba(255,255,255,0.35)',
                    padding: r.touch ? '2px 6px' : '3px 8px',
                    fontSize: r.touch ? 10 : 11,
                    letterSpacing: 1
                }}
            >
                {ageRating}
            </span>
        );
    }

    if (imdbRating && imdbRating > 0) {
        if (renderedItems.length > 0) {
            renderedItems.push(<Ic.Dot key='dot-imdb' />);
        }
        renderedItems.push(
            <span
                key='imdb'
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
                <Ic.Imdb /> {imdbRating.toFixed(1)}
            </span>
        );
    }

    const defaultMarginTop = short ? 8 : r.touch ? 12 : 18;

    return (
        <>
            <div
                style={{
                    marginTop: marginTop ?? defaultMarginTop,
                    display: 'flex',
                    alignItems: 'center',
                    gap: r.touch ? 8 : 14,
                    flexWrap: 'wrap',
                    justifyContent: isCenter ? 'center' : 'flex-start',
                    fontFamily: T.ui,
                    fontSize: r.touch ? 12 : 13,
                    color: color ?? 'rgba(255,255,255,0.78)'
                }}
            >
                {renderedItems}
            </div>

            {badges && badges.length > 0 && (
                <MediaBadges
                    badges={badges}
                    size={badgeSize}
                    align={align}
                    style={{ marginTop: short ? 8 : r.touch ? 10 : 14 }}
                />
            )}
        </>
    );
}

