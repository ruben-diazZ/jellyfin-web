// ViewModel del contenido de una lista (de reproducción o colección).
//
// La lista se pide como la pide cualquier otra pantalla: señales para lo que
// pinta la View y `guarded` para que una petición vieja no pise a la nueva al
// cambiar de lista. Antes esto vivía en `ListPage` con `useState` y promesas
// locales, rompiendo el patrón del resto de Views.
// Regla MVVM: esta clase no importa React ni nada de presentation/.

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
    /**
     * Títulos de la lista ya plegados para pintar, o `null` mientras no hay
     * respuesta. `null` distingue «cargando» de «lista vacía».
     */
    items = signal<PlaylistItem[] | null>(null);
    ancestors = signal<ListAncestor[]>([]);

    async load(kind: ListKind, listId: string): Promise<void> {
        this.items.value = null;
        this.error.value = null;
        this.ancestors.value = [];

        await this.guarded(async (isLatest) => {
            this.loading.value = true;
            const fetchItems = kind === 'playlist' ? getPlaylistItems : getCollectionItems;
            // Los ancestros solo existen en colecciones; para una lista de
            // reproducción la respuesta es la misma lista vacía de arriba.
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
