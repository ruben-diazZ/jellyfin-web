// Idiomas recordados por título (serie o película).
// «Título» = serie en episodios. Se consulta antes de PlaybackInfo.
// Persistida: el VM solo pregunta qué pistas usar.

import { signal } from '@preact/signals-core';
import { preferredTrackIndices, type PlaybackContext } from '../../data/api/playbackContext';
import {
    clearTitleLanguagePref, countTitleLanguagePrefs, getTitleLanguagePref,
    setTitleLanguagePref, type TitleLanguagePref
} from '../../data/stores/languagePrefs';

export class TitlePreferences {
    /** Idiomas recordados (null = sin tocar). */
    readonly pref = signal<TitleLanguagePref | null>(null);

    /** Item actual es episodio (preferencia de serie). */
    readonly isSeries = signal(false);

    private titleId = ''; // Serie o película según el caso.

    constructor(private userId: () => string) {} // Prefs por cuenta.

    /** Reinicia al abrir item (aún desconocido). */
    reset(itemId: string): void {
        this.titleId = itemId;
        this.isSeries.value = false;
        this.pref.value = null;
    }

    /** Adopta contexto: fija título real y carga preferencias. */
    adopt(context: PlaybackContext): void {
        this.titleId = context.titleId;
        this.isSeries.value = context.isEpisode;
        this.pref.value = getTitleLanguagePref(this.userId(), context.titleId);
    }

    /** ¿Hay prefs de algún título? Decide si esperar al contexto. */
    hasAny(): boolean {
        return countTitleLanguagePrefs(this.userId()) > 0;
    }

    /** Índices de pista a usar (traducción: `preferredTrackIndices`). */
    tracksFor(context: PlaybackContext | null) {
        return preferredTrackIndices(this.pref.value, context);
    }

    /** Recuerda un idioma para este título (o para su serie). */
    remember(patch: TitleLanguagePref): void {
        if (!this.titleId) return;
        const userId = this.userId();
        setTitleLanguagePref(userId, this.titleId, patch);
        this.pref.value = getTitleLanguagePref(userId, this.titleId);
    }

    /** Olvida prefs: vuelve a usar preferencia global en próximas reproducciones. */
    clear = () => {
        if (!this.titleId) return;
        clearTitleLanguagePref(this.userId(), this.titleId);
        this.pref.value = null;
    };
}
