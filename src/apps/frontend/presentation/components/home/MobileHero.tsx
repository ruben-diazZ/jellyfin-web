// Hero de la Home para mobile/tablet: a pantalla completa, como el carrusel
// de escritorio. El estado del carrusel (slides, idx, autoplay) vive en
// HomePage y se comparte con esta vista.
//
// Dos decisiones que vienen de que el móvil es vertical y el escritorio no:
//
//  · La imagen de fondo es el PÓSTER en móvil y el BACKDROP en tablet. Un
//    backdrop 16:9 estirado a `cover` en una pantalla 9:19.5 se queda en un
//    recorte central sin composición; el póster (2:3) llena el alto sin
//    destrozar la imagen.
//  · El bloque de contenido va en flujo (columna con gap), no en absoluto:
//    logo → dato → play → puntos, en ese orden y sin que nada se solape,
//    encoja lo que encoja la pantalla. El alto usa --jfp-viewport-h (dvh),
//    que descuenta la barra del navegador, y el padding inferior descuenta
//    la píldora de navegación.
//
// Tres modos según el estado del tráiler:
//  · idle    — logo grande, play centrado, puntos de carrusel.
//  · playing — logo y géneros ocultos, play semitransparente, hint único.
//  · paused  — fila compacta abajo: logo pequeño + metadatos + play al 100%.
//
// Al tocar el hero (sin deslizar) un icono fugaz confirma la pausa/reanudación.

import { useRef, useState, useEffect } from 'react';

import globalize from 'lib/globalize';

import { type CarouselSlide } from '../../../domain/models';
import { T } from '../../theme/tokens';
import { Ic } from '../../theme/icons';
import { useLandscape, useShortViewport, useHeroBackdrop } from '../../theme/responsive';
import { Backdrop } from '../layout/Backdrop';
import { TextButton } from '../controls/buttons/TextButton';
import { MoreButton } from '../controls/buttons/MoreButton';
import { IconButton } from '../controls/buttons/IconButton';
import { PlayBtn } from '../controls/buttons/PlayBtn';

import { NAV_BOTTOM_VAR, NAV_LEFT_VAR } from '../nav/navMetrics';
import type { Navigate } from '../../../app/router';
import { SWIPE_DRAG_THRESHOLD, SWIPE_VERTICAL_TOLERANCE } from '../../../shared/gestures/thresholds';
import type { TrailerSource, HeroTrailerState } from '../../../domain/viewModels/HeroTrailerViewModel';
import { HeroTrailerVideo } from './HeroTrailerVideo';
import { useTrailerPeek } from '../../hooks/useTrailerPeek';

// Distancia máxima en px para que un toque cuente como tap (no micro-drag).
const TAP_MAX_DIST = 10;
const TRAILER_HINT_KEY = 'jfp-trailer-hint-shown';

function renderLogo({
    slide, logoMax, logoMaxWidth, logoScale, easing, landscape, short, tablet, onClick
}: {
    slide: CarouselSlide;
    logoMax: string;
    logoMaxWidth: string;
    logoScale: number;
    easing: string;
    landscape: boolean;
    short: boolean;
    tablet: boolean;
    /**
     * Qué pasa al pulsar el logo. En idle navega a la ficha; con tráiler, el
     * toque pausa o reanuda (que un tap para pausar acabe navegando confunde).
     */
    onClick: () => void;
}) {
    const content = slide.logo ? (
        <img
            src={slide.logo}
            alt={slide.title}
            decoding='async'
            style={{
                maxWidth: logoMaxWidth,
                maxHeight: logoMax,
                width: 'auto',
                height: 'auto',
                objectFit: 'contain',
                filter: 'drop-shadow(0 3px 24px rgba(0, 0, 0, 0.6))',
                display: 'block',
                // El asomo en reproducción encoge el logo sin tocar su caja:
                // así el play no se mueve.
                transform: `scale(${logoScale})`,
                transition: `transform 550ms ${easing}`
            }}
        />
    ) : (
        <h1 style={{
            fontFamily: T.ui,
            fontSize: !landscape ? 'clamp(20px, 6vw, 32px)' : (short ? 'clamp(24px, 5vh, 34px)' :
                (tablet ? 'clamp(40px, 6vw, 72px)' : 'clamp(30px, 9vw, 46px)')),
            lineHeight: 1.02,
            margin: 0,
            fontWeight: 300,
            letterSpacing: -0.5,
            textShadow: '0 2px 24px rgba(0, 0, 0, 0.5)',
            textWrap: 'balance',
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical'
        }}>
            {slide.title}
        </h1>
    );
    return (
        <TextButton
            onClick={onClick}
            label={slide.title}
            style={{ display: 'block', maxWidth: '100%' }}
        >
            {content}
        </TextButton>
    );
}

type Props = {
    slides: CarouselSlide[];
    idx: number;
    tablet: boolean;
    goSlide: (n: number) => void;
    onPlay: () => void;
    navigate: Navigate;
    contentOpacity?: number;
    contentTranslateY?: number;
    trailerSource?: TrailerSource | null;
    trailerState?: HeroTrailerState;
    isMuted?: boolean;
    isPaused?: boolean;
    onError?: (err?: unknown) => void;
    onToggleTrailer?: () => void;
    onToggleMute?: () => void;
};

export function MobileHero({
    slides, idx, tablet, goSlide, onPlay, navigate,
    contentOpacity, contentTranslateY,
    trailerSource, trailerState = 'idle', isMuted = true, isPaused = false,
    onError, onToggleTrailer, onToggleMute
}: Props) {
    const slide = slides[Math.min(idx, slides.length - 1)];
    const short = useShortViewport();
    const landscape = useLandscape();
    const useBackdrop = useHeroBackdrop();

    // ── Swipe horizontal para cambiar de slide ──────────────────────────────
    const touchStart = useRef<{ x: number; y: number } | null>(null);
    const swiped = useRef(false);

    const onTouchStart = (e: React.TouchEvent) => {
        const t = e.touches[0];
        swiped.current = false;
        touchStart.current = { x: t.clientX, y: t.clientY };
    };

    const onTouchEnd = (e: React.TouchEvent) => {
        const start = touchStart.current;
        touchStart.current = null;
        const t = e.changedTouches[0];
        if (!start || !t) return;
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;

        // Swipe horizontal → cambiar de slide
        if (Math.abs(dx) >= SWIPE_DRAG_THRESHOLD && Math.abs(dy) <= SWIPE_VERTICAL_TOLERANCE) {
            swiped.current = true;
            goSlide(idx + (dx < 0 ? 1 : -1));
            return;
        }

        // Micro-arrastre (> 10 px en cualquier dirección) → cancelar tap
        if (Math.sqrt(dx * dx + dy * dy) > TAP_MAX_DIST) {
            swiped.current = true;
        }
    };

    // ── Modos del tráiler ───────────────────────────────────────────────────
    const isTrailerActive = trailerState === 'transitioning' || trailerState === 'playing';
    const mode: 'idle' | 'playing' | 'paused' =
        isTrailerActive && isPaused ? 'paused' :
            isTrailerActive ? 'playing' : 'idle';

    // Peek temporal del bloque grande mientras corre el tráiler
    const { visible: infoVisible, reveal: revealInfo } = useTrailerPeek(
        mode === 'playing',
        { pointerDown: true }
    );
    const showInfo = mode === 'idle' || (mode === 'playing' && infoVisible);

    // ── Icono fugaz de feedback al tocar ────────────────────────────────────
    const [feedbackType, setFeedbackType] = useState<'pause' | 'play' | null>(null);
    const feedbackTimerRef = useRef<number | null>(null);

    // ── Aviso único "Toca para pausar" ──────────────────────────────────────
    const [showHint, setShowHint] = useState(false);
    const hintTimerRef = useRef<number | null>(null);

    useEffect(() => {
        if (mode !== 'playing') return;
        if (typeof localStorage === 'undefined') return;
        if (localStorage.getItem(TRAILER_HINT_KEY)) return;
        localStorage.setItem(TRAILER_HINT_KEY, '1');
        setShowHint(true);
        hintTimerRef.current = window.setTimeout(() => setShowHint(false), 2500);
    }, [mode]);

    useEffect(() => () => {
        if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
        if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    }, []);

    /**
     * Pausa o reanuda el tráiler mostrando el icono fugaz de confirmación. Lo
     * comparten el tap en zona vacía del hero y el tap sobre el logo cuando
     * hay tráiler activo: el logo deja de navegar para no secuestrar los
     * clicks que buscan pausar.
     */
    const toggleWithFeedback = () => {
        if (!onToggleTrailer) return;
        if (isTrailerActive) {
            const icon: 'pause' | 'play' = isPaused ? 'play' : 'pause';
            setFeedbackType(icon);
            if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
            feedbackTimerRef.current = window.setTimeout(() => {
                setFeedbackType(null);
                feedbackTimerRef.current = null;
            }, 700);
        }
        onToggleTrailer();
    };

    const onHeroClick = (e: React.MouseEvent) => {
        if (swiped.current) { swiped.current = false; return; }
        if ((e.target as HTMLElement).closest('button, a, [data-jfp-nav]')) {
            revealInfo();
            return;
        }
        toggleWithFeedback();
    };

    if (!slide) return null;

    const goDetail = () => {
        if (slide.kind === 'movie') navigate({ page: 'movie', movieId: slide.id });
        else navigate({ page: 'show', showId: slide.id });
    };
    const goSeason = () => {
        if (slide.season == null) return;
        navigate({ page: 'season', showId: slide.id, seasonN: slide.season });
    };
    const goEpisode = () => {
        if (slide.season == null || slide.episode == null) return;
        navigate({ page: 'episode', showId: slide.id, seasonN: slide.season, epN: slide.episode });
    };

    const isContinue = slide.type === 'continue';
    const playSize = tablet ? 96 : 80;

    const image = useBackdrop ? (slide.backdrop || slide.poster) : (slide.poster || slide.backdrop);

    const side = tablet ? 32 : 20;
    const topPad = short ? 44 : 64;
    const gap = !landscape ? 12 : (short ? 8 : (tablet ? 18 : 14));
    // Tamaño del logo en reposo. NO depende del modo a propósito: si encogiera
    // al arrancar el tráiler, el bloque perdería altura de golpe y el play
    // daría un salto (el contenido está anclado abajo). El asomo discreto
    // mientras el vídeo corre se hace con un `scale`, que no altera el flujo.
    // Ya de por sí es un 20 % menor que antaño: con el bloque completo el logo
    // se comía el sitio en pantallas pequeñas.
    const logoMax = !landscape ? 'min(13.5vh, 82px)' :
        (short ? 'min(19vh, 53px)' : (tablet ? 'min(13.5vh, 98px)' : 'min(11vh, 68px)'));
    const logoMaxWidth = !landscape ?
        (tablet ? 'min(44vw, 218px)' : 'min(58vw, 218px)') :
        (tablet ? 'min(48vw, 299px)' : 'min(53vw, 218px)');
    const logoScale = mode === 'playing' ? 0.5 : 1;
    const bottomNavPad = landscape ? `var(${NAV_BOTTOM_VAR}, 24px) + ` : '';

    const easing = 'cubic-bezier(0.25, 1, 0.5, 1)';
    const transition = `opacity 500ms ${easing}, transform 550ms ${easing}`;

    return (
        <section
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            onClick={onToggleTrailer ? onHeroClick : undefined}
            style={{
                position: 'relative',
                height: '100%',
                marginLeft: 'calc(-1 * var(--jfp-nav-left, 0px))',
                width: 'calc(100% + var(--jfp-nav-left, 0px))',
                overflow: 'hidden',
                background: '#000',
                color: 'var(--md-sys-color-on-surface, #fff)',
                fontFamily: T.ui,
                touchAction: 'pan-y',
                userSelect: 'none'
            }}
        >
            <Backdrop
                src={image}
                srcs={useBackdrop ? slide.backdrops : undefined}
                vignette={0.2}
                sharp
                bgPosY={!useBackdrop ? '60%' : 'center'}
                bottomFade={landscape || !isTrailerActive}
            />
            {trailerSource && isTrailerActive && (
                <HeroTrailerVideo
                    source={trailerSource}
                    isMuted={isMuted}
                    isPaused={isPaused}
                    onError={onError ?? (() => {})}
                />
            )}

            {/* Degradado inferior suavizado para portrait+trailer: el hero mide
                solo el 40% de pantalla, así que el degradado estándar queda muy
                comprimido y se ve como un salto brusco. Este cubre toda la altura
                con una transición más gradual. Va después del vídeo para quedar
                por encima en el DOM y ser visible. */}
            {!landscape && isTrailerActive && (
                <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(to bottom, transparent 20%, rgba(0,0,0,0.05) 38%, rgba(0,0,0,0.22) 55%, rgba(0,0,0,0.58) 73%, rgba(0,0,0,0.86) 88%, #000 100%)',
                    pointerEvents: 'none'
                }} />
            )}

            {/* Icono fugaz de pausa/play al tocar */}
            {feedbackType && (
                <div style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    width: 56,
                    height: 56,
                    borderRadius: '50%',
                    background: 'rgba(0,0,0,0.5)',
                    backdropFilter: 'blur(4px)',
                    WebkitBackdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                    animation: 'jfp-trailer-fb 0.7s ease-out forwards',
                    zIndex: 10
                }}>
                    {feedbackType === 'pause' ? (
                        <svg viewBox='0 0 24 24' width={22} height={22} fill='white' aria-hidden='true'>
                            <rect x='6' y='4' width='4' height='16' rx='1' />
                            <rect x='14' y='4' width='4' height='16' rx='1' />
                        </svg>
                    ) : (
                        <svg viewBox='0 0 24 24' width={22} height={22} fill='white' aria-hidden='true'>
                            <polygon points='7,4 20,12 7,20' />
                        </svg>
                    )}
                </div>
            )}

            {/* Aviso único "Toca para pausar" */}
            {showHint && (
                <div style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    background: 'rgba(0,0,0,0.58)',
                    backdropFilter: 'blur(8px)',
                    WebkitBackdropFilter: 'blur(8px)',
                    color: 'rgba(255,255,255,0.92)',
                    padding: '7px 16px',
                    borderRadius: 20,
                    fontSize: 13,
                    letterSpacing: 0.1,
                    pointerEvents: 'none',
                    whiteSpace: 'nowrap',
                    animation: 'jfp-fade-in 0.4s ease-out both',
                    zIndex: 9
                }}>
                    {globalize.translate('TapToPause') || 'Toca para pausar'}
                </div>
            )}

            <div style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                textAlign: 'center',
                gap,
                opacity: contentOpacity,
                transform: contentTranslateY ? `translateY(${contentTranslateY}px)` : undefined,
                pointerEvents: (contentOpacity !== undefined && contentOpacity < 0.2) ? 'none' : 'auto',
                willChange: 'opacity, transform',
                padding: `calc(${topPad}px + env(safe-area-inset-top, 0px))`
                    + ` calc(${side}px + env(safe-area-inset-right, 0px))`
                    + ` calc(${bottomNavPad}${short ? -24 : (tablet ? 12 : -28)}px)`
                    + ` calc(${side}px + var(${NAV_LEFT_VAR}, 0px))`
            }}>

                {/* ── BLOQUE GRANDE: idle + peek en playing ───────────────── */}
                <div
                    key={slide.id}
                    style={{
                        display: mode === 'paused' ? 'none' : 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        minHeight: 0,
                        maxWidth: '100%',
                        gap: !landscape ? 12 : (short ? 8 : (tablet ? 16 : 12)),
                        animation: mode === 'idle' ? 'jfp-fade-in 0.45s ease-out both' : undefined,
                        opacity: showInfo ? 1 : 0,
                        transform: showInfo ? 'none' : 'translateY(8px) scale(0.92)',
                        transition,
                        pointerEvents: showInfo ? 'auto' : 'none',
                        willChange: 'opacity, transform'
                    }}
                >
                    {/* Con el tráiler activo el logo deja de navegar a la
                        ficha: el peek activa su `pointer-events` antes del
                        click, así que un tap para pausar caería en el botón
                        del logo y se iría a la ficha. Durante el tráiler el
                        toque es siempre para pausar/reanudar. */}
                    {renderLogo({
                        slide, logoMax, logoMaxWidth, logoScale, easing,
                        landscape, short, tablet,
                        onClick: mode === 'idle' ? goDetail : toggleWithFeedback
                    })}

                    {isContinue && slide.season != null && (
                        <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            flexWrap: 'wrap', gap: 10,
                            color: 'var(--md-sys-color-on-surface-variant, rgba(255,255,255,0.72))'
                        }}>
                            <TextButton onClick={goSeason} highlight>{`T${slide.season}`}</TextButton>
                            {slide.episode != null && (
                                <>
                                    <span aria-hidden='true'>·</span>
                                    <TextButton onClick={goEpisode} highlight>{`E${slide.episode}`}</TextButton>
                                    {slide.episodeTitle && (
                                        <span style={{ fontFamily: T.ui, fontSize: 15, opacity: 0.85 }}>
                                            {slide.episodeTitle}
                                        </span>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* ── PLAY + MORE: idle + playing ─────────────────────────── */}
                {mode !== 'paused' && (
                    <div style={{
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '100%'
                    }}>
                        <div style={{
                            opacity: mode === 'playing' ? 0.35 : 1,
                            transition: `opacity 500ms ${easing}`
                        }}>
                            <PlayBtn
                                size={playSize}
                                onClick={onPlay}
                                progress={isContinue ? slide.progress : null}
                                label={globalize.translate(isContinue ? 'ContinueWatching' : 'Play')}
                            />
                        </div>
                        <div style={{
                            position: 'absolute',
                            left: `calc(50% + ${playSize / 2 + 16}px)`,
                            opacity: mode === 'idle' ? 1 : 0,
                            pointerEvents: mode === 'idle' ? 'auto' : 'none',
                            transition: `opacity 500ms ${easing}`
                        }}>
                            <MoreButton
                                id={slide.id} size={18} type={slide.kind as any} itemTitle={slide.title}
                                queueSubtitle={String(slide.year)}
                                queuePoster={slide.poster}
                            />
                        </div>
                        <div style={{
                            position: 'absolute',
                            left: `calc(50% + ${playSize / 2 + 16}px)`,
                            opacity: mode === 'playing' ? 1 : 0,
                            pointerEvents: mode === 'playing' ? 'auto' : 'none',
                            transition: `opacity 500ms ${easing}`
                        }}>
                            <IconButton
                                onClick={onToggleMute}
                                ariaLabel={isMuted ? 'Activar sonido' : 'Silenciar'}
                                style={{ color: 'rgba(255,255,255,0.78)', padding: 8 }}
                            >
                                {isMuted ? <Ic.VolumeOff size={20} /> : <Ic.VolumeUp size={20} />}
                            </IconButton>
                        </div>
                    </div>
                )}

                {/* ── BLOQUE COMPACTO: paused ──────────────────────────────── */}
                {mode === 'paused' && (
                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 20,
                        animation: 'jfp-fade-in 0.35s ease-out both'
                    }}>
                        {/* Pausado, el logo SÍ navega a la ficha: es el
                            atajo cuando el usuario mira el vídeo y decide
                            abrirla. Lo que no debe pasar es que el tap que
                            pausa acabe aquí: eso se evita porque el bloque
                            grande (que es el peek del tráiler) ya no navega.
                            Para reanudar basta con tocar fuera del logo. */}
                        {renderLogo({
                            slide, logoMax, logoMaxWidth, logoScale: 1, easing,
                            landscape, short, tablet,
                            onClick: goDetail
                        })}

                        {/* Play + sonido. La fila ocupa todo el ancho y centra
                            el play en el eje del logo; el sonido cuelga a su
                            derecha, fuera del flujo. Si compartiera la fila,
                            su ancho (icono + gap) empujaría el play a la
                            izquierda y dejaría de caer bajo el logo. */}
                        <div style={{
                            position: 'relative',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '100%'
                        }}>
                            <PlayBtn
                                size={playSize}
                                onClick={onPlay}
                                progress={isContinue ? slide.progress : null}
                                label={globalize.translate(isContinue ? 'ContinueWatching' : 'Play')}
                            />
                            <div style={{
                                position: 'absolute',
                                left: `calc(50% + ${playSize / 2 + 16}px)`
                            }}>
                                <IconButton
                                    onClick={onToggleMute}
                                    ariaLabel={isMuted ? 'Activar sonido' : 'Silenciar'}
                                    style={{ color: 'rgba(255,255,255,0.78)', padding: 8 }}
                                >
                                    {isMuted ? <Ic.VolumeOff size={20} /> : <Ic.VolumeUp size={20} />}
                                </IconButton>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── PUNTOS DEL CARRUSEL: solo en idle ───────────────────── */}
                {slides.length > 1 && (
                    <div style={{
                        display: 'flex',
                        gap: 6,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: !landscape ? -16 : 0,
                        opacity: mode === 'idle' ? 1 : 0,
                        pointerEvents: mode === 'idle' ? 'auto' : 'none',
                        transition: `opacity 500ms ${easing}`
                    }}>
                        {slides.map((s, i) => (
                            <button
                                key={s.id}
                                onClick={() => goSlide(i)}
                                aria-label={`Slide ${i + 1}`}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    padding: '10px 2px',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer'
                                }}
                            >
                                <span style={{
                                    display: 'block',
                                    width: i === idx ? 22 : 6,
                                    height: 4,
                                    borderRadius: 2,
                                    background: i === idx ?
                                        'var(--md-sys-color-primary, #fff)' :
                                        'var(--md-sys-color-outline-variant, rgba(255,255,255,0.32))',
                                    transition: 'width .4s cubic-bezier(.65,0,.35,1), background .3s'
                                }} />
                            </button>
                        ))}
                    </div>
                )}

            </div>
        </section>
    );
}
