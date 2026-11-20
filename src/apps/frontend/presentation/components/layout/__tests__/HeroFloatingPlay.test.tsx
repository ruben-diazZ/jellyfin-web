import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HeroFloatingPlay } from '../HeroActions';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(ui: React.ReactNode) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    return act(async () => {
        root?.render(ui);
    });
}

function renderPlay(props: Partial<React.ComponentProps<typeof HeroFloatingPlay>> = {}) {
    return render(
        <HeroFloatingPlay
            visible
            play={<div data-testid='play' />}
            more={<div data-testid='more' />}
            showVolume={false}
            muted
            onToggleMute={() => {}}
            {...props}
        />
    );
}

describe('HeroFloatingPlay', () => {
    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
    });

    it('centra el play a la altura del bloque de texto de la izquierda', async () => {
        await renderPlay();

        const overlay = host?.firstElementChild as HTMLElement;
        expect(overlay.style.alignItems).toBe('flex-end');
        expect(overlay.style.justifyContent).toBe('center');
        // 182 px = el centro del bloque géneros→sinopsis en escritorio.
        expect(overlay.style.paddingBottom).toBe('182px');
    });

    it('en vertical reproduciendo se queda pegado abajo, sobre el vídeo', async () => {
        await renderPlay({ overVideo: true });

        const overlay = host?.firstElementChild as HTMLElement;
        expect(overlay.style.paddingBottom).toBe('20px');
    });

    it('centra el play en el mismo eje que el aviso, no el grupo entero', async () => {
        await renderPlay();

        const overlay = host?.firstElementChild as HTMLElement;
        // Un único hijo en el flujo: el play. Si los puntos contaran, el
        // centrado los repartiría y el botón se iría a la izquierda.
        expect(overlay.children).toHaveLength(1);
        expect(overlay.firstElementChild?.contains(host?.querySelector('[data-testid="play"]') ?? null)).toBe(true);

        // Los puntos y el sonido cuelgan del play, fuera del flujo.
        const controls = host?.querySelector('[data-testid="more"]')?.parentElement as HTMLElement;
        expect(controls.style.position).toBe('absolute');
        expect(controls.style.left).toBe('100%');
        expect(controls.style.marginLeft).toBe('20px');
    });

    it('pinta el play y el menú de la ficha, y apaga el bloque al ocultarse', async () => {
        await renderPlay({ visible: false });

        expect(host?.querySelector('[data-testid="play"]')).toBeTruthy();
        expect(host?.querySelector('[data-testid="more"]')).toBeTruthy();

        const overlay = host?.firstElementChild as HTMLElement;
        expect(overlay.style.opacity).toBe('0');
        expect(overlay.style.pointerEvents).toBe('none');
    });

    it('enseña el sonido solo cuando toca y lo silencia/activa al pulsar', async () => {
        const onToggleMute = vi.fn();
        await renderPlay({ showVolume: false, muted: true, onToggleMute });

        const button = () => host?.querySelector('button') as HTMLElement | null;
        expect(button()?.getAttribute('aria-label')).toBe('Activar sonido');
        expect((button()?.parentElement as HTMLElement).style.opacity).toBe('0');

        act(() => { button()?.click(); });
        expect(onToggleMute).toHaveBeenCalledTimes(1);

        act(() => { root?.unmount(); });
        host?.remove();
        await renderPlay({ showVolume: true, muted: false });
        expect(button()?.getAttribute('aria-label')).toBe('Silenciar');
        expect((button()?.parentElement as HTMLElement).style.opacity).toBe('1');
    });
});
