// La cabecera de las cuatro fichas comparte esta orquestación: orientación,
// póster contra backdrop, tráiler, menú contextual y el bloque de vertical.
// Lo que se fija aquí es justo lo que no debe cambiar al refactorizar.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    portrait: false, wide: true, trailerActive: false, paused: false, dismiss: vi.fn()
}));

vi.mock('../../theme/responsive', () => ({
    useResponsive: () => ({ touch: false, pagePad: 20, gap: 20 }),
    useShortViewport: () => false,
    useMobilePortrait: () => state.portrait,
    useHeroBackdrop: () => state.wide
}));

vi.mock('../useHeroTrailer', () => ({
    useHeroTrailer: () => ({
        state: state.trailerActive ? 'playing' : 'idle',
        isActive: state.trailerActive,
        source: null,
        isMuted: true,
        isPaused: state.paused,
        onError: vi.fn(),
        togglePause: vi.fn(),
        dismiss: state.dismiss
    })
}));

vi.mock('../../components/controls/useItemContextMenu', () => ({
    useItemContextMenu: () => ({ onContextMenu: vi.fn(), menu: null })
}));

import { useDetailHeroHeader, PAUSED_TRAILER_REVERT_MS } from '../useDetailHeroHeader';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

function Probe({ options }: { options: Parameters<typeof useDetailHeroHeader>[0] }) {
    const header = useDetailHeroHeader(options);
    return (
        <div>
            <span data-testid='backdrop'>{header.frameProps.backdrop}</span>
            <span data-testid='backdrops'>{(header.frameProps.backdrops ?? []).join(',')}</span>
            <span data-testid='height'>{header.frameProps.height ?? ''}</span>
            <span data-testid='pad'>{header.frameProps.pad ?? ''}</span>
            <span data-testid='belowVideo'>{header.frameProps.contentBelowVideo ? 'sí' : 'no'}</span>
            <span data-testid='trailerPeek'>{header.trailerPeek ? 'sí' : 'no'}</span>
            <span data-testid='block-opacity'>{String(header.blockStyle.opacity)}</span>
            <span data-testid='block-shrink'>{String(header.blockStyle.flexShrink ?? '')}</span>
            <span data-testid='backdropHeight'>{header.frameProps.backdropHeight ?? ''}</span>
            <span data-testid='scrim'>{String(header.frameProps.scrim ?? '')}</span>
            <span data-testid='footer'>{header.frameProps.footer ? 'sí' : 'no'}</span>
            <span data-testid='left'>{header.left ? 'sí' : 'no'}</span>
            <span data-testid='floating'>{header.floatingPlayVisible ? 'sí' : 'no'}</span>
        </div>
    );
}

async function mount(options: Parameters<typeof useDetailHeroHeader>[0]) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
        root?.render(<Probe options={options} />);
    });
    return host;
}

const baseOptions = {
    poster: 'poster.jpg',
    backdrop: 'backdrop.jpg',
    backdrops: ['b1.jpg', 'b2.jpg'],
    contextMenu: { id: 'item-1', type: 'movie' as const, itemTitle: 'Título' },
    scrollHint: 'Detalles'
};

describe('useDetailHeroHeader', () => {
    beforeEach(() => {
        state.portrait = false;
        state.wide = true;
        state.trailerActive = false;
        state.paused = false;
        state.dismiss.mockClear();
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
    });

    it('en móvil vertical usa el póster y el bloque reducido al 75%', async () => {
        state.portrait = true;
        state.wide = false;
        const el = await mount(baseOptions);

        expect(el.querySelector('[data-testid="backdrop"]')?.textContent).toBe('poster.jpg');
        expect(el.querySelector('[data-testid="backdrops"]')?.textContent).toBe('');
        expect(el.querySelector('[data-testid="height"]')?.textContent).toContain('75 / 100');
        expect(el.querySelector('[data-testid="backdropHeight"]')?.textContent).toContain('0.70');
        expect(el.querySelector('[data-testid="scrim"]')?.textContent).toBe('1');
        // El aviso de scroll se quita en vertical: el contenido ya se ve.
        expect(el.querySelector('[data-testid="footer"]')?.textContent).toBe('no');
    });

    it('en tablet vertical (aspect ancho) usa backdrop pero mantiene el layout de vertical', async () => {
        // iPad mini en vertical: portrait pero ratio >= 2/3, caben ambos.
        state.portrait = true;
        state.wide = true;
        const el = await mount(baseOptions);

        expect(el.querySelector('[data-testid="backdrop"]')?.textContent).toBe('backdrop.jpg');
        expect(el.querySelector('[data-testid="backdrops"]')?.textContent).toBe('b1.jpg,b2.jpg');
        // El layout "mobileFrame" sigue mandado por portrait: hero reducido.
        expect(el.querySelector('[data-testid="height"]')?.textContent).toContain('75 / 100');
    });

    it('en apaisado usa el backdrop y conserva la rotación de fondos', async () => {
        const el = await mount(baseOptions);

        expect(el.querySelector('[data-testid="backdrop"]')?.textContent).toBe('backdrop.jpg');
        expect(el.querySelector('[data-testid="backdrops"]')?.textContent).toBe('b1.jpg,b2.jpg');
        expect(el.querySelector('[data-testid="height"]')?.textContent).toBe('');
        expect(el.querySelector('[data-testid="footer"]')?.textContent).toBe('sí');
    });

    it('sin tráiler no monta el botón flotante ni encoge el hero', async () => {
        state.portrait = true;
        const el = await mount(baseOptions);

        expect(el.querySelector('[data-testid="floating"]')?.textContent).toBe('no');
        expect(el.querySelector('[data-testid="left"]')?.textContent).toBe('no');
    });

    it('con el tráiler activo en vertical esconde el bloque y deja el play flotante', async () => {
        state.portrait = true;
        state.trailerActive = true;
        const el = await mount({ ...baseOptions, trailer: { id: 'item-1' } });

        expect(el.querySelector('[data-testid="height"]')?.textContent).toContain('56.25vw');
        expect(el.querySelector('[data-testid="floating"]')?.textContent).toBe('sí');
        // En vertical NO se fuerza la alineación a la izquierda: el play
        // flotante vive centrado y, si el bloque se apoyara a la izquierda,
        // el logo y ese botón no compartirían eje al pausar.
        expect(el.querySelector('[data-testid="left"]')?.textContent).toBe('no');
        // Mientras corre, el vídeo conserva el degradado que lo funde al negro.
        expect(el.querySelector('[data-testid="scrim"]')?.textContent).toBe('1');
        // El bloque se reduce al logo mientras el tráiler corre: es lo que se
        // medirá para el alto de la pausa y lo que se verá en ese vistazo.
        expect(el.querySelector('[data-testid="trailerPeek"]')?.textContent).toBe('sí');
    });

    it('pausado en vertical, el bloque se apoya sobre el fundido y lo mide HeroFrame', async () => {
        state.portrait = true;
        state.trailerActive = true;
        state.paused = true;
        const el = await mount({ ...baseOptions, trailer: { id: 'item-1' } });

        // El logo y su play vuelven a verse, pero ya no los tapa el fotograma:
        // el alto queda en manos de HeroFrame, que mide el bloque y suma los
        // aires.
        expect(el.querySelector('[data-testid="belowVideo"]')?.textContent).toBe('sí');
        expect(el.querySelector('[data-testid="trailerPeek"]')?.textContent).toBe('sí');
        expect(el.querySelector('[data-testid="height"]')?.textContent).toBe('');
        expect(el.querySelector('[data-testid="block-opacity"]')?.textContent).toBe('1');
        expect(el.querySelector('[data-testid="block-shrink"]')?.textContent).toBe('0');
        // El bloque sube 10vw sobre el fotograma (se apoya en el fundido) y
        // deja los 20px del pin sobre la hoja.
        expect(el.querySelector('[data-testid="pad"]')?.textContent)
            .toContain('calc(56.25vw - 10vw + 20px) 24px 0');
        expect(el.querySelector('[data-testid="backdropHeight"]')?.textContent).toBe('56.25vw');
        // El fundido del vídeo se mantiene: el bloque se apoya encima, no lo
        // sustituye.
        expect(el.querySelector('[data-testid="scrim"]')?.textContent).toBe('1');
        // El vídeo sigue a la vista: no hay play flotante tapándolo.
        expect(el.querySelector('[data-testid="floating"]')?.textContent).toBe('no');
    });

    it('pasada la pausa, suelta el tráiler para volver al estado anterior', async () => {
        vi.useFakeTimers();
        try {
            state.portrait = true;
            state.trailerActive = true;
            state.paused = true;
            await mount({ ...baseOptions, trailer: { id: 'item-1' } });

            expect(state.dismiss).not.toHaveBeenCalled();
            await act(async () => {
                vi.advanceTimersByTime(PAUSED_TRAILER_REVERT_MS);
            });
            expect(state.dismiss).toHaveBeenCalledTimes(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it('reanudar antes de tiempo cancela la vuelta atrás', async () => {
        vi.useFakeTimers();
        try {
            state.portrait = true;
            state.trailerActive = true;
            state.paused = true;
            const options = { ...baseOptions, trailer: { id: 'item-1' } };
            const el = await mount(options);

            // El tráiler se pone en marcha: el temporizador de la pausa sobra.
            state.paused = false;
            await act(async () => {
                root?.render(<Probe options={options} />);
            });
            await act(async () => {
                vi.advanceTimersByTime(PAUSED_TRAILER_REVERT_MS);
            });

            expect(el.querySelector('[data-testid="belowVideo"]')?.textContent).toBe('no');
            expect(state.dismiss).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it('la serie respeta la alineación que pide el hero', async () => {
        const el = await mount({ ...baseOptions, align: 'inline' });

        // Posición por defecto del hero: esquina, texto a la izquierda.
        expect(el.querySelector('[data-testid="left"]')?.textContent).toBe('sí');
    });

    it('la temporada puede apagar el patrón de vertical', async () => {
        state.portrait = true;
        const el = await mount({ ...baseOptions, mobileFrame: false });

        expect(el.querySelector('[data-testid="height"]')?.textContent).toBe('');
        expect(el.querySelector('[data-testid="backdropHeight"]')?.textContent).toBe('');
        expect(el.querySelector('[data-testid="scrim"]')?.textContent).toBe('');
    });
});
