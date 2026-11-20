// Discover views (genre, person, similar). Reusable per subject with independent state.
// MVVM rule: no React imports.

import { signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import type { CatalogSlice } from '../../data/api/discover';
import { getGenreVariants } from '../genres';
import { CatalogViewModel } from './CatalogViewModel';

/** Qué se le pide al servidor para un sujeto dado. */
type CatalogQuery = (api: ApiService, subject: string) => Promise<CatalogSlice>;

export class DiscoverViewModel extends CatalogViewModel {
    subject = signal<string | null>(null); // Genre, person, or item ID.

    constructor(private api: ApiService, private query: CatalogQuery) {
        // Estas pantallas siempre cargan al montar.
        super({ loadsOnMount: true });
    }

    async load(subject: string) {
        // Clear on subject change to avoid showing stale data.
        if (this.subject.peek() !== subject) {
            this.subject.value = subject;
            this.shows.value = [];
            this.movies.value = [];
        }

        await this.guarded(
            async (isLatest) => {
                this.loading.value = true;
                this.error.value = null;
                const slice = await this.query(this.api, subject);
                if (!isLatest()) return;
                this.shows.value = slice.shows;
                this.movies.value = slice.movies;
            },
            () => {
                // Clear on error to avoid partial state.
                this.shows.value = [];
                this.movies.value = [];
            }
        );
    }
}

export const genreVM = new DiscoverViewModel(apiService, (api, genre) =>
    api.discover.getByGenre(genre, getGenreVariants(genre)));

export const similarVM = new DiscoverViewModel(apiService, (api, itemId) =>
    api.discover.getSimilar(itemId));

