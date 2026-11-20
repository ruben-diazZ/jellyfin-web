import { signal, computed, type Signal } from '@preact/signals-core';
import type { Movie, Show } from '../../../data/models';
import { computeAllTags, computeAvailableTags } from '../utils/searchTags';
import { MUTATION_DEBOUNCE_MS } from '../utils/mutationSubscription';
import type { SearchFilterState } from './SearchFilterState';
import type { SearchResult } from '../SearchViewModel'; // Assuming SearchResult is here

export class TagManager {
    mutationVersion = signal(0);
    private mutationTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(
        private shows: Signal<Show[]>,
        private movies: Signal<Movie[]>,
        private filters: SearchFilterState,
        private results: Signal<SearchResult[]>,
        private loadData: (opts: { force?: boolean }) => Promise<void>
    ) {}

    /** Display tags (user-added only, not TMDB keywords). Still searchable via #keyword. Syncs on mutations. */
    allTags = computed<string[]>(() => {
        // eslint-disable-next-line @typescript-eslint/no-unused-expressions
        this.mutationVersion.value;
        return computeAllTags([...this.shows.value, ...this.movies.value]);
    });

    /** Available tags for current results (all if no filters, filtered if filters active). */
    availableTags = computed<string[]>(() => {
        const hasOtherFilters = this.filters.typeFilters.value.length > 0
            || this.filters.stateFilters.value.length > 0
            || this.filters.ratingFilters.value.length > 0
            || !!this.filters.query.value.trim();

        return computeAvailableTags({
            allTags: this.allTags.value,
            activeTags: this.filters.tagFilters.value,
            currentResults: this.results.value,
            hasOtherFilters
        });
    });

    /** On tag mutation, refetch data (new tags not in memory); debounced to batch multiple mutations. */
    onMutated = () => {
        this.mutationVersion.value++;
        if (this.mutationTimer) clearTimeout(this.mutationTimer);
        this.mutationTimer = setTimeout(() => {
            this.mutationTimer = null;
            void this.loadData({ force: true });
        }, MUTATION_DEBOUNCE_MS);
    };

    cleanup() {
        if (this.mutationTimer) clearTimeout(this.mutationTimer);
    }
}
