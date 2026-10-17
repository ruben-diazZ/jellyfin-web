// ViewModel de la pantalla de Persona (ficha de actor, director, etc.).
// Combina la filmografía local en la biblioteca y los metadatos reales
// (biografía, fechas, edad, país y enlaces externos).
// Regla MVVM: esta clase no importa React ni nada de presentation/.

import { computed, signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import type { PersonMetadata } from '../../data/api/person';
import type { CastMember } from '../models';
import { CatalogViewModel } from './CatalogViewModel';

export type { PersonMetadata };

export class PersonViewModel extends CatalogViewModel {
    name = signal<string | null>(null);
    details = signal<PersonMetadata | null>(null);

    /**
     * Apariciones de la persona en toda la biblioteca local. Primero series,
     * después películas, para que la foto destacada venga de un rol fijo
     * cuando exista.
     */
    credits = computed<CastMember[]>(() => {
        const n = this.name.value;
        if (!n) return [];
        return [...this.shows.value, ...this.movies.value]
            .map((item) => item?.cast?.find((c: CastMember) => c?.name === n))
            .filter((c): c is CastMember => Boolean(c));
    });

    /**
     * Mejor foto disponible: la de los metadatos oficiales tiene prioridad;
     * si no, se saca del primer crédito que traiga foto y se normaliza la
     * URL para evitar los límites de escala que Jellyfin añade por defecto.
     */
    photo = computed<string | null>(() => {
        const official = this.details.value?.photo;
        if (official) return official;
        const raw = this.credits.value.find((c) => Boolean(c?.photo))?.photo;
        return raw ? normalizePhotoUrl(raw) : null;
    });

    /**
     * Ciudad de nacimiento sin el país — si la coma solo trae el mismo país,
     * se evita mostrarlo dos veces («Madrid · España» vs «España · España»).
     */
    birthCity = computed<string | null>(() => {
        const place = this.details.value?.placeOfBirth;
        if (!place) return null;
        const city = place.split(',')[0].trim();
        const country = this.details.value?.country;
        if (country && city.toLowerCase() === country.toLowerCase()) return null;
        return city || null;
    });

    constructor(private api: ApiService) {
        super({ loadsOnMount: true });
    }

    async load(name: string): Promise<void> {
        if (this.name.peek() !== name) {
            this.name.value = name;
            this.shows.value = [];
            this.movies.value = [];
            this.details.value = null;
        }

        await this.guarded(
            async (isLatest) => {
                this.loading.value = true;
                this.error.value = null;

                // Pedimos en paralelo el catálogo de la biblioteca y los metadatos reales
                const catalogPromise = this.api.discover.getByPerson(name);
                const metadataPromise = this.api.person.getPersonMetadata(name);

                const [slice, meta] = await Promise.all([catalogPromise, metadataPromise]);
                if (!isLatest()) return;

                this.shows.value = slice.shows;
                this.movies.value = slice.movies;
                this.details.value = meta;
            },
            () => {
                this.shows.value = [];
                this.movies.value = [];
                this.details.value = null;
            }
        );
    }
}

/**
 * Las URLs de foto que devuelve Jellyfin vienen capadas por `maxHeight`/
 * `maxWidth`. Para la ficha de persona queremos el original a máxima
 * resolución, así que se eliminan esos parámetros y se fuerza `quality=95`.
 * El fallback de regex es por si la URL no es parseable por `URL` (data:, etc.).
 */
function normalizePhotoUrl(raw: string): string {
    try {
        const u = new URL(raw);
        u.searchParams.delete('maxHeight');
        u.searchParams.delete('maxWidth');
        u.searchParams.set('quality', '95');
        return u.toString();
    } catch {
        return raw.replace(/[?&]max(Height|Width)=\d+/g, '');
    }
}

export const personVM = new PersonViewModel(apiService);
