// Puente entre las tarjetas y el modo selección.
//
// Con el modo activo una tarjeta deja de navegar y pasa a marcar/desmarcar.
// Vive aquí y no en cada tarjeta para que las tres rejillas (series,
// películas y resultados de búsqueda) se comporten igual.

import { useCallback, useMemo } from 'react';
import { useSignalSelector, useSignalValue } from '../../../domain/bridge/useViewModel';
import { selectionVM, type SelectableItem } from '../../../domain/viewModels/SelectionViewModel';

export function useSelectionMode(item: SelectableItem, navigate: () => void) {
    const selecting = useSignalValue(selectionVM.selecting);
    // Por id y no por la lista entera: `selected` se reemplaza en cada
    // marcado, y suscribirse a ella repintaba TODAS las tarjetas de la rejilla
    // por cada click. Aquí solo repinta la tarjeta cuyo booleano cambió.
    const selected = useSignalSelector(selectionVM.selectedIds, (ids) => ids.has(item.id));

    const onClick = useCallback(() => {
        if (selecting) selectionVM.toggle(item);
        else navigate();
    }, [selecting, item, navigate]);

    return useMemo(() => ({
        selecting,
        selected: selecting && selected,
        onClick
    }), [selecting, selected, onClick]);
}

/**
 * Selección desde un menú contextual: `isSelected` para pintar el check y
 * `select` para alternar. Si el item no es seleccionable no hace nada; con un
 * `onSelect` externo delega en él (así la tarjeta que abre el menú decide).
 * Compartido por `useItemActions` y `ListCardMenu`, que lo tenían duplicado.
 */
export function useSelectionToggle(item?: SelectableItem, onSelect?: () => void) {
    const isSelected = useSignalSelector(selectionVM.selectedIds, (ids) => (item ? ids.has(item.id) : false));

    const select = useCallback(() => {
        if (!item) return;
        if (onSelect) {
            onSelect();
        } else if (!selectionVM.selecting.value) {
            selectionVM.start(item);
        } else {
            selectionVM.toggle(item);
        }
    }, [item, onSelect]);

    return { isSelected, select };
}
