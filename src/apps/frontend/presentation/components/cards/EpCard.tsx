import { memo } from 'react';
import { T } from '../../theme/tokens';
import { Ic } from '../../theme/icons';
import { useWatched } from '../../../domain/bridge/useWatched';
import { FavButton } from '../controls/buttons/FavButton';
import { WatchedButton } from '../controls/toggles/WatchedButton';
import type { Show, Season, Episode } from '../../../domain/models';
import type { Navigate } from '../../../app/router';
import { episodeKey } from '../../../domain/stores';
import { useCardInteractions } from './useCardInteractions';
import { LandscapeCardShell } from './LandscapeCardShell';
import { episodeCard } from '../../theme/gradients';
import { formatEpisodeCode } from '../../utils/format';

type Props = {
    show: Show;
    season: Season;
    ep: Episode;
    navigate: Navigate;
    /** Capítulo abierto en la ficha: se marca y no se desenfoca. */
    active?: boolean;
};

// Tarjeta de episodio. La preview solo se ve nítida si el episodio está
// visto o en progreso; en otro caso se desenfoca para preservar spoilers.
export const EpCard = memo(function EpCardBase({ show, season, ep, navigate, active = false }: Props) {
    const [liveW] = useWatched(episodeKey(show.id, season.n, ep.n));
    const watched = ep.watched >= 1 || liveW;
    const inProgress = !watched && ep.watched > 0 && ep.watched < 1;
    // El capítulo abierto cuenta como «en reproducción»: su preview ya está
    // en el hero de la ficha, así que no hay nada que destripar.
    const current = active || ep.current === true;
    const revealed = watched || inProgress || current;
    const epId = ep.jfId ?? episodeKey(show.id, season.n, ep.n);
    const wKey = episodeKey(show.id, season.n, ep.n);

    const interactions = useCardInteractions({
        id: epId,
        title: ep.title ?? `${show.title} · E${ep.n}`,
        kind: 'episode',
        poster: ep.thumb ?? show.poster,
        watchedKey: wKey,
        showId: show.id,
        seasonN: season.n,
        epN: ep.n,
        queueSubtitle: `${show.title} · ${formatEpisodeCode(season.n, ep.n)}`,
        queuePoster: ep.thumb ?? show.poster
    }, navigate);

    return (
        <LandscapeCardShell
            cover={ep.thumb}
            coverFilter={revealed ? 'none' : 'blur(12px)'}
            coverTransform={revealed ? 'none' : 'scale(1.25)'}
            selected={interactions.selected}
            selecting={interactions.selecting}
            outline={interactions.selected ? '3px solid #fff' : current ? '2px solid rgba(255,255,255,0.95)' : 'none'}
            // Hacia dentro: el carril recorta el eje vertical y un contorno
            // exterior se comería el borde de arriba de la tarjeta.
            outlineOffset={interactions.selected ? -3 : current ? -2 : 0}
            gradient={episodeCard}
            onClick={interactions.onClick}
            onContextMenu={interactions.onContextMenu}
            contextMenu={interactions.contextMenu}
            progress={inProgress ? ep.watched : 0}
            topLeft={
                <div style={{
                    fontFamily: T.ui, fontSize: 30, lineHeight: 1,
                    textShadow: '0 2px 14px rgba(0,0,0,0.6)',
                    marginTop: 2, marginLeft: 4
                }}>
                    {String(ep.n).padStart(2, '0')}
                </div>
            }
            topRight={
                // Visto a la izquierda del corazón: el orden que ya tenía la
                // tarjeta del siguiente episodio cuando existía.
                <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <WatchedButton id={wKey} serverId={ep.jfId} size={15} />
                    <FavButton id={wKey} size={15} />
                </div>
            }
            bottomOverlay={watched ? (
                <div style={{
                    position: 'absolute', bottom: 8, right: 8,
                    width: 22, height: 22, borderRadius: '50%',
                    background: 'rgba(255,255,255,0.95)', color: '#000',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                    <Ic.Check size={12} />
                </div>
            ) : null}
        />
    );
});

