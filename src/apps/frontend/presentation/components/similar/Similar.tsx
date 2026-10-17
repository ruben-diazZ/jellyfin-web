import { useEffect } from 'react';

import globalize from 'lib/globalize';

import { T } from '../../theme/tokens';
import { HorizontalScroller } from '../layout/HorizontalScroller';
import { PosterCard } from '../cards/PosterCard';
import { MovieCard } from '../cards/MovieCard';
import { similarVM } from '../../../domain/viewModels/DiscoverViewModel';
import { useVmSignals } from '../../../domain/bridge/useViewModel';
import type { Navigate } from '../../../app/router';

type Props = {
    currentId: string;
    navigate: Navigate;
    /** `false` deja que la sección que lo envuelve ponga el rótulo. */
    showHeading?: boolean;
};

// "Más como esto": las sugerencias que da el servidor para este título,
// cruzando géneros, estudio, reparto y etiquetas sobre la biblioteca entera.
// La fila desaparece si no hay nada que sugerir — y mientras carga, que es
// otra forma de no tener nada todavía.
export function Similar({ currentId, navigate, showHeading = true }: Props) {
    useVmSignals(similarVM, (vm) => [vm.shows, vm.movies]);
    useEffect(() => {
        void similarVM.load(currentId);
    }, [currentId]);

    const shows = similarVM.shows.value;
    const movies = similarVM.movies.value;
    if (shows.length === 0 && movies.length === 0) return null;

    const mixedNodes = [];
    const maxLen = Math.max(shows.length, movies.length);
    for (let i = 0; i < maxLen; i++) {
        if (i < shows.length) {
            const s = shows[i];
            mixedNodes.push(<PosterCard key={`s-${s.id}`} slide={s} navigate={navigate} />);
        }
        if (i < movies.length) {
            const m = movies[i];
            mixedNodes.push(<MovieCard key={`m-${m.id}`} movie={m} navigate={navigate} />);
        }
    }

    return (
        <div style={{ marginTop: showHeading ? 88 : 0 }}>
            {showHeading && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginBottom: 24 }}>
                    <h3 style={{
                        fontFamily: T.ui, fontSize: 30, fontWeight: 300, margin: 0
                    }}>
                        {globalize.translate('HeaderMoreLikeThis')}
                    </h3>
                    <div style={{ fontFamily: T.ui, fontSize: 12, color: T.dim }}>
                        {globalize.translate('MessageBasedOnGenres')}
                    </div>
                </div>
            )}
            <HorizontalScroller gap={24} deps={[mixedNodes.length]}>
                {mixedNodes}
            </HorizontalScroller>
        </div>
    );
}
