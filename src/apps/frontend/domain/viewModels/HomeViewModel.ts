// Home: hero carousel + curated rows (resume, recent, collections, most played).
// MVVM rule: no React imports.

import { signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import { PROTO_DATA, type CarouselSlide, type CatalogItem, type ListEntry } from '../../data/models';
import { mutationOnLoad } from './utils/mutationSubscription';
import { LoadGuard } from './utils/loadGuard';
import { ticksFromProgress } from '../player/format';

// Format episode as 'T{season} E{episode}' (e.g., 'T1 E05').
function formatEpisodeCode(season: number | string, episode: number | string): string {
    return `T${season} E${String(episode).padStart(2, '0')}`;
}

export class HomeViewModel {
    slides = signal<CarouselSlide[]>([]);

    continueWatching = signal<CarouselSlide[]>([]);
    recentlyAdded = signal<CatalogItem[]>([]);
    collections = signal<ListEntry[]>([]);
    mostPlayed = signal<CatalogItem[]>([]);

    heroLoading = signal(false);
    rowsLoading = signal(false);

    // "Ready" = ya se resolvió al menos una carga. Distingue el estado
    // inicial (aún sin pedir datos: la View pinta skeleton, no "vacío")
    // de una respuesta real sin resultados.
    heroReady = signal(false);
    rowsReady = signal(false);

    private rawRecentlyAdded: CatalogItem[] = [];
    private loads = new LoadGuard();
    // "Ready" = at least one load resolved (distinguishes initial state from empty result).

    constructor(private api: ApiService) {}

    async load() {
        this.subscribeToMutations();
        const isLatest = this.loads.begin();
        // Show skeletons only on first load; cached data resolves in same tick.
        this.heroLoading.value = !this.heroReady.peek();
        this.rowsLoading.value = !this.rowsReady.peek();

        // Hero and rows in parallel with independent states; hero optional.
        void this.api.catalog.getHomeCarousel()
            .then((slides) => {
                if (!isLatest()) return;
                this.slides.value = slides;
                this.applyExclusions();
            })
            .catch(() => {
                if (!isLatest()) return;
                this.slides.value = [];
                this.applyExclusions();
            })
            .finally(() => {
                if (!isLatest()) return;
                this.heroLoading.value = false;
                this.heroReady.value = true;
            });

        await this.loadRows(isLatest);
    }

    // Load all rows in parallel; each has independent empty fallback.
    async loadRows(isLatest = this.loads.begin()) {
        try {
            const [continueWatching, recentlyAdded, collections, mostPlayed] = await Promise.all([
                this.api.catalog.getResume().catch(() => [] as CarouselSlide[]),
                this.api.catalog.getLatest(undefined, 24).catch(() => [] as CatalogItem[]),
                this.api.catalog.getCollections().catch(() => [] as ListEntry[]),
                this.api.catalog.getMostPlayed().catch(() => [] as CatalogItem[])
            ]);
            if (!isLatest()) return;
            this.continueWatching.value = continueWatching;
            this.rawRecentlyAdded = recentlyAdded;
            this.applyExclusions();
            this.collections.value = collections;
            this.mostPlayed.value = mostPlayed;
        } finally {
            if (isLatest()) {
                this.rowsLoading.value = false;
                this.rowsReady.value = true;
            }
        }
    }

    // Resolve playable item from slide (movie or episode).
    async getPlayable(slide: CarouselSlide): Promise<{
        itemId: string;
        title: string;
        startTicks?: number;
    } | null> {
        if (slide.kind === 'movie') {
            return {
                itemId: slide.jfEpisodeId ?? slide.id,
                title: slide.title,
                startTicks: slide.positionTicks ?? 0
            };
        }

        // Show with resolved episode (e.g., resume).
        if (slide.jfEpisodeId) {
            const title = slide.season != null && slide.episode != null ?
                `${slide.title} · ${formatEpisodeCode(slide.season, slide.episode)} — ${slide.episodeTitle}` :
                slide.title;
            return {
                itemId: slide.jfEpisodeId,
                title,
                startTicks: slide.positionTicks
            };
        }

        // Show without resolved episode (e.g., new in hero); fetch it.
        try {
            const show = await this.api.catalog.getShow(slide.id);
            const cont = show.cont;
            const targetSeason = cont ? cont.seasonN : (show.seasons[0]?.n ?? 1);
            const targetEpN = cont ? cont.epN : 1;
            const targetSeasonObj = show.seasons.find((s) => s.n === targetSeason) ?? show.seasons[0];
            const targetEp = targetSeasonObj?.episodes.find((e) => e.n === targetEpN) ?? targetSeasonObj?.episodes[0];
            if (targetEp?.jfId) {
                slide.jfEpisodeId = targetEp.jfId;
                const startTicks = targetEp.watched > 0 && targetEp.runtime ?
                    ticksFromProgress(targetEp.runtime, cont?.progress ?? 0) :
                    undefined;
                return {
                    itemId: targetEp.jfId,
                    title: `${show.title} · ${formatEpisodeCode(targetSeasonObj?.n ?? targetSeason, targetEp.n)} — ${targetEp.title ?? ''}`,
                    startTicks
                };
            }
        } catch {
            const protoShow = PROTO_DATA.shows[slide.id];
            const ep = protoShow?.seasons[0]?.episodes[0];
            if (ep?.jfId) {
                slide.jfEpisodeId = ep.jfId;
                return {
                    itemId: ep.jfId,
                    title: `${protoShow.title} · ${formatEpisodeCode(1, 1)} — ${ep.title ?? ''}`,
                    startTicks: 0
                };
            }
        }

        return null;
    }

    // Exclude titles from "Recent" if already in Hero or "Resume".
    private applyExclusions() {
        const heroIds = new Set(this.slides.value.map((s) => s.id));
        const cwIds = new Set(this.continueWatching.value.map((s) => s.id));
        this.recentlyAdded.value = this.rawRecentlyAdded.filter(
            (it) => !heroIds.has(it.id) && !cwIds.has(it.id)
        );
    }

    private ensureSubscribed = mutationOnLoad(() => {
        if (!this.rowsReady.value) return;
        void this.load();
    }, { debounce: true });

    private subscribeToMutations() {
        this.ensureSubscribed();
    }
}

export const homeVM = new HomeViewModel(apiService);
