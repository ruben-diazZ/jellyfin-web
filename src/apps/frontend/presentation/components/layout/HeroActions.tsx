// La fila de acciones del hero de una ficha: el botón grande de reproducir,
// «añadir a lista» y el menú de opciones.
//
// Serie y película dicen cosas distintas en el botón —una habla de episodios y
// la otra de minutos— pero el botón en sí es el mismo: una píldora que se
// invierte a blanco cuando el título está visto y que, a medias, se rellena
// hasta donde va la reproducción.

import { useState, type ReactNode } from 'react';
import { Ic } from '../../theme/icons';
import { T } from '../../theme/tokens';
import { useResponsive } from '../../theme/responsive';
import { IconButton } from '../controls/buttons/IconButton';

type ButtonProps = {
    onClick: () => void;
    /**
     * El puntero (o el foco) ha llegado al botón. Sirve para adelantar
     * trabajo que se va a necesitar en cuanto lo pulsen: quien lo usa es el
     * pre-calentamiento del reproductor.
     */
    onHover?: () => void;
    /** Título terminado: el botón se invierte y el icono pasa a ser un tick. */
    complete: boolean;
    /** Progreso 0..1 que rellena el fondo; 0 = sin relleno. */
    progress?: number;
    /** Qué dice el botón. Recibe si el ratón está encima. */
    label: (hover: boolean) => ReactNode;
    /** Reduce el padding interno para ahorrar espacio vertical (ej. en el Home móvil). */
    compact?: boolean;
};

export function HeroPlayButton({ onClick, onHover, complete, progress = 0, label, compact }: ButtonProps) {
    const [hover, setHover] = useState(false);
    const inProgress = progress > 0 && progress < 1;
    return (
        <button
            onClick={onClick}
            // Mismo motivo que PlayBtn: sin bloquear el focus nativo, Chrome
            // scrollea unos px al pulsar (el botón vive en el hero 100vh con
            // flex-end) y el mouseup cae fuera → el click no dispara a la
            // primera. preventDefault en mousedown mantiene el click intacto
            // y la accesibilidad con Tab.
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => { setHover(true); onHover?.(); }}
            onMouseLeave={() => setHover(false)}
            // También al llegar con el teclado: quien navega con Tab merece el
            // mismo adelanto que quien llega con el ratón.
            onFocus={() => onHover?.()}
            style={{
                position: 'relative', overflow: 'hidden',
                display: 'flex', alignItems: 'center', gap: 12, padding: compact ? '12px 27px' : '16px 32px',
                background: complete ? '#fff' : 'transparent',
                color: complete ? '#000' : '#fff',
                border: complete ? 'none' : '1px solid rgba(255,255,255,0.4)',
                borderRadius: 999, whiteSpace: 'nowrap',
                fontFamily: T.ui, fontSize: 14, fontWeight: 600, letterSpacing: 0.3,
                cursor: 'pointer', transition: 'background .2s ease, border-color .2s ease'
            }}
        >
            {inProgress && (
                <span style={{
                    position: 'absolute', top: 0, bottom: 0, left: 0,
                    width: `${progress * 100}%`,
                    background: 'rgba(255,255,255,0.22)', pointerEvents: 'none'
                }} />
            )}
            <span style={{
                position: 'relative', zIndex: 1,
                display: 'flex', alignItems: 'center', gap: 12, whiteSpace: 'nowrap'
            }}>
                {complete ?
                    <Ic.Check size={16} stroke='#000' /> :
                    <Ic.Play size={16} fill='#fff' />}
                {label(hover)}
            </span>
        </button>
    );
}

type RowProps = {
    /** El botón grande; normalmente un `HeroPlayButton`. */
    children: ReactNode;
    /**
     * «Añadir a lista». Solo se pinta en desktop: en touch vive en el bottom
     * sheet del menú de opciones, que ahí es donde hay sitio.
     */
    myList?: ReactNode;
    /** Acciones secundarias como Shuffle. */
    extra?: ReactNode;
    more: ReactNode;
    /** La ficha de película centra la fila; la de serie la deja a la izquierda. */
    center?: boolean;
    /** Fuerza el margen superior en lugar del espaciado por defecto. */
    marginTop?: number | string;
};

export function HeroActionsRow({ children, myList, extra, more, center, marginTop }: RowProps) {
    const r = useResponsive();
    return (
        <div style={{
            marginTop: marginTop !== undefined ? marginTop : (r.touch ? 22 : 36),
            display: 'flex', alignItems: 'center',
            gap: r.touch ? 12 : 18, flexWrap: 'wrap',
            justifyContent: center ? 'center' : undefined
        }}>
            {center ? (
                <div style={{ position: 'relative' }}>
                    {children}
                    <div style={{
                        position: 'absolute', left: '100%', top: '50%',
                        transform: 'translateY(-50%)',
                        marginLeft: PLAY_TO_MORE_GAP,
                        display: 'flex', alignItems: 'center'
                    }}>
                        {more}
                    </div>
                </div>
            ) : (
                <>
                    {children}
                    {extra}
                    {!r.touch && myList && (
                        <>
                            {myList}
                            <div style={{
                                width: 1, height: 26,
                                background: 'rgba(255,255,255,0.18)', margin: '0 4px'
                            }} />
                        </>
                    )}
                    {more}
                </>
            )}
        </div>
    );
}

/**
 * Dónde apoya el bloque de texto: `HERO_POS.Esquina` lo deja a 120 px del
 * borde inferior. Con los altos aproximados de cada layout (géneros→sinopsis,
 * y 96 del botón), esta es la separación que deja el play centrado en él.
 */
const BLOCK_CENTER_BOTTOM_GAP = { touch: 150, desktop: 182 };

/** Vertical reproduciendo: el hero es solo el fotograma y el play va pegado abajo. */
const OVER_VIDEO_BOTTOM_GAP = 20;

/** Aire entre el play y los tres puntos, que cuelgan a su derecha. */
const PLAY_TO_MORE_GAP = 20;

type FloatingPlayProps = {
    visible: boolean;
    /** Botón de reproducir ya montado: la ficha sabe qué reproduce. */
    play: ReactNode;
    /** Menú de opciones de la ficha (el mismo del botón visible). */
    more: ReactNode;
    /** Sonido: el icono aparece al pausar o al mover el puntero. */
    showVolume: boolean;
    muted: boolean;
    onToggleMute: () => void;
    /**
     * Vertical reproduciendo: el hero se ha encogido al fotograma y no hay
     * bloque de texto que centrar, así que el play va pegado abajo, sobre el
     * vídeo.
     */
    overVideo?: boolean;
};

/**
 * Play flotante del hero mientras corre el tráiler de fondo.
 *
 * Con el tráiler puesto, el bloque de texto se va a la esquina inferior
 * izquierda y la fila de acciones se oculta: el play queda solo, centrado a la
 * altura del bloque y a su derecha, sin tapar la cara del fotograma. Película y
 * serie lo montaban clonado.
 */
export function HeroFloatingPlay({
    visible, play, more, showVolume, muted, onToggleMute, overVideo = false
}: FloatingPlayProps) {
    const r = useResponsive();
    return (
        <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
            paddingBottom: overVideo ?
                OVER_VIDEO_BOTTOM_GAP :
                BLOCK_CENTER_BOTTOM_GAP[r.touch ? 'touch' : 'desktop'],
            opacity: visible ? 1 : 0,
            pointerEvents: 'none',
            transition: 'opacity 500ms cubic-bezier(0.25, 1, 0.5, 1)',
            zIndex: 10
        }}>
            {/* Solo el play entra en el centrado: los tres puntos y el sonido
                cuelgan a su derecha, fuera del flujo, para que el botón caiga
                en el mismo eje que el aviso «Detalles». */}
            <div style={{ position: 'relative', pointerEvents: visible ? 'auto' : 'none' }}>
                {play}
                <div style={{
                    position: 'absolute', left: '100%', top: '50%',
                    transform: 'translateY(-50%)',
                    marginLeft: PLAY_TO_MORE_GAP,
                    display: 'flex', alignItems: 'center'
                }}>
                    {more}
                    <div style={{
                        opacity: showVolume ? 1 : 0,
                        pointerEvents: showVolume ? 'auto' : 'none',
                        transition: 'opacity 400ms ease'
                    }}>
                        <IconButton
                            onClick={onToggleMute}
                            ariaLabel={muted ? 'Activar sonido' : 'Silenciar'}
                            style={{ color: 'rgba(255,255,255,0.78)', padding: 8 }}
                        >
                            {muted ? <Ic.VolumeOff size={20} /> : <Ic.VolumeUp size={20} />}
                        </IconButton>
                    </div>
                </div>
            </div>
        </div>
    );
}
