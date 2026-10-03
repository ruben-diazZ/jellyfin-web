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
    HeroFrame, HeroGenres, HeroMeta, HeroTitle, useHeroLayout, type HeroTweaks
} from '../components/layout/DetailHero';
import { HeroActionsRow, HeroFloatingPlay, HeroPlayButton } from '../components/layout/HeroActions';
import {
    DetailBody, DetailColumns, DetailRow, DetailStatus, DetailTable,
    GenreLinks, SectionLabel
} from '../components/layout/DetailSections';
import { SeasonsHeading } from '../components/layout/SeasonsHeading';
import { ShowMetadataRows } from '../components/layout/ShowMetadataRows';
import { Nav } from '../components/layout/Nav';
import { ScrollHint } from '../components/layout/ScrollHint';
import { MoreButton } from '../components/controls/buttons/MoreButton';
import { MyListButton } from '../components/controls/buttons/MyListButton';
import { useItemContextMenu } from '../components/controls/useItemContextMenu';
import { usePlayer } from '../components/player/PlayerProvider';
import { SeasonCard } from '../components/cards/SeasonCard';
import { DetailPageShell } from '../components/layout/DetailPageShell';
import { DetailOverviewSection } from '../components/layout/DetailOverviewSection';
import { Similar } from '../components/similar/Similar';
import { LazySection } from '../components/layout/LazySection';
import { RuntimeDisplay } from '../components/media/RuntimeDisplay';
import { useLandscape, useMobilePortrait, useResponsive, useShortViewport } from '../theme/responsive';
import type { Navigate } from '../../app/router';
import { ticksFromProgress } from '../../domain/player/format';
import { useShowEntity } from '../hooks/useDetailEntity';
import { useHeroTrailer } from '../hooks/useHeroTrailer';

type PageProps = { showId: string; navigate: Navigate; hero?: HeroTweaks };

export function ShowPage({ showId, navigate, hero }: PageProps) {
    const { item: show, error } = useShowEntity(showId, navigate);
    const isMobilePortrait = useMobilePortrait();
    if (!show) return <DetailStatus error={error} />;
    return (
        <DetailPageShell
            hero={<ShowHero show={show} navigate={navigate} hero={hero} />}
            style={{ background: isMobilePortrait ? '#000' : undefined }}
        >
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
    const { minimal, inlineJustify } = useHeroLayout(hero);
    const r = useResponsive();
    const short = useShortViewport();
    const landscape = useLandscape();
    // En vertical siempre el formato de móvil: el hero ocupa solo el 70% de la
    // pantalla para que el contenido ya sea visible sin scroll, aunque el ancho
    // lo clasifique como escritorio.
    const isMobilePortrait = useMobilePortrait();
    const { play, prewarm } = usePlayer();
    // En vertical manda el póster: el backdrop es 16:9 y a `cover` en una
    // pantalla alargada solo se ve su franja central. Tumbado manda el
    // backdrop encajado (con su rotación de fondos).
    const portraitPhone = !landscape;
    const heroImage = isMobilePortrait ? (show.poster || show.backdrop || '') : (show.backdrop || '');
    const targetEp = show.seasons
        .find((s) => s.n === target.seasonN)
        ?.episodes.find((e) => e.n === target.epN);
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

    const playButton = (
        <HeroPlayButton
            onClick={startPlay}
            onHover={() => targetEp?.jfId && prewarm(targetEp.jfId)}
            complete={complete}
            progress={inProgress ? progress : 0}
            // Al hover: solo tiempo restante (se expande
            // horizontalmente). Sin hover: episodio (T1 E01) o
            // estado (Visto/Reproducir).
            label={(hover) => (
                inProgress && hover && remaining ? remaining :
                    inProgress ? epLabel :
                        complete ? globalize.translate(hover ? 'WatchAgain' : 'Watched') :
                            `${globalize.translate('Play')} ${label}`
            )}
        />
    );

    const showBadges = targetEp?.mediaBadges ?? show.mediaBadges;

    const trailer = useHeroTrailer({
        id: show.id,
        hasTrailer: show.hasTrailer,
        localTrailerCount: show.localTrailerCount
    });
    const isTrailerActive = trailer.isActive;

    // Menú contextual sobre el hero: el mismo que el MoreButton visible, pero
    // se invoca con clic derecho sin tocar el botón.
    const ctx = useItemContextMenu({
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
    });
    return (
        <HeroFrame
            pos={isTrailerActive ? (isMobilePortrait ? 'Inferior' : 'Esquina') : undefined}
            hero={hero}
            backdrop={heroImage}
            backdrops={portraitPhone ? undefined : show.backdrops}
            onContextMenu={ctx.onContextMenu}
            trailerSource={trailer.source}
            trailerState={trailer.state}
            isMuted={trailer.isMuted}
            isPaused={trailer.isPaused}
            onError={trailer.onError}
            // En portrait táctil: hero reducido al 70% de pantalla, imagen en
            // el 65%, scrim agresivo para leer los botones. Mismo patrón que
            // EpisodePage. En landscape/desktop manda el comportamiento normal.
            // Si el trailer está activo en portrait, se encoge a 16:9 (56.25vw) para que suba el contenido.
            // Los 12px de más dejan el botón de play (anclado abajo) un poco por debajo
            // del vídeo; el backdrop se queda en 56.25vw, así que el vídeo no cambia.
            height={isMobilePortrait ? (isTrailerActive ? 'calc(56.25vw + 12px)' : 'calc(var(--jfp-viewport-h, 100vh) * 70 / 100)') : undefined}
            backdropHeight={isMobilePortrait ? (isTrailerActive ? '56.25vw' : 'calc(var(--jfp-viewport-h, 100vh) * 0.65)') : undefined}
            scrim={isMobilePortrait ? 1 : undefined}
            pad={isMobilePortrait ? '0 24px 0' : undefined}
            nav={
                <Nav
                    navigate={navigate}
                    breadcrumb={buildShowBreadcrumbs(show)}
                    actionId={show.id}
                    actionData={{ type: 'show', id: show.id }}
                />
            }
            footer={isMobilePortrait ? null : <ScrollHint label={globalize.translate('Episodes')} />}
        >
            <div style={{
                display: 'flex', flexDirection: 'column',
                alignItems: isTrailerActive ? 'flex-start' : (inlineJustify === 'center' ? 'center' : 'flex-start'),
                textAlign: isTrailerActive ? 'left' : (inlineJustify === 'center' ? 'center' : 'left'),
                opacity: (isMobilePortrait && isTrailerActive) ? 0 : 1,
                transform: (isMobilePortrait && isTrailerActive) ? 'translateY(8px) scale(0.92)' : 'none',
                pointerEvents: (isMobilePortrait && isTrailerActive) ? 'none' : 'auto',
                transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1), transform 550ms cubic-bezier(0.25, 1, 0.5, 1)',
                willChange: 'align-items, text-align, transform, opacity'
            }}>
                {!minimal && (
                    <HeroGenres
                        genres={getHeroGenres(show)}
                        navigate={navigate}
                        fontSize={10}
                        marginBottom={short ? 8 : 18}
                        justifyContent={isTrailerActive ? 'flex-start' : inlineJustify}
                        // En portrait: géneros en una sola fila, nunca wrap.
                        singleRow={isMobilePortrait}
                    />
                )}

                <HeroTitle
                    logo={show.logo}
                    title={show.title}
                    align={isTrailerActive ? 'left' : (inlineJustify === 'center' ? 'center' : 'left')}
                    logoMaxWidth={r.touch ? 'min(78vw, 305px)' : (isTrailerActive ? 280 : 450)}
                    // En táctil el tope va en vh: lo que no debe pasar es que
                    // el logo se coma el alto que necesitan el dato y el botón.
                    logoMaxHeight={r.touch ? (short ? 'min(20vh, 58px)' : 'min(14vh, 94px)') : (isTrailerActive ? 100 : 153)}
                    logoShadow='rgba(0,0,0,0.5)'
                    fontSize={
                        short ? 'clamp(22px, 5.5vh, 34px)' :
                            r.touch ? 'clamp(31px, 7vw, 54px)' : (isTrailerActive ? 'clamp(44px, 6vw, 85px)' : 'clamp(68px, 8vw, 120px)')
                    }
                    letterSpacing={r.touch ? -1 : -3}
                />

                {!minimal && !isTrailerActive && (
                    <HeroMeta
                        items={[show.year, formatSeasonsCount(show.seasons.length)]}
                        ageRating={show.rating.age}
                        imdbRating={show.rating.imdb}
                        badges={showBadges}
                        align={inlineJustify === 'center' ? 'center' : 'left'}
                        marginTop={short ? 8 : r.touch ? 12 : 18}
                    />
                )}

                <HeroActionsRow
                    myList={<MyListButton itemId={show.id} itemTitle={show.title} size='sm' />}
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
                >
                    {playButton}
                </HeroActionsRow>
            </div>

            <HeroFloatingPlay visible={isMobilePortrait && isTrailerActive}>
                {playButton}
            </HeroFloatingPlay>

            {ctx.menu}
        </HeroFrame>
    );
}

function ShowDetail({ show, navigate }: { show: Show; navigate: Navigate }) {
    const r = useResponsive();
    return (
        <DetailBody>
            <DetailColumns>
                <DetailOverviewSection
                    synopsis={show.synopsis}
                    cast={show.cast}
                    navigate={navigate}
                />

                <div>
                    <SectionLabel>{globalize.translate('HeaderDetails')}</SectionLabel>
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
                    </DetailTable>
                </div>
            </DetailColumns>

            <div style={{ marginTop: r.touch ? 44 : 88 }}>
                <SeasonsHeading
                    seasonCount={show.seasons.length}
                    episodeCount={show.seasons.reduce((a, s) => a + s.total, 0)}
                    marginBottom={r.touch ? 18 : 32}
                />

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: r.touch ? r.gap : 22 }}>
                    {show.seasons.map((s) => (
                        <SeasonCard key={s.n} show={show} season={s} navigate={navigate} />
                    ))}
                </div>
            </div>

            <LazySection>
                <Similar currentId={show.id} navigate={navigate} />
            </LazySection>
        </DetailBody>
    );
}
