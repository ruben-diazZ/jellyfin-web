import { memo, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { landscapeDefault } from '../../theme/gradients';
import { CardOverlay } from './CardOverlay';
import { CardProgress } from './CardProgress';
import { SelectionMark } from './SelectionMark';

type LandscapeCardShellProps = {
    cover?: string;
    coverFilter?: string;
    coverTransform?: string;
    onClick: () => void;
    onContextMenu?: (e: MouseEvent) => void;
    width?: number | string;
    flex?: string;
    height?: number;
    aspectRatio?: string;
    /** Marca de selección activa (outline). */
    selected?: boolean;
    /**
     * Modo selección: con `true`, topLeft se sustituye por la marca redonda
     * y topRight se oculta, igual que en `PosterShell`. Evita que cada
     * tarjeta reimplemente la condicional.
     */
    selecting?: boolean;
    outline?: string;
    outlineOffset?: number;
    gradient?: string;
    topLeft?: ReactNode;
    topRight?: ReactNode;
    centerOverlay?: ReactNode;
    bottomOverlay?: ReactNode;
    progress?: number;
    footer?: ReactNode;
    contextMenu?: ReactNode;
    style?: CSSProperties;
};

/**
 * Shell unificado para tarjetas 16:9 apaisadas (CwCard, EpCard).
 *
 * `memo` porque este shell es el núcleo de carruseles con 8-12 tarjetas
 * (EpisodeCarousel, ContinueWatching). Sin él, cualquier interacción con
 * una tarjeta rerenderizaba todas las demás del mismo carrusel.
 */
export const LandscapeCardShell = memo(function LandscapeCardShellBase({
    cover,
    coverFilter,
    coverTransform,
    onClick,
    onContextMenu,
    width,
    flex,
    height,
    aspectRatio = '16/9',
    selected = false,
    selecting = false,
    outline,
    outlineOffset,
    gradient = landscapeDefault,
    topLeft,
    topRight,
    centerOverlay,
    bottomOverlay,
    progress = 0,
    footer,
    contextMenu,
    style
}: LandscapeCardShellProps) {
    const computedOutline = outline ?? (selected ? '3px solid #fff' : undefined);
    const computedOffset = outlineOffset ?? (selected ? -3 : undefined);
    const resolvedTopLeft = selecting ? <SelectionMark selected={selected} /> : topLeft;
    const resolvedTopRight = selecting ? null : topRight;

    return (
        <div
            onClick={onClick}
            onContextMenu={onContextMenu}
            style={{
                position: 'relative',
                cursor: 'pointer',
                width,
                flex,
                ...style
            }}
            className='jfp-hoverlift'
        >
            <div
                className='jfp-card-m3'
                style={{
                    height,
                    aspectRatio: height ? undefined : aspectRatio,
                    borderRadius: 6,
                    overflow: 'hidden',
                    position: 'relative',
                    background: '#0b0b0b',
                    outline: computedOutline,
                    outlineOffset: computedOffset
                }}
            >
                {cover && (
                    // `<img>` y no `background-image`: el fondo CSS se descarga
                    // en cuanto se pinta la tarjeta y no admite `loading='lazy'`,
                    // así que un carrusel largo bajaba todas las miniaturas de
                    // golpe aunque no se llegara a deslizar hasta ellas.
                    <img
                        src={cover}
                        alt=''
                        loading='lazy'
                        decoding='async'
                        style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: 'center',
                            filter: coverFilter,
                            transform: coverTransform,
                            transition: coverFilter || coverTransform ? 'filter .4s, transform .4s' : undefined
                        }}
                    />
                )}
                <div style={{ position: 'absolute', inset: 0, background: gradient }} />

                <CardOverlay
                    topLeft={resolvedTopLeft}
                    topRight={resolvedTopRight}
                />

                {centerOverlay}
                {bottomOverlay}

                {progress > 0 && (
                    <CardProgress value={progress} />
                )}
            </div>
            {footer}
            {contextMenu}
        </div>
    );
});
