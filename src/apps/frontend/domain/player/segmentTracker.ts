// Tramos del item (intro, créditos…): cuál salta, cuáles descartar.
// Entra posición, sale tramo activo o destino del salto.

import { signal } from '@preact/signals-core';
import type { MediaSegment } from '../../data/api/segments';

export class SegmentTracker {
    /** Tramo actual ofreciendo salto (null si no hay). */
    readonly active = signal<MediaSegment | null>(null);

    /** Todos los tramos del item (pinta la barra de progreso). */
    readonly list = signal<MediaSegment[]>([]);

    private segments: MediaSegment[] = [];
    private skipped = new Set<number>(); // Tramos ya saltados por inicio.

    /** Carga tramos nuevos y limpia descartados. */
    replace(segments: MediaSegment[]): void {
        this.segments = segments;
        this.list.value = segments;
        this.skipped.clear();
    }

    /** Actualiza el tramo activo para la posición. */
    syncTo(time: number): void {
        if (this.segments.length === 0) {
            if (this.active.value) this.active.value = null;
            return;
        }
        // Créditos (Outro) sin botón: lo maneja AutoNextTracker.
        const found = this.segments.find(
            (s) => s.kind !== 'Outro'
                && time >= s.start && time < s.end
                && !this.skipped.has(s.start)
        ) ?? null;
        if (found !== this.active.value) this.active.value = found;
    }

    /** Descarta tramo activo y devuelve destino del salto (recorta al final). */
    skipActive(duration: number): number | null {
        const segment = this.active.value;
        if (!segment) return null;
        this.skipped.add(segment.start);
        this.active.value = null;
        return duration > 0 ? Math.min(segment.end, duration - 0.25) : segment.end;
    }

    /** Reactiva tramos después de `time` (rebobina a intro saltada). */
    unskipFrom(time: number): void {
        if (this.skipped.size === 0) return;
        for (const segment of this.segments) {
            if (segment.end > time) this.skipped.delete(segment.start);
        }
    }

    /** Inicio de créditos (si alcanzan el final). Null si no hay. */
    outroStart(duration: number, tail: number): number | null {
        const outro = this.segments.find(
            (s) => s.kind === 'Outro' && s.end >= duration - tail
        );
        return outro ? outro.start : null;
    }

    reset(): void {
        this.segments = [];
        this.skipped.clear();
        this.active.value = null;
        this.list.value = [];
    }
}
