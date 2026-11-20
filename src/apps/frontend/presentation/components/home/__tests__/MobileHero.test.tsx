// MobileHero: pantalla completa, contenido en flujo (nada superpuesto) y la
// imagen que toca según el formato de la pantalla.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CarouselSlide } from '../../../../domain/models';
import { MobileThemeProvider } from '../../../theme/MobileThemeProvider';
import { MobileHero } from '../MobileHero';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// MoreButton arrastra useItemActions → usePlayer/useToast. Se sustituyen por
// dobles para no montar el router ni el reproductor solo por el menú.
vi.mock('../../player/PlayerProvider', () => ({
    usePlayer: () => ({ play: vi.fn(), prewarm: vi.fn() })
}));
vi.mock('../../toast/ToastProvider', () => ({
    useToast: () => vi.fn()
}));

// El sync remoto del tema arrastra la cadena legacy al entorno de test.
vi.mock('../../../../data/api/theme', () => ({
    getServerThemePrefs: () => Promise.resolve(null),
    saveServerThemePrefs: () => Promise.resolve()
}));

function slide(over: Partial<CarouselSlide> = {}): CarouselSlide {
    return {
        type: 'continue', id: 'batman', kind: 'movie', title: 'The Batman',
        season: null, episode: null, episodeTitle: '', year: 2022,
        progress: 0.4, remaining: '1 h 7 min',
        backdrop: 'http://srv/backdrop.jpg', poster: 'http://srv/poster.jpg',
        ...over
    };
}

const SLIDES = [slide(), slide({ id: 'demon', title: 'Demon Slayer' })];

/** matchMedia de mentira: solo casa la orientación apaisada. */
function stubLandscape(matches: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: matches && query.includes('landscape'),
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false
    }));
}

let root: Root | null = null;
let host: HTMLElement | null = null;
let routes: unknown[] = [];

function render(tablet: boolean, slides = SLIDES) {
    routes = [];
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root?.render(
            <MobileThemeProvider>
                <MobileHero
                    slides={slides} idx={0} tablet={tablet}
                    goSlide={() => undefined} onPlay={() => undefined}
                    navigate={(to) => { routes.push(to); }}
                />
            </MobileThemeProvider>
        );
    });
}

/** Pulsa el primer botón cuyo texto contenga `text`. */
function tap(text: string) {
    const btn = [...(host?.querySelectorAll('button') ?? [])]
        .find((b) => (b.textContent ?? '').includes(text));
    expect(btn, `no hay botón con «${text}»`).toBeDefined();
    act(() => { (btn as HTMLElement).click(); });
}

/** true si `b` va detrás de `a` en el documento. */
function precede(a: Element, b: Element): boolean {
    return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
}

/** Bloque de logo y contexto (el que se oculta con el tráiler). */
function infoBlock(): HTMLElement {
    const logo = host?.querySelector('button[aria-label="The Batman"]');
    expect(logo).not.toBeNull();
    return (logo as HTMLElement).parentElement as HTMLElement;
}

/** Monta el hero con el tráiler ya en marcha y el vídeo doblado. */
function renderTrailer(opts: { isPaused?: boolean; slides?: CarouselSlide[] } = {}) {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const onToggleTrailer = vi.fn();

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root?.render(
            <MobileThemeProvider>
                <MobileHero
                    slides={opts.slides ?? SLIDES} idx={0} tablet={false}
                    goSlide={() => undefined} onPlay={() => undefined}
                    navigate={() => undefined}
                    trailerState='playing'
                    trailerSource={{ type: 'video', url: 'http://srv/trailer.mp4', isHls: false }}
                    isPaused={opts.isPaused}
                    onToggleTrailer={onToggleTrailer}
                />
            </MobileThemeProvider>
        );
    });
    return onToggleTrailer;
}

describe('MobileHero', () => {
    beforeEach(() => {
        document.documentElement.className = 'layout-mobile';
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
        document.documentElement.className = '';
        document.getElementById('jfp-m3-tokens')?.remove();
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('ocupa el alto completo del contenedor', () => {
        render(false);
        const section = host?.querySelector('section');
        // La altura la fija el contenedor de HomePage (55% en vertical, 40%
        // con el tráiler en marcha y 100% en apaisado); el hero solo la llena.
        expect(section?.style.height).toBe('100%');
    });

    it('respeta el orden título → dato → play → puntos, todo en flujo', () => {
        render(false);
        const title = host?.querySelector('h1');
        // Un slide en curso se reproduce con «Continue watching», no «Play».
        const play = host?.querySelector('button[aria-label="Continue watching"]');
        const dot = host?.querySelector('button[aria-label="Slide 2"]');
        expect(title).not.toBeNull();
        expect(play).not.toBeNull();
        expect(dot).not.toBeNull();
        expect(precede(title as Element, play as Element)).toBe(true);
        expect(precede(play as Element, dot as Element)).toBe(true);

        // Nada del bloque se posiciona en absoluto: si se solapaban era por
        // eso. El contenedor exterior es a sangre (absolute inset 0), pero
        // dentro todo va en la columna en flujo.
        expect(((play as HTMLElement).parentElement as HTMLElement).style.position).not.toBe('absolute');
        expect(((dot as HTMLElement).parentElement as HTMLElement).style.position).not.toBe('absolute');
    });

    it('reserva el alto de la píldora cuando el hero ocupa todo el alto (apaisado)', () => {
        stubLandscape(true);
        render(false);
        const content = host?.querySelector('section > div:last-of-type') as HTMLElement;
        expect(content.style.padding).toContain('--jfp-nav-bottom');
    });

    it('en vertical usa el póster y en apaisado el backdrop', () => {
        render(false);
        expect(host?.innerHTML).toContain('poster.jpg');

        act(() => { root?.unmount(); });
        host?.remove();
        document.documentElement.className = 'layout-mobile';
        stubLandscape(true);
        render(false);
        expect(host?.innerHTML).toContain('backdrop.jpg');
    });

    it('sin slides no pinta nada', () => {
        render(false, []);
        expect(host?.querySelector('section')).toBeNull();
    });

    it('pasa de sin slides a con slides sin cambiar el número de hooks', () => {
        render(false, []);
        expect(host?.querySelector('section')).toBeNull();

        // Mismo root: la Home rellena los slides en diferido. Antes los hooks
        // de layout se llamaban solo cuando había slide, así que este segundo
        // render ejecutaba más hooks que el primero y React reventaba.
        act(() => {
            root?.render(
                <MobileThemeProvider>
                    <MobileHero
                        slides={SLIDES} idx={0} tablet={false}
                        goSlide={() => undefined} onPlay={() => undefined}
                        navigate={() => undefined}
                    />
                </MobileThemeProvider>
            );
        });
        expect(host?.textContent).toContain('The Batman');
    });

    // Las tres navegaciones que solo existían en el hero de escritorio: en
    // táctil el logo era un <img> suelto y el T·E, texto plano.
    it('el título lleva a la ficha de la película', () => {
        render(false);
        tap('The Batman');
        expect(routes).toEqual([{ page: 'movie', movieId: 'batman' }]);
    });

    it('el logo lleva a la ficha de la serie', () => {
        render(false, [slide({
            id: 'demon', kind: 'show', title: 'Demon Slayer', logo: 'http://srv/logo.png'
        })]);
        const btn = host?.querySelector('button[aria-label="Demon Slayer"]');
        expect(btn?.querySelector('img')).not.toBeNull();
        act(() => { (btn as HTMLElement).click(); });
        expect(routes).toEqual([{ page: 'show', showId: 'demon' }]);
    });

    it('la temporada y el episodio llevan a sus fichas', () => {
        render(false, [slide({
            id: 'demon', kind: 'show', title: 'Demon Slayer',
            season: 2, episode: 6, episodeTitle: 'Inicio de semestre'
        })]);

        tap('T2');
        expect(routes).toEqual([{ page: 'season', showId: 'demon', seasonN: 2 }]);

        routes = [];
        tap('E6');
        expect(routes).toEqual([
            { page: 'episode', showId: 'demon', seasonN: 2, epN: 6 }
        ]);
    });

    it('sin temporada la línea de datos sigue siendo texto plano', () => {
        render(false, [slide({ type: 'new', kind: 'movie', year: 2025 })]);
        const labels = [...(host?.querySelectorAll('button') ?? [])]
            .map((b) => b.getAttribute('aria-label'));
        // Título, play, menú de opciones y sonido (montado para el fundido,
        // oculto en reposo): nada que navegar en una novedad. El aria-label
        // del play ahora pasa por globalize; el setup de test carga el
        // diccionario en-US, así que es 'Play' (no 'Reproducir').
        expect(labels).toEqual(['The Batman', 'Play', 'More', 'Activar sonido']);
    });

    it('aplica opacidad y traslación de contenido durante la transición de scroll', () => {
        act(() => { root?.unmount(); });
        host?.remove();
        host = document.createElement('div');
        document.body.appendChild(host);
        root = createRoot(host);
        act(() => {
            root?.render(
                <MobileThemeProvider>
                    <MobileHero
                        slides={SLIDES} idx={0} tablet={false}
                        goSlide={() => undefined} onPlay={() => undefined}
                        navigate={() => undefined}
                        contentOpacity={0.4}
                        contentTranslateY={-20}
                    />
                </MobileThemeProvider>
            );
        });
        const content = host?.querySelector('section > div:last-of-type') as HTMLElement;
        expect(content.style.opacity).toBe('0.4');
        expect(content.style.transform).toBe('translateY(-20px)');
    });

    it('pausa el trailer al tocar el hero, pero no al pulsar un botón', () => {
        vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
        vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
        vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
        const onToggleTrailer = vi.fn();

        host = document.createElement('div');
        document.body.appendChild(host);
        root = createRoot(host);
        act(() => {
            root?.render(
                <MobileThemeProvider>
                    <MobileHero
                        slides={SLIDES} idx={0} tablet={false}
                        goSlide={() => undefined} onPlay={() => undefined}
                        navigate={() => undefined}
                        trailerState='playing'
                        trailerSource={{ type: 'video', url: 'http://srv/trailer.mp4', isHls: false }}
                        onToggleTrailer={onToggleTrailer}
                    />
                </MobileThemeProvider>
            );
        });

        // Toque en una zona vacía del hero.
        const section = host.querySelector('section') as HTMLElement;
        act(() => { section.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
        expect(onToggleTrailer).toHaveBeenCalledTimes(1);

        // El play tiene su propia acción: no debe contar como toque al trailer.
        const play = host.querySelector('button[aria-label="Continue watching"]') as HTMLElement;
        act(() => { play.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
        expect(onToggleTrailer).toHaveBeenCalledTimes(1);
    });

    it('vuelve a arrancar el trailer al tocar el hero cuando está en reposo', () => {
        const onToggleTrailer = vi.fn();

        host = document.createElement('div');
        document.body.appendChild(host);
        root = createRoot(host);
        act(() => {
            root?.render(
                <MobileThemeProvider>
                    <MobileHero
                        slides={SLIDES} idx={0} tablet={false}
                        goSlide={() => undefined} onPlay={() => undefined}
                        navigate={() => undefined}
                        trailerState='idle'
                        trailerSource={{ type: 'video', url: 'http://srv/trailer.mp4', isHls: false }}
                        onToggleTrailer={onToggleTrailer}
                    />
                </MobileThemeProvider>
            );
        });

        const section = host.querySelector('section') as HTMLElement;
        act(() => { section.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
        expect(onToggleTrailer).toHaveBeenCalledTimes(1);
    });

    it('no pinta los géneros encima del logo en móvil', () => {
        render(false, [slide({
            id: 'demon', kind: 'show', title: 'Demon Slayer',
            logo: 'http://srv/logo.png', genres: ['Animación', 'Acción']
        })]);
        const logoBtn = host?.querySelector('button[aria-label="Demon Slayer"]');
        expect(logoBtn).not.toBeNull();
        // En pantallas pequeñas los géneros se cortaban sobre el logo: el hero
        // de la Home móvil solo muestra el logo. El lienzo no debe contener ni
        // el texto ni un botón que lleve a la página del género.
        expect(host?.textContent).not.toContain('Animación');
        expect(routes).toEqual([]);
    });

    it('con el tráiler en marcha mantiene el play en su sitio y esconde logo y contexto', () => {
        renderTrailer();
        expect(host?.querySelector('button[aria-label="Continue watching"]')).not.toBeNull();
        // El play no cambia de sitio: sigue siendo hijo de la columna, no un
        // elemento absoluto centrado.
        const play = host?.querySelector('button[aria-label="Continue watching"]') as HTMLElement;
        expect(play.parentElement?.style.position).not.toBe('absolute');
        // El logo sigue montado (para poder asomarlo) pero oculto y sin toques.
        expect(infoBlock().style.opacity).toBe('0');
        expect(infoBlock().style.pointerEvents).toBe('none');
        // La animación de entrada acaba en `opacity: 1` con `both`: si sigue
        // puesta, pisa el `opacity: 0` y el logo nunca se esconde.
        expect(infoBlock().style.animation).toBe('');
        // Menú y puntos también se ocultan.
        expect(host?.querySelector('button[aria-label="More"]')?.parentElement?.parentElement?.style.opacity).toBe('0');
        expect(host?.querySelector('button[aria-label="Slide 2"]')?.parentElement?.style.opacity).toBe('0');
    });

    it('mantiene la caja del logo al arrancar el tráiler para que el play no salte', () => {
        const withLogo = [slide({ id: 'batman', title: 'The Batman', logo: 'http://srv/logo.png' })];
        render(false, withLogo);
        const idle = host?.querySelector('button[aria-label="The Batman"] img') as HTMLElement;
        const idleMaxHeight = idle.style.maxHeight;
        const idleMaxWidth = idle.style.maxWidth;
        expect(idle.style.transform).toBe('scale(1)');

        renderTrailer({ slides: withLogo });
        const playing = host?.querySelector('button[aria-label="The Batman"] img') as HTMLElement;
        // Misma caja: si encogiera, el bloque perdería alto y el play, anclado
        // abajo, bajaría de golpe al arrancar el vídeo.
        expect(playing.style.maxHeight).toBe(idleMaxHeight);
        expect(playing.style.maxWidth).toBe(idleMaxWidth);
        // El asomo se hace con `scale`, que no altera el flujo.
        expect(playing.style.transform).toBe('scale(0.5)');
    });

    it('con el tráiler pausado retira el bloque grande y muestra el logo en la fila compacta', () => {
        renderTrailer({ isPaused: true });

        // El bloque grande sigue montado pero oculto.
        expect(infoBlock().style.display).toBe('none');

        // El logo reaparece en la fila compacta de pausa, con su play al 100%.
        const logos = [...(host?.querySelectorAll('button[aria-label="The Batman"]') ?? [])];
        expect(logos).toHaveLength(2);
        const compact = logos[1].parentElement as HTMLElement;
        expect(compact.style.display).toBe('flex');
        expect(compact.querySelector('button[aria-label="Continue watching"]')).not.toBeNull();
    });

    it('pausado, centra el play en el eje del logo y cuelga el sonido a su derecha', () => {
        renderTrailer({ isPaused: true });
        const logos = [...(host?.querySelectorAll('button[aria-label="The Batman"]') ?? [])];
        const compact = logos[1].parentElement as HTMLElement;
        const play = compact.querySelector('button[aria-label="Continue watching"]') as HTMLElement;
        // PlayBtn monta un <div> propio; la fila es su abuelo.
        const row = play.parentElement?.parentElement as HTMLElement;
        const mute = compact.querySelector('button[aria-label="Activar sonido"]') as HTMLElement;

        // La fila ocupa todo el ancho y centra solo el play.
        expect(row.style.width).toBe('100%');
        expect(row.style.justifyContent).toBe('center');
        // El sonido va fuera del flujo: si compartiera la fila, su ancho
        // desplazaría el play a la izquierda y dejaría de caer bajo el logo.
        expect(mute.parentElement?.style.position).toBe('absolute');
    });

    it('asoma el logo al pulsar un control y lo esconde solo, refrescando la cuenta', () => {
        vi.useFakeTimers();
        renderTrailer();

        expect(infoBlock().style.opacity).toBe('0');
        const play = host?.querySelector('button[aria-label="Continue watching"]') as HTMLElement;
        act(() => { play.click(); });
        expect(infoBlock().style.opacity).toBe('1');
        expect(infoBlock().style.pointerEvents).toBe('auto');

        // Casi agotado el margen, un desplazamiento reinicia la cuenta.
        act(() => { vi.advanceTimersByTime(3900); });
        expect(infoBlock().style.opacity).toBe('1');
        act(() => { window.dispatchEvent(new Event('scroll')); });
        act(() => { vi.advanceTimersByTime(3900); });
        expect(infoBlock().style.opacity).toBe('1');

        act(() => { vi.advanceTimersByTime(200); });
        expect(infoBlock().style.opacity).toBe('0');
        expect(infoBlock().style.pointerEvents).toBe('none');
    });

    it('cualquier interacción con la app asoma el logo y se vuelve a esconder', () => {
        vi.useFakeTimers();
        renderTrailer();
        expect(infoBlock().style.opacity).toBe('0');

        act(() => { window.dispatchEvent(new Event('pointerdown')); });
        expect(infoBlock().style.opacity).toBe('1');

        // Sin más toques, vuelve a ocultarse.
        act(() => { vi.advanceTimersByTime(4100); });
        expect(infoBlock().style.opacity).toBe('0');
    });
});

