// La ficha de episodio comparte interfaz con las de película y serie: pestañas
// en lugar de secciones apiladas, sinopsis recortada a dos líneas en el hero y
// los datos técnicos (los viejos badges «1080p · SDR») solo en DETALLES.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import globalize from 'lib/globalize';
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// El hero pide el reproductor (para el botón de play); no hay contexto real
// que montar aquí. La serie viene del hook de entidad, así que se sustituye
// por una de prueba con una temporada y dos episodios.
vi.mock('../../components/player/PlayerProvider', () => ({
    usePlayer: () => ({ play: vi.fn(), prewarm: vi.fn() })
}));

vi.mock('../../hooks/useDetailEntity', () => {
    const show = {
        id: 'show-1',
        title: 'Serie de prueba',
        overview: '',
        poster: 'poster-serie.jpg',
        backdrop: 'backdrop-serie.jpg',
        year: 2020,
        rating: { imdb: 0, age: '' },
        cast: [{ name: 'Intérprete', role: 'Papel' }],
        directors: '',
        creator: '',
        studio: '',
        seasons: [{
            n: 1,
            total: 2,
            watched: 0,
            synopsis: 'Sinopsis de la temporada que no debe salir en el hero.',
            episodes: [
                {
                    n: 1,
                    title: 'El primero',
                    synopsis: 'Sinopsis del episodio que sí se ve recortada a dos líneas.',
                    watched: 0,
                    runtime: 24,
                    date: '2020-01-01T00:00:00Z',
                    jfId: 'ep-1',
                    thumb: 'thumb-ep1.jpg',
                    thumbHD: 'thumbHD-ep1.jpg',
                    video: '1080p · HEVC · SDR',
                    audio: 'stereo · AAC',
                    subtitles: '1 pistas',
                    container: 'mkv',
                    mediaBadges: ['1080p', 'HEVC', 'SDR']
                },
                {
                    n: 2,
                    title: 'El segundo',
                    watched: 0,
                    runtime: 24,
                    date: '2020-01-08T00:00:00Z',
                    jfId: 'ep-2'
                }
            ]
        }]
    };
    return {
        useShowEntity: () => ({ item: show, error: null }),
        useLeaveWhen: () => undefined
    };
});

import { EpisodePage } from '../EpisodePage';
import { ToastProvider } from '../../components/toast/ToastProvider';

let root: Root | null = null;
let host: HTMLElement | null = null;

async function render() {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
        root?.render(
            <ToastProvider>
                <EpisodePage showId='show-1' seasonN={1} epN={1} navigate={() => undefined} />
            </ToastProvider>
        );
    });
}

function tab(key: string) {
    return [...(host?.querySelectorAll("[role='tab']") ?? [])]
        .find((el) => el.textContent === globalize.translate(key)) as HTMLElement | undefined;
}

async function openTab(key: string) {
    await act(async () => {
        tab(key)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
}

afterEach(() => {
    act(() => { root?.unmount(); });
    host?.remove();
    root = null;
    host = null;
});

describe('ficha de episodio', () => {
    it('ofrece las mismas pestañas que el resto de fichas, con los capítulos primero', async () => {
        await render();
        const labels = [...(host?.querySelectorAll("[role='tab']") ?? [])].map((el) => el.textContent);
        expect(labels).toEqual(['Episodes', 'HeaderCast', 'HeaderDetails', 'HeaderMoreLikeThis']
            .map((key) => globalize.translate(key)));
    });

    it('enseña la sinopsis del episodio en el hero, no la de la temporada', async () => {
        await render();
        const hero = host?.querySelector('.jfp-hero-content');
        expect(hero?.textContent).toContain('Sinopsis del episodio');
        expect(hero?.textContent).not.toContain('Sinopsis de la temporada');
    });

    it('deja los datos técnicos fuera del hero y dentro de DETALLES', async () => {
        await render();
        const hero = host?.querySelector('.jfp-hero-content');
        expect(hero?.textContent).not.toContain('HEVC');
        expect(hero?.textContent).not.toContain('SDR');

        await openTab('HeaderDetails');
        const sheet = host?.querySelector('[data-jfp-detail-sheet-body]');
        expect(sheet?.textContent).toContain('1080p · HEVC · SDR');
    });

    it('usa el fotograma del episodio como fondo del hero, no el póster de la serie', async () => {
        await render();
        // La capa del fondo es el único div con `background-image`: en vertical
        // el hero toma el `poster` del hook, y ahí se colaba la carátula de la
        // serie en lugar de la imagen del capítulo que se está abriendo.
        const images = [...(host?.querySelectorAll<HTMLElement>('div') ?? [])]
            .map((el) => el.style.backgroundImage)
            .filter(Boolean);
        expect(images.some((img) => img.includes('thumbHD-ep1.jpg'))).toBe(true);
        expect(images.some((img) => img.includes('poster-serie.jpg'))).toBe(false);
    });

    it('abre en los capítulos y ya no pinta la tarjeta de siguiente episodio', async () => {
        await render();
        const selected = host?.querySelector("[role='tab'][aria-selected='true']");
        expect(selected?.textContent).toBe(globalize.translate('Episodes'));
        const sheet = host?.querySelector('[data-jfp-detail-sheet-body]');
        expect(sheet?.textContent).not.toContain(globalize.translate('Next'));
    });

    it('deja la temporada en una sola fila, con el capítulo abierto marcado', async () => {
        await render();
        await openTab('Episodes');
        const sheet = host?.querySelector('[data-jfp-detail-sheet-body]');
        // Los dos EpCard de la temporada, sin una rejilla de cuatro columnas.
        expect(sheet?.querySelectorAll('.jfp-card-m3')).toHaveLength(2);
        const active = sheet?.querySelector("[aria-current='true']");
        expect(active?.textContent).toContain('01');
        expect((active?.querySelector('.jfp-card-m3') as HTMLElement).style.outline)
            .toContain('2px');
    });
});
