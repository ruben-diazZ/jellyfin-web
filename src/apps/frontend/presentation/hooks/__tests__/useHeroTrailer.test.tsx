// El hero de una ficha es fijo: el panel de contenido sube por encima pero el
// hero sigue en pantalla. Por eso el scroll no debe pausar el tráiler (en la
// portada sí, que para eso la portada no usa este hook); solo lo paran el clic
// del usuario y desmontar la ficha.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// vi.mock se iza por encima de los imports: el VM falso tiene que nacer ahí.
const { vmMock } = await vi.hoisted(async () => {
    const { signal } = await import('@preact/signals-core');
    return {
        vmMock: {
            state: signal<string>('idle'),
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

vi.mock('../../../domain/viewModels/HeroTrailerViewModel', () => ({
    heroTrailerVM: vmMock
}));

import { useHeroTrailer } from '../useHeroTrailer';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
let latestToggle: (() => void) | null = null;

function HookTester() {
    const trailer = useHeroTrailer({ id: 'movie-1', hasTrailer: true });
    latestToggle = trailer.togglePause;
    return <div data-testid='state'>{trailer.state}</div>;
}

function mount(ui: React.ReactNode) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    return act(async () => {
        root?.render(ui);
    });
}

describe('useHeroTrailer', () => {
    beforeEach(() => {
        latestToggle = null;
        vmMock.state.value = 'idle';
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
        latestToggle = null;
        vi.clearAllMocks();
    });

    it('carga el tráiler del item y limpia la marca de "fuera de pantalla"', async () => {
        await mount(<HookTester />);

        expect(vmMock.onSlideChanged).toHaveBeenCalledWith({
            id: 'movie-1',
            hasTrailer: true,
            localTrailerCount: undefined
        });
        // La portada pudo dejar el VM pausado por scroll antes de navegar aquí.
        expect(vmMock.onHeroOffscreen).toHaveBeenCalledWith(false);
        expect(vmMock.onHeroOffscreen).not.toHaveBeenCalledWith(true);
    });

    it('no pausa el tráiler al hacer scroll', async () => {
        await mount(<HookTester />);

        await act(async () => {
            window.scrollY = 600;
            window.dispatchEvent(new Event('scroll'));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });

        expect(vmMock.onHeroOffscreen).not.toHaveBeenCalledWith(true);
        expect(vmMock.isPaused.value).toBe(false);
    });

    it('mantiene el clic como única parada y suelta el VM al desmontar', async () => {
        await mount(<HookTester />);

        act(() => { latestToggle?.(); });
        expect(vmMock.togglePause).toHaveBeenCalledTimes(1);

        act(() => { root?.unmount(); });
        root = null;
        expect(vmMock.reset).toHaveBeenCalled();
    });
});
