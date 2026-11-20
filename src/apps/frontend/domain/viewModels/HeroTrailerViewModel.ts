// Hero trailer autoplay: state machine (idle → transitioning → playing), lazy loading, visibility, muting.
// MVVM rule: no React imports.

import { signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import type { TrailerSource } from '../../data/api/trailers';
export type { TrailerSource };
import {
    getTrailerPrefs, setTrailerPrefs, TRAILER_PREFS_EVENT, type TrailerPrefs
} from '../../data/stores/trailerPrefs';
import { logger } from '../../shared/logger';

export type HeroTrailerState = 'idle' | 'transitioning' | 'playing';

const DEFAULT_TRANSITION_DURATION_MS = 550;

type SlideTarget = { id: string; hasTrailer?: boolean; localTrailerCount?: number };

export class HeroTrailerViewModel {
    readonly state = signal<HeroTrailerState>('idle');
    readonly trailerSource = signal<TrailerSource | null>(null);
    readonly isMuted = signal<boolean>(true); // Muted by default (browser autoplay policy).
    readonly isPaused = signal<boolean>(false);
    readonly hasTrailer = signal<boolean>(false);
    readonly activeSlideId = signal<string | null>(null);
    readonly autoplayEnabled = signal<boolean>(true); // User setting: enable/disable autoplay.
    readonly trailerAudioEnabled = signal<boolean>(true); // User setting: trailer audio on/off.

    private transitionDurationMs: number;

    private transitionTimer: ReturnType<typeof setTimeout> | null = null;
    private currentResolutionId: string | null = null;
    private currentSlide: SlideTarget | null = null;

    // Pause reasons: offscreen OR user action (combined via syncPaused).
    private offscreen = false;
    private userPaused = false;
    private manualStartRequested = false; // User clicked during resolution.

    private readonly onPrefsChanged = (e: Event) => {
        const detail = (e as CustomEvent<TrailerPrefs>).detail;
        this.applyPreferences(detail ?? getTrailerPrefs());
    };

    constructor(
        private api: ApiService,
        options: { transitionDurationMs?: number } = {}
    ) {
        this.transitionDurationMs = options.transitionDurationMs ?? DEFAULT_TRANSITION_DURATION_MS;

        // Sync load from localStorage; isMuted stays true until slide change.
        const prefs = getTrailerPrefs();
        this.autoplayEnabled.value = prefs.autoplay;
        this.trailerAudioEnabled.value = prefs.audio;

        if (typeof window !== 'undefined') {
            window.addEventListener(TRAILER_PREFS_EVENT, this.onPrefsChanged);
        }
    }

    // Apply settings changes without reload.
    private applyPreferences(prefs: TrailerPrefs): void {
        const wasAutoplayEnabled = this.autoplayEnabled.value;
        this.autoplayEnabled.value = prefs.autoplay;
        this.trailerAudioEnabled.value = prefs.audio;
        this.isMuted.value = !prefs.audio;

        if (!prefs.autoplay) {
            // Stop immediately when disabled.
            this.currentResolutionId = null;
            this.reset();
            this.trailerSource.value = null;
            this.hasTrailer.value = false;
        } else if (!wasAutoplayEnabled && this.currentSlide) {
            // Restart current slide when enabling.
            this.onSlideChanged(this.currentSlide);
        }
    }

    // Handle slide change: clear timers and reset state.
    onSlideChanged(slide: SlideTarget | undefined): void {
        this.clearTimers();
        this.state.value = 'idle';
        this.manualStartRequested = false;
        this.userPaused = false;
        this.syncPaused();
        this.currentSlide = slide ?? null;

        this.isMuted.value = !this.trailerAudioEnabled.value;

        if (!slide?.id) {
            this.activeSlideId.value = null;
            this.hasTrailer.value = false;
            this.trailerSource.value = null;
            this.currentResolutionId = null;
            return;
        }

        const slideId = slide.id;
        this.activeSlideId.value = slideId;
        this.currentResolutionId = slideId;

        // Con los tráilers desactivados no se resuelve ni se precarga nada.
        if (!this.autoplayEnabled.value) {
            this.hasTrailer.value = false;
            this.trailerSource.value = null;
            return;
        }

        // Check for local or declared trailer.
        const declaredTrailer = slide.hasTrailer
            || (slide.localTrailerCount != null && slide.localTrailerCount > 0);

        this.hasTrailer.value = declaredTrailer;
        this.trailerSource.value = null;

        if (!declaredTrailer) {
            return;
        }

        // Lazy load: resolve in background, start only on user tap.
        void this.api.trailers.resolveTrailerSource({
            id: slideId,
            localTrailerCount: slide.localTrailerCount
        }).then((source) => {
            if (this.currentResolutionId !== slideId) return;

            if (source) {
                this.trailerSource.value = source;
                this.hasTrailer.value = true;
                // Start if user tapped while resolving.
                if (this.manualStartRequested && this.state.value === 'idle') {
                    this.startTransition();
                }
            } else {
                this.hasTrailer.value = false;
                this.trailerSource.value = null;
            }
        }).catch((err) => {
            if (this.currentResolutionId === slideId) {
                logger.debug('[HeroTrailerVM] Error resolviendo trailer:', err);
                this.hasTrailer.value = false;
                this.trailerSource.value = null;
            }
        });
    }

    private startTransition(): void {
        if (!this.autoplayEnabled.value) return;
        this.manualStartRequested = false;
        this.state.value = 'transitioning';
        if (this.transitionTimer) clearTimeout(this.transitionTimer);

        this.transitionTimer = setTimeout(() => {
            if (this.state.value === 'transitioning') {
                this.state.value = 'playing';
            }
        }, this.transitionDurationMs);
    }

    // Pause when hero leaves viewport (save CPU/battery).
    onHeroOffscreen(isOffscreen: boolean): void {
        this.offscreen = isOffscreen;
        this.syncPaused();
    }

    // Toggle user pause (or restart from idle).
    togglePause(): void {
        if (!this.autoplayEnabled.value) return;

        if (this.state.value === 'idle') {
            if (!this.hasTrailer.value && !this.trailerSource.value) return;
            if (this.trailerSource.value) {
                this.startTransition();
            } else {
                this.manualStartRequested = true;
            }
            return;
        }

        this.userPaused = !this.userPaused;
        this.syncPaused();
    }

    // Effective pause is offscreen OR userPaused.
    private syncPaused(): void {
        this.isPaused.value = this.offscreen || this.userPaused;
    }

    // Handle load/playback errors; revert to idle.
    onError(err?: unknown): void {
        logger.debug('[HeroTrailerVM] Fallo en reproducción de trailer, revirtiendo a idle:', err);
        this.clearTimers();
        this.state.value = 'idle';
        this.userPaused = false;
        this.manualStartRequested = false;
        this.syncPaused();
    }

    // Toggle mute.
    toggleMute(): void {
        this.isMuted.value = !this.isMuted.value;
    }

    // Set mute state explicitly.
    setMuted(muted: boolean): void {
        this.isMuted.value = muted;
    }

    // Save autoplay setting.
    setAutoplayEnabled(enabled: boolean): void {
        setTrailerPrefs({ autoplay: enabled });
    }

    // Save trailer audio setting.
    setTrailerAudioEnabled(enabled: boolean): void {
        setTrailerPrefs({ audio: enabled });
    }

    // Reset to idle immediately.
    reset(): void {
        this.clearTimers();
        this.state.value = 'idle';
        this.userPaused = false;
        this.manualStartRequested = false;
        this.syncPaused();
    }

    // Cancel in-flight timers.
    private clearTimers(): void {
        if (this.transitionTimer) {
            clearTimeout(this.transitionTimer);
            this.transitionTimer = null;
        }
    }

    // Clean up resources and listeners.
    dispose(): void {
        this.clearTimers();
        this.currentResolutionId = null;
        this.state.value = 'idle';
        this.trailerSource.value = null;
        if (typeof window !== 'undefined') {
            window.removeEventListener(TRAILER_PREFS_EVENT, this.onPrefsChanged);
        }
    }
}

export const heroTrailerVM = new HeroTrailerViewModel(apiService);
