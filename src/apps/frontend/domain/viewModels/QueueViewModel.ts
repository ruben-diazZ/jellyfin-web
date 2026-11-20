// Playback queue managed from queueStore (localStorage), exposed as signal with reorder rules.
// MVVM: This class does not import React or presentation layer modules.

import { signal } from '@preact/signals-core';

import { QUEUE, type QueueEntry } from '../../data/stores/queueStore';

export type { QueueEntry };

export class QueueViewModel {
    items = signal<QueueEntry[]>(QUEUE.all());

    // Sync queue with store and cross-tab changes (storage event covers other tabs).
    start(): () => void {
        const sync = () => { this.items.value = QUEUE.all(); };
        sync();
        window.addEventListener(QUEUE.event, sync);
        // Storage event fires only in other tabs; covers what QUEUE.event doesn't.
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener(QUEUE.event, sync);
            window.removeEventListener('storage', sync);
        };
    }

    enqueue = (entry: QueueEntry) => { QUEUE.enqueue(entry); };
    playNext = (entry: QueueEntry) => { QUEUE.playNext(entry); };
    remove = (itemId: string) => { QUEUE.remove(itemId); };
    clear = () => { QUEUE.clear(); };
    takeNext = (): QueueEntry | null => QUEUE.takeNext();

    // Move entry up one position (no-op if already first).
    moveUp = (itemId: string) => {
        const index = this.indexOf(itemId);
        if (index > 0) QUEUE.move(index, index - 1);
    };

    // Move entry down one position (no-op if already last).
    moveDown = (itemId: string) => {
        const index = this.indexOf(itemId);
        if (index >= 0 && index < this.items.value.length - 1) QUEUE.move(index, index + 1);
    };

    // Remove entry from queue and return for playback; prior entries remain (user skipped, not removed).
    takeFor = (itemId: string): QueueEntry | null => {
        const entry = this.items.value.find((e) => e.itemId === itemId) ?? null;
        if (entry) QUEUE.remove(itemId);
        return entry;
    };

    private indexOf(itemId: string): number {
        return this.items.value.findIndex((e) => e.itemId === itemId);
    }
}

export const queueVM = new QueueViewModel();
