import globalize from 'lib/globalize';

import { formatDateLong, formatEpisodeCode, formatRemaining, formatSeasonsCount } from '../utils/format';
import { showHeroTarget } from '../utils/showHero';
import { buildShowBreadcrumbs } from '../utils/breadcrumbs';
import { translateStatus } from '../../domain/status';
import { isShowFullyWatched } from '../../domain/showWatched';
import { useWatchedVersion } from '../../domain/bridge/useWatched';
import type { Show } from '../../domain/models';
import { getHeroGenres, getItemGenres } from '../../domain/genres';
import {
    HeroFrame, HeroGenres, HeroMeta, HeroSynopsis, HeroTitle, type HeroTweaks
} from '../components/layout/DetailHero';
import { HeroActionsRow, HeroFloatingPlay } from '../components/layout/HeroActions';
import {
    DetailBody, DetailRow, DetailStatus, DetailTable, DetailTabs,
    GenreLinks, type DetailTab
} from '../components/layout/DetailSections';
import { CastList } from '../components/cast/CastList';
import { SeasonsHeading } from '../components/layout/SeasonsHeading';
import { HorizontalScroller } from '../components/layout/HorizontalScroller';
import { ShowMetadataRows } from '../components/layout/ShowMetadataRows';
import { Nav } from '../components/layout/Nav';
import { MoreButton } from '../components/controls/buttons/MoreButton';
import { PlayBtn } from '../components/controls/buttons/PlayBtn';
import { useTrailerPeek } from '../hooks/useTrailerPeek';
import { usePlayer } from '../components/player/PlayerProvider';
import { SeasonCard } from '../components/cards/SeasonCard';
import { DetailPageShell } from '../components/layout/DetailPageShell';
import { Similar } from '../components/similar/Similar';
import { LazySection } from '../components/layout/LazySection';
import { RuntimeDisplay } from '../components/media/RuntimeDisplay';
import { useResponsive } from '../theme/responsive';
import type { Navigate } from '../../app/router';
import { ticksFromProgress } from '../../domain/player/format';
import { useShowEntity } from '../hooks/useDetailEntity';
import { useDetailHeroHeader } from '../hooks/useDetailHeroHeader';
import { singleSeason } from '../utils/singleSeason';
import { EpisodeCarousel } from '../components/cards/EpisodeCarousel';

type PageProps = { showId: string; navigate: Navigate; hero?: HeroTweaks };

export function ShowPage({ showId, navigate, hero }: PageProps) {
    const { item: show, error } = useShowEntity(showId, navigate);
    if (!show) return <DetailStatus error={error} />;
    return (
        <DetailPageShell hero={<ShowHero show={show} navigate={navigate} hero={hero} />}>
            <ShowDetail show={show} navigate={navigate} />
        </DetailPageShell>
    );
}

function ShowHero({ show, navigate, hero }: { show: Show; navigate: Navigate; hero?: HeroTweaks }) {
    const cont = show.cont;
    const target = showHeroTarget(show);
    const label = formatEpisodeCode(target.seasonN, target.epN);
    useWatchedVersion(show.id);
    const complete = isShowFullyWatched(show);
    const progress = complete ? 0 : cont ? cont.progress : 0;
    const inProgress = !complete && !!cont && progress > 0;

    // Context menu base: usamos la miniatura del episodio para la cola de repro.
    // El "S01E01" no lleva título si no lo tenemos aún.
    const epLabel = formatEpisodeCode(target.seasonN, target.epN);
    const remaining = cont ? formatRemaining(cont.remaining, { suffix: '' }) : '';
    const targetEp = show.seasons
        .find((s) => s.n === target.seasonN)
        ?.episodes.find((e) => e.n === target.epN);
    const { play, prewarm } = usePlayer();
    const startPlay = () => {
        if (targetEp?.jfId) {
            play({
                itemId: targetEp.jfId,
                title: `${show.title} · ${formatEpisodeCode(target.seasonN, target.epN)} — ${targetEp.title ?? ''}`,
                startTicks: ticksFromProgress(targetEp.runtime, cont?.progress ?? 0)
            });
        } else {
            // Fallback: al menos llevamos al usuario a la ficha del episodio.
            navigate({ page: 'episode', showId: show.id, seasonN: target.seasonN, epN: target.epN });
        }
    };

    const handleShuffle = () => {
        const allEpisodes = (show.seasons || [])
            .filter((s) => s.n >= 0)
            .flatMap((s) => s.episodes.map((ep) => ({ season: s, episode: ep })))
            .filter((item) => !!item.episode.jfId);

        if (allEpisodes.length === 0) return;
        const randomArr = new Uint32Array(1);
        crypto.getRandomValues(randomArr);
        const choice = allEpisodes[randomArr[0] % allEpisodes.length];
        play({
            itemId: choice.episode.jfId!,
            title: `${show.title} · ${formatEpisodeCode(choice.season.n, choice.episode.n)} — ${choice.episode.title ?? ''}`,
            startTicks: 0
        });
    };

    const {
        r, short, isMobilePortrait, minimal, left, inlineJustify, trailerPeek,
        trailer, isTrailerActive,
        ctx, blockStyle, frameProps, floatingPlayVisible
    } = useDetailHeroHeader({
        hero,
        poster: show.poster,
        backdrop: show.backdrop,
        backdrops: show.backdrops,
        trailer: {
            id: show.id,
            hasTrailer: show.hasTrailer,
            localTrailerCount: show.localTrailerCount
        },
        // El menú contextual del hero es el mismo que el MoreButton visible,
        // pero se invoca con clic derecho sin tocar el botón.
        contextMenu: {
            id: show.id,
            type: 'show',
            itemTitle: show.title,
            nextEpisodeId: targetEp?.jfId,
            onShuffle: handleShuffle,
            queueSubtitle: globalize.translate(
                'ValueSeasonEpisode',
                show.cont?.seasonN ?? show.defaultSeason,
                show.cont?.epN ?? 1
            ),
            queuePoster: show.poster
        },
        align: 'inline',
        scrollHint: globalize.translate('Episodes')
    });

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
            onHover={() => targetEp?.jfId && prewarm(targetEp.jfId)}
            progress={inProgress ? progress : 0}
            watched={complete}
            hoverText={inProgress && remaining ? remaining : null}
        />
    );

    return (
        <HeroFrame
            {...frameProps}
            nav={
                <Nav
                    navigate={navigate}
                    breadcrumb={buildShowBreadcrumbs(show)}
                    actionId={show.id}
                    actionData={{ type: 'show', id: show.id }}
                />
            }
        >
            <div style={blockStyle}>
                {!minimal && !trailerPeek && (
                    <HeroGenres
                        genres={getHeroGenres(show)}
                        navigate={navigate}
                        fontSize={10}
                        marginBottom={short ? 8 : 18}
                        justifyContent={left ? 'flex-start' : inlineJustify}
                        // En portrait: géneros en una sola fila, nunca wrap.
                        singleRow={isMobilePortrait}
                    />
                )}

                <HeroTitle
                    logo={show.logo}
                    title={show.title}
                    align={left ? 'left' : (inlineJustify === 'center' ? 'center' : 'left')}
                    logoMaxWidth={trailerPeek ? 'min(56vw, 220px)' : (r.touch ? 'min(78vw, 305px)' : (left ? 230 : 380))}
                    // En táctil el tope va en vh: lo que no debe pasar es que
                    // el logo se coma el alto que necesitan el dato y el botón.
                    logoMaxHeight={trailerPeek ? 'min(8vh, 52px)' :
                        (r.touch ? (short ? 'min(20vh, 58px)' : 'min(14vh, 94px)') : (left ? 80 : 120))}
                    logoShadow='rgba(0,0,0,0.5)'
                    fontSize={
                        trailerPeek ? 'clamp(20px, 5vw, 30px)' :
                            short ? 'clamp(22px, 5.5vh, 34px)' :
                                r.touch ? 'clamp(31px, 7vw, 54px)' : (left ? 'clamp(44px, 6vw, 85px)' : 'clamp(68px, 8vw, 120px)')
                    }
                    letterSpacing={r.touch ? -1 : -3}
                />

                {!minimal && !trailerPeek && (
                    <HeroMeta
                        items={[show.year, formatSeasonsCount(show.seasons.length)]}
                        ageRating={show.rating.age}
                        imdbRating={show.rating.imdb}
                        align={left ? 'left' : (inlineJustify === 'center' ? 'center' : 'left')}
                        marginTop={short ? 8 : r.touch ? 12 : 18}
                    />
                )}

                {/* Con el tráiler puesto el bloque se va a la esquina inferior
                    izquierda y, en apaisado, la sinopsis sigue ahí recortada a
                    dos líneas. En vertical el bloque se reduce al logo y su
                    play para no tapar el fotograma: la sinopsis completa vuelve
                    al soltar el tráiler. */}
                {!minimal && !trailerPeek && (
                    <HeroSynopsis
                        text={show.synopsis}
                        // El mismo tope que el logo de la serie.
                        maxWidth={r.touch ? 'min(78vw, 305px)' : 450}
                        align={left ? 'left' : (inlineJustify === 'center' ? 'center' : 'left')}
                        fontSize={r.touch ? 13 : 14}
                        marginTop={short ? 10 : r.touch ? 12 : 18}
                    />
                )}

                {showActionRow && (
                    <HeroActionsRow
                        more={
                            <MoreButton
                                id={show.id} size={18} type='show' itemTitle={show.title}
                                nextEpisodeId={
                                    show.seasons
                                        .find((s) => s.n === (show.cont?.seasonN ?? show.defaultSeason))
                                        ?.episodes.find((e) => e.n === (show.cont?.epN ?? 1))?.jfId
                                }
                                onShuffle={handleShuffle}
                                queueSubtitle={globalize.translate(
                                    'ValueSeasonEpisode',
                                    show.cont?.seasonN ?? show.defaultSeason,
                                    show.cont?.epN ?? 1
                                )}
                                queuePoster={show.poster}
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
                        id={show.id} size={18} type='show' itemTitle={show.title}
                        nextEpisodeId={
                            show.seasons
                                .find((s) => s.n === (show.cont?.seasonN ?? show.defaultSeason))
                                ?.episodes.find((e) => e.n === (show.cont?.epN ?? 1))?.jfId
                        }
                        onShuffle={handleShuffle}
                        queueSubtitle={globalize.translate(
                            'ValueSeasonEpisode',
                            show.cont?.seasonN ?? show.defaultSeason,
                            show.cont?.epN ?? 1
                        )}
                        queuePoster={show.poster}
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

function ShowDetail({ show, navigate }: { show: Show; navigate: Navigate }) {
    const r = useResponsive();
    // Datos técnicos del episodio que toca (resolución, códec, rango, pistas):
    // antes se enseñaban como badges sobre el hero y pertenecen a esta tabla.
    const target = showHeroTarget(show);
    const targetEp = show.seasons
        .find((s) => s.n === target.seasonN)
        ?.episodes.find((e) => e.n === target.epN);
    // Con una sola temporada el tab de temporadas sobra: se enseñan los
    // capítulos en un carrusel (ver `singleSeason`).
    const onlySeason = singleSeason(show);

    const tabs: DetailTab[] = [
        ...(onlySeason ?
            [{
                id: 'episodes',
                label: globalize.translate('Episodes'),
                content: <EpisodeCarousel show={show} season={onlySeason} navigate={navigate} />
            }] :
            [{
                id: 'seasons',
                label: globalize.translate('HeaderSeasons'),
                content: (
                    <>
                        <SeasonsHeading
                            seasonCount={show.seasons.length}
                            episodeCount={show.seasons.reduce((a, s) => a + s.total, 0)}
                            marginBottom={r.touch ? 18 : 32}
                        />

                        {/* En vertical la rejilla de pósters 2:3 se alargaba
                            demasiado (una temporada por fila, scroll eterno).
                            Un carrusel horizontal como el del reparto mantiene
                            las carátulas a su tamaño y deja ver varias de un
                            vistazo. El `paddingBottom` deja sitio a la sombra
                            M3 de las tarjetas. */}
                        <HorizontalScroller
                            deps={[show.seasons]}
                            gap={r.touch ? r.gap : 22}
                            style={{ paddingBottom: 8 }}
                        >
                            {show.seasons.map((s) => (
                                <SeasonCard key={s.n} show={show} season={s} navigate={navigate} />
                            ))}
                        </HorizontalScroller>
                    </>
                )
            }]),
        ...(show.cast.length > 0 ?
            [{
                id: 'cast',
                label: globalize.translate('HeaderCast'),
                content: <CastList cast={show.cast} navigate={navigate} label={null} />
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
                        <ShowMetadataRows show={show} />
                        {getItemGenres(show).length > 0 && (
                            <DetailRow label={globalize.translate('Genres')}>
                                <GenreLinks genres={getItemGenres(show)} navigate={navigate} />
                            </DetailRow>
                        )}
                        {show.runtime && show.runtime !== '—' && (
                            <DetailRow label={globalize.translate('LabelRuntimeMinutes')}>
                                <RuntimeDisplay runtime={show.runtime} />
                            </DetailRow>
                        )}
                        {show.premiere && (
                            <DetailRow label={globalize.translate('OptionPremiereDate')}>
                                {formatDateLong(show.premiere)}
                            </DetailRow>
                        )}
                        {show.status && (
                            <DetailRow label={globalize.translate('HeaderStatus')}>
                                <span style={{ color: '#fff' }}>{translateStatus(show.status)}</span>
                            </DetailRow>
                        )}
                        {targetEp?.video && (
                            <DetailRow label={globalize.translate('Video')}>{targetEp.video}</DetailRow>
                        )}
                        {targetEp?.audio && (
                            <DetailRow label={globalize.translate('Audio')}>{targetEp.audio}</DetailRow>
                        )}
                        {targetEp?.subtitles && (
                            <DetailRow label={globalize.translate('Subtitles')}>{targetEp.subtitles}</DetailRow>
                        )}
                        {targetEp?.container && (
                            <DetailRow label={globalize.translate('MediaInfoContainer')}>
                                {targetEp.container.toUpperCase()}
                            </DetailRow>
                        )}
                    </DetailTable>
                </div>
            )
        },
        {
            id: 'more',
            label: globalize.translate('HeaderMoreLikeThis'),
            content: (
                <LazySection>
                    <Similar currentId={show.id} navigate={navigate} showHeading={false} />
                </LazySection>
            )
        }
    ];

    return (
        <DetailBody>
            <DetailTabs key={show.id} tabs={tabs} />
        </DetailBody>
    );
}
