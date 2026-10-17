// ViewModel para la reproducción de trailers automáticos en el Hero de la Home.
// Gestiona la máquina de estados (idle -> transitioning -> playing), temporizadores,
// precarga diferida (lazy), visibilidad en pantalla y silenciamiento.
// Regla MVVM: esta clase no importa React ni nada de presentation/.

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
    // Los trailers arrancan silenciados: el navegador bloquea el autoplay con
    // sonido y, aunque no lo hiciera, no se debe sonar sin que el usuario lo
    // pida. Solo se desilencia si lo tiene pedido en los ajustes.
    readonly isMuted = signal<boolean>(true);
    readonly isPaused = signal<boolean>(false);
    readonly hasTrailer = signal<boolean>(false);
    readonly activeSlideId = signal<string | null>(null);
    /** Ajuste del usuario: si está apagado no se reproduce ningún tráiler. */
    readonly autoplayEnabled = signal<boolean>(true);
    /** Ajuste del usuario: sonido de los tráilers. */
    readonly trailerAudioEnabled = signal<boolean>(true);

    private transitionDurationMs: number;

    private transitionTimer: ReturnType<typeof setTimeout> | null = null;
    private currentResolutionId: string | null = null;
    private currentSlide: SlideTarget | null = null;

    // La pausa tiene dos motivos independientes: el hero fuera de pantalla y el
    // usuario pulsando el vídeo. Se combinan para no pisarse.
    private offscreen = false;
    private userPaused = false;
    // Pulsó el hero mientras aún se resolvía la fuente: arrancamos al tenerla.
    private manualStartRequested = false;

    private readonly onPrefsChanged = (e: Event) => {
        const detail = (e as CustomEvent<TrailerPrefs>).detail;
        this.applyPreferences(detail ?? getTrailerPrefs());
    };

    constructor(
        private api: ApiService,
        options: { transitionDurationMs?: number } = {}
    ) {
        this.transitionDurationMs = options.transitionDurationMs ?? DEFAULT_TRANSITION_DURATION_MS;

        // Sincrónico a propósito: los ajustes se leen de localStorage y el
        // ViewModel ya nace con ellos. `isMuted` no se toca hasta que hay un
        // slide, así que un tráiler nunca empieza sonando por sorpresa.
        const prefs = getTrailerPrefs();
        this.autoplayEnabled.value = prefs.autoplay;
        this.trailerAudioEnabled.value = prefs.audio;

        if (typeof window !== 'undefined') {
            window.addEventListener(TRAILER_PREFS_EVENT, this.onPrefsChanged);
        }
    }

    /** Aplica un cambio de ajustes en caliente (sin recargar). */
    private applyPreferences(prefs: TrailerPrefs): void {
        const wasAutoplayEnabled = this.autoplayEnabled.value;
        this.autoplayEnabled.value = prefs.autoplay;
        this.trailerAudioEnabled.value = prefs.audio;
        this.isMuted.value = !prefs.audio;

        if (!prefs.autoplay) {
            // Apagar el ajuste mientras corre un tráiler debe devolver la
            // imagen fija ya, no esperar al siguiente slide.
            this.currentResolutionId = null;
            this.reset();
            this.trailerSource.value = null;
            this.hasTrailer.value = false;
        } else if (!wasAutoplayEnabled && this.currentSlide) {
            // Si se acaba de activar, el slide actual puede no haber programado
            // nada: se vuelve a arrancar su ciclo desde cero.
            this.onSlideChanged(this.currentSlide);
        }
    }

    /**
     * Invocado cuando cambia el slide activo en el Hero.
     * Cancela temporizadores previos, reinicia el estado a 'idle' e inicia
     * la precarga diferida y el temporizador si el contenido tiene trailer.
     */
    onSlideChanged(slide: SlideTarget | undefined): void {
        this.clearTimers();
        this.state.value = 'idle';
        this.manualStartRequested = false;
        this.userPaused = false;
        this.syncPaused();
        this.currentSlide = slide ?? null;

        // Siempre muteado al arrancar: el navegador bloquea autoplay con sonido
        // y el usuario no espera ruido al cambiar de slide.
        this.isMuted.value = true;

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

        // Comprobamos si tiene trailer local declarado o potencial
        const declaredTrailer = slide.hasTrailer
            || (slide.localTrailerCount != null && slide.localTrailerCount > 0);

        this.hasTrailer.value = declaredTrailer;
        this.trailerSource.value = null;

        if (!declaredTrailer) {
            return;
        }

        // Precarga lazy: resolvemos la fuente en background para tenerla lista
        // cuando el usuario pulse. No hay autoplay: el tráiler solo arranca
        // si el usuario toca el hero.
        void this.api.trailers.resolveTrailerSource({
            id: slideId,
            localTrailerCount: slide.localTrailerCount
        }).then((source) => {
            if (this.currentResolutionId !== slideId) return;

            if (source) {
                this.trailerSource.value = source;
                this.hasTrailer.value = true;
                // Si el usuario pulsó mientras se resolvía la fuente, arrancamos ahora.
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

    /**
     * Pausa o reanuda la reproducción según el Hero esté visible en el viewport.
     * Permite ahorrar CPU y batería cuando el usuario hace scroll hacia la biblioteca.
     */
    onHeroOffscreen(isOffscreen: boolean): void {
        this.offscreen = isOffscreen;
        this.syncPaused();
    }

    /**
     * Pausa o reanuda el trailer a petición del usuario (clic sobre el vídeo).
     * Con el tráiler ya descartado, un toque lo vuelve a poner en marcha.
     */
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

    /** La pausa efectiva es la suma de sus dos motivos. */
    private syncPaused(): void {
        this.isPaused.value = this.offscreen || this.userPaused;
    }

    /**
     * Fallback ante fallo de carga o reproducción de vídeo.
     * Revierte suavemente al estado estático original.
     */
    onError(err?: unknown): void {
        logger.debug('[HeroTrailerVM] Fallo en reproducción de trailer, revirtiendo a idle:', err);
        this.clearTimers();
        this.state.value = 'idle';
        this.userPaused = false;
        this.manualStartRequested = false;
        this.syncPaused();
    }

    /** Alterna el estado de silencio del trailer. */
    toggleMute(): void {
        this.isMuted.value = !this.isMuted.value;
    }

    /** Establece explícitamente el estado de silencio. */
    setMuted(muted: boolean): void {
        this.isMuted.value = muted;
    }

    /** Guarda el ajuste de reproducción automática. */
    setAutoplayEnabled(enabled: boolean): void {
        setTrailerPrefs({ autoplay: enabled });
    }

    /** Guarda el ajuste de sonido de los tráilers. */
    setTrailerAudioEnabled(enabled: boolean): void {
        setTrailerPrefs({ audio: enabled });
    }

    /** Reinicia inmediatamente el estado a idle. */
    reset(): void {
        this.clearTimers();
        this.state.value = 'idle';
        this.userPaused = false;
        this.manualStartRequested = false;
        this.syncPaused();
    }

    /** Cancela temporizadores en vuelo. */
    private clearTimers(): void {
        if (this.transitionTimer) {
            clearTimeout(this.transitionTimer);
            this.transitionTimer = null;
        }
    }

    /** Limpia recursos y suscripciones. */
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
