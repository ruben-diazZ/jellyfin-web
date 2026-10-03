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

import { useRef } from 'react';

import globalize from 'lib/globalize';

import { type CarouselSlide } from '../../../domain/models';
import { T } from '../../theme/tokens';
import { useLandscape, useShortViewport, useHeroBackdrop } from '../../theme/responsive';
import { Backdrop } from '../layout/Backdrop';
import { TextButton } from '../controls/buttons/TextButton';
import { MoreButton } from '../controls/buttons/MoreButton';
import { PlayBtn } from '../controls/buttons/PlayBtn';

import { NAV_BOTTOM_VAR, NAV_LEFT_VAR } from '../nav/navMetrics';
import { HeroGenres } from '../layout/DetailHero';
import { cleanGenres } from '../../../domain/genres';
import type { Navigate } from '../../../app/router';
import { SWIPE_DRAG_THRESHOLD, SWIPE_VERTICAL_TOLERANCE } from '../../../shared/gestures/thresholds';
import type { TrailerSource, HeroTrailerState } from '../../../domain/viewModels/HeroTrailerViewModel';
import { HeroTrailerVideo } from './HeroTrailerVideo';

type Props = {
    slides: CarouselSlide[];
    idx: number;
    tablet: boolean;
    goSlide: (n: number) => void;
    onPlay: () => void;
    navigate: Navigate;
    /** Opacidad durante la transición de scroll (Home). */
    contentOpacity?: number;
    /** Desplazamiento vertical durante la transición de scroll (Home). */
    contentTranslateY?: number;
    trailerSource?: TrailerSource | null;
    trailerState?: HeroTrailerState;
    isMuted?: boolean;
    isPaused?: boolean;
    onError?: (err?: unknown) => void;
};

export function MobileHero({
    slides, idx, tablet, goSlide, onPlay, navigate,
    contentOpacity, contentTranslateY,
    trailerSource, trailerState = 'idle', isMuted = true, isPaused = false,
    onError
}: Props) {
    const slide = slides[Math.min(idx, slides.length - 1)];
    // Todos los hooks van antes del early-return de `!slide`: si `slides` pasa
    // de vacío a lleno (la Home carga en diferido) el recuento de hooks no
    // puede cambiar entre renders.
    const short = useShortViewport();
    const landscape = useLandscape();
    const useBackdrop = useHeroBackdrop();

    // Swipe horizontal para cambiar de slide.
    const touchStart = useRef<{ x: number; y: number } | null>(null);
    const onTouchStart = (e: React.TouchEvent) => {
        const t = e.touches[0];
        touchStart.current = { x: t.clientX, y: t.clientY };
    };
    const onTouchEnd = (e: React.TouchEvent) => {
        const start = touchStart.current;
        touchStart.current = null;
        const t = e.changedTouches[0];
        if (!start || !t) return;
        const dx = t.clientX - start.x;
        if (Math.abs(dx) < SWIPE_DRAG_THRESHOLD || Math.abs(t.clientY - start.y) > SWIPE_VERTICAL_TOLERANCE) return;
        goSlide(idx + (dx < 0 ? 1 : -1));
    };

    if (!slide) return null;

    // Las mismas tres navegaciones que el hero de escritorio: el logo lleva a
    // la ficha, la temporada a la suya y el episodio al que ibas.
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
    const heroGenres = cleanGenres(slide.genres).slice(0, 3);

    // El Backdrop alimenta la seed del dynamic color con lo que se ve, así
    // que el tema (y con él la píldora de navegación) toma el color de esta
    // misma imagen. Usamos el backdrop si estamos en horizontal o en un
    // dispositivo con una proporción más ancha (ej. iPad vertical).
    const image = useBackdrop ? (slide.backdrop || slide.poster) : (slide.poster || slide.backdrop);

    const isTrailerActive = trailerState === 'transitioning' || trailerState === 'playing';

    const side = tablet ? 32 : 20;
    const topPad = short ? 44 : 64;
    const gap = !landscape ? 12 : (short ? 8 : (tablet ? 18 : 14));
    const logoMax = !landscape ? 'min(17vh, 102px)' : (short ? 'min(24vh, 66px)' : (tablet ? 'min(17vh, 123px)' : 'min(14vh, 85px)'));
    const logoMaxWidth = !landscape ? (tablet ? 'min(55vw, 272px)' : 'min(72vw, 272px)') : (tablet ? 'min(60vw, 374px)' : 'min(66vw, 272px)');
    // Hueco inferior de la píldora: solo cuando el hero ocupa el alto entero
    // (apaisado), que es cuando la píldora flota sobre su borde.
    const bottomNavPad = landscape ? `var(${NAV_BOTTOM_VAR}, 24px) + ` : '';

    return (
        <section
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            style={{
                position: 'relative',
                height: '100%',
                // A sangre: el body lleva reservado el hueco del rail (tablet)
                // y el safe-area, y aquí se devuelve para que el fondo del hero
                // (degradados, viñeta) llegue al borde. La IMAGEN se recorta
                // al área útil desde Backdrop, alineada con el contenido. El
                // lado derecho no se toca, así que no hay desbordamiento.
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
            />

            {/* Video del trailer de fondo con fundido suave al activarse */}
            {trailerSource && isTrailerActive && (
                <HeroTrailerVideo
                    source={trailerSource}
                    isMuted={isMuted}
                    isPaused={isPaused}
                    onError={onError ?? (() => {})}
                />
            )}

            {/* Velo inferior suave para lectura de textos */}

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
                // El contenido se queda dentro de lo que la navegación deja
                // libre: arriba la barra superior (logo + avatar), abajo la
                // píldora y a la izquierda el rail en tablet.
                padding: `calc(${topPad}px + env(safe-area-inset-top, 0px))`
                    + ` calc(${side}px + env(safe-area-inset-right, 0px))`
                    + ` calc(${bottomNavPad}${short ? -24 : (tablet ? 12 : -28)}px)`
                    + ` calc(${side}px + var(${NAV_LEFT_VAR}, 0px))`
            }}
            >
                {/* Contenido superior: géneros + logo/título. Se oculta cuando
                    el trailer está activo para no tapar el vídeo. */}
                <div
                    key={slide.id}
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        minHeight: 0,
                        maxWidth: '100%',
                        gap: !landscape ? 12 : (short ? 8 : (tablet ? 16 : 12)),
                        animation: 'jfp-fade-in 0.45s ease-out both',
                        // Cuando el trailer está activo, se encoge y desvanece;
                        // al cambiar de slide vuelve a su estado original.
                        opacity: isTrailerActive ? 0 : 1,
                        transform: isTrailerActive ? 'translateY(8px) scale(0.92)' : 'none',
                        transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1), transform 550ms cubic-bezier(0.25, 1, 0.5, 1)',
                        pointerEvents: isTrailerActive ? 'none' : 'auto',
                        willChange: 'opacity, transform'
                    }}
                >
                    {heroGenres.length > 0 && (
                        <HeroGenres
                            genres={heroGenres}
                            navigate={navigate}
                            fontSize={13}
                            marginBottom={0}
                            justifyContent='center'
                        />
                    )}

                    <TextButton
                        onClick={goDetail}
                        label={slide.title}
                        style={{ display: 'block', maxWidth: '100%' }}
                    >
                        {slide.logo ? (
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
                                    filter: 'drop-shadow(0 3px 24px rgba(0, 0, 0, 0.6))'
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
                            }}
                            >
                                {slide.title}
                            </h1>
                        )}
                    </TextButton>

                    {/* T·E del capítulo que se está viendo. Era solo texto
                        plano en táctil; ahora navega a la temporada y al
                        episodio, igual que el hero de escritorio. */}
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

                {/* Botón circular de reproducir + menú de opciones. El botón
                    se vuelve semitransparente durante el trailer para no
                    distraer; el menú desaparece completamente. */}
                <div style={{
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '100%'
                }}>
                    {/* El PlayBtn mantiene su propia opacidad reducida durante
                        el trailer para que se vea el vídeo de fondo. */}
                    <div style={{
                        opacity: isTrailerActive ? 0.35 : 1,
                        transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1)'
                    }}>
                        <PlayBtn
                            size={tablet ? 96 : 80}
                            onClick={onPlay}
                            progress={isContinue ? (slide as any).progress ?? null : null}
                            label={globalize.translate(isContinue ? 'ContinueWatching' : 'Play')}
                        />
                    </div>
                    {/* Menú de tres puntos: en absoluto a la derecha del PlayBtn
                        para no desplazarlo del centro. Se oculta en el trailer. */}
                    <div style={{
                        position: 'absolute',
                        left: `calc(50% + ${(tablet ? 96 : 80) / 2 + 16}px)`,
                        opacity: isTrailerActive ? 0 : 1,
                        pointerEvents: isTrailerActive ? 'none' : 'auto',
                        transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1)'
                    }}>
                        <MoreButton
                            id={slide.id} size={18} type={slide.kind as any} itemTitle={slide.title}
                            queueSubtitle={String(slide.year)}
                            queuePoster={slide.poster}
                        />
                    </div>
                </div>

                {/* Puntos del carrusel: último en la columna, nunca encima del
                    play (antes iban en absoluto y se pisaban en pantallas
                    cortas). Se ocultan cuando el trailer está activo. */}
                {slides.length > 1 && (
                    <div style={{
                        display: 'flex',
                        gap: 6,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: !landscape ? -16 : 0,
                        opacity: isTrailerActive ? 0 : 1,
                        pointerEvents: isTrailerActive ? 'none' : 'auto',
                        transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1)'
                    }}
                    >
                        {slides.map((s, i) => (
                            // El punto se ve fino, pero el botón que lo lleva
                            // mide 24px de alto: en táctil hay que poder darle.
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
                                }}
                                />
                            </button>
                        ))}
                    </div>
                )}

            </div>
        </section>
    );
}
