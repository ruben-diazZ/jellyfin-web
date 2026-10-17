import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeroTrailerViewModel } from '../HeroTrailerViewModel';
import type { CarouselSlide } from '../../../data/models';
import type { ApiService } from '../../../data/api/ApiService';

// ApiService arrastra la cadena legacy (ServerConnections, utils/events, lib/globalize…).
// El test usa su propio mockApiService por constructor, así que se corta aquí.
vi.mock('../../../data/api/ApiService', () => ({
    apiService: { trailers: { resolveTrailerSource: vi.fn(), getLocalTrailers: vi.fn(), clearTrailerCache: vi.fn() } }
}));

describe('HeroTrailerViewModel', () => {
    let mockApiService: ApiService;
    let vm: HeroTrailerViewModel;
    let resolveTrailerMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        vi.useFakeTimers();
        localStorage.clear();
        resolveTrailerMock = vi.fn();
        mockApiService = {
            trailers: {
                resolveTrailerSource: resolveTrailerMock,
                getLocalTrailers: vi.fn(),
                clearTrailerCache: vi.fn()
            }
        } as unknown as ApiService;

        vm = new HeroTrailerViewModel(mockApiService, { transitionDurationMs: 200 });
    });

    afterEach(() => {
        vm.dispose();
    });

    it('inicia con estado idle, silenciado y sin trailer activo', () => {
        expect(vm.state.value).toBe('idle');
        expect(vm.isMuted.value).toBe(true);
        expect(vm.isPaused.value).toBe(false);
        expect(vm.hasTrailer.value).toBe(false);
        expect(vm.trailerSource.value).toBeNull();
    });

    it('permanece en idle si el slide no tiene trailer disponible', () => {
        const slideNoTrailer: CarouselSlide = {
            type: 'new',
            id: 'item-1',
            kind: 'movie',
            title: 'Sin Trailer',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: false
        };

        vm.onSlideChanged(slideNoTrailer);
        expect(vm.hasTrailer.value).toBe(false);
        expect(resolveTrailerMock).not.toHaveBeenCalled();

        vi.advanceTimersByTime(2000);
        expect(vm.state.value).toBe('idle');
    });

    it('inicia transición al pulsar el hero cuando la fuente está disponible', async () => {
        const slideWithTrailer: CarouselSlide = {
            type: 'new',
            id: 'item-trailer',
            kind: 'movie',
            title: 'Con Trailer',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        resolveTrailerMock.mockResolvedValueOnce({
            type: 'video',
            url: 'https://example.com/trailer.mp4'
        });

        vm.onSlideChanged(slideWithTrailer);
        expect(vm.hasTrailer.value).toBe(true);

        await Promise.resolve();
        expect(vm.trailerSource.value).toEqual({
            type: 'video',
            url: 'https://example.com/trailer.mp4'
        });

        // Sin pulsar, el tráiler no arranca solo.
        vi.advanceTimersByTime(10_000);
        expect(vm.state.value).toBe('idle');

        // El toque del usuario inicia la transición.
        vm.togglePause();
        expect(vm.state.value).toBe('transitioning');

        // Cumplida la transición (200ms) pasa a playing.
        vi.advanceTimersByTime(200);
        expect(vm.state.value).toBe('playing');
    });

    it('cambiar de slide antes de pulsar no arranca el tráiler del slide anterior', async () => {
        const slide1: CarouselSlide = {
            type: 'new',
            id: 'item-1',
            kind: 'movie',
            title: 'Peli 1',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        resolveTrailerMock.mockResolvedValue({
            type: 'video',
            url: 'https://example.com/trailer1.mp4'
        });

        vm.onSlideChanged(slide1);
        await Promise.resolve();
        expect(vm.state.value).toBe('idle');

        // Cambiamos a otro slide sin haber pulsado.
        const slide2: CarouselSlide = {
            type: 'new',
            id: 'item-2',
            kind: 'movie',
            title: 'Peli 2',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: false
        };

        vm.onSlideChanged(slide2);
        vi.advanceTimersByTime(5000);

        expect(vm.state.value).toBe('idle');
        expect(vm.activeSlideId.value).toBe('item-2');
    });

    it('vuelve a idle si se llama a onError', async () => {
        const slide: CarouselSlide = {
            type: 'new',
            id: 'item-err',
            kind: 'movie',
            title: 'Fallo',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        resolveTrailerMock.mockResolvedValueOnce({
            type: 'video',
            url: 'https://example.com/bad.mp4'
        });

        vm.onSlideChanged(slide);
        await Promise.resolve();
        vm.togglePause();
        vi.advanceTimersByTime(200);
        expect(vm.state.value).toBe('playing');

        vm.onError(new Error('Video decode error'));
        expect(vm.state.value).toBe('idle');
    });

    it('pausa y reanuda según visibilidad en pantalla', () => {
        expect(vm.isPaused.value).toBe(false);
        vm.onHeroOffscreen(true);
        expect(vm.isPaused.value).toBe(true);
        vm.onHeroOffscreen(false);
        expect(vm.isPaused.value).toBe(false);
    });

    it('alterna la pausa con togglePause y la mantiene aunque cambie la visibilidad', async () => {
        const slide: CarouselSlide = {
            type: 'new',
            id: 'item-pause',
            kind: 'movie',
            title: 'Pausa',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        // En reposo el clic no hace nada.
        vm.togglePause();
        expect(vm.isPaused.value).toBe(false);

        resolveTrailerMock.mockResolvedValueOnce({
            type: 'video',
            url: 'https://example.com/pause.mp4'
        });
        vm.onSlideChanged(slide);
        await Promise.resolve();
        vm.togglePause();
        vi.advanceTimersByTime(200);
        expect(vm.state.value).toBe('playing');

        vm.togglePause();
        expect(vm.isPaused.value).toBe(true);
        // Salir y volver a la pantalla no debe reanudar lo que el usuario pausó.
        vm.onHeroOffscreen(true);
        vm.onHeroOffscreen(false);
        expect(vm.isPaused.value).toBe(true);

        vm.togglePause();
        expect(vm.isPaused.value).toBe(false);
    });

    it('un trailer nuevo arranca sin la pausa manual del anterior', async () => {
        const slide: CarouselSlide = {
            type: 'new',
            id: 'item-next',
            kind: 'movie',
            title: 'Siguiente',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        resolveTrailerMock.mockResolvedValue({
            type: 'video',
            url: 'https://example.com/next.mp4'
        });
        vm.onSlideChanged(slide);
        await Promise.resolve();
        vm.togglePause();
        vi.advanceTimersByTime(200);
        vm.togglePause();
        expect(vm.isPaused.value).toBe(true);

        vm.onSlideChanged(slide);
        expect(vm.isPaused.value).toBe(false);
    });

    it('permite alternar el silencio con toggleMute y setMuted', () => {
        expect(vm.isMuted.value).toBe(true);
        vm.toggleMute();
        expect(vm.isMuted.value).toBe(false);
        vm.toggleMute();
        expect(vm.isMuted.value).toBe(true);

        vm.setMuted(false);
        expect(vm.isMuted.value).toBe(false);
    });

    it('reinicia a idle inmediatamente con reset', async () => {
        const slide: CarouselSlide = {
            type: 'new',
            id: 'item-reset',
            kind: 'movie',
            title: 'Reset',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        resolveTrailerMock.mockResolvedValueOnce({
            type: 'video',
            url: 'https://example.com/reset.mp4'
        });

        vm.onSlideChanged(slide);
        await Promise.resolve();
        vm.togglePause();
        vi.advanceTimersByTime(200);
        expect(vm.state.value).toBe('playing');

        vm.reset();
        expect(vm.state.value).toBe('idle');
    });

    it('mantiene la pausa indefinidamente hasta que el usuario la reanuda', async () => {
        const slide: CarouselSlide = {
            type: 'new',
            id: 'item-pause-persist',
            kind: 'movie',
            title: 'Pausa persistente',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        resolveTrailerMock.mockResolvedValue({
            type: 'video',
            url: 'https://example.com/pause-persist.mp4'
        });
        vm.onSlideChanged(slide);
        await Promise.resolve();
        vm.togglePause();
        vi.advanceTimersByTime(200);
        expect(vm.state.value).toBe('playing');

        vm.togglePause();
        expect(vm.isPaused.value).toBe(true);

        // La pausa no expira: sin importar cuánto tiempo pase, sigue pausado.
        vi.advanceTimersByTime(30_000);
        expect(vm.state.value).toBe('playing');
        expect(vm.isPaused.value).toBe(true);

        // El toque del usuario reanuda el tráiler.
        vm.togglePause();
        expect(vm.isPaused.value).toBe(false);
        expect(vm.state.value).toBe('playing');

        // Al rotar de slide el nuevo ciclo arranca limpio (y necesita pulsar de nuevo).
        vm.onSlideChanged({ ...slide, id: 'item-pause-persist-2' });
        await Promise.resolve();
        expect(vm.state.value).toBe('idle');
        expect(vm.isPaused.value).toBe(false);
        vm.togglePause();
        vi.advanceTimersByTime(200);
        expect(vm.state.value).toBe('playing');
    });

    it('reanuda el tráiler pausado cuando el usuario toca de nuevo el hero', async () => {
        const slide: CarouselSlide = {
            type: 'new',
            id: 'item-resume',
            kind: 'movie',
            title: 'Reanudar',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        resolveTrailerMock.mockResolvedValue({
            type: 'video',
            url: 'https://example.com/resume.mp4'
        });
        vm.onSlideChanged(slide);
        await Promise.resolve();
        vm.togglePause();
        vi.advanceTimersByTime(200);
        expect(vm.state.value).toBe('playing');

        vm.togglePause();
        expect(vm.isPaused.value).toBe(true);
        expect(vm.state.value).toBe('playing');

        // Segundo toque: reanuda sin volver a transitioning (ya estaba playing).
        vm.togglePause();
        expect(vm.isPaused.value).toBe(false);
        expect(vm.state.value).toBe('playing');
    });

    it('arranca al resolver la fuente si el usuario tocó el hero mientras cargaba', async () => {
        const slide: CarouselSlide = {
            type: 'new',
            id: 'item-early-tap',
            kind: 'movie',
            title: 'Toque temprano',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        resolveTrailerMock.mockResolvedValueOnce({
            type: 'video',
            url: 'https://example.com/early.mp4'
        });
        vm.onSlideChanged(slide);
        vm.togglePause();

        await Promise.resolve();
        await Promise.resolve();
        expect(vm.state.value).toBe('transitioning');
        vi.advanceTimersByTime(200);
        expect(vm.state.value).toBe('playing');
    });

    it('con la reproducción automática desactivada no resuelve ni arranca el tráiler', () => {
        const slide: CarouselSlide = {
            type: 'new',
            id: 'item-no-autoplay',
            kind: 'movie',
            title: 'Sin autoplay',
            season: null,
            episode: null,
            episodeTitle: '',
            year: 2024,
            progress: null,
            remaining: '',
            backdrop: '',
            poster: '',
            hasTrailer: true
        };

        vm.setAutoplayEnabled(false);
        vm.onSlideChanged(slide);

        expect(vm.autoplayEnabled.value).toBe(false);
        expect(vm.hasTrailer.value).toBe(false);
        expect(vm.trailerSource.value).toBeNull();
        expect(resolveTrailerMock).not.toHaveBeenCalled();

        // Ni el toque sobre el hero lo puede arrancar con el ajuste apagado.
        vm.togglePause();
        expect(vm.state.value).toBe('idle');
    });

    it('aplica en caliente el ajuste de sonido de los tráilers', () => {
        vm.setTrailerAudioEnabled(false);
        expect(vm.trailerAudioEnabled.value).toBe(false);
        expect(vm.isMuted.value).toBe(true);

        vm.setTrailerAudioEnabled(true);
        expect(vm.trailerAudioEnabled.value).toBe(true);
        expect(vm.isMuted.value).toBe(false);
    });
});
