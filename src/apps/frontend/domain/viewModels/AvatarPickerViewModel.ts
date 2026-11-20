// Avatar picker: grid of characters, search across sources, and upload.
// MVVM rule: no React imports.

import { signal } from '@preact/signals-core';

import globalize from 'lib/globalize';

import { apiService, type ApiService } from '../../data/api/ApiService';
import { normalizeName } from '../../data/api/characterArt';
import { logger } from '../../shared/logger';
import type { AvatarCandidate } from '../../data/api/avatars';
import { guardedLoad } from './utils/guardedLoad';
import { LoadGuard } from './utils/loadGuard';

// Re-export types and constants for view layer.
export type { AvatarCandidate };
export { AVATAR_BACKGROUND } from '../../data/api/avatars';

const SEARCH_DEBOUNCE_MS = 300; // Avoid excessive queries while typing.

function stageError(caught: unknown, stage: string): Error {
    const message = caught instanceof Error ? caught.message : String(caught);
    return new Error(`${message} · ${stage}`);
}

export class AvatarPickerViewModel {
    query = signal('');
    candidates = signal<AvatarCandidate[]>([]);
    loading = signal(false);
    selected = signal<AvatarCandidate | null>(null); // Persists even if filtered out.
    saving = signal(false);
    artById = signal<Map<string, string>>(new Map()); // Character art by candidate ID.

    private loads = new LoadGuard();
    private guarded = guardedLoad(this.loading, undefined, this.loads).guarded;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private enrichingSeries = new Set<string>(); // Track enriched series to avoid duplicates.

    constructor(private api: ApiService) {}

    // Start with clean state and random library sample.
    open(): void {
        this.clearTimer();
        this.loads.begin();
        this.query.value = '';
        this.selected.value = null;
        this.candidates.value = [];
        this.artById.value = new Map();
        this.enrichingSeries.clear();
        void this.refresh();
    }

    // Cancel pending timers and requests.
    close(): void {
        this.clearTimer();
        this.loads.begin();
        this.loading.value = false;
    }

    // Fetch character artwork from AniList by series, one shot per series.
    private enrich(candidates: AvatarCandidate[]): void {
        const bySeries = new Map<string, AvatarCandidate[]>();
        for (const c of candidates) {
            if (c.source !== 'library' || !c.series) continue;
            const list = bySeries.get(c.series);
            if (list) list.push(c);
            else bySeries.set(c.series, [c]);
        }
        for (const [series, members] of bySeries) {
            if (this.enrichingSeries.has(series)) continue;
            this.enrichingSeries.add(series);
            void this.api.avatars.resolveSeriesArt(series)
                .then((art) => this.applyArt(art, members))
                .catch((e) => {
                    logger.debug('Error resolving series art', e);
                });
        }
    }

    private applyArt(art: Map<string, string>, members: AvatarCandidate[]): void {
        let changed = false;
        const next = new Map(this.artById.peek());
        for (const c of members) {
            const url = art.get(normalizeName(c.name));
            if (!url) continue;
            next.set(c.id, url);
            changed = true;
        }
        // Only update if changed to avoid unnecessary renders.
        if (changed) this.artById.value = next;
    }

    setQuery = (q: string) => {
        this.query.value = q;
        this.clearTimer();
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.refresh();
        }, SEARCH_DEBOUNCE_MS);
    };

    select = (candidate: AvatarCandidate) => { this.selected.value = candidate; };

    // Compose and upload selected avatar; remains open on error.
    async apply(): Promise<void> {
        const candidate = this.selected.peek();
        if (!candidate || this.saving.peek()) return;
        this.saving.value = true;
        try {
            const artUrl = this.artById.peek().get(candidate.id);
            const photo = artUrl ? { ...candidate, imageUrl: artUrl } : candidate;
            let file: File;
            try {
                file = await this.api.avatars.buildAvatarFile(photo);
            } catch (e) {
                throw stageError(e, globalize.translate('AvatarPickerStageImage'));
            }
            try {
                await this.api.users.uploadAvatar(file);
            } catch (e) {
                throw stageError(e, globalize.translate('AvatarPickerStageUpload'));
            }
        } finally {
            this.saving.value = false;
        }
    }

    private clearTimer(): void {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
    }

    // Fetch library sample or merged search results from all sources.
    private async refresh(): Promise<void> {
        const term = this.query.peek().trim();
        this.loading.value = true;
        await this.guarded(async (isLatest) => {
            const results = term ?
                await this.mergeSources(term) :
                await this.api.avatars.getLibraryCharacters();
            if (!isLatest()) return;
            this.candidates.value = results;
            this.enrich(results);
        }, () => {
            // Empty on error is better than breaking the dialog.
            this.candidates.value = [];
            return false;
        });
    }

    private async mergeSources(term: string): Promise<AvatarCandidate[]> {
        const empty: AvatarCandidate[] = [];
        const [library, anilist, tmdb] = await Promise.all([
            this.api.avatars.searchLibraryCharacters(term).catch(() => empty),
            this.api.avatars.searchAniListCharacters(term).catch(() => empty),
            this.api.avatars.searchTmdbCharacters(term).catch(() => empty)
        ]);
        return [...library, ...anilist, ...tmdb];
    }
}

export const avatarPickerVM = new AvatarPickerViewModel(apiService);
