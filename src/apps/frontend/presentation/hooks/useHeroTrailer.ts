import { useCallback, useEffect } from 'react';

import { useVmSignals } from '../../domain/bridge/useViewModel';
import { heroTrailerVM } from '../../domain/viewModels/HeroTrailerViewModel';

type HeroTrailerTarget = {
    id: string;
    hasTrailer?: boolean;
    localTrailerCount?: number;
};

/**
 * Enlaza el trailer del hero (un VM compartido, no por instancia) con la ficha
 * que lo pinta: al montar o cambiar de item carga su trailer y suelta el VM al
 * desmontar.
 *
 * Sin objetivo (`undefined`) no toca el VM: las fichas que no llevan tráiler
 * —episodio y temporada— comparten la orquestación del hero pero no deben
 * arrancar ni resetear el tráiler de otra pantalla.
 *
 * El hero de una ficha es fijo: sigue en pantalla aunque el usuario suba el
 * panel de contenido, así que el scroll no lo pausa. Solo lo paran el clic del
 * usuario y desmontar la ficha (por eso aquí no se usa el
 * `useHomeScrollTransition` que sí necesita la portada).
 */
export function useHeroTrailer(target?: HeroTrailerTarget) {
    const { id, hasTrailer, localTrailerCount } = target ?? {};

    useVmSignals(heroTrailerVM, (vm) => [vm.state, vm.trailerSource, vm.isMuted, vm.isPaused]);

    useEffect(() => {
        if (!id) return;
        heroTrailerVM.onSlideChanged({ id, hasTrailer, localTrailerCount });
        return () => {
            heroTrailerVM.reset();
        };
    }, [id, hasTrailer, localTrailerCount]);

    // La portada comparte este VM y sí lo pausa al salir de pantalla; al entrar
    // en una ficha hay que limpiar esa marca o el tráiler arrancaría parado.
    useEffect(() => {
        heroTrailerVM.onHeroOffscreen(false);
    }, []);

    const onError = useCallback(() => heroTrailerVM.onError(), []);
    const togglePause = useCallback(() => heroTrailerVM.togglePause(), []);
    // Suelta el tráiler y vuelve a la imagen fija, como si no se hubiera
    // arrancado nunca. Un toque en el hero lo vuelve a poner en marcha.
    const dismiss = useCallback(() => heroTrailerVM.reset(), []);

    const state = heroTrailerVM.state.value;
    return {
        state,
        isActive: state === 'playing' || state === 'transitioning',
        source: heroTrailerVM.trailerSource.value,
        isMuted: heroTrailerVM.isMuted.value,
        isPaused: heroTrailerVM.isPaused.value,
        onError,
        togglePause,
        dismiss
    };
}
