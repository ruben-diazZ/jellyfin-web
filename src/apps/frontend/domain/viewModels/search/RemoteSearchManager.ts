import { signal, effect } from '@preact/signals-core';
import type { ApiService } from '../../../data/api/ApiService';
import { guardedLoad } from '../utils/guardedLoad';
import { LoadGuard } from '../utils/loadGuard';
import type { SearchResult } from '../SearchViewModel';
import { parseQuery } from './SearchQueryParser';

// Minimum query length before server search (avoid noise with single characters).
const MIN_REMOTE_QUERY = 2;

// Debounce before network request (avoid multiple searches while typing one word).
const REMOTE_DEBOUNCE_MS = 400;

export class RemoteSearchManager {
    remote = signal<SearchResult[]>([]);
    searching = signal(false);

    private loads = new LoadGuard();
    private timer: ReturnType<typeof setTimeout> | null = null;
    private guarded = guardedLoad(this.searching, undefined, this.loads).guarded;
    private stopEffect: (() => void) | null = null;

    constructor(private api: ApiService) {}

    // Schedule server search (debounced). Clear results below minimum query length.
    schedule = (text: string) => {
        if (this.timer) clearTimeout(this.timer);
        if (text.length < MIN_REMOTE_QUERY) {
            // Invalidate in-flight request: prevent old response from repopulating cleared results.
            this.loads.begin();
            this.timer = null;
            this.searching.value = false;
            this.remote.value = [];
            return;
        }
        this.timer = setTimeout(() => { void this.searchRemote(text); }, REMOTE_DEBOUNCE_MS);
    };

    private searchRemote = async (text: string) => {
        if (!this.api.session.load()?.accessToken) return;
        this.searching.value = true;
        await this.guarded(async (isLatest) => {
            const { shows, movies } = await this.api.discover.searchCatalog(text);
            if (!isLatest()) return;
            this.remote.value = [
                ...shows.map((s) => ({ ...s, kind: 'show' as const })),
                ...movies.map((m) => ({ ...m, kind: 'movie' as const }))
            ];
        }, () => {
            this.remote.value = [];
            return false;
        });
    };

    startAutoSearch(querySignal: { value: string }) {
        this.stopEffect = effect(() => {
            this.schedule(parseQuery(querySignal.value).text);
        });
    }

    cleanup() {
        if (this.stopEffect) {
            this.stopEffect();
            this.stopEffect = null;
        }
        if (this.timer) clearTimeout(this.timer);
    }
}
