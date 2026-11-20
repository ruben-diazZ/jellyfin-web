// M3 theme VM: signals consumed by MobileThemeProvider to apply CSS custom properties.

import { computed, signal } from '@preact/signals-core';

import {
    getServerThemePrefs,
    saveServerThemePrefs,
    type ServerThemePrefs
} from '../../data/api/theme';
import {
    isSeedColor,
    isThemeMode,
    THEME_STORE,
    type SeedSource,
    type ThemeMode,
    type ThemePrefs
} from '../../data/stores/themeStore';

export type { SeedSource, ThemeMode };

type Store = Pick<typeof THEME_STORE, 'load' | 'save'>;
type SyncApi = {
    get: () => Promise<ServerThemePrefs | null>;
    save: (theme: { mode: string; seed: string | null }) => Promise<void>;
};

const DEFAULT_SYNC: SyncApi = { get: getServerThemePrefs, save: saveServerThemePrefs };

export class ThemeViewModel {
    mode = signal<ThemeMode>('dark');
    systemDark = signal(true);
    seed = signal<string | null>(null);
    seedSource = signal<SeedSource>('auto');

    /** Effective scheme (system, dark, or light) applied by provider. */
    scheme = computed<'dark' | 'light'>(() => (
        this.mode.value === 'system' ?
            (this.systemDark.value ? 'dark' : 'light') :
            this.mode.value
    ));

    constructor(
        private store: Store = THEME_STORE,
        private sync: SyncApi = DEFAULT_SYNC
    ) {
        const prefs = store.load();
        this.mode.value = prefs.mode;
        this.seed.value = prefs.seed;
        this.seedSource.value = prefs.seedSource;
    }

    /** User override; persisted locally and synced to server. */
    setMode(mode: ThemeMode) {
        if (!isThemeMode(mode) || mode === this.mode.value) return;
        this.mode.value = mode;
        this.persist(true);
    }

    /** Manual seed from Settings; null restores auto dynamic color. Synced to server. */
    setSeed(seed: string | null) {
        if (seed !== null && !isSeedColor(seed)) return;
        const normalized = seed ? seed.toLowerCase() : null;
        const source: SeedSource = normalized ? 'manual' : 'auto';
        if (normalized === this.seed.value && source === this.seedSource.value) return;
        this.seed.value = normalized;
        this.seedSource.value = source;
        this.persist(true);
    }

    /** Auto seed from visible backdrop; local only (no server post on hero rotation); ignored if manual. */
    applyDynamicSeed(seed: string) {
        if (this.seedSource.value === 'manual') return;
        if (!isSeedColor(seed)) return;
        const normalized = seed.toLowerCase();
        if (normalized === this.seed.value) return;
        this.seed.value = normalized;
        this.persist(false);
    }

    /** Fetch and apply server-saved theme preference. */
    async pullFromServer(): Promise<void> {
        try {
            const remote = await this.sync.get();
            if (!remote) return;
            if (isThemeMode(remote.mode)) this.mode.value = remote.mode;
            if (isSeedColor(remote.seed)) {
                this.seed.value = remote.seed.toLowerCase();
                this.seedSource.value = 'manual';
            }
            this.persist(false);
        } catch {
            // Offline or no server pref: use local copy.
        }
    }

    private persist(push: boolean) {
        const prefs: ThemePrefs = {
            mode: this.mode.value,
            seed: this.seed.value,
            seedSource: this.seedSource.value
        };
        this.store.save(prefs);
        if (push) {
            this.sync.save({ mode: prefs.mode, seed: prefs.seed }).catch(() => {
                // Offline: localStorage has preference.
            });
        }
    }
}

export const themeVM = new ThemeViewModel();
