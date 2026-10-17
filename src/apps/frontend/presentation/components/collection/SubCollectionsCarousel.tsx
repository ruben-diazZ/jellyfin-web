import globalize from 'lib/globalize';
import { T } from '../../theme/tokens';
import { useResponsive } from '../../theme/responsive';
import { CollectionCard } from './CollectionCard';
import { HorizontalScroller } from '../layout/HorizontalScroller';
import type { PlaylistItem } from '../../../domain/api';
import type { Navigate } from '../../../app/router';
import '../../styles/carousels.css';

type Props = {
    items: PlaylistItem[];
    navigate: Navigate;
    listId?: string;
};

export function SubCollectionsCarousel({ items, navigate, listId }: Props) {
    const r = useResponsive();

    // Tamaño base del póster: más grande que las tarjetas estándar para dar "gran protagonismo"
    const cardWidth = r.touch ? 181 : 292;
    const gap = r.touch ? 16 : 24;

    if (!items || items.length === 0) return null;

    return (
        <div style={{ position: 'relative', width: '100%' }}>
            <div style={{
                fontFamily: T.ui,
                fontSize: r.touch ? 14 : 18,
                fontWeight: 700,
                color: '#f9f9f9',
                marginBottom: 12,
                letterSpacing: 0.3
            }}>
                {globalize.translate('Collections')}
            </div>

            <HorizontalScroller
                arrows
                gap={gap}
                arrowTop='55%'
                deps={[items]}
                className='subCollectionsCarousel'
                style={{ padding: '8px 0 24px', pointerEvents: 'auto', msOverflowStyle: 'none', scrollBehavior: 'smooth' }}
            >
                {items.map((item) => (
                    <div key={item.id} style={{ flex: `0 0 ${cardWidth}px`, width: cardWidth }}>
                        <CollectionCard
                            id={item.id}
                            title={item.title}
                            logo={item.logo}
                            backdrop={item.backdrop}
                            image={item.poster}
                            onClick={() => navigate({ page: 'list', kind: 'collection', listId: item.id })}
                            selectable={{
                                id: item.id,
                                title: item.title,
                                kind: 'collection',
                                poster: item.poster || item.backdrop,
                                year: item.year
                            }}
                            parentListId={listId}
                        />
                    </div>
                ))}
            </HorizontalScroller>
        </div>
    );
}
