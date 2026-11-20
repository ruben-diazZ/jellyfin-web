// Multi-select grid with batch actions; stores full items (needed by actions).

import { computed, signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import { movieKey } from '../../data/stores/itemKeys';
import { QUEUE } from '../../data/stores/queueStore';
import { WATCHED } from '../../data/stores/watchedStore';
import { FAVS } from '../../data/stores/favsStore';

/** Minimum item data needed for selection actions. */
export type SelectableItem = {
    id: string;
    title: string;
    kind: 'show' | 'movie' | 'season' | 'episode' | 'collection';
    poster?: string;
    year?: number | string;
    watchedKey?: string;
};

export function toSelectableItem(item: any): SelectableItem {
    return {
        id: item.id,
        title: item.title || item.name || '',
        kind: item.kind,
        poster: item.poster || item.backdrop || item.seriesPoster,
        year: item.year,
        watchedKey: item.watchedKey
    };
}

/** Key for item in local watched store (movies prefixed, shows not). */
export function watchedKey(item: SelectableItem): string {
    if (item.watchedKey) return item.watchedKey;
    return item.kind === 'movie' ? movieKey(item.id) : item.id;
}

export class SelectionViewModel {
    selecting = signal(false);
    selected = signal<SelectableItem[]>([]);
    visibleItems = signal<SelectableItem[]>([]);
    busy = signal(false);

    count = computed(() => this.selected.value.length);
    empty = computed(() => this.selected.value.length === 0);

    /** Index of selected items by id; computed for O(n) lookup vs O(n²) .some() per card. */
    selectedIds = computed(() => new Set(this.selected.value.map((i) => i.id)));

    constructor(private api: ApiService) {}

    has(id: string): boolean {
        return this.selectedIds.value.has(id);
    }

    toggle(item: SelectableItem) {
        const current = this.selected.value;
        this.selected.value = current.some((i) => i.id === item.id) ?
            current.filter((i) => i.id !== item.id) :
            [...current, item];
    }

    /** Enter selection mode, optionally with first item selected. */
    start(item?: SelectableItem) {
        this.selecting.value = true;
        this.selected.value = item ? [item] : [];
    }

    setVisibleItems(items: SelectableItem[]) {
        this.visibleItems.value = items;
    }

    selectAll(items: SelectableItem[]) {
        this.selected.value = [...items];
    }

    clear() {
        this.selected.value = [];
    }

    /** Exit selection mode and clear selection. */
    stop() {
        this.selecting.value = false;
        this.selected.value = [];
    }

    /** Mark selected as watched (local then server); revert on failure. Sequential to avoid overload. */
    async markWatched(watched: boolean): Promise<void> {
        const items = this.selected.value;
        if (items.length === 0) return;
        const keys = items.map(watchedKey);
        const before = keys.filter((key) => WATCHED.has(key));
        this.busy.value = true;
        WATCHED.setMany(keys, watched);
        try {
            for (const item of items) {
                await this.api.items.markPlayed(item.id, watched);
            }
        } catch (e) {
            WATCHED.setMany(keys, false);
            WATCHED.setMany(before, true);
            throw e;
        } finally {
            this.busy.value = false;
        }
    }

    /** Queue all selected items in selection order. */
    enqueue(): number {
        const items = this.selected.value;
        for (const item of items) {
            QUEUE.enqueue({
                itemId: item.id,
                title: item.title,
                subtitle: item.year ? String(item.year) : undefined,
                poster: item.poster
            });
        }
        return items.length;
    }

    /** Add tags to all selected items without removing existing ones. */
    async addTags(tags: string[]): Promise<number> {
        const items = this.selected.value;
        if (items.length === 0 || tags.length === 0) return 0;
        this.busy.value = true;
        try {
            await this.api.metadata.setItemsTags(items.map((i) => i.id), tags);
            return items.length;
        } finally {
            this.busy.value = false;
        }
    }

    /** Mark selected as favorite (local then server); revert on failure. */
    async markFavorite(favorite: boolean): Promise<void> {
        const items = this.selected.value;
        if (items.length === 0) return;
        const keys = items.map(watchedKey);
        const before = keys.filter((key) => FAVS.has(key));
        this.busy.value = true;
        FAVS.setMany(keys, favorite);
        try {
            for (const item of items) {
                const key = watchedKey(item);
                const serverId = (await this.api.items.favoriteServerId(key)) ?? item.id;
                await this.api.items.toggleFavorite(serverId, favorite);
            }
        } catch (e) {
            FAVS.setMany(keys, false);
            FAVS.setMany(before, true);
            throw e;
        } finally {
            this.busy.value = false;
        }
    }

    /** Delete all selected items from server; returns count deleted. */
    async deleteSelected(): Promise<number> {
        const items = this.selected.value;
        if (items.length === 0) return 0;
        this.busy.value = true;
        try {
            for (const item of items) {
                await this.api.items.deleteItem(item.id);
            }
            return items.length;
        } finally {
            this.busy.value = false;
        }
    }
}

export const selectionVM = new SelectionViewModel(apiService);
