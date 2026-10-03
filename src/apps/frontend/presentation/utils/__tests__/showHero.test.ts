import { describe, expect, it } from 'vitest';

import type { Season, Show } from '../../../domain/models';
import { showHeroTarget } from '../showHero';

function season(n: number): Season {
    return { n, total: 0, watched: 0, episodes: [] };
}

function show(over: Partial<Show> = {}): Show {
    return {
        id: 'sh1',
        title: 'Serie',
        year: 2024,
        runtime: '',
        rating: { imdb: 0, age: '' },
        genres: [],
        creator: '',
        directors: '',
        studio: '',
        country: '',
        premiere: '',
        status: '',
        cast: [],
        synopsis: '',
        defaultSeason: 1,
        cont: { seasonN: 1, epN: 1, progress: 0, remaining: '' },
        seasons: [],
        ...over
    } as Show;
}

describe('showHeroTarget', () => {
    it('sin visionado en curso apunta al primer episodio de la primera temporada', () => {
        const s = show({ seasons: [season(3)], cont: undefined as unknown as Show['cont'] });
        expect(showHeroTarget(s)).toEqual({ seasonN: 3, epN: 1 });
    });

    it('con la serie sin temporadas cae a T1 E1 en vez de reventar', () => {
        const s = show({ seasons: [], cont: undefined as unknown as Show['cont'] });
        expect(showHeroTarget(s)).toEqual({ seasonN: 1, epN: 1 });
    });

    it('prioriza el episodio que se está viendo', () => {
        const s = show({
            seasons: [season(1)],
            cont: { seasonN: 2, epN: 5, progress: 0.5, remaining: '' }
        });
        expect(showHeroTarget(s)).toEqual({ seasonN: 2, epN: 5 });
    });
});
