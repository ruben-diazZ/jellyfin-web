import globalize from 'lib/globalize';

import { formatDateLong, formatRemaining } from '../utils/format';
import { useWatched } from '../../domain/bridge/useWatched';
import type { Movie } from '../../domain/models';
import {
    HeroFrame, HeroGenres, HeroMeta, HeroSynopsis, HeroTitle, type HeroTweaks
} from '../components/layout/DetailHero';
import { HeroActionsRow, HeroFloatingPlay } from '../components/layout/HeroActions';
import {
    DetailBody, DetailRow, DetailStatus, DetailTable, DetailTabs, GenreLinks,
    type DetailTab
} from '../components/layout/DetailSections';
import { CastList } from '../components/cast/CastList';
import { Nav } from '../components/layout/Nav';
import { MoreButton } from '../components/controls/buttons/MoreButton';
import { PlayBtn } from '../components/controls/buttons/PlayBtn';
import { useTrailerPeek } from '../hooks/useTrailerPeek';
import { usePlayer } from '../components/player/PlayerProvider';
import { DetailPageShell } from '../components/layout/DetailPageShell';
import { Similar } from '../components/similar/Similar';
import { LazySection } from '../components/layout/LazySection';
import { RuntimeDisplay } from '../components/media/RuntimeDisplay';
import type { Navigate } from '../../app/router';
import { getHeroGenres, getItemGenres } from '../../domain/genres';
import { useMovieEntity } from '../hooks/useDetailEntity';
import { movieKey } from '../../domain/stores';
import { movieVM } from '../../domain/viewModels/MovieViewModel';
import { useSignalValue } from '../../domain/bridge/useViewModel';
import { ticksFromProgress } from '../../domain/player/format';
import { useDetailHeroHeader } from '../hooks/useDetailHeroHeader';
import { SagaSection } from '../components/collection/SagaSection';

type PageProps = { movieId: string; navigate: Navigate; hero?: HeroTweaks };

export function MoviePage({ movieId, navigate, hero }: PageProps) {
    const { item: movie, error } = useMovieEntity(movieId, navigate);
    if (!movie) return <DetailStatus error={error} />;
    return (
        <DetailPageShell hero={<MovieHero movie={movie} navigate={navigate} hero={hero} />}>
            <MovieDetail movie={movie} navigate={navigate} />
        </DetailPageShell>
    );
}

function MovieHero({
    movie, navigate, hero
}: {
    movie: Movie; navigate: Navigate; hero?: HeroTweaks;
}) {
    const [liveWatched] = useWatched(movieKey(movie.id));
    const watchedNum = movie.watched ?? 0;
    const progress = watchedNum > 0 && watchedNum < 1 ? watchedNum : 0;
    const watched = liveWatched || watchedNum >= 1;
    const inProgress = !watched && progress > 0;
    // Minutos restantes desde el progreso (movie.remaining llega vacío del server).
    const runtimeMin = parseInt(movie.runtime, 10) || 0;
    const remaining = inProgress && runtimeMin ?
        formatRemaining(Math.max(1, Math.round((1 - progress) * runtimeMin)), { suffix: '' }) :
        '';
    const { play, prewarm } = usePlayer();
    const {
        r, short, isMobilePortrait, minimal, left, trailerPeek,
        trailer, isTrailerActive,
        ctx, blockStyle, frameProps, floatingPlayVisible
    } = useDetailHeroHeader({
        hero,
        poster: movie.poster,
        backdrop: movie.backdrop,
        backdrops: movie.backdrops,
        trailer: {
            id: movie.id,
            hasTrailer: movie.hasTrailer,
            localTrailerCount: movie.localTrailerCount
        },
        // El menú contextual del hero es el mismo que el MoreButton visible,
        // pero se invoca con clic derecho sin tocar el botón.
        contextMenu: {
            id: movie.id,
            type: 'movie',
            itemTitle: movie.title,
            queueSubtitle: String(movie.year),
            queuePoster: movie.poster
        },
        scrollHint: globalize.translate('HeaderDetails')
    });
    const startPlay = () => {
        play({
            itemId: movie.id,
            title: movie.title,
            startTicks: inProgress ? ticksFromProgress(runtimeMin, progress) : undefined
        });
    };

    const { visible: trailerControlsRevealed } = useTrailerPeek(
        isTrailerActive && !trailer.isPaused,
        { pointerMovement: true, touchStart: true, keydown: true }
    );
    const showFloatingPlay = floatingPlayVisible || (isTrailerActive && !trailerPeek);
    const showVolumeIcon = isTrailerActive && (trailer.isPaused || trailerControlsRevealed);
    const showActionRow = !isTrailerActive || (trailerPeek && !floatingPlayVisible);

    const playButton = (
        <PlayBtn
            size={96}
            onClick={startPlay}
            onHover={() => prewarm(movie.id)}
            progress={inProgress ? progress : 0}
            watched={watched}
            hoverText={inProgress ? remaining : null}
        />
    );

    return (
        <HeroFrame
            {...frameProps}
            nav={
                <Nav
                    navigate={navigate}
                    breadcrumb={[
                        { label: globalize.translate('Movies'), to: { page: 'home' } },
                        { label: getItemGenres(movie)[0] ?? globalize.translate('Movie') },
                        { label: movie.title }
                    ]}
                    actionId={movieKey(movie.id)}
                    actionData={{ type: 'movie', movie }}
                />
            }
        >
            <div style={blockStyle}>
                {!minimal && !trailerPeek && (
                    <HeroGenres
                        genres={getHeroGenres(movie)}
                        navigate={navigate}
                        fontSize={r.touch ? 10 : 12}
                        marginBottom={short ? 8 : isMobilePortrait ? 18 : r.touch ? 16 : 26}
                        justifyContent={left ? 'flex-start' : 'center'}
                        // En portrait: géneros en una sola fila, nunca wrap.
                        singleRow={isMobilePortrait}
                    />
                )}

                {/* En portrait móvil se usan las mismas medidas que la ficha de
                    serie para que el bloque (logo + metadatos + play) ocupe la
                    misma altura en ambas fichas: con tamaños distintos el
                    bloque de película queda más alto y el topLimit lo empuja
                    hacia arriba, dejándolo descolocado respecto a series. */}
                <HeroTitle
                    logo={movie.logo}
                    title={movie.title}
                    align={left ? 'left' : 'center'}
                    logoMaxWidth={trailerPeek ? 'min(56vw, 220px)' : (isMobilePortrait ? 'min(78vw, 305px)' : (r.touch ? 'min(78vw, 325px)' : (left ? 256 : 420)))}
                    logoMaxHeight={trailerPeek ? 'min(8vh, 52px)' :
                        (isMobilePortrait ? (short ? 'min(20vh, 58px)' : 'min(14vh, 94px)') :
                            (r.touch ? (short ? 'min(20vh, 58px)' : 'min(15vh, 100px)') : (left ? 86 : 140)))}
                    logoShadow='rgba(0,0,0,0.6)'
                    fontSize={
                        trailerPeek ? 'clamp(20px, 5vw, 30px)' :
                            short ? 'clamp(22px, 5.5vh, 34px)' :
                                isMobilePortrait ? 'clamp(31px, 7vw, 54px)' :
                                    r.touch ? 'clamp(33px, 8vw, 58px)' : (left ? 'clamp(44px, 6vw, 85px)' : 'clamp(74px, 9vw, 135px)')
                    }
                    letterSpacing={r.touch ? -1 : -2}
                    // En portrait móvil se omite `balance`: equilibra líneas en
                    // títulos sin logo, pero puede partir el h1 en una línea
                    // extra y hacer el bloque más alto que el de la serie.
                    balance={!isMobilePortrait}
                />

                {!minimal && !trailerPeek && (
                    <HeroMeta
                        items={[
                            movie.year,
                            movie.runtime ? <RuntimeDisplay runtime={movie.runtime} autoCycle /> : null
                        ]}
                        ageRating={movie.rating.age}
                        imdbRating={movie.rating.imdb}
                        align={left ? 'left' : 'center'}
                        marginTop={short ? 8 : isMobilePortrait ? 12 : r.touch ? 14 : 22}
                    />
                )}

                {/* Con el tráiler puesto el bloque se va abajo a la izquierda
                    y, en apaisado, la sinopsis se queda: dos líneas con sus
                    puntos. En vertical el bloque se reduce al logo y su play
                    para no tapar el fotograma. */}
                {!minimal && !trailerPeek && (
                    <HeroSynopsis
                        text={movie.synopsis}
                        // El mismo tope que el logo: el párrafo se lee alineado
                        // con la imagen de cabecera.
                        maxWidth={isMobilePortrait ? 'min(78vw, 305px)' : (r.touch ? 'min(78vw, 325px)' : 520)}
                        align={left ? 'left' : 'center'}
                        fontSize={r.touch ? 13 : 14}
                        marginTop={short ? 10 : r.touch ? 12 : 20}
                    />
                )}

                {showActionRow && (
                    <HeroActionsRow
                        // En portrait se deja sin centrar para igualar el bloque de
                        // la ficha de serie: el blockStyle padre ya centra la caja
                        // cuando `left` es falso, así que el `justifyContent:center`
                        // añadía un ancho invisible que subía el borde superior del
                        // bloque y descolocaba la película respecto a la serie.
                        center={!isMobilePortrait && !left}
                        more={
                            <MoreButton
                                id={movie.id} size={18} type='movie' itemTitle={movie.title}
                                queueSubtitle={String(movie.year)}
                                queuePoster={movie.poster}
                            />
                        }
                        marginTop={trailerPeek ? 8 : undefined}
                    >
                        {playButton}
                    </HeroActionsRow>
                )}
            </div>

            <HeroFloatingPlay
                visible={showFloatingPlay}
                overVideo={floatingPlayVisible}
                play={playButton}
                more={
                    <MoreButton
                        id={movie.id} size={18} type='movie' itemTitle={movie.title}
                        queueSubtitle={String(movie.year)}
                        queuePoster={movie.poster}
                    />
                }
                showVolume={showVolumeIcon}
                muted={trailer.isMuted}
                onToggleMute={trailer.toggleMute}
            />

            {ctx.menu}
        </HeroFrame>
    );
}

function MovieDetail({ movie, navigate }: { movie: Movie; navigate: Navigate }) {
    const saga = useSignalValue(movieVM.saga);

    const tabs: DetailTab[] = [
        ...(movie.cast.length > 0 ?
            [{
                id: 'cast',
                label: globalize.translate('HeaderCast'),
                content: <CastList cast={movie.cast} navigate={navigate} label={null} />
            }] :
            []),
        {
            id: 'details',
            label: globalize.translate('HeaderDetails'),
            // La tabla no se estira a todo el ancho: con líneas de 1900px los
            // valores se separaban demasiado de su etiqueta.
            content: (
                <div style={{ maxWidth: 620 }}>
                    <DetailTable>
                        {movie.director && (
                            <DetailRow label={globalize.translate('Director')}>{movie.director}</DetailRow>
                        )}
                        {movie.studio && (
                            <DetailRow label={globalize.translate('Studio')}>{movie.studio}</DetailRow>
                        )}
                        {movie.country && (
                            <DetailRow label={globalize.translate('Country')}>{movie.country}</DetailRow>
                        )}
                        {getItemGenres(movie).length > 0 && (
                            <DetailRow label={globalize.translate('Genres')}>
                                <GenreLinks genres={getItemGenres(movie)} navigate={navigate} />
                            </DetailRow>
                        )}
                        {movie.runtime && movie.runtime !== '—' && (
                            <DetailRow label={globalize.translate('LabelRuntimeMinutes')}>
                                <RuntimeDisplay runtime={movie.runtime} />
                            </DetailRow>
                        )}
                        {movie.premiere && (
                            <DetailRow label={globalize.translate('OptionPremiereDate')}>
                                {formatDateLong(movie.premiere)}
                            </DetailRow>
                        )}
                        {movie.video && (
                            <DetailRow label={globalize.translate('Video')}>{movie.video}</DetailRow>
                        )}
                        {movie.audio && (
                            <DetailRow label={globalize.translate('Audio')}>{movie.audio}</DetailRow>
                        )}
                        {movie.subtitles && (
                            <DetailRow label={globalize.translate('Subtitles')}>{movie.subtitles}</DetailRow>
                        )}
                        {movie.container && (
                            <DetailRow label={globalize.translate('MediaInfoContainer')}>
                                {movie.container.toUpperCase()}
                            </DetailRow>
                        )}
                    </DetailTable>
                </div>
            )
        },
        {
            id: 'more',
            label: globalize.translate('HeaderMoreLikeThis'),
            // La saga va aquí dentro: es la misma idea ("más de este título")
            // y así la fila de pestañas se queda con los rótulos pedidos.
            content: (
                <>
                    {saga && (
                        <div style={{ marginBottom: 64 }}>
                            <SagaSection
                                saga={saga}
                                currentMovieId={movie.id}
                                navigate={navigate}
                                marginTop={0}
                            />
                        </div>
                    )}
                    <LazySection>
                        <Similar currentId={movie.id} navigate={navigate} showHeading={false} />
                    </LazySection>
                </>
            )
        }
    ];

    return (
        <DetailBody>
            <DetailTabs key={movie.id} tabs={tabs} />
        </DetailBody>
    );
}
