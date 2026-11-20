// Content of a playlist or collection with guarded loading to prevent race conditions.
// MVVM: This class does not import React or presentation layer modules.

import { signal } from '@preact/signals-core';
import {
    getCollectionAncestors,
    getCollectionItems,
    getPlaylistItems,
    type PlaylistItem
} from '../../data/api';
import { displayItems, type ListKind } from '../../data/stores/listsStore';
import { LoadableViewModel } from './LoadableViewModel';

/** Miga de pan de una colección: id y nombre de una colección padre. */
export type ListAncestor = { id: string; name: string };

export class ListViewModel extends LoadableViewModel {
    // List items (null while loading; distinguishes from empty list).
    items = signal<PlaylistItem[] | null>(null);
    // Collection breadcrumb ancestors (empty for playlists).
    ancestors = signal<ListAncestor[]>([]);

    async load(kind: ListKind, listId: string): Promise<void> {
        this.items.value = null;
        this.error.value = null;
        this.ancestors.value = [];

        await this.guarded(async (isLatest) => {
            this.loading.value = true;
            const fetchItems = kind === 'playlist' ? getPlaylistItems : getCollectionItems;
            // Ancestors only exist for collections; playlists resolve empty.
            const [all, ancestors] = await Promise.all([
                fetchItems(listId),
                kind === 'collection' ? getCollectionAncestors(listId) : Promise.resolve([])
            ]);
            if (!isLatest()) return;

            this.items.value = displayItems(kind, all);
            this.ancestors.value = ancestors;
        });
    }
}

export const listVM = new ListViewModel();
