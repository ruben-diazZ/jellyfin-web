import { describe, expect, it } from 'vitest';

import type { Episode, Season, Show } from '../../../domain/models';
import { singleSeason } from '../singleSeason';

function episode(n: number): Episode {
    return { n, watched: 0 };
}

function season(n: number, eps = 4): Season {
    return {
        n,
        total: eps,
        watched: 0,
        episodes: Array.from({ length: eps }, (_, i) => episode(i + 1))
    };
}

function show(seasons: Season[]): Show {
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
        seasons
    } as Show;
}

describe('singleSeason', () => {
    it('devuelve la temporada cuando la serie solo tiene una con capítulos', () => {
        const s = show([season(1)]);
        expect(singleSeason(s)).toBe(s.seasons[0]);
    });

    it('no la devuelve si hay varias temporadas: hay algo que elegir', () => {
        expect(singleSeason(show([season(1), season(2)]))).toBeNull();
    });

    it('no la devuelve si la temporada única no trae capítulos', () => {
        expect(singleSeason(show([season(1, 0)]))).toBeNull();
    });

    it('no revienta sin serie o sin temporadas', () => {
        expect(singleSeason(null)).toBeNull();
        expect(singleSeason(undefined)).toBeNull();
        expect(singleSeason(show([]))).toBeNull();
    });
});
