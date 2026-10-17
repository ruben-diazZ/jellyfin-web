import { describe, expect, it } from 'vitest';

import { TOUCH_HERO_SEAM_STYLE } from '../touchHeroSeam';

describe('TOUCH_HERO_SEAM_STYLE', () => {
    it('solapa la biblioteca 2px sobre el borde del hero', () => {
        expect(TOUCH_HERO_SEAM_STYLE.marginTop).toBe(-2);
    });

    it('reserva 3px de negro en el borde antes de empezar el degradado', () => {
        // El compositor puede dejar la última fila del hero o la primera de
        // fuera; el solape de 2px más los 3px de negro cubren ambas.
        const background = String(TOUCH_HERO_SEAM_STYLE.background ?? '');
        const stops = background.match(/#000 0px|#000 3px|transparent 3px|#000 32px/g);
        expect(stops).toEqual(['#000 0px', '#000 3px', 'transparent 3px', '#000 32px']);
    });

    it('no deja el borde transparente como antes del arreglo', () => {
        // El degradado viejo era `transparent 0px, #000 32px`: el borde del
        // hero quedaba a la vista.
        expect(TOUCH_HERO_SEAM_STYLE.background).not.toContain('transparent 0px');
    });

    it('solo lleva las propiedades de la costura', () => {
        // Se hace spread sobre el wrapper de la biblioteca en HomePage: una
        // propiedad de más (position, zIndex, height…) rompería su layout.
        expect(Object.keys(TOUCH_HERO_SEAM_STYLE).sort((a, b) => a.localeCompare(b)))
            .toEqual(['background', 'marginTop']);
    });
});
