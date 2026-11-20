// Show detail VM: serves ShowPage, SeasonPage, EpisodePage with full show+seasons+episodes.

import { apiService } from '../../data/api/ApiService';
import type { Show } from '../../data/models';
import { DetailViewModel } from './DetailViewModel';

export class ShowViewModel extends DetailViewModel<Show> {
    show = this.item;

    /** Return show only if id matches (prevents stale data). */
    showFor(id: string): Show | null {
        return this.itemFor(id);
    }

    protected fetchItem(id: string): Promise<Show> {
        return this.api.catalog.getShow(id);
    }

    protected belongsToItem(current: Show, itemId: string): boolean {
        return belongsToShow(current, itemId);
    }
}

/** Check if mutated item belongs to show (show, season, or episode). */
function belongsToShow(show: Show, itemId: string): boolean {
    if (itemId === show.id) return true;
    return show.seasons.some((season) =>
        season.jfId === itemId || season.episodes.some((ep) => ep.jfId === itemId)
    );
}

export const showVM = new ShowViewModel(apiService);

