import { SynopsisText } from '../layout/SynopsisText';

type PersonBioProps = {
    bio: string;
    isWidescreen?: boolean;
};

/**
 * Párrafo de biografía desplegable.
 *
 * El recorte por líneas, el botón para expandir y el estado de abierto/cerrado
 * los pone `SynopsisText`, que es el mismo mecanismo de la sinopsis de las
 * fichas: aquí solo quedan las medidas y el centrado propios de la ficha de
 * una persona.
 */
export function PersonBio({ bio, isWidescreen }: PersonBioProps) {
    return (
        <SynopsisText
            text={bio}
            maxLines={isWidescreen ? 4 : 3}
            maxWidth={isWidescreen ? 780 : 720}
            fontSize={14}
            lineHeight={isWidescreen ? 1.65 : 1.6}
            color={isWidescreen ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.7)'}
            textAlign={isWidescreen ? 'left' : 'center'}
            style={{
                cursor: 'pointer',
                userSelect: 'none',
                margin: isWidescreen ? undefined : '28px auto 0',
                padding: isWidescreen ? undefined : '0 24px'
            }}
        />
    );
}
