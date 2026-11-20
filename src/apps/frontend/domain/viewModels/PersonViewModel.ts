// Person profile combining local library filmography with metadata (biography, dates, links).
// MVVM: This class does not import React or presentation layer modules.

import { computed, signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import type { PersonMetadata } from '../../data/api/person';
import type { CastMember } from '../models';
import { CatalogViewModel } from './CatalogViewModel';

export type { PersonMetadata };

export class PersonViewModel extends CatalogViewModel {
    name = signal<string | null>(null);
    details = signal<PersonMetadata | null>(null);

    // Person appearances in library (shows first, then movies, for consistent photo selection).
    credits = computed<CastMember[]>(() => {
        const n = this.name.value;
        if (!n) return [];
        return [...this.shows.value, ...this.movies.value]
            .map((item) => item?.cast?.find((c: CastMember) => c?.name === n))
            .filter((c): c is CastMember => Boolean(c));
    });

    // Best available photo: official metadata first, then first credit photo with normalized URL (no Jellyfin scale limits).
    photo = computed<string | null>(() => {
        const official = this.details.value?.photo;
        if (official) return official;
        const raw = this.credits.value.find((c) => Boolean(c?.photo))?.photo;
        return raw ? normalizePhotoUrl(raw) : null;
    });

    // Birth city without country suffix if country already shown (avoid duplication).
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

                // Fetch library filmography and metadata in parallel.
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

// Remove Jellyfin's maxHeight/maxWidth scale limits and set quality=95 for high-res photos (fallback regex for unparseable URLs).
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
