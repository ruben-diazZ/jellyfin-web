import globalize from 'lib/globalize';
import { memo } from 'react';

import { movieKey } from '../../../domain/stores';
import type { CatalogItem, Movie } from '../../../domain/models';
import type { Navigate } from '../../../app/router';
import { FavButton } from '../controls/buttons/FavButton';
import { MovieWatchedButton } from '../controls/toggles/MovieWatchedButton';
import { ShowNavWatchedButton } from '../controls/toggles/ShowNavWatchedButton';
import { PosterTile } from './PosterTile';
import { useCardInteractions } from './useCardInteractions';

type Props = { item: CatalogItem; navigate: Navigate };

/**
 * Etiqueta y proporción según el tipo. Solo la colección rompe el póster 2/3:
 * su carátula es apaisada.
 */
function kindMeta(kind: CatalogItem['kind']): { label: string; aspectRatio: string } {
    switch (kind) {
        case 'show':
            return { label: globalize.translate('Series'), aspectRatio: '2/3' };
        case 'collection':
            return { label: globalize.translate('Collection'), aspectRatio: '16/9' };
        default:
            return { label: globalize.translate('Movie'), aspectRatio: '2/3' };
    }
}

/**
 * Tarjeta del buscador. Antes eran cuatro componentes casi calcados (película,
 * serie, colección y «otro») que solo cambiaban la etiqueta, la proporción y
 * qué botones llevaban encima.
 */
export const SearchResultCard = memo(function SearchResultCardBase({ item, navigate }: Props) {
    const interactions = useCardInteractions(
        { id: item.id, title: item.title, kind: item.kind, poster: item.poster, year: item.year },
        navigate
    );
    const { label, aspectRatio } = kindMeta(item.kind);

    const isMovie = item.kind === 'movie';
    const isShow = item.kind === 'show';

    return (
        <PosterTile
            title={item.title}
            kindLabel={label}
            cover={item.poster || item.backdrop}
            logo={item.logo}
            interactions={interactions}
            aspectRatio={aspectRatio}
            watchedButton={
                isMovie ? <MovieWatchedButton movie={item as unknown as Movie} size={16} badge /> :
                    isShow ? <ShowNavWatchedButton showId={item.id} size={16} badge /> :
                        undefined
            }
            favButton={
                isMovie ? <FavButton id={movieKey(item.id)} size={16} /> :
                    isShow ? <FavButton id={item.id} size={16} /> :
                        undefined
            }
        />
    );
});
