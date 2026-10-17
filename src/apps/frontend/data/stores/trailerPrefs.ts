// Preferencias de tráilers del hero, guardadas en este navegador.
//
// La `UserConfiguration` del servidor no tiene campos para esto: `PlayTrailerAudio`
// no existe en la API de Jellyfin y el POST lo descartaba en silencio, así que el
// ajuste parecía guardarse pero se perdía. Se guardan por navegador, igual que
// los ajustes de idioma del cliente legacy.

export type TrailerPrefs = {
    /** Reproducir tráilers automáticamente en el hero. */
    autoplay: boolean;
    /** Reproducirlos con sonido. */
    audio: boolean;
};

const KEY = 'jfp-trailer-prefs';
export const TRAILER_PREFS_EVENT = 'jfp-trailer-prefs-change';

/** Valores por defecto; función para devolver siempre una copia nueva. */
function defaultPrefs(): TrailerPrefs {
    return { autoplay: true, audio: true };
}

function sanitize(raw: unknown): TrailerPrefs {
    const fallback = defaultPrefs();
    const obj = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    return {
        autoplay: typeof obj.autoplay === 'boolean' ? obj.autoplay : fallback.autoplay,
        audio: typeof obj.audio === 'boolean' ? obj.audio : fallback.audio
    };
}

/** Preferencias vigentes; un localStorage corrupto cae a los valores por defecto. */
export function getTrailerPrefs(): TrailerPrefs {
    try {
        return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
        return defaultPrefs();
    }
}

/**
 * Guarda un parche parcial y avisa en el acto. El evento es lo que mantiene
 * sincronizado al ViewModel del hero aunque el ajuste se cambie desde Ajustes,
 * sin esperar a recargar ni a volver a la Home.
 */
export function setTrailerPrefs(patch: Partial<TrailerPrefs>): TrailerPrefs {
    const next = { ...getTrailerPrefs(), ...patch };
    try {
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
        // Cuota llena o modo privado: la preferencia no es crítica.
    }
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent<TrailerPrefs>(TRAILER_PREFS_EVENT, { detail: next }));
    }
    return next;
}
