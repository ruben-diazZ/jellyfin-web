// «Siguiente episodio»: cuenta atrás sincronizada con la posición.
// Entra posición, sale progreso de la barra (0 → 1).

import { signal } from '@preact/signals-core';
import type { NextEpisode } from '../../data/api/playbackContext';
import { clamp } from '../../shared/math';

/** Ventana: sin créditos → últimos 25s; con créditos → desde su inicio. */
const WINDOW_SECONDS = 25;

/** Un outro que acaba a menos de esto del final cierra el episodio. */
const OUTRO_TAIL_SECONDS = 15;

export class AutoNextTracker {
    /** Episodio que viene después del actual, o null (película o final). */
    readonly next = signal<NextEpisode | null>(null);

    /** Progreso (0 → 1) o null si no hay siguiente. */
    readonly progress = signal<number | null>(null);

    /** El usuario ha cerrado el aviso: no vuelve en este episodio. */
    private dismissed = false;

    /** `outroStart()` devuelve inicio de créditos o null (desacoplado de SegmentTracker). */
    constructor(private outroStart: (duration: number, tail: number) => number | null) {}

    /** Instante en el que aparece el aviso. */
    startAt(duration: number): number {
        return this.outroStart(duration, OUTRO_TAIL_SECONDS) ?? duration - WINDOW_SECONDS;
    }

    /** Actualiza progreso para la posición actual. */
    syncTo(time: number, duration: number): void {
        if (!this.next.value || this.dismissed || duration <= 0) {
            this.hide();
            return;
        }
        const start = this.startAt(duration);
        if (time < start) {
            this.hide();
            return;
        }
        const span = Math.max(duration - start, 1);
        const ratio = clamp((time - start) / span, 0, 1);
        // Redondeo al 1% para evitar repaints innecesarios.
        const rounded = Math.round(ratio * 100) / 100;
        if (rounded !== this.progress.value) this.progress.value = rounded;
    }

    /** Usuario descarta el aviso para este episodio. */
    dismiss = () => {
        this.dismissed = true;
        this.progress.value = null;
    };

    /** Reinicia al abrir un item. */
    reset(): void {
        this.dismissed = false;
        this.next.value = null;
        this.progress.value = null;
    }

    private hide(): void {
        if (this.progress.value != null) this.progress.value = null;
    }
}
