import { useCallback, useEffect } from 'react';

import { useVmSignals } from '../../domain/bridge/useViewModel';
import { heroTrailerVM } from '../../domain/viewModels/HeroTrailerViewModel';
import { useHomeScrollTransition } from './useHomeScrollTransition';

type HeroTrailerTarget = {
    id: string;
    hasTrailer?: boolean;
    localTrailerCount?: number;
};

/**
 * Enlaza el trailer del hero (un VM compartido, no por instancia) con la ficha
 * que lo pinta: al montar o cambiar de item carga su trailer, lo pausa cuando
 * el hero sale de pantalla y suelta el VM al desmontar.
 *
 * La ficha de película y la de serie hacían esto mismo copiado, incluido el
 * `useHomeScrollTransition` que solo existe para saber si el hero sigue visible.
 */
export function useHeroTrailer({ id, hasTrailer, localTrailerCount }: HeroTrailerTarget) {
    useVmSignals(heroTrailerVM, (vm) => [vm.state, vm.trailerSource, vm.isMuted, vm.isPaused]);

    useEffect(() => {
        heroTrailerVM.onSlideChanged({ id, hasTrailer, localTrailerCount });
        return () => {
            heroTrailerVM.reset();
        };
    }, [id, hasTrailer, localTrailerCount]);

    const trans = useHomeScrollTransition();
    useEffect(() => {
        heroTrailerVM.onHeroOffscreen(trans.progress > 0);
    }, [trans.progress]);

    const onError = useCallback(() => heroTrailerVM.onError(), []);

    const state = heroTrailerVM.state.value;
    return {
        state,
        isActive: state === 'playing' || state === 'transitioning',
        source: heroTrailerVM.trailerSource.value,
        isMuted: heroTrailerVM.isMuted.value,
        isPaused: heroTrailerVM.isPaused.value,
        onError
    };
}
