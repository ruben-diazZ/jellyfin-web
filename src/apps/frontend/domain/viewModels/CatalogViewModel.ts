// Base class for catalog views (library, genres, favorites, etc.).
// Shared loading state and race guard; subclasses define what to fetch.
// MVVM rule: no React imports.

import { signal } from '@preact/signals-core';
import type { Movie, Show } from '../../data/models';
import { LoadableViewModel } from './LoadableViewModel';

export abstract class CatalogViewModel extends LoadableViewModel {
    shows = signal<Show[]>([]);
    movies = signal<Movie[]>([]);

    // loadsOnMount: start spinner immediately (some screens need it, others don't).
    constructor({ loadsOnMount = false } = {}) {
        super({ loadsOnMount });
    }
}
