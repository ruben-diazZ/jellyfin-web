// HeroSlide: el bloque de logo/géneros/metadatos desaparece por completo
// mientras corre el trailer. Antes solo se arrinconaba abajo a la izquierda,
// y el logo quedaba encima del vídeo.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CarouselSlide } from '../../../../domain/models';
import type { TrailerSource } from '../../../../domain/viewModels/HeroTrailerViewModel';
import { HeroSlide } from '../HeroSlide';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// El menú contextual y el prewarm del play arrastran el reproductor y el
// router; se sustituyen por dobles para no montarlos solo por el hero.
vi.mock('../../player/PlayerProvider', () => ({
    usePlayer: () => ({ play: vi.fn(), prewarm: vi.fn() })
}));
vi.mock('../../toast/ToastProvider', () => ({
    useToast: () => vi.fn()
}));

function slide(over: Partial<CarouselSlide> = {}): CarouselSlide {
    return {
        type: 'new', id: 'slide-1', kind: 'movie', title: 'The Batman',
        season: null, episode: null, episodeTitle: '', year: 2022,
        progress: null, remaining: '',
        backdrop: 'http://srv/backdrop.jpg', poster: 'http://srv/poster.jpg',
        genres: ['Acción', 'Drama'],
        ...over
    };
}

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(props: {
    isActive?: boolean;
    trailerState?: 'idle' | 'transitioning' | 'playing';
    trailerSource?: TrailerSource | null;
}) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root?.render(
            <HeroSlide
                slide={slide()} width='100%'
                navigate={() => undefined} onPlay={() => undefined}
                isActive={props.isActive}
                trailerState={props.trailerState}
                trailerSource={props.trailerSource ?? null}
            />
        );
    });
}

/** El bloque que se arrincona: el padre del botón del logo. */
function contentBlock(): HTMLElement {
    const logo = host?.querySelector('button[aria-label="The Batman"]');
    expect(logo).not.toBeNull();
    return (logo as HTMLElement).parentElement as HTMLElement;
}

describe('HeroSlide', () => {
    beforeEach(() => {
        document.documentElement.className = 'layout-desktop';
        // jsdom no implementa la reproducción de <video>: el trailer revienta
        // al llamar a play() si no se dobla.
        vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
        vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
        vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        vi.useRealTimers();
        vi.restoreAllMocks();
        host?.remove();
        root = null;
        host = null;
        document.documentElement.className = '';
        vi.unstubAllGlobals();
    });

    it('deja visible el bloque cuando no hay trailer', () => {
        render({ isActive: true, trailerState: 'idle' });
        expect(contentBlock().style.opacity).toBe('1');
        expect(contentBlock().style.pointerEvents).toBe('auto');
    });

    it('oculta el bloque mientras se reproduce el trailer', () => {
        render({
            isActive: true, trailerState: 'playing',
            trailerSource: { type: 'video', url: 'http://srv/trailer.mp4', isHls: false }
        });
        const block = contentBlock();
        expect(block.style.opacity).toBe('0');
        // Invisible pero no clicable: no debe capturar el paso del ratón.
        expect(block.style.pointerEvents).toBe('none');
    });

    it('en el trailer oculta el bloque sin transformarlo y sin sus metadatos', () => {
        render({
            isActive: true, trailerState: 'playing',
            trailerSource: { type: 'video', url: 'http://srv/trailer.mp4', isHls: false }
        });
        const block = contentBlock();
        // Ya no se arrincona: se oculta por opacidad, así que no hay
        // animación fantasma al alternar entre playing y paused.
        expect(block.style.transform).toBe('');
        expect(block.style.opacity).toBe('0');
        // Géneros y metadatos solo existen en idle; durante el tráiler queda
        // el logo como firma discreta.
        expect(block.textContent).toBe('The Batman');
    });

    it('lo vuelve a mostrar al terminar el trailer', () => {
        render({
            isActive: true, trailerState: 'playing',
            trailerSource: { type: 'video', url: 'http://srv/trailer.mp4', isHls: false }
        });
        expect(contentBlock().style.opacity).toBe('0');

        act(() => {
            root?.render(
                <HeroSlide
                    slide={slide()} width='100%'
                    navigate={() => undefined} onPlay={() => undefined}
                    isActive trailerState='idle'
                />
            );
        });
        expect(contentBlock().style.opacity).toBe('1');
    });

    it('no lo oculta en un slide inactivo aunque el trailer del carrusel siga', () => {
        render({
            isActive: false, trailerState: 'playing',
            trailerSource: { type: 'video', url: 'http://srv/trailer.mp4', isHls: false }
        });
        expect(contentBlock().style.opacity).toBe('1');
    });

    it('lo asoma al mover el ratón y lo esconde solo', () => {
        vi.useFakeTimers();
        render({
            isActive: true, trailerState: 'playing',
            trailerSource: { type: 'video', url: 'http://srv/trailer.mp4', isHls: false }
        });
        expect(contentBlock().style.opacity).toBe('0');

        // Cualquier gesto lo devuelve a la vista y lo hace clicable.
        act(() => { window.dispatchEvent(new Event('mousemove')); });
        expect(contentBlock().style.opacity).toBe('1');
        expect(contentBlock().style.pointerEvents).toBe('auto');

        // Sin más gestos, se vuelve a esconder tras el tiempo de gracia.
        act(() => { vi.advanceTimersByTime(4100); });
        expect(contentBlock().style.opacity).toBe('0');
        expect(contentBlock().style.pointerEvents).toBe('none');
        vi.useRealTimers();
    });

    it('también lo asoma al desplazarse y reinicia la cuenta con cada gesto', () => {
        vi.useFakeTimers();
        render({
            isActive: true, trailerState: 'playing',
            trailerSource: { type: 'video', url: 'http://srv/trailer.mp4', isHls: false }
        });

        act(() => { window.dispatchEvent(new Event('scroll')); });
        expect(contentBlock().style.opacity).toBe('1');

        // Pasado casi el tiempo de gracia, un nuevo gesto lo reinicia.
        act(() => { vi.advanceTimersByTime(3500); });
        expect(contentBlock().style.opacity).toBe('1');
        act(() => { window.dispatchEvent(new Event('mousemove')); });
        act(() => { vi.advanceTimersByTime(3500); });
        expect(contentBlock().style.opacity).toBe('1');

        act(() => { vi.advanceTimersByTime(1000); });
        expect(contentBlock().style.opacity).toBe('0');
        vi.useRealTimers();
    });

    it('esconde el asomo al terminar el trailer', () => {
        vi.useFakeTimers();
        render({
            isActive: true, trailerState: 'playing',
            trailerSource: { type: 'video', url: 'http://srv/trailer.mp4', isHls: false }
        });
        act(() => { window.dispatchEvent(new Event('mousemove')); });
        expect(contentBlock().style.opacity).toBe('1');

        act(() => {
            root?.render(
                <HeroSlide
                    slide={slide()} width='100%'
                    navigate={() => undefined} onPlay={() => undefined}
                    isActive trailerState='idle'
                />
            );
        });
        expect(contentBlock().style.opacity).toBe('1');

        // Y el temporizador pendiente ya no puede tocar el estado.
        act(() => { vi.advanceTimersByTime(5000); });
        expect(contentBlock().style.opacity).toBe('1');
        vi.useRealTimers();
    });
});
