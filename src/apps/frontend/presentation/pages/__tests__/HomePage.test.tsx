// HomePage: costura entre el hero fijo y la biblioteca.
//
// En táctil el hero es fijo y la biblioteca sube por encima. Al recortar el
// vídeo del tráiler contra un alto fraccionario, el compositor puede dejar
// asomar una fila del fotograma en el borde; la capa de la biblioteca solapa
// 2px y arranca en negro para taparla. En escritorio el hero no es fijo, así
// que esa costura no debe aplicarse.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CarouselSlide } from '../../../domain/models';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// vi.mock se iza por encima de los imports: los ViewModels falsos (signals
// incluidos) tienen que nacer ahí.
const { homeVmMock, heroTrailerMock } = await vi.hoisted(async () => {
    const { signal } = await import('@preact/signals-core');
    return {
        homeVmMock: {
            slides: signal<CarouselSlide[]>([]),
            heroLoading: signal(false),
            heroReady: signal(true),
            load: vi.fn(),
            getPlayable: vi.fn()
        },
        heroTrailerMock: {
            state: signal<'idle' | 'transitioning' | 'playing'>('idle'),
            trailerSource: signal<null>(null),
            isMuted: signal(true),
            isPaused: signal(false),
            onSlideChanged: vi.fn(),
            onHeroOffscreen: vi.fn(),
            onError: vi.fn(),
            togglePause: vi.fn(),
            reset: vi.fn()
        }
    };
});

vi.mock('../../../domain/viewModels/HomeViewModel', () => ({ homeVM: homeVmMock }));
vi.mock('../../../domain/viewModels/HeroTrailerViewModel', () => ({ heroTrailerVM: heroTrailerMock }));
vi.mock('../../../domain/bridge/useSession', () => ({
    useSession: () => ({ session: { accessToken: 'tok' }, hydrating: false, logout: () => undefined })
}));
vi.mock('../../components/layout/Nav', () => ({
    Nav: () => <nav data-testid='nav' />
}));
vi.mock('../../components/player/PlayerProvider', () => ({
    usePlayer: () => ({ play: vi.fn(), prewarm: vi.fn() })
}));
// Los hijos se sustituyen por marcadores: aquí interesa la geometría de las
// capas que monta HomePage, no lo que pinta cada uno por dentro.
vi.mock('../../components/home/MobileHero', () => ({
    MobileHero: () => <section data-testid='mobile-hero' />
}));
vi.mock('../../components/home/HeroCarousel', () => ({
    HeroCarousel: () => <div data-testid='hero-carousel' />
}));
vi.mock('../../components/home/HomeLibrary', () => ({
    HomeLibrary: () => <div data-testid='home-library' />
}));
vi.mock('../../hooks/useHomeScrollTransition', () => ({
    useHomeScrollTransition: () => ({
        scrollY: 0,
        progress: 0,
        heroContentOpacity: 1,
        heroContentTranslateY: 0,
        heroBackdropOpacity: 1,
        heroBackdropScale: 1,
        scrollHintOpacity: 1,
        titleOpacity: 0,
        titleTranslateY: 10,
        heroInteractive: true,
        isHeroOffscreen: false
    })
}));

import { HomePage } from '../HomePage';

function slide(over: Partial<CarouselSlide> = {}): CarouselSlide {
    return {
        type: 'new', id: 'batman', kind: 'movie', title: 'The Batman',
        season: null, episode: null, episodeTitle: '', year: 2022,
        progress: null, remaining: '',
        backdrop: 'http://srv/backdrop.jpg', poster: 'http://srv/poster.jpg',
        ...over
    };
}

const SLIDES = [slide()];
const HEIGHT_PORTRAIT = 'calc(var(--jfp-viewport-h, 100vh) * 0.55)';
const HEIGHT_TRAILER = 'calc(var(--jfp-viewport-h, 100vh) * 0.4)';
const HEIGHT_LANDSCAPE = 'var(--jfp-viewport-h, 100vh)';

let root: Root | null = null;
let host: HTMLElement | null = null;
const navigate = vi.fn();

function render() {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root?.render(<HomePage navigate={navigate} />);
    });
}

function query<T extends HTMLElement>(selector: string): T | null {
    return host?.querySelector<T>(selector) ?? null;
}

/** Wrapper que HomePage pone alrededor de la biblioteca. */
function libraryWrapper(): HTMLElement {
    const library = query('[data-testid="home-library"]');
    expect(library, 'no se montó la biblioteca').not.toBeNull();
    return (library as HTMLElement).parentElement as HTMLElement;
}

/** Contenedor fijo del hero táctil. */
function heroLayer(): HTMLElement {
    const hero = query('[data-testid="mobile-hero"]');
    expect(hero, 'no se montó el hero táctil').not.toBeNull();
    return (hero as HTMLElement).parentElement as HTMLElement;
}

function spacer(): HTMLElement {
    return heroLayer().nextElementSibling as HTMLElement;
}

/** Cualquier nodo al que se le haya aplicado el solape de la costura. */
function seamElement(): HTMLElement | null {
    const nodes = [...(host?.querySelectorAll<HTMLElement>('*') ?? [])];
    return nodes.find((el) => el.style.marginTop === '-2px') ?? null;
}

/** matchMedia de mentira: solo casa la orientación apaisada. */
function stubLandscape(matches: boolean) {
    vi.stubGlobal('matchMedia', (input: string) => ({
        matches: matches && input.includes('landscape'),
        media: input,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false
    }));
}

describe('HomePage', () => {
    beforeEach(() => {
        homeVmMock.slides.value = SLIDES;
        homeVmMock.heroLoading.value = false;
        homeVmMock.heroReady.value = true;
        heroTrailerMock.state.value = 'idle';
        document.documentElement.className = 'layout-mobile';
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
        document.documentElement.className = '';
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    describe('táctil', () => {
        it('solapa la biblioteca 2px sobre el hero y arranca en negro', () => {
            render();
            const wrapper = libraryWrapper();

            expect(wrapper.style.marginTop).toBe('-2px');
            // jsdom normaliza los colores del degradado; lo que importa es el
            // orden de los tramos: negro en el borde, luego transparente.
            expect(wrapper.style.backgroundImage).toContain('rgb(0, 0, 0) 0px');
            expect(wrapper.style.backgroundImage).toContain('rgb(0, 0, 0) 3px');
            expect(wrapper.style.backgroundImage).toContain('transparent 3px');
            expect(wrapper.style.backgroundImage).toContain('rgb(0, 0, 0) 32px');
            expect(wrapper.style.backgroundImage).not.toContain('transparent 0px');
        });

        it('la biblioteca va por encima del hero fijo', () => {
            render();

            expect(heroLayer().style.zIndex).toBe('1');
            expect(heroLayer().style.overflow).toBe('hidden');
            expect(libraryWrapper().style.zIndex).toBe('2');
            // Sin posición, el zIndex no aplica.
            expect(libraryWrapper().style.position).toBe('relative');
        });

        it('el espaciador reserva la misma altura y transición que el hero', () => {
            render();
            const hero = heroLayer();
            const gap = spacer();

            expect(hero.style.height).toBe(HEIGHT_PORTRAIT);
            expect(gap.style.height).toBe(hero.style.height);
            expect(gap.style.transition).toBe(hero.style.transition);
            expect(gap.style.pointerEvents).toBe('none');
            // El hero va antes que el espaciador y este antes que la
            // biblioteca: si se reordena, la costura tapa el sitio equivocado.
            expect(hero.compareDocumentPosition(gap)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
            expect(gap.compareDocumentPosition(libraryWrapper()))
                .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        });

        it('con el tráiler en marcha el hero y el espaciador se recortan juntos', () => {
            render();
            expect(heroLayer().style.height).toBe(HEIGHT_PORTRAIT);

            act(() => { heroTrailerMock.state.value = 'playing'; });

            expect(heroLayer().style.height).toBe(HEIGHT_TRAILER);
            expect(spacer().style.height).toBe(HEIGHT_TRAILER);
            // La biblioteca sigue solapada durante el cambio de altura.
            expect(libraryWrapper().style.marginTop).toBe('-2px');
        });

        it('en apaisado el hero llena la pantalla y la costura sigue puesta', () => {
            stubLandscape(true);
            render();

            expect(heroLayer().style.height).toBe(HEIGHT_LANDSCAPE);
            expect(spacer().style.height).toBe(HEIGHT_LANDSCAPE);
            expect(libraryWrapper().style.marginTop).toBe('-2px');
        });
    });

    describe('escritorio', () => {
        beforeEach(() => {
            document.documentElement.className = 'layout-desktop';
        });

        it('no aplica la costura táctil', () => {
            render();

            expect(query('[data-testid="hero-carousel"]')).not.toBeNull();
            expect(query('[data-testid="mobile-hero"]')).toBeNull();
            expect(seamElement()).toBeNull();
            expect(libraryWrapper().style.background).toBe('transparent');
        });
    });

    describe('sin hero', () => {
        it('la carga no deja la costura puesta', () => {
            homeVmMock.heroLoading.value = true;
            homeVmMock.heroReady.value = false;

            render();

            expect(query('[data-testid="home-library"]')).not.toBeNull();
            expect(seamElement()).toBeNull();
        });

        it('sin slides no deja la costura puesta', () => {
            homeVmMock.slides.value = [];
            render();

            expect(query('[data-testid="home-library"]')).not.toBeNull();
            expect(seamElement()).toBeNull();
        });
    });
});
