// HeroTrailerVideo: capa de vídeo del hero y su degradado inferior.
//
// El degradado se pinta 2px por debajo del contenedor (que recorta) a
// propósito: con alturas fraccionarias —el 40% del viewport en táctil— el
// compositor puede quedarse una fila corta y asomar el último píxel del vídeo
// como una línea de color sobre el negro.
//
// jsdom no pinta ni recorta, así que aquí se fija la geometría y el orden de
// capas que hacen posible el efecto; el resultado visual se revisa a ojo.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HeroTrailerVideo } from '../HeroTrailerVideo';
import type { TrailerSource } from '../../../../domain/viewModels/HeroTrailerViewModel';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const SOURCE: TrailerSource = { type: 'video', url: 'http://srv/trailer.mp4', isHls: false };

let root: Root | null = null;
let host: HTMLElement | null = null;

function mount(): HTMLVideoElement {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root?.render(
            <HeroTrailerVideo
                source={SOURCE}
                isMuted
                isPaused={false}
                onError={() => undefined}
            />
        );
    });
    const video = host.querySelector('video');
    expect(video, 'no se montó el <video>').not.toBeNull();
    return video as HTMLVideoElement;
}

/** Capa del degradado: hermana inmediatamente posterior al vídeo. */
function overlayOf(video: HTMLVideoElement): HTMLElement {
    const overlay = video.nextElementSibling;
    expect(overlay, 'el degradado debe ir justo después del vídeo').not.toBeNull();
    return overlay as HTMLElement;
}

describe('HeroTrailerVideo', () => {
    beforeEach(() => {
        vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
        vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
        vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
        vi.restoreAllMocks();
    });

    it('pinta el degradado 2px por debajo del contenedor que recorta', () => {
        const overlay = overlayOf(mount());

        expect(overlay.style.top).toBe('0px');
        expect(overlay.style.left).toBe('0px');
        expect(overlay.style.right).toBe('0px');
        expect(overlay.style.bottom).toBe('-2px');
        // `inset: 0` igualaría los cuatro lados y anularía el desbordamiento
        // inferior: es justo la regresión que este test vigila.
        expect(overlay.style.inset).toBe('');
    });

    it('el degradado va por encima del vídeo y ninguno de los dos captura el puntero', () => {
        const video = mount();
        const overlay = overlayOf(video);

        // Si la capa se pintara antes del vídeo no cubriría nada.
        expect(video.compareDocumentPosition(overlay)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(video.style.pointerEvents).toBe('none');
        expect(overlay.style.pointerEvents).toBe('none');
        // El wrapper tampoco: el clic del hero (pausar/reanudar) va a la
        // <section> de MobileHero, no al vídeo.
        expect((video.parentElement as HTMLElement).style.pointerEvents).toBe('none');
    });

    it('el contenedor recorta y deja negro el fondo bajo el vídeo', () => {
        const video = mount();
        const wrapper = video.parentElement as HTMLElement;

        expect(wrapper.style.overflow).toBe('hidden');
        expect(wrapper.style.backgroundColor).toBe('rgb(0, 0, 0)');
        expect(video.style.objectFit).toBe('cover');
    });

    it('mantiene el fundido a negro del hero', () => {
        const overlay = overlayOf(mount());

        expect(overlay.style.backgroundImage).toContain('transparent 42%');
        expect(overlay.style.backgroundImage).toContain('rgb(0, 0, 0) 98%');
    });
});
