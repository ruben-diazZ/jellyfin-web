// Pruebas del carrusel de capítulos: una tarjeta por capítulo y la miniatura
// solo nítida en los vistos o a medias (el resto va desenfocada).

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import globalize from 'lib/globalize';
import { afterEach, describe, expect, it } from 'vitest';

import type { Episode, Season, Show } from '../../../../domain/models';
import type { Navigate } from '../../../../app/router';
import { ToastProvider } from '../../toast/ToastProvider';
import { EpisodeCarousel } from '../EpisodeCarousel';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

const navigate = (() => undefined) as unknown as Navigate;

function episode(n: number, watched: number): Episode {
    return { n, title: `Capítulo ${n}`, watched, thumb: `https://example.com/${n}.jpg` };
}

function season(): Season {
    return {
        n: 1,
        total: 3,
        watched: 1,
        episodes: [episode(1, 1), episode(2, 0.4), episode(3, 0)]
    };
}

const show = { id: 'sh1', poster: 'https://example.com/poster.jpg' } as Show;

function render(activeN?: number) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        // FavButton (dentro de EpCard) publica avisos, así que exige el
        // proveedor de toasts aunque aquí no se dispare ninguno.
        root?.render(
            <ToastProvider>
                <EpisodeCarousel show={show} season={season()} navigate={navigate} activeN={activeN} />
            </ToastProvider>
        );
    });
}

/** El filtro del fondo de cada tarjeta, en orden. */
function coverFilters(): string[] {
    const cards = Array.from(host?.querySelectorAll('.jfp-card-m3') ?? []);
    return cards.map((card) => (card.firstElementChild as HTMLElement).style.filter);
}

describe('EpisodeCarousel', () => {
    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
    });

    it('pinta una tarjeta por capítulo', () => {
        render();
        const numbers = Array.from(host?.querySelectorAll('.jfp-hoverlift') ?? [])
            .map((card) => card.textContent?.slice(0, 2));
        expect(numbers).toEqual(['01', '02', '03']);
    });

    it('enseña nítidos los vistos y los que están a medias, y desenfoca el resto', () => {
        render();
        expect(coverFilters()).toEqual(['none', 'none', 'blur(12px)']);
    });

    it('lleva en cada tarjeta el tick de visto a la izquierda del favorito', () => {
        render();
        const first = host?.querySelector('.jfp-hoverlift') as HTMLElement;
        const labels = [...first.querySelectorAll('button')]
            .map((button) => button.getAttribute('aria-label'));
        expect([
            globalize.translate('MarkAsWatched'),
            globalize.translate('MarkAsUnwatched')
        ]).toContain(labels[0]);
        expect(labels[1]).toBe(globalize.translate('AddToFavorites'));
    });

    it('marca el capítulo abierto y lo deja a la vista', () => {
        render(3);
        const cards = Array.from(host?.querySelectorAll('.jfp-card-m3') ?? []) as HTMLElement[];
        // El activo lleva contorno hacia dentro y `aria-current` en su hueco.
        expect(cards[2].style.outline).toContain('2px');
        expect(host?.querySelector("[aria-current='true']")?.textContent).toContain('03');
        // Aunque no se haya empezado, al ser el capítulo abierto su preview se
        // ve: ya está en el hero de la ficha.
        expect(coverFilters()).toEqual(['none', 'none', 'none']);
    });
});
