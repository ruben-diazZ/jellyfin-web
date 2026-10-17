// Pruebas de la fila de pestañas de la ficha: todos los rótulos van en una
// misma línea (role="tablist"), la primera queda activa y pulsar otra cambia
// el contenido del panel.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { DetailTabs, type DetailTab } from '../DetailSections';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

const TABS: DetailTab[] = [
    { id: 'cast', label: 'Reparto', content: <p>reparto</p> },
    { id: 'details', label: 'Detalles', content: <p>detalles</p> },
    { id: 'more', label: 'Más como este', content: <p>sugerencias</p> }
];

function render(tabs: DetailTab[] = TABS) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root?.render(<DetailTabs tabs={tabs} />);
    });
}

function tabButtons(): HTMLButtonElement[] {
    return Array.from(host?.querySelectorAll('[role="tab"]') ?? []) as HTMLButtonElement[];
}

function panelNode(): HTMLElement {
    return host?.querySelector('[role="tabpanel"]') as HTMLElement;
}

function panel(): string {
    return panelNode()?.textContent ?? '';
}

function click(button: HTMLButtonElement) {
    act(() => {
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
}

describe('DetailTabs', () => {
    afterEach(() => {
        act(() => {
            root?.unmount();
        });
        host?.remove();
        root = null;
        host = null;
    });

    it('pinta una pestaña por sección, en el orden recibido', () => {
        render();
        expect(tabButtons().map((b) => b.textContent)).toEqual(['Reparto', 'Detalles', 'Más como este']);
    });

    it('deja activa la primera y muestra solo su contenido', () => {
        render();
        expect(tabButtons()[0]?.getAttribute('aria-selected')).toBe('true');
        expect(tabButtons()[1]?.getAttribute('aria-selected')).toBe('false');
        expect(panel()).toBe('reparto');
    });

    it('cambia el panel al pulsar otra pestaña', () => {
        render();
        click(tabButtons()[2]!);
        expect(panel()).toBe('sugerencias');
        expect(tabButtons()[2]?.getAttribute('aria-selected')).toBe('true');
        expect(tabButtons()[0]?.getAttribute('aria-selected')).toBe('false');
    });

    it('entra con el fundido del panel y lo reinicia en cada cambio', () => {
        render();
        const first = panelNode();
        expect(first.className).toBe('jfp-tab-in');

        click(tabButtons()[1]!);
        // Nodo nuevo: la animación de entrada del CSS vuelve a empezar.
        expect(panelNode()).not.toBe(first);
        expect(panelNode().className).toBe('jfp-tab-in');
    });
});
