// Aggregates scheduled tasks and item refreshes into single active list (from two separate API sources).

import { computed, signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import type { BackgroundTask } from '../../data/api/tasks';

/** Remove stuck refresh (server didn't report 100% completion). */
const ITEM_TIMEOUT_MS = 5 * 60 * 1000;

/** Keep completion status visible for user feedback before removal. */
const DONE_VISIBLE_MS = 2500;

export class TasksViewModel {
    private scheduled = signal<BackgroundTask[]>([]);
    private items = signal<BackgroundTask[]>([]);

    /** All running tasks (scheduled + item refreshes). */
    active = computed<BackgroundTask[]>(() => [...this.scheduled.value, ...this.items.value]);

    private started = false;
    private timers = new Map<string, ReturnType<typeof setTimeout>>();

    private cleanups: (() => void)[] = [];

    constructor(private api: ApiService) {}

    /** Subscribe to task sources (scheduled + item refresh); idempotent. */
    start(): void {
        if (this.started || typeof window === 'undefined') return;
        this.started = true;

        void this.api.tasks.getRunningTasks()
            .then((tasks) => { this.scheduled.value = tasks; })
            .catch(() => { /* no tasks to show (normal case) */ });

        this.cleanups.push(
            this.api.tasks.watchScheduledTasks((tasks) => { this.scheduled.value = tasks; }),
            this.api.tasks.watchItemRefresh((itemId, percent) => {
                if (percent >= 100) this.completeItem(itemId);
                else this.updateItem(itemId, percent);
            }),
            this.api.tasks.watchLibraryChanged(() => {
                const pending = this.items.peek().filter((t) => !t.completed);
                for (const t of pending) this.completeItem(t.id);
            })
        );
    }

    /** Clean up active listeners and timers. */
    stop(): void {
        for (const cleanup of this.cleanups) {
            cleanup();
        }
        this.cleanups = [];
        for (const timer of this.timers.values()) {
            clearTimeout(timer);
        }
        this.timers.clear();
        this.started = false;
    }

    /** Record a refresh request to show feedback immediately (indeterminate progress until first update). */
    expect(itemId: string, name: string): void {
        const existing = this.items.peek().find((t) => t.id === itemId);
        this.upsert({ id: itemId, name, progress: existing?.progress ?? null });
        this.armTimeout(itemId);
    }

    /** Update refresh progress; show unsolicited refreshes with no name; treat 0% as indeterminate. */
    private updateItem(itemId: string, percent: number): void {
        const known = this.items.peek().find((t) => t.id === itemId);
        const progress = percent > 0 ? percent : null;
        this.upsert({ id: itemId, name: known?.name ?? '', progress });
        this.armTimeout(itemId);
    }

    /** Mark item complete (show checkmark, then remove). Used for RefreshProgress 100% and LibraryChanged. */
    private completeItem(itemId: string): void {
        const task = this.items.peek().find((t) => t.id === itemId);
        const name = task?.name ?? '';
        this.clearTimeout(itemId);
        this.upsert({ id: itemId, name, progress: 100, completed: true });
        this.timers.set(itemId, setTimeout(() => this.dropItem(itemId), DONE_VISIBLE_MS));
    }

    private upsert(task: BackgroundTask): void {
        const rest = this.items.peek().filter((t) => t.id !== task.id);
        this.items.value = [...rest, task];
    }

    private dropItem(itemId: string): void {
        this.clearTimeout(itemId);
        this.items.value = this.items.peek().filter((t) => t.id !== itemId);
    }

    private armTimeout(itemId: string): void {
        this.clearTimeout(itemId);
        this.timers.set(itemId, setTimeout(() => this.dropItem(itemId), ITEM_TIMEOUT_MS));
    }

    private clearTimeout(itemId: string): void {
        const timer = this.timers.get(itemId);
        if (timer) clearTimeout(timer);
        this.timers.delete(itemId);
    }
}

export const tasksVM = new TasksViewModel(apiService);
