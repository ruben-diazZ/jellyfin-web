import globalize from 'lib/globalize';
import { T } from '../../theme/tokens';
import { useResponsive } from '../../theme/responsive';
import { HorizontalScroller } from '../layout/HorizontalScroller';
import { POSTER_W } from '../cards/PosterShell';
import type { CastMember } from '../../../domain/models';
import type { Navigate } from '../../../app/router';

type Props = { cast: CastMember[]; navigate: Navigate; /** `null` deja que el rótulo lo ponga la sección que lo envuelve. */ label?: string | null };

// Fila horizontal con las tarjetas del reparto. Pulsando una se abre la
// ficha de esa persona con su filmografía dentro de la biblioteca.
export function CastList({ cast, navigate, label = globalize.translate('HeaderMainCast') }: Props) {
    const r = useResponsive();
    // Mismo ancho que el resto de tarjetas de los carriles; la foto mantiene
    // el 2:3 de los pósters para que la fila case con ellas.
    const cardW = r.touch ? r.cardW : POSTER_W;
    return (
        <div>
            {label && (
                <div style={{
                    fontFamily: T.ui, fontSize: 10, letterSpacing: 4, textTransform: 'uppercase',
                    color: T.dim, marginBottom: 18
                }}>
                    {label}
                </div>
            )}
            <HorizontalScroller deps={[cast]} style={{ paddingBottom: 8 }}>
                {cast.map((c) => (
                    <div
                        key={c.name}
                        onClick={() => navigate({ page: 'person', name: c.name })}
                        className='jfp-hoverlift'
                        style={{ width: cardW, flexShrink: 0, cursor: 'pointer' }}
                    >
                        <div style={{
                            width: cardW, aspectRatio: '2/3', borderRadius: 12, overflow: 'hidden',
                            background: 'linear-gradient(160deg,#1a1a2e,#2d1b4e)',
                            border: `1px solid ${T.hairline}`, marginBottom: 9
                        }}>
                            {c.photo ? (
                                <img
                                    src={c.photo}
                                    alt={c.name}
                                    loading='lazy'
                                    decoding='async'
                                    style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
                                />
                            ) : (
                                <div style={{
                                    width: '100%', height: '100%',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: 32, color: 'rgba(255,255,255,0.15)'
                                }}>
                                    👤
                                </div>
                            )}
                        </div>
                        <div style={{ fontSize: 14, color: '#fff', fontWeight: 600, lineHeight: 1.3, marginBottom: 4 }}>
                            {c.name}
                        </div>
                        <div style={{ fontSize: 13, color: T.dim, fontFamily: T.ui }}>
                            {c.role}
                        </div>
                    </div>
                ))}
            </HorizontalScroller>
        </div>
    );
}
