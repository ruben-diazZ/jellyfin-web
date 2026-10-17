// Las flechas se ocultan con opacidad cuando el carril no se ha revelado, pero
// deben seguir siendo enfocables para que el foco las muestre. Solo cuando no
// hay nada que desplazar se sacan del árbol y del tabulador.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { CarouselNavButton } from '../CarouselNavButton';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(enabled: boolean, visible: boolean) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root?.render(
            <CarouselNavButton
                direction='left'
                onClick={() => undefined}
                enabled={enabled}
                visible={visible}
            />
        );
    });
    return host.querySelector('button') as HTMLButtonElement;
}

afterEach(() => {
    act(() => { root?.unmount(); });
    host?.remove();
    root = null;
    host = null;
});

describe('CarouselNavButton', () => {
    it('sin desplazamiento posible: oculta y fuera del tabulador', () => {
        const button = render(false, true);

        expect(button.style.visibility).toBe('hidden');
        expect(button.style.opacity).toBe('0');
        expect(button.style.pointerEvents).toBe('none');
        expect(button.getAttribute('tabindex')).toBe('-1');
        expect(button.getAttribute('aria-hidden')).toBe('true');
    });

    it('con desplazamiento pero sin revelar: invisible, enfocable y anunciada', () => {
        const button = render(true, false);

        expect(button.style.visibility).toBe('visible');
        expect(button.style.opacity).toBe('0');
        expect(button.getAttribute('tabindex')).toBe('0');
        expect(button.getAttribute('aria-hidden')).toBeNull();
    });

    it('revelada: visible y clicable', () => {
        const button = render(true, true);

        expect(button.style.opacity).toBe('1');
        expect(button.style.pointerEvents).toBe('auto');
    });
});
