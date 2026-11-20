// Media Session: controles del sistema (pantalla bloqueo, PiP, teclas multimedia).
// Entra en try/catch: cada navegador soporta un subconjunto distinto.

/** Lo que la sesión del sistema necesita saber y poder pedirle al reproductor. */
export type MediaSessionHost = {
    title(): string;
    /** Carátulas para la notificación, por tamaño. */
    artwork(): MediaImage[];
    paused(): boolean;
    /** Posición actual, o null si aún no hay duración fiable. */
    position(): MediaPositionState | null;
    play(): void;
    pause(): void;
    seekBy(delta: number): void;
    seekTo(seconds: number): void;
};

const ACTIONS: MediaSessionAction[] = [
    'play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'nexttrack'
];

/** Salto por defecto cuando el sistema no dice cuánto. */
const DEFAULT_SEEK_OFFSET = 10;

/** Throttle de setPositionState: ~1 Hz (el navegador rechaza más rápido). */
const POSITION_MIN_MS = 1000;

export class MediaSessionBinding {
    private active = false;
    private lastPositionAt = 0; // Timestamp del último setPositionState.
    private nextTrack: (() => void) | null = null; // Handler del botón «siguiente».

    constructor(private host: MediaSessionHost) {}

    /** Publica item y engancha handlers del sistema. */
    start() {
        if (!('mediaSession' in navigator)) return;
        const ms = navigator.mediaSession;

        try {
            ms.metadata = new MediaMetadata({
                title: this.host.title() || 'Jellyfin',
                artwork: this.host.artwork()
            });
        } catch { /* MediaMetadata no disponible. */ }

        this.set('play', () => this.host.play());
        this.set('pause', () => this.host.pause());
        this.set('seekbackward', (d) => this.host.seekBy(-(d.seekOffset ?? DEFAULT_SEEK_OFFSET)));
        this.set('seekforward', (d) => this.host.seekBy(d.seekOffset ?? DEFAULT_SEEK_OFFSET));
        this.set('seekto', (d) => {
            if (d.seekTime != null) this.host.seekTo(d.seekTime);
        });

        this.active = true;
        this.lastPositionAt = 0;
        this.syncPlayback();
        this.syncPosition({ immediate: true });
        this.publishNextTrack();
    }

    private set(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
        try {
            navigator.mediaSession.setActionHandler(action, handler);
        } catch { /* Acción no soportada. */ }
    }

    /** Fija handler para el botón «siguiente» (null = oculta el botón). */
    setNextTrack(handler: (() => void) | null) {
        this.nextTrack = handler;
        this.publishNextTrack();
    }

    private publishNextTrack() {
        if (!this.active) return;
        const handler = this.nextTrack;
        this.set('nexttrack', handler ? () => handler() : null);
    }

    /** Actualiza el estado play/pausa del sistema. */
    syncPlayback() {
        if (!this.active) return;
        navigator.mediaSession.playbackState = this.host.paused() ? 'paused' : 'playing';
    }

    /** Alimenta barra de progreso; `immediate` salta el throttle. */
    syncPosition({ immediate = false }: { immediate?: boolean } = {}) {
        if (!this.active) return;
        const now = Date.now();
        if (!immediate && now - this.lastPositionAt < POSITION_MIN_MS) return;
        const ms = navigator.mediaSession;
        if (typeof ms.setPositionState !== 'function') return;
        const state = this.host.position();
        if (!state) return;
        this.lastPositionAt = now;
        try {
            ms.setPositionState(state);
        } catch { /* Valores inválidos durante cambio de fuente. */ }
    }

    /** Limpia el item del sistema. */
    stop() {
        if (!this.active) return;
        this.active = false;
        // Suelta el handler para que la siguiente View lo fije.
        this.nextTrack = null;
        const ms = navigator.mediaSession;
        ms.metadata = null;
        ms.playbackState = 'none';
        for (const action of ACTIONS) {
            this.set(action, null);
        }
    }
}
