import { memo, useCallback, useState, type CSSProperties, type ReactNode } from 'react';
import { preventMouseDown } from '../../../hooks/useStableClick';

type Props = {
    onClick?: (e: React.MouseEvent) => void;
    ariaLabel?: string;
    padding?: number;
    active?: boolean;
    style?: CSSProperties;
    children: ReactNode;
};

// Botón base de icono: sin fondo/borde, "scale" al hover, stopPropagation
// automático (para que un click en el corazón/tick de una tarjeta no navegue).
//
// `memo` + handlers con `useCallback` porque cada tarjeta de un carrusel monta
// 2-3 IconButton. Un re-render del contenedor sin esto repintaba docenas de
// botones en cascada; con props estables (`onClick` del padre memoizado), el
// `memo` corta la propagación.
export const IconButton = memo(function IconButtonBase({
    onClick, ariaLabel, padding = 4, active = false, style, children
}: Props) {
    const [hover, setHover] = useState(false);

    const handleClick = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        onClick?.(e);
    }, [onClick]);

    const handleMouseEnter = useCallback(() => setHover(true), []);
    const handleMouseLeave = useCallback(() => setHover(false), []);

    return (
        <button
            onClick={handleClick}
            // Mismo motivo que PlayBtn: sin bloquear el focus nativo del
            // mousedown, Chrome scrollea unos px para acomodar el focus ring
            // cuando el botón vive cerca del borde del viewport (heroes 100vh)
            // — se notaba al abrir el menú de los 3 puntos. El click y el Tab
            // siguen funcionando.
            onMouseDown={preventMouseDown}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            aria-label={ariaLabel}
            style={{
                background: 'none', border: 'none', cursor: 'pointer', padding,
                display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 0,
                transform: hover || active ? 'scale(1.14)' : 'scale(1)',
                transition: 'transform .2s',
                ...style
            }}
        >
            {children}
        </button>
    );
});
