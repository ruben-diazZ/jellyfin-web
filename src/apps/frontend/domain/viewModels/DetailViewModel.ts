// Base class for detail views (shows, movies). Shared state and mutation subscription.
// MVVM rule: no React imports.

import { signal, type Signal } from '@preact/signals-core';
import type { ApiService } from '../../data/api/ApiService';
import { LoadableViewModel } from './LoadableViewModel';
import { mutationOnLoad } from './utils/mutationSubscription';

export abstract class DetailViewModel<T extends { id: string }> extends LoadableViewModel {
    item: Signal<T | null> = signal<T | null>(null);
    gone = signal<string | null>(null); // ID of deleted item (view unmounts).

    private ensureSubscribed: () => void;

    constructor(protected api: ApiService) {
        super({ loadsOnMount: false });

        this.ensureSubscribed = mutationOnLoad(({ itemId, deleted }) => {
            const current = this.item.value;
            if (!current) return;
            if (itemId && !this.belongsToItem(current, itemId)) return;
            if (deleted && (itemId === current.id || !itemId)) {
                this.item.value = null;
                this.error.value = null;
                this.gone.value = current.id;
                return;
            }
            void this.load(current.id, true);
        });
    }

    // Returns item only if ID matches request.
    itemFor(id: string): T | null {
        const it = this.item.value;
        return it && it.id === id ? it : null;
    }

    protected abstract fetchItem(id: string): Promise<T>;
    protected abstract belongsToItem(current: T, itemId: string): boolean;

    // Optional sync proto data (e.g., PROTO_DATA).
    protected getInitialProto?(id: string): T | undefined;

    // Allow subclass to decide cache reuse.
    protected canReuseCached?(cached: T, id: string, force: boolean): boolean;

    async load(id: string, force = false): Promise<void> {
        this.subscribeToMutations();
        const cached = this.item.value;
        const proto = this.getInitialProto?.(id);

        if (cached && this.canReuseCached?.(cached, id, force)) {
            return;
        }

        if (cached?.id !== id) {
            this.error.value = null;
        }

        if (proto) {
            this.item.value = proto;
            this.loading.value = false;
            this.error.value = null;
        } else if (cached?.id !== id) {
            this.item.value = null;
            this.loading.value = true;
        }

        await this.guarded(async (isLatest) => {
            const result = await this.fetchItem(id);

            if (!isLatest()) return;
            this.gone.value = null;
            this.item.value = result;
            this.loading.value = false;
            this.error.value = null;
        }, (e) => {
            if (proto || (cached && cached.id === id)) return false;
            this.error.value = e.message;
        });
    }

    protected subscribeToMutations(): void {
        this.ensureSubscribed();
    }
}
