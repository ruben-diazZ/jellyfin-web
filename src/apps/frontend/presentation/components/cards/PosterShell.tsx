import { memo, type MouseEvent, type ReactNode } from 'react';
import { T } from '../../theme/tokens';
import { posterDefault } from '../../theme/gradients';
import { CardProgress } from './CardProgress';
import { CardOverlay } from './CardOverlay';
import { PosterFrame } from './PosterFrame';
import { PosterOverlay } from './PosterOverlay';
import { SelectionMark } from './SelectionMark';

// Carcasa del póster vertical 2:3. La comparten la card de serie, la de
// película en fila y la de película en grid: las tres pintaban exactamente
// el mismo marco (degradado, botones en las esquinas, logo-o-título abajo,
// barra de progreso y pie) y solo se diferencian en qué botón de "visto"
// montan y qué dice el pie.

/** Props compartidas por ambas variantes. */
type BaseProps = {
    /** Imagen de fondo ya resuelta (póster, o backdrop si no hay póster). */
    cover?: string;
    onClick: () => void;
    /** Ancho fijo para las filas con scroll; null = llena la columna del grid. */
    width?: number | null;
    /** Degradado inferior; se deja configurable porque el grid lo usa más alto. */
    gradient?: string;
    /** Botón de "visto" (varía según sea serie, película o temporada). */
    watchedButton?: ReactNode;
    favButton?: ReactNode;
    logo?: string | null;
    title: string;
    /** Progreso 0..1. Solo se pinta a medias: ni empezado ni terminado. */
    progress?: number;
    /** Línea bajo la carátula: año, duración, tipo… */
    caption?: ReactNode;
    /** Modo selección: los botones de la carátula dejan paso a la marca. */
    selecting?: boolean;
    selected?: boolean;
    /** Clic derecho: abre el menú del item. Lo arma `useItemContextMenu`. */
    onContextMenu?: (e: MouseEvent) => void;
    /** El menú en sí, invisible hasta que se abre. */
    contextMenu?: ReactNode;
    borderRadius?: number;
    centerOverlay?: ReactNode;
    bottomOverlay?: ReactNode;
    onLogoClick?: (e: MouseEvent) => void;
    aspectRatio?: string;
};

/**
 * `kindLabel` solo tiene sentido cuando el shell va en modo `tile` (búsqueda,
 * listas): es la insignia superior «Serie» / «Película». En modo `full` la
 * esquina la ocupa el botón de visto o la marca de selección, así que el tipo
 * impide pasarlo por error.
 */
type Props = BaseProps & (
    | { variant?: 'full'; kindLabel?: never }
    | { variant: 'tile'; kindLabel?: string }
);

/**
 * Ancho del póster en desktop. 225px: las tarjetas de los carriles mantienen
 * presencia (5–6 por pantalla en 16:9) sin dominar el catálogo.
 */
export const POSTER_W = 225;

export const PosterShell = memo(function PosterShellBase({
    cover, onClick, width = null, gradient = posterDefault,
    watchedButton, favButton, logo, title, progress = 0, caption,
    selecting = false, selected = false, onContextMenu, contextMenu,
    variant = 'full', kindLabel, borderRadius, centerOverlay, bottomOverlay,
    onLogoClick, aspectRatio
}: Props) {
    const isTile = variant === 'tile';
    const inProgress = !isTile && progress > 0 && progress < 1;
    const computedRadius = borderRadius ?? (isTile ? 8 : undefined);

    const topLeftOverlay = selecting ? (
        <SelectionMark selected={selected} />
    ) : watchedButton ? (
        watchedButton
    ) : isTile && kindLabel ? (
        <span style={{
            fontSize: 10, letterSpacing: 1.5, textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.55)',
            background: 'rgba(0,0,0,0.5)',
            padding: '3px 7px', borderRadius: 4
        }}>
            {kindLabel}
        </span>
    ) : null;

    return (
        <div
            onClick={onClick}
            onContextMenu={onContextMenu}
            style={width == null ?
                { width: '100%', cursor: 'pointer' } :
                { width, flex: `0 0 ${width}px`, cursor: 'pointer' }}
            className='jfp-hoverlift'
        >
            <PosterFrame borderRadius={computedRadius} selected={selected} aspectRatio={aspectRatio}>
                {/* `<img>` y no `background-image`: un fondo CSS no admite
                    `loading='lazy'`, así que el navegador se descargaba de
                    golpe las carátulas de toda la rejilla —cientos— aunque no
                    se llegara a ver ninguna más allá de la primera fila. */}
                {cover && (
                    <img
                        src={cover}
                        alt=''
                        loading='lazy'
                        decoding='async'
                        style={{
                            position: 'absolute', inset: 0, width: '100%', height: '100%',
                            objectFit: 'cover', objectPosition: 'center'
                        }}
                    />
                )}
                <div style={{ position: 'absolute', inset: 0, background: gradient }} />
                <CardOverlay
                    top={isTile ? 8 : undefined}
                    left={isTile ? 10 : undefined}
                    topLeft={topLeftOverlay}
                    topRight={selecting ? null : favButton}
                />
                {isTile && !cover && (
                    <div style={{
                        position: 'absolute', inset: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontFamily: T.ui, fontSize: 32,
                        color: 'rgba(255,255,255,0.15)'
                    }}>
                        {title?.[0]}
                    </div>
                )}
                <PosterOverlay
                    logo={logo}
                    title={title}
                    inProgress={inProgress}
                    fontSize={isTile ? 'clamp(11px, 7.5cqi, 15px)' : undefined}
                    fontWeight={isTile ? 600 : undefined}
                    onLogoClick={onLogoClick}
                    largeLogo={aspectRatio === '16/9'}
                />
                {centerOverlay}
                {bottomOverlay}
                {inProgress && (
                    <CardProgress value={progress} />
                )}
            </PosterFrame>
            {caption && (
                <div style={{
                    marginTop: 10, fontFamily: T.ui, fontSize: 11, color: T.dim,
                    letterSpacing: 1, textTransform: 'uppercase'
                }}>
                    {caption}
                </div>
            )}
            {contextMenu}
        </div>
    );
});

