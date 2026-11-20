import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PROTO_DATA } from '../../domain/models';
import { homeVM } from '../../domain/viewModels/HomeViewModel';
import { heroTrailerVM } from '../../domain/viewModels/HeroTrailerViewModel';
import { useVmSignals } from '../../domain/bridge/useViewModel';
import { useSession } from '../../domain/bridge/useSession';
import { usePlayer } from '../components/player/PlayerProvider';
import { Nav } from '../components/layout/Nav';
import { MobileHero } from '../components/home/MobileHero';
import { HeroCarousel } from '../components/home/HeroCarousel';
import { HomeLibrary } from '../components/home/HomeLibrary';
import { touchHeroHeight as computeTouchHeroHeight } from '../components/home/touchHeroHeight';
import { TOUCH_HERO_SEAM_STYLE } from '../components/home/touchHeroSeam';
import { useLandscape, useResponsive } from '../theme/responsive';
import { useHomeScrollTransition } from '../hooks/useHomeScrollTransition';

import type { Navigate } from '../../app/router';

const HERO_AUTOPLAY_MS = 8000;
// Cuánto aguanta el tráiler pausado antes de volver al estado inicial. Mismo
// patrón que la ficha de detalle (`useDetailHeroHeader`): si la pausa se
// alarga, el carrusel vuelve a la carátula en vez de dejar el vídeo esperando.
const PAUSED_TRAILER_REVERT_MS = 5000;

const ROOT_PAGE_STYLE: React.CSSProperties = { position: 'relative', width: '100%', minHeight: '100vh', background: '#000' };
const EMPTY_PAGE_STYLE: React.CSSProperties = { background: '#000', color: '#fff', minHeight: '100vh' };
const SPACER_80_STYLE: React.CSSProperties = { height: 80 };
const SPACER_100VH_STYLE: React.CSSProperties = { height: 'calc(100vh - 160px)', pointerEvents: 'none' };
const HERO_LOADING_TOUCH_STYLE: React.CSSProperties = { position: 'relative', height: 'var(--jfp-viewport-h, 100vh)', marginLeft: 'calc(-1 * var(--jfp-nav-left, 0px))', width: 'calc(100% + var(--jfp-nav-left, 0px))', overflow: 'hidden', background: '#000' };
const HERO_LOADING_DESKTOP_STYLE: React.CSSProperties = { position: 'relative', height: '100vh', width: '100%', overflow: 'hidden', background: '#000' };

export function HomePage({ navigate }: { navigate: Navigate }) {
    const { session } = useSession();
    const { play } = usePlayer();
    const r = useResponsive();
    const landscape = useLandscape();
    const jellyfinMode = !!session?.accessToken;
    // En modo Jellyfin el carrusel se construye con datos reales (continuar
    // viendo + últimas series); en modo prototipo, con PROTO_DATA.
    // Solo los signals del hero: cargar la biblioteca no re-pinta el carrusel.
    useVmSignals(homeVM, (vm) => [vm.slides, vm.heroLoading, vm.heroReady]);
    useVmSignals(heroTrailerVM, (vm) => [vm.state, vm.trailerSource, vm.isMuted, vm.isPaused]);
    useEffect(() => {
        if (jellyfinMode) void homeVM.load();
    }, [jellyfinMode]);
    const slides = jellyfinMode ? homeVM.slides.value : PROTO_DATA.carousel;
    const heroLoading = jellyfinMode && (homeVM.heroLoading.value || !homeVM.heroReady.value);
    const [idx, setIdx] = useState(0);

    const slideCount = slides.length;
    const trans = useHomeScrollTransition();

    // La opacidad y el desplazamiento de las cabeceras de fila se escriben como
    // variables CSS en el contenedor, no como props: `HomeLibrary` está
    // memoizado y con props animadas se repintaba entero (filas incluidas) en
    // cada fotograma de scroll. Así el scroll solo toca dos propiedades del DOM.
    const libraryRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = libraryRef.current;
        if (!el) return;
        el.style.setProperty('--jfp-home-heading-opacity', String(landscape ? trans.titleOpacity : 1));
        el.style.setProperty('--jfp-home-heading-y', `${landscape ? trans.titleTranslateY : 0}px`);
    }, [landscape, trans.titleOpacity, trans.titleTranslateY]);

    // Notifica el slide activo actual al ViewModel del trailer. `onSlideChanged`
    // ya limpia el estado y los temporizadores, así que no hace falta resetear
    // en cada cambio; el reset completo se hace al desmontar.
    useEffect(() => {
        heroTrailerVM.onSlideChanged(slides[idx]);
    }, [idx, slides]);

    // Al salir de la Home sí se suelta el VM por completo.
    useEffect(() => () => heroTrailerVM.reset(), []);

    // Pausa el carrusel mientras se reproduce el trailer o cuando el hero queda
    // fuera de pantalla al hacer scroll, ahorrando ciclos de CPU/batería.
    const isTrailerPlaying = heroTrailerVM.state.value !== 'idle';
    useEffect(() => {
        if (slideCount <= 1 || trans.isHeroOffscreen || isTrailerPlaying) return;
        const t = setTimeout(() => setIdx((n) => (n + 1) % slideCount), HERO_AUTOPLAY_MS);
        return () => clearTimeout(t);
    }, [idx, slideCount, trans.isHeroOffscreen, isTrailerPlaying]);

    // Pausar el tráiler si se hace scroll hacia abajo en la Home
    useEffect(() => {
        heroTrailerVM.onHeroOffscreen(trans.progress > 0);
    }, [trans.progress]);

    // Si la pausa se alarga, se suelta el tráiler y vuelve a la carátula: el
    // vídeo pausado sin interacción se queda esperando y confunde (no es el
    // estado de "navego por la Home"). Reanudar antes de tiempo cancela el
    // temporizador.
    const trailerPausedActive = heroTrailerVM.state.value !== 'idle' && heroTrailerVM.isPaused.value;
    useEffect(() => {
        if (!trailerPausedActive) return;
        const t = setTimeout(() => heroTrailerVM.reset(), PAUSED_TRAILER_REVERT_MS);
        return () => clearTimeout(t);
    }, [trailerPausedActive]);

    const goSlide = useCallback(
        (n: number) => {
            setIdx(((n % slideCount) + slideCount) % slideCount);
        },
        [slideCount]
    );

    // Referencia al idx actual para que onPlay sea estable entre ticks del
    // autoplay. Si onPlay se recrease cada 8s, los HeroSlide memoizados se
    // re-renderizarían todos por el cambio de prop.
    const idxRef = useRef(idx);
    idxRef.current = idx;
    const onPlay = useCallback(async () => {
        const cur = slides[idxRef.current];
        if (!cur) return;
        const req = await homeVM.getPlayable(cur);
        if (req) {
            play(req);
        } else if (cur.kind === 'movie') {
            navigate({ page: 'movie', movieId: cur.id });
        } else {
            navigate({ page: 'show', showId: cur.id });
        }
    }, [slides, navigate, play]);

    const onTrailerError = useCallback(() => heroTrailerVM.onError(), []);
    const onToggleTrailer = useCallback(() => heroTrailerVM.togglePause(), []);
    const onToggleMute = useCallback(() => heroTrailerVM.toggleMute(), []);

    // Mientras carga el carrusel real, reservamos el alto del hero para que la
    // biblioteca no "salte" cuando lleguen los slides.
    if (heroLoading) {
        return (
            <div style={ROOT_PAGE_STYLE}>
                <Nav navigate={navigate} active='home' />
                <section style={r.touch ? HERO_LOADING_TOUCH_STYLE : HERO_LOADING_DESKTOP_STYLE} />
                <HomeLibrary navigate={navigate} />
            </div>
        );
    }

    // Sin slides (biblioteca vacía o error): saltamos el hero y pintamos
    // directamente la Nav sticky + biblioteca.
    if (slideCount === 0) {
        return (
            <div style={EMPTY_PAGE_STYLE}>
                <Nav navigate={navigate} active='home' />
                <div style={SPACER_80_STYLE} />
                <HomeLibrary navigate={navigate} />
            </div>
        );
    }

    // Mobile/tablet: hero táctil con transición suave y fijo al deslizar.
    if (r.touch) {
        // Con el tráiler en marcha el hero se recorta (40% del alto, ni los
        // 55vh del hero estático ni el 16:9 exacto del vídeo, que en un móvil
        // deja una franja demasiado baja). En apaisado ya llena la pantalla y
        // se deja como está.
        const touchHeroHeight = computeTouchHeroHeight(landscape, isTrailerPlaying);
        const heroHeightTransition = 'height 550ms cubic-bezier(0.25, 1, 0.5, 1)';
        return (
            <div style={ROOT_PAGE_STYLE}>
                <Nav navigate={navigate} active='home' />
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1,
                    height: touchHeroHeight,
                    transition: heroHeightTransition,
                    overflow: 'hidden',
                    touchAction: 'pan-y',
                    opacity: trans.heroBackdropOpacity,
                    pointerEvents: trans.heroInteractive ? 'auto' : 'none',
                    willChange: 'opacity'
                }}>
                    <MobileHero
                        slides={slides}
                        idx={idx}
                        tablet={r.tablet}
                        goSlide={goSlide}
                        onPlay={onPlay}
                        navigate={navigate}
                        contentOpacity={trans.heroContentOpacity}
                        trailerSource={heroTrailerVM.trailerSource.value}
                        trailerState={heroTrailerVM.state.value}
                        isMuted={heroTrailerVM.isMuted.value}
                        isPaused={heroTrailerVM.isPaused.value}
                        onError={onTrailerError}
                        onToggleTrailer={onToggleTrailer}
                        onToggleMute={onToggleMute}
                    />
                </div>
                <div style={{ height: touchHeroHeight, transition: heroHeightTransition, pointerEvents: 'none' }} />
                <div
                    ref={libraryRef}
                    style={{
                        position: 'relative', zIndex: 2,
                        ...TOUCH_HERO_SEAM_STYLE,
                        minHeight: '100vh'
                    }}
                >
                    <HomeLibrary navigate={navigate} />
                </div>
            </div>
        );
    }

    return (
        <div style={ROOT_PAGE_STYLE}>
            <Nav navigate={navigate} active='home' />
            <HeroCarousel
                slides={slides}
                idx={idx}
                goSlide={goSlide}
                navigate={navigate}
                onPlay={onPlay}
                contentOpacity={trans.heroContentOpacity}
                interactive={trans.heroInteractive}
                backdropOpacity={trans.heroBackdropOpacity}
                trailerSource={heroTrailerVM.trailerSource.value}
                trailerState={heroTrailerVM.state.value}
                isMuted={heroTrailerVM.isMuted.value}
                isPaused={heroTrailerVM.isPaused.value}
                onError={onTrailerError}
                onToggleTrailer={onToggleTrailer}
                onToggleMute={onToggleMute}
            />
            {/* Espaciador en el flujo del documento para reservar el espacio del Hero dejando asomar la primera fila */}
            <div style={SPACER_100VH_STYLE} />

            {/* Capa de la biblioteca: sube suavemente sobre el Hero fijo al hacer scroll */}
            <div style={{ position: 'relative', zIndex: 2, background: 'transparent', minHeight: '100vh' }}>
                <HomeLibrary navigate={navigate} />
            </div>
        </div>
    );
}
