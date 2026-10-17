// Todo lo que hace una tarjeta de catálogo cuando la tocas: clic (navegar o
// marcar, según el modo selección) y clic derecho (menú del item).
//
// Las cuatro tarjetas —serie, película en fila, película en rejilla y
// resultado de búsqueda— montaban exactamente el mismo par de hooks con los
// mismos argumentos derivados del item. Aquí además vive la única regla que
// se repetía a mano en las cuatro: a qué ficha lleva cada tipo.

import { useCallback, useMemo, type MouseEvent, type ReactNode } from 'react';
import type { Navigate } from '../../../app/router';
import type { SelectableItem } from '../../../domain/viewModels/SelectionViewModel';
import { useItemContextMenu } from '../controls/useItemContextMenu';
import { useSelectionMode } from '../controls/useSelectionMode';

type CardKind = 'show' | 'movie' | 'season' | 'episode' | 'collection';

/** Lo que hace falta del item para navegar a su ficha y para encolarlo. */
export type CardItem = {
    id: string;
    title: string;
    kind: CardKind;
    year?: number | string;
    poster?: string;
    watchedKey?: string;
    /** Navegación específica de season/episode */
    showId?: string;
    seasonN?: number;
    epN?: number;
    nextEpisodeId?: string;
    queueSubtitle?: string;
    queuePoster?: string;
    onOpen?: () => void;
};

export type CardInteractions = {
    onClick: () => void;
    selecting: boolean;
    selected: boolean;
    onContextMenu: (e: MouseEvent) => void;
    /** Hay que pintarlo dentro de la tarjeta para que el menú exista. */
    contextMenu: ReactNode;
};

export function useCardInteractions(item: CardItem, navigate: Navigate): CardInteractions {
    // Campos sueltos, no el objeto `item`: las tarjetas lo reconstruyen en
    // cada render y un `selectable` nuevo anularía el `React.memo` de la card
    // (el `onClick` de selección depende de él y cambiaba de identidad).
    const { id, title, kind, poster, year, watchedKey } = item;
    const selectable = useMemo<SelectableItem>(
        () => ({ id, title, kind, poster, year, watchedKey }),
        [id, title, kind, poster, year, watchedKey]
    );

    const { onOpen: onOpenProp, showId, seasonN, epN } = item;
    const onOpen = useCallback(() => {
        if (onOpenProp) {
            onOpenProp();
            return;
        }
        if (kind === 'show') {
            navigate({ page: 'show', showId: id });
        } else if (kind === 'movie') {
            navigate({ page: 'movie', movieId: id });
        } else if (kind === 'season' && showId && seasonN != null) {
            navigate({ page: 'season', showId, seasonN });
        } else if (kind === 'episode' && showId && seasonN != null && epN != null) {
            navigate({ page: 'episode', showId, seasonN, epN });
        } else if (kind === 'collection') {
            navigate({ page: 'list', kind: 'collection', listId: id });
        }
    }, [onOpenProp, kind, id, showId, seasonN, epN, navigate]);

    const sel = useSelectionMode(selectable, onOpen);

    const ctx = useItemContextMenu({
        id,
        type: kind,
        itemTitle: title,
        nextEpisodeId: item.nextEpisodeId,
        queueSubtitle: item.queueSubtitle ?? (year ? String(year) : undefined),
        queuePoster: item.queuePoster ?? poster,
        selectable
    });

    return useMemo(() => ({
        onClick: sel.onClick,
        selecting: sel.selecting,
        selected: sel.selected,
        onContextMenu: ctx.onContextMenu,
        contextMenu: ctx.menu
    }), [sel.onClick, sel.selecting, sel.selected, ctx.onContextMenu, ctx.menu]);
}
