import globalize from 'lib/globalize';

import { T } from '../theme/tokens';
import { formatEpisodeCode, formatDateLong, formatRemainingCompact } from '../utils/format';
import { findSeason, type Show, type Season, type Episode } from '../../domain/models';
import { useWatched } from '../../domain/bridge/useWatched';
import { HeroFrame, HeroMeta, HeroSynopsis } from '../components/layout/DetailHero';
import {
    DetailBody, DetailRow, DetailStatus, DetailTable, DetailTabs, SectionLabel,
    type DetailTab
} from '../components/layout/DetailSections';
import { Nav } from '../components/layout/Nav';
import { buildShowBreadcrumbs } from '../utils/breadcrumbs';
import { HeroActionsRow, HeroPlayButton } from '../components/layout/HeroActions';
import { MyListButton } from '../components/controls/buttons/MyListButton';
import { usePlayer } from '../components/player/PlayerProvider';
import { MoreButton } from '../components/controls/buttons/MoreButton';
import { DetailPageShell } from '../components/layout/DetailPageShell';
import { CastList } from '../components/cast/CastList';
import { EpisodeCarousel } from '../components/cards/EpisodeCarousel';
import { Similar } from '../components/similar/Similar';
import { LazySection } from '../components/layout/LazySection';
import { RuntimeDisplay } from '../components/media/RuntimeDisplay';
import type { Navigate } from '../../app/router';
import { episodeKey } from '../../domain/stores';
import { ticksFromProgress } from '../../domain/player/format';
import { useDetailHeroHeader } from '../hooks/useDetailHeroHeader';
import { useLeaveWhen, useShowEntity } from '../hooks/useDetailEntity';

type PageProps = { showId: string; seasonN: number; epN: number; navigate: Navigate };

export function EpisodePage({ showId, seasonN, epN, navigate }: PageProps) {
    const { item: show, error } = useShowEntity(showId, navigate);
    const season = show ? findSeason(show, seasonN) : null;
    const ep = season ? season.episodes.find((e) => e.n === epN) : null;
    // El episodio ya no está en una serie que sí existe: lo han borrado. Si lo
    // que falta es la temporada entera, se sube un nivel más.
    useLeaveWhen(!!show && !ep, season ?
        { page: 'season', showId, seasonN } :
        { page: 'show', showId }, navigate);
    if (!show || !season || !ep) {
        if (error || !show) return <DetailStatus error={error} />;
        // Serie cargada pero temporada/episodio inexistentes en la URL.
        return null;
    }
    return (
        <DetailPageShell hero={<EpisodeHero show={show} season={season} ep={ep} navigate={navigate} />}>
            <EpisodeDetail show={show} season={season} ep={ep} navigate={navigate} />
        </DetailPageShell>
    );
}

function EpisodeHero({
    show, season, ep, navigate
}: {
    show: Show; season: Season; ep: Episode; navigate: Navigate;
}) {
    const { play, prewarm } = usePlayer();
    // El tick del Nav escribe en el store local; leerlo aquí mantiene el play
    // en sincronía al instante (sin esperar a que se recargue la serie).
    const [localWatched] = useWatched(episodeKey(show.id, season.n, ep.n));
    const watched = localWatched || ep.watched >= 1;
    const inProgress = !watched && ep.watched > 0 && ep.watched < 1;
    // Texto que sale SOLO al pasar el ratón por el círculo: «Ver de nuevo» si
    // está visto, minutos restantes si está a medias. El resto del tiempo el
    // botón muestra el tick / el play, sin ningún texto suelto debajo.
    const hoverText = watched ?
        globalize.translate('WatchAgain') :
        inProgress && ep.runtime ?
            formatRemainingCompact(Math.round((1 - ep.watched) * ep.runtime)) :
            null;
    const startPlay = () => {
        if (!ep.jfId) return;
        play({
            itemId: ep.jfId,
            title: `${show.title} · ${formatEpisodeCode(season.n, ep.n)} — ${ep.title ?? ''}`,
            startTicks: ep.watched < 1 ? ticksFromProgress(ep.runtime, ep.watched) : undefined
        });
    };
    const {
        r, short, isMobilePortrait, ctx, frameProps
    } = useDetailHeroHeader({
        // En vertical manda `poster`. Para un episodio eso es su fotograma, no
        // la carátula de la serie: con el póster de la serie el hero del
        // episodio enseñaba la imagen equivocada. El póster queda solo como
        // último recurso si el capítulo no tiene ninguna imagen.
        poster: ep.thumbHD || ep.thumb || show.poster,
        backdrop: ep.thumbHD || ep.thumb || '',
        // El menú contextual del hero es el mismo que el MoreButton visible,
        // pero se invoca con clic derecho sin tocar el botón.
        contextMenu: {
            id: ep.jfId ?? episodeKey(show.id, season.n, ep.n),
            type: 'episode',
            itemTitle: ep.title ?? `${show.title} · E${ep.n}`,
            queueSubtitle: `${show.title} · ${formatEpisodeCode(season.n, ep.n)}`,
            queuePoster: ep.thumb ?? show.poster
        },
        mobileBackdropHeight: 'calc(var(--jfp-viewport-h, 100vh) * 0.55)',
        scrollHint: globalize.translate('HeaderDetails')
    });
    return (
        <HeroFrame
            {...frameProps}
            // El fondo es el fotograma del propio episodio: nítido y sin
            // degradado extra en desktop, pero en móvil pide uno oscuro para los botones.
            scrim={isMobilePortrait ? 1 : 0}
            pos='Inferior'
            pad={isMobilePortrait ? '0 24px 0' : '0 56px 100px'}
            nav={
                <Nav
                    navigate={navigate}
                    breadcrumb={buildShowBreadcrumbs(show, season, ep)}
                    actionId={episodeKey(show.id, season.n, ep.n)}
                    actionData={ep.jfId ? { type: 'episode', id: ep.jfId } : undefined}
                />
            }
        >
            <div style={{
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', textAlign: 'center',
                width: '100%',
                transition: 'all 550ms cubic-bezier(0.25, 1, 0.5, 1)',
                willChange: 'align-items, text-align, transform'
            }}>
                <div style={{
                    fontFamily: T.ui, fontSize: r.touch ? 10 : 11,
                    letterSpacing: r.touch ? 2.5 : 4, textTransform: 'uppercase',
                    color: 'rgba(255,255,255,0.55)',
                    marginBottom: short ? 6 : 12,
                    maxWidth: '100%', overflow: 'hidden',
                    whiteSpace: 'nowrap', textOverflow: 'ellipsis'
                }}>
                    {show.title} · {formatEpisodeCode(season.n, ep.n)}
                </div>

                <h1 style={{
                    fontFamily: T.ui,
                    fontSize: short ? 'clamp(20px, 5vh, 30px)' :
                        r.touch ? 'clamp(24px, 6vw, 38px)' : 'clamp(29px, 3.6vw, 52px)',
                    lineHeight: 1.05,
                    margin: 0, fontWeight: 300, letterSpacing: -0.5,
                    textWrap: 'balance',
                    minWidth: 0,
                    overflow: 'hidden', display: '-webkit-box',
                    WebkitLineClamp: 2, WebkitBoxOrient: 'vertical'
                }}>
                    {ep.title}
                </h1>

                {/* Sin badges técnicos: el "1080p · HEVC · SDR" ya está en la
                    fila Video de la pestaña DETALLES, como en películas y series. */}
                <HeroMeta
                    items={[
                        ep.runtime != null ? <RuntimeDisplay runtime={ep.runtime} autoCycle>{globalize.translate('ValueMinutes', ep.runtime)}</RuntimeDisplay> : null,
                        ep.date ? formatDateLong(ep.date) : null
                    ]}
                    align='center'
                    color='rgba(255,255,255,0.75)'
                    marginTop={short ? 8 : 12}
                />

                {/* Dos líneas y puntos para desplegarla, igual que en el resto
                    de fichas. Se usa la sinopsis del episodio, no la de la
                    temporada, que es la que habla del capítulo. */}
                <HeroSynopsis
                    text={ep.synopsis}
                    maxWidth={r.touch ? 'min(78vw, 325px)' : 520}
                    align='center'
                    fontSize={r.touch ? 13 : 14}
                    marginTop={short ? 10 : r.touch ? 12 : 20}
                />

                <HeroActionsRow
                    center
                    myList={<MyListButton itemId={ep.jfId ?? episodeKey(show.id, season.n, ep.n)} itemTitle={ep.title ?? ''} size='sm' />}
                    more={
                        <MoreButton
                            id={ep.jfId ?? episodeKey(show.id, season.n, ep.n)}
                            size={18} type='episode' itemTitle={ep.title}
                            queueSubtitle={`${show.title} · ${globalize.translate('ValueSeasonEpisode', season.n, ep.n)}`}
                            queuePoster={ep.thumb ?? show.poster}
                        />
                    }
                >
                    <HeroPlayButton
                        onClick={startPlay}
                        onHover={() => ep.jfId && prewarm(ep.jfId)}
                        complete={watched}
                        progress={inProgress ? ep.watched : 0}
                        label={(hover) => (
                            inProgress ? (hover && hoverText ? hoverText : formatEpisodeCode(season.n, ep.n)) :
                                watched ? globalize.translate(hover ? 'WatchAgain' : 'Watched') :
                                    formatEpisodeCode(season.n, ep.n)
                        )}
                    />
                </HeroActionsRow>
            </div>
            {ctx.menu}
        </HeroFrame>
    );
}

function EpisodeDetail({
    show, season, ep, navigate
}: {
    show: Show; season: Season; ep: Episode; navigate: Navigate;
}) {
    const tabs: DetailTab[] = [
        // Capítulos primero: es lo que se busca al abrir un episodio. Después
        // reparto, datos y similares, igual que en el resto de fichas.
        {
            id: 'episodes',
            label: globalize.translate('Episodes'),
            content: (
                <>
                    <SectionLabel>{globalize.translate('ValueSeason', season.n)}</SectionLabel>
                    {/* Un carril normal que empieza por el primer capítulo;
                        el abierto va marcado por si se llega a él al deslizar. */}
                    <EpisodeCarousel
                        show={show} season={season} navigate={navigate}
                        activeN={ep.n}
                    />
                </>
            )
        },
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
                        {(ep.director || show.directors) && (
                            <DetailRow label={globalize.translate('Director')}>
                                {ep.director || show.directors}
                            </DetailRow>
                        )}
                        {(ep.writer || show.creator) && (
                            <DetailRow label={globalize.translate('Writer')}>
                                {ep.writer || show.creator}
                            </DetailRow>
                        )}
                        {ep.date && (
                            <DetailRow label={globalize.translate('AirDate')}>
                                {formatDateLong(ep.date)}
                            </DetailRow>
                        )}
                        {ep.runtime != null && (
                            <DetailRow label={globalize.translate('LabelRuntimeMinutes')}>
                                <RuntimeDisplay runtime={ep.runtime}>
                                    {globalize.translate('ValueMinutes', ep.runtime)}
                                </RuntimeDisplay>
                            </DetailRow>
                        )}
                        <DetailRow label={globalize.translate('Video')}>{ep.video ?? '—'}</DetailRow>
                        <DetailRow label={globalize.translate('Audio')}>{ep.audio ?? '—'}</DetailRow>
                        <DetailRow label={globalize.translate('Subtitles')}>{ep.subtitles ?? '—'}</DetailRow>
                        {ep.container && (
                            <DetailRow label={globalize.translate('MediaInfoContainer')}>
                                {ep.container.toUpperCase()}
                            </DetailRow>
                        )}
                        {show.studio && (
                            <DetailRow label={globalize.translate('Studio')}>{show.studio}</DetailRow>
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
            <DetailTabs key={`${show.id}-${season.n}-${ep.n}`} tabs={tabs} />
        </DetailBody>
    );
}

