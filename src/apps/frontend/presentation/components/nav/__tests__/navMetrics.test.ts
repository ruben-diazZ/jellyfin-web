import { describe, it, expect } from 'vitest';
import {
    navSpace,
    aboveNav,
    besideNav,
    NAV_HEIGHT,
    NAV_MARGIN,
    NAV_BOTTOM_VAR,
    NAV_LEFT_VAR
} from '../navMetrics';

describe('navMetrics', () => {
    it('define constantes geométricas de navegación coherentes', () => {
        expect(NAV_HEIGHT).toBe(48);
        expect(NAV_MARGIN).toBe(12);
    });

    describe('navSpace', () => {
        it('reserva la franja inferior de la barra flotante', () => {
            const space = navSpace();
            // Los segmentos flotan: su alto (48) más los dos márgenes.
            expect(space.bottom).toBe('calc(72px + env(safe-area-inset-bottom, 0px))');
            // A la izquierda no reserva nada: solo respeta el safe-area.
            expect(space.left).toBe('env(safe-area-inset-left, 0px)');
        });
    });

    describe('aboveNav y besideNav', () => {
        it('aboveNav calcula la posición por encima de la barra', () => {
            const css = aboveNav(16);
            expect(css).toContain(NAV_BOTTOM_VAR);
            expect(css).toContain('16px');
        });

        it('besideNav calcula la posición a la derecha del hueco lateral', () => {
            const css = besideNav(8);
            expect(css).toContain(NAV_LEFT_VAR);
            expect(css).toContain('8px');
        });
    });
});
