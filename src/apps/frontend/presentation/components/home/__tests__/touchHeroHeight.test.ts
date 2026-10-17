import { describe, expect, it } from 'vitest';

import { touchHeroHeight } from '../touchHeroHeight';

describe('touchHeroHeight', () => {
    it('reserva el 55% del alto de pantalla en vertical', () => {
        expect(touchHeroHeight(false, false)).toBe('calc(var(--jfp-viewport-h, 100vh) * 0.55)');
    });

    it('llena la pantalla en apaisado', () => {
        expect(touchHeroHeight(true, false)).toBe('var(--jfp-viewport-h, 100vh)');
    });

    it('recorta el hero mientras corre el tráiler, sin llegar al 16:9', () => {
        expect(touchHeroHeight(false, true)).toBe('calc(var(--jfp-viewport-h, 100vh) * 0.4)');
    });

    it('en apaisado no encoge aunque haya tráiler', () => {
        expect(touchHeroHeight(true, true)).toBe('var(--jfp-viewport-h, 100vh)');
    });
});
