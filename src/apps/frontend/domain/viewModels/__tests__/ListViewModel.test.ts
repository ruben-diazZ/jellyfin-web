import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ListViewModel } from '../ListViewModel';
import {
    getCollectionAncestors,
    getCollectionItems,
    getPlaylistItems,
    type PlaylistItem
} from '../../../data/api';
import { displayItems } from '../../../data/stores/listsStore';

vi.mock('../../../data/api', () => ({
    getPlaylistItems: vi.fn(),
    getCollectionItems: vi.fn(),
    getCollectionAncestors: vi.fn()
}));

vi.mock('../../../data/stores/listsStore', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../data/stores/listsStore')>();
    return { ...actual, displayItems: vi.fn(actual.displayItems) };
});

const item = { id: 'i1', title: 'Uno', kind: 'movie' } as PlaylistItem;

describe('ListViewModel', () => {
    let vm: ListViewModel;

    beforeEach(() => {
        vi.clearAllMocks();
        vm = new ListViewModel();
    });

    it('starts without items and not loading', () => {
        expect(vm.items.value).toBeNull();
        expect(vm.ancestors.value).toEqual([]);
        expect(vm.error.value).toBeNull();
        expect(vm.loading.value).toBe(false);
    });

    it('loads a playlist through displayItems and without ancestors', async () => {
        vi.mocked(getPlaylistItems).mockResolvedValue([item]);

        await vm.load('playlist', 'p1');

        expect(getPlaylistItems).toHaveBeenCalledWith('p1');
        expect(displayItems).toHaveBeenCalledWith('playlist', [item]);
        expect(getCollectionAncestors).not.toHaveBeenCalled();
        expect(vm.items.value).toEqual([item]);
        expect(vm.ancestors.value).toEqual([]);
        expect(vm.error.value).toBeNull();
        expect(vm.loading.value).toBe(false);
    });

    it('loads a collection with its ancestors', async () => {
        const ancestors = [{ id: 'root', name: 'Saga' }];
        vi.mocked(getCollectionItems).mockResolvedValue([item]);
        vi.mocked(getCollectionAncestors).mockResolvedValue(ancestors);

        await vm.load('collection', 'c1');

        expect(getCollectionItems).toHaveBeenCalledWith('c1');
        expect(getCollectionAncestors).toHaveBeenCalledWith('c1');
        expect(vm.items.value).toEqual([item]);
        expect(vm.ancestors.value).toEqual(ancestors);
    });

    it('exposes the error and leaves items empty when the request fails', async () => {
        vi.mocked(getPlaylistItems).mockRejectedValue(new Error('sin sesión'));

        await vm.load('playlist', 'p1');

        expect(vm.error.value).toBe('sin sesión');
        expect(vm.items.value).toBeNull();
        expect(vm.loading.value).toBe(false);
    });

    it('ignores a stale response when another list is opened meanwhile', async () => {
        let resolveFirst: (items: PlaylistItem[]) => void = () => {};
        vi.mocked(getPlaylistItems)
            .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
            .mockResolvedValueOnce([{ ...item, id: 'i2' }]);

        const first = vm.load('playlist', 'p1');
        await vm.load('playlist', 'p2');
        resolveFirst([item]);
        await first;

        expect(vm.items.value).toEqual([{ ...item, id: 'i2' }]);
    });
});
