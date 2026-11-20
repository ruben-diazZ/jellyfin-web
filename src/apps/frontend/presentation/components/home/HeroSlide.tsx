import React from 'react';
import { T } from '../../theme/tokens';
import { Ic } from '../../theme/icons';
import { formatEpisodeCode, formatRemainingCompact } from '../../utils/format';
import { PROTO_DATA, type CarouselSlide } from '../../../domain/models';
import { usePlayer } from '../player/PlayerProvider';
import { Backdrop } from '../layout/Backdrop';
import { PlayBtn } from '../controls/buttons/PlayBtn';
import { TextButton } from '../controls/buttons/TextButton';
import { IconButton } from '../controls/buttons/IconButton';
import { useItemContextMenu } from '../controls/useItemContextMenu';
import { MoreButton } from '../controls/buttons/MoreButton';
import { HeroTrailerVideo } from './HeroTrailerVideo';
import { HeroGenres } from '../layout/DetailHero';
import { useHeroBackdrop } from '../../theme/responsive';
import { useTrailerPeek } from '../../hooks/useTrailerPeek';
import { cleanGenres } from '../../../domain/genres';
import type { HeroTrailerState, TrailerSource } from '../../../domain/viewModels/HeroTrailerViewModel';
import type { Navigate } from '../../../app/router';

const HERO_VIGNETTE_STYLE: React.CSSProperties = { position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 35%, rgba(0,0,0,0.08) 48%, rgba(0,0,0,0.28) 62%, rgba(0,0,0,0.65) 78%, rgba(0,0,0,0.90) 92%, #000 100%)', pointerEvents: 'none' };

export const HeroSlide = React.memo(function HeroSlideBase({
    slide,
    width,
    navigate,
    onPlay,
    contentOpacity = 1,
    contentTranslateY = 0,
    interactive = true,
    isActive = false,
    trailerSource = null,
    trailerState = 'idle',
    isMuted = true,
    isPaused = false,
    onError,
    onToggleMute
}: {
    slide: CarouselSlide;
    width: string;
    navigate: Navigate;
    onPlay: () => void;
    contentOpacity?: number;
    contentTranslateY?: number;
    interactive?: boolean;
    isActive?: boolean;
    trailerSource?: TrailerSource | null;
    trailerState?: HeroTrailerState;
    isMuted?: boolean;
    isPaused?: boolean;
    onError?: (err?: unknown) => void;
    onToggleMute?: () => void;
}) {
    const isContinue = slide.type === 'continue';
    const isTrailerActive = isActive && trailerState !== 'idle' && !!trailerSource;
    const trailerMode: 'idle' | 'playing' | 'paused' = !isTrailerActive ? 'idle' : isPaused ? 'paused' : 'playing';
    // En playing: solo el cursor activa el peek minimal (logo + play + mute).
    const { visible: contentRevealed } = useTrailerPeek(trailerMode === 'playing', {
        pointerMovement: true,
        touchStart: true,
        keydown: true
    });
    // El bloque completo solo se muestra en idle; durante el tráiler el peek
    // minimal lo sustituye para no tapar el vídeo.
    const showContent = trailerMode === 'idle';
    const { prewarm } = usePlayer();
    const showData = PROTO_DATA.shows[slide.id] || PROTO_DATA.movies[slide.id];
    const logo = slide.logo ?? showData?.logo;
    const heroGenres = cleanGenres(slide.genres ?? showData?.genres).slice(0, 3);
    const ageRating = slide.officialRating ?? showData?.rating?.age;
    const imdbRating = slide.communityRating ?? showData?.rating?.imdb;

    const ctx = useItemContextMenu({
        id: slide.jfEpisodeId ?? slide.id,
        type: slide.type === 'continue' && slide.jfEpisodeId ? 'episode' :
            (slide.kind === 'movie' ? 'movie' : 'show'),
        itemTitle: slide.title,
        queueSubtitle: isContinue && slide.season != null && slide.episode != null ?
            formatEpisodeCode(slide.season, slide.episode) :
            String(slide.year),
        queuePoster: slide.poster
    });

    const goDetail = () => {
        if (slide.kind === 'movie') navigate({ page: 'movie', movieId: slide.id });
        else navigate({ page: 'show', showId: slide.id });
    };
    const goSeason = () => {
        if (slide.season == null) return;
        navigate({ page: 'season', showId: slide.id, seasonN: slide.season });
    };
    const goEpisode = () => {
        if (slide.season == null || slide.episode == null) return;
        navigate({ page: 'episode', showId: slide.id, seasonN: slide.season, epN: slide.episode });
    };

    const useBackdrop = useHeroBackdrop();
    const image = useBackdrop ? (slide.backdrop || slide.poster) : (slide.poster || slide.backdrop);

    return (
        <div
            style={{ width, height: '100%', position: 'relative', flexShrink: 0 }}
            onContextMenu={ctx.onContextMenu}
        >
            <Backdrop
                src={image} srcs={useBackdrop ? slide.backdrops : undefined}
                sharp
                bottomFade
                vignette={0.32}
            />

            {isActive && trailerSource && isTrailerActive && (
                <HeroTrailerVideo
                    source={trailerSource}
                    isMuted={isMuted}
                    isPaused={isPaused}
                    onError={onError ?? (() => {})}
                />
            )}

            <div style={HERO_VIGNETTE_STYLE} />

            <div style={{
                position: 'absolute', inset: 0, padding: '0 48px 168px',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end',
                textAlign: 'center',
                opacity: contentOpacity,
                transform: `translateY(${contentTranslateY}px)`,
                pointerEvents: interactive ? 'auto' : 'none',
                willChange: 'opacity, transform'
            }}>
                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        textAlign: 'center',
                        maxWidth: '100%',
                        // El bloque no se mueve: sin transform no hay animación
                        // fantasma al cambiar entre playing y paused. En playing
                        // solo se asoma con un gesto del usuario.
                        opacity: showContent ? 1 : 0,
                        transition: 'opacity 550ms ease',
                        willChange: 'opacity',
                        pointerEvents: showContent ? 'auto' : 'none'
                    }}
                >
                    {/* Géneros y metadatos solo en idle */}
                    {heroGenres.length > 0 && trailerMode === 'idle' && (
                        <div>
                            <HeroGenres
                                genres={heroGenres}
                                navigate={navigate}
                                fontSize={12}
                                marginBottom={15}
                                justifyContent='center'
                            />
                        </div>
                    )}

                    <TextButton
                        onClick={goDetail}
                        label={slide.title}
                        style={{ display: 'block', marginBottom: 20 }}
                    >
                        {logo ? (
                            <img
                                src={logo}
                                alt={slide.title}
                                decoding='async'
                                style={{
                                    maxWidth: 518,
                                    maxHeight: 176,
                                    width: 'auto', height: 'auto',
                                    objectFit: 'contain', filter: 'drop-shadow(0 4px 50px rgba(0,0,0,0.6))'
                                }}
                            />
                        ) : (
                            <h1 style={{
                                fontFamily: T.ui,
                                fontSize: 'clamp(64px, 7.7vw, 128px)',
                                lineHeight: 0.92,
                                margin: 0, fontWeight: 250, letterSpacing: -2,
                                textShadow: '0 4px 50px rgba(0,0,0,0.55)', textWrap: 'balance'
                            }}>
                                {slide.title}
                            </h1>
                        )}
                    </TextButton>

                    {/* Metadatos (año, rating…) solo en idle */}
                    {trailerMode === 'idle' && (isContinue && slide.season != null ? (
                        <div style={{
                            fontFamily: T.ui, fontSize: 15, color: 'rgba(255,255,255,0.72)',
                            marginBottom: 22, display: 'flex', alignItems: 'center', gap: 13,
                            flexWrap: 'wrap', justifyContent: 'center'
                        }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                                <span style={{
                                    width: 5, height: 5, borderRadius: 999, background: '#fff',
                                    display: 'inline-block', animation: 'jfp-pulse 1.8s ease-in-out infinite'
                                }} />
                                <TextButton onClick={goSeason} highlight>
                                    {`T${slide.season}`}
                                </TextButton>
                                {slide.episode != null && (
                                    <>
                                        {' · '}
                                        <TextButton
                                            onClick={goEpisode}
                                            highlight
                                            style={{ display: 'flex', alignItems: 'center', gap: 13 }}
                                        >
                                            {`E${slide.episode}`}
                                            {slide.episodeTitle && (
                                                <>
                                                    <Ic.Dot />
                                                    <span style={{ fontFamily: T.ui, fontSize: 20 }}>
                                                        {slide.episodeTitle}
                                                    </span>
                                                </>
                                            )}
                                        </TextButton>
                                    </>
                                )}
                            </span>
                        </div>
                    ) : (
                        <div style={{
                            fontFamily: T.ui, fontSize: 14, color: 'rgba(255,255,255,0.7)',
                            marginBottom: 22, display: 'flex', alignItems: 'center', justifyContent: 'center',
                            gap: 13, flexWrap: 'wrap'
                        }}>
                            <span style={{ letterSpacing: 2, fontWeight: 500 }}>{slide.year}</span>
                            {ageRating && (
                                <>
                                    <Ic.Dot />
                                    <span style={{
                                        border: '1px solid rgba(255,255,255,0.35)',
                                        padding: '2px 8px', fontSize: 12, fontWeight: 600,
                                        borderRadius: 3, letterSpacing: 0.5, lineHeight: 1,
                                        color: 'rgba(255,255,255,0.9)'
                                    }}>
                                        {ageRating}
                                    </span>
                                </>
                            )}
                            {imdbRating != null && imdbRating > 0 && (
                                <>
                                    <Ic.Dot />
                                    <span style={{
                                        display: 'inline-flex', alignItems: 'center', gap: 7,
                                        fontWeight: 600, fontSize: 14, color: 'rgba(255,255,255,0.95)'
                                    }}>
                                        <Ic.Imdb /> {imdbRating.toFixed(1)}
                                    </span>
                                </>
                            )}
                        </div>
                    ))}
                </div>

                {/* Logo encima del play — solo cuando el tráiler está pausado */}
                {trailerMode === 'paused' && (
                    <div style={{
                        position: 'absolute',
                        bottom: 'calc(168px + 106px + 20px)',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'auto',
                        animation: 'jfp-fade-in 0.4s ease-out both'
                    }}>
                        <TextButton onClick={goDetail} label={slide.title}>
                            {logo ? (
                                <img
                                    src={logo}
                                    alt={slide.title}
                                    decoding='async'
                                    style={{
                                        maxWidth: 322,
                                        maxHeight: 92,
                                        width: 'auto',
                                        height: 'auto',
                                        objectFit: 'contain',
                                        filter: 'drop-shadow(0 4px 30px rgba(0,0,0,0.65))',
                                        display: 'block'
                                    }}
                                />
                            ) : (
                                <span style={{
                                    fontFamily: T.ui, fontSize: 32, fontWeight: 300,
                                    letterSpacing: -0.5, textShadow: '0 2px 20px rgba(0,0,0,0.6)',
                                    whiteSpace: 'nowrap'
                                }}>
                                    {slide.title}
                                </span>
                            )}
                        </TextButton>
                    </div>
                )}

                {/* Logo minimal de peek — solo en playing, al mover el cursor */}
                {trailerMode === 'playing' && (
                    <div style={{
                        position: 'absolute',
                        bottom: 'calc(168px + 106px + 20px)',
                        left: '50%',
                        transform: `translateX(-50%) translateY(${contentRevealed ? 0 : 10}px)`,
                        opacity: contentRevealed ? 1 : 0,
                        pointerEvents: contentRevealed ? 'auto' : 'none',
                        transition: 'opacity 350ms ease, transform 350ms ease',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <TextButton onClick={goDetail} label={slide.title}>
                            {logo ? (
                                <img
                                    src={logo} alt={slide.title} decoding='async'
                                    style={{
                                        maxWidth: 322, maxHeight: 92,
                                        width: 'auto', height: 'auto',
                                        objectFit: 'contain',
                                        filter: 'drop-shadow(0 4px 30px rgba(0,0,0,0.65))',
                                        display: 'block'
                                    }}
                                />
                            ) : (
                                <span style={{
                                    fontFamily: T.ui, fontSize: 32, fontWeight: 300,
                                    letterSpacing: -0.5, textShadow: '0 2px 20px rgba(0,0,0,0.6)',
                                    whiteSpace: 'nowrap'
                                }}>{slide.title}</span>
                            )}
                        </TextButton>
                    </div>
                )}

                <div style={{
                    position: 'relative',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    marginBottom: isContinue ? 15 : 0
                }}>
                    <div>
                        <PlayBtn
                            size={106}
                            onClick={onPlay}
                            onHover={() => {
                                const prewarmId = slide.jfEpisodeId ?? (slide.kind === 'movie' ? slide.id : undefined);
                                if (prewarmId) prewarm(prewarmId);
                            }}
                            progress={isContinue ? slide.progress : null}
                            hoverText={isContinue ? formatRemainingCompact(slide.remaining) || null : null}
                        />
                    </div>
                    <div style={{
                        position: 'absolute',
                        left: 'calc(50% + 63px)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4
                    }}>
                        <MoreButton
                            id={slide.jfEpisodeId ?? slide.id}
                            size={18}
                            type={slide.type === 'continue' && slide.jfEpisodeId ? 'episode' :
                                (slide.kind === 'movie' ? 'movie' : 'show')}
                            itemTitle={slide.title}
                            queueSubtitle={isContinue && slide.season != null && slide.episode != null ?
                                formatEpisodeCode(slide.season, slide.episode) :
                                String(slide.year)}
                            queuePoster={slide.poster}
                        />
                        <div style={{
                            opacity: trailerMode === 'paused' || (trailerMode === 'playing' && contentRevealed) ? 1 : 0,
                            pointerEvents: trailerMode === 'paused' || (trailerMode === 'playing' && contentRevealed) ? 'auto' : 'none',
                            transition: 'opacity 400ms ease'
                        }}>
                            <IconButton
                                onClick={onToggleMute}
                                ariaLabel={isMuted ? 'Activar sonido' : 'Silenciar'}
                                style={{ color: 'rgba(255,255,255,0.78)', padding: 8 }}
                            >
                                {isMuted ? <Ic.VolumeOff size={20} /> : <Ic.VolumeUp size={20} />}
                            </IconButton>
                        </div>
                    </div>
                </div>
            </div>
            {ctx.menu}
        </div>
    );
});
