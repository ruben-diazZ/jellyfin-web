// Lists shows/movies from Jellyfin or prototype catalog depending on session state.
// MVVM: This class does not import React or presentation layer modules.

import { computed, signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import { PROTO_DATA, type Movie, type Show } from '../../data/models';
import { DEFAULT_SORT, LIBRARY_SORT, type SortKey } from '../../data/stores/librarySortStore';
import { mutationOnLoad } from './utils/mutationSubscription';
import { registerTagSource } from './utils/knownTags';

import { fnv1a } from 'utils/hash';
import { CatalogViewModel } from './CatalogViewModel';
import { runtimeMinutes } from './utils/runtime';

type LibraryKind = 'series' | 'movies';
export type { SortKey };

// Properties required for sorting items (available on both Show and Movie).
type Sortable = Pick<Show | Movie, 'id' | 'title' | 'year' | 'rating' | 'runtime'>;

// Locale-aware collation: numeric sorting ("Season 2" before "Season 10") and accent-insensitive.
const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function compareBy(key: SortKey, seed: number) {
    return (a: Sortable, b: Sortable): number => {
        switch (key) {
            // Newest and highest-rated first (descending for these criteria).
            case 'year': return (b.year || 0) - (a.year || 0) || COLLATOR.compare(a.title, b.title);
            case 'rating':
                return (b.rating?.imdb || 0) - (a.rating?.imdb || 0)
                    || COLLATOR.compare(a.title, b.title);
            case 'runtime':
                return runtimeMinutes(a.runtime) - runtimeMinutes(b.runtime) || COLLATOR.compare(a.title, b.title);
            case 'random': return fnv1a(a.id + seed) - fnv1a(b.id + seed);
            default: return COLLATOR.compare(a.title, b.title);
        }
    };
}

export class LibraryViewModel extends CatalogViewModel {
    kind = signal<LibraryKind>('series');
    // Sort key persisted across visits.
    sortKey = signal<SortKey>(DEFAULT_SORT);

    // Incremented when random sort is selected again to request a new shuffle.
    private randomSeed = signal(0);

    // No loadsOnMount: cached lists resolve in same tick, avoiding spinner flicker.
    constructor(private api: ApiService) {
        super();
        // Server sorts by SortName; other criteria applied in-memory here.
        this.sortKey.value = LIBRARY_SORT.load();
        registerTagSource(() => [...this.shows.peek(), ...this.movies.peek()]);
    }

    // Shows sorted by current sort key.
    sortedShows = computed<Show[]>(() =>
        [...this.shows.value].sort(compareBy(this.sortKey.value, this.randomSeed.value))
    );

    // Movies sorted by current sort key.
    sortedMovies = computed<Movie[]>(() =>
        [...this.movies.value].sort(compareBy(this.sortKey.value, this.randomSeed.value))
    );

    setSort = (key: SortKey) => {
        // Re-selecting random re-shuffles instead of no-op.
        if (key === 'random') this.randomSeed.value++;
        else if (key === this.sortKey.peek()) return;
        this.sortKey.value = key;
        LIBRARY_SORT.save(key);
    };

    private hasDataFor(kind: LibraryKind): boolean {
        return (kind === 'movies' ? this.movies : this.shows).peek().length > 0;
    }

    async load(kind: LibraryKind) {
        this.subscribeToMutations();
        await this.guarded(async (isLatest) => {
            this.kind.value = kind;
            this.error.value = null;

            const authed = !!this.api.session.load()?.accessToken;
            if (!authed) {
                if (kind === 'movies') this.movies.value = Object.values(PROTO_DATA.movies);
                else this.shows.value = Object.values(PROTO_DATA.shows);
                return;
            }

            // Show skeleton only if no cached data exists (avoid one-frame flicker and re-render on mutation).
            this.loading.value = !this.hasDataFor(kind);
            if (kind === 'movies') {
                const movies = await this.api.catalog.getMovies();
                if (!isLatest()) return;
                this.movies.value = movies;
            } else {
                const shows = await this.api.catalog.getShows();
                if (!isLatest()) return;
                this.shows.value = shows;
            }
        });
    }

    // Any item mutation reloads the active library. Debounced: a single user action emits many mutations
    // in sequence; reload once per batch, not per episode.
    private ensureSubscribed = mutationOnLoad(() => {
        // Only refetch if list is already rendered (avoid concurrent loads on initial mount).
        const hasData = this.shows.value.length > 0 || this.movies.value.length > 0;
        if (!hasData) return;
        void this.load(this.kind.value);
    }, { debounce: true });

    private subscribeToMutations() {
        this.ensureSubscribed();
    }
}

export const libraryVM = new LibraryViewModel(apiService);

