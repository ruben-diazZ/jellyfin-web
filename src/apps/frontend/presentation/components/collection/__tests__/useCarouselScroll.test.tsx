// `enabled` evita que los carriles sin flechas paguen un listener de scroll y
// otro de resize. El caso positivo se comprueba también para que el test no
// pase por accidente si el hook deja de suscribirse del todo.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useCarouselScroll } from '../useCarouselScroll';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function Lane({ enabled }: { enabled: boolean }) {
    const { scrollContainerRef } = useCarouselScroll([], enabled);
    return <div ref={scrollContainerRef} data-lane='' />;
}

let root: Root | null = null;
let host: HTMLElement | null = null;

async function mount(enabled: boolean) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
        root?.render(<Lane enabled={enabled} />);
    });
}

type AddEventListener = (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions
) => void;

function captureElementScrolls() {
    const original = HTMLDivElement.prototype.addEventListener as AddEventListener;
    const targets: EventTarget[] = [];
    HTMLDivElement.prototype.addEventListener = function (
        this: HTMLDivElement,
        type: string,
        listener: EventListenerOrEventListenerObject,
        options?: boolean | AddEventListenerOptions
    ) {
        if (type === 'scroll') targets.push(this);
        return original.call(this, type, listener, options);
    } as typeof HTMLDivElement.prototype.addEventListener;
    return {
        targets,
        restore: () => { HTMLDivElement.prototype.addEventListener = original; }
    };
}

function captureWindowResizes() {
    const original = window.addEventListener as AddEventListener;
    let count = 0;
    window.addEventListener = function (
        this: Window,
        type: string,
        listener: EventListenerOrEventListenerObject,
        options?: boolean | AddEventListenerOptions
    ) {
        if (type === 'resize') count++;
        return original.call(this, type, listener, options);
    } as typeof window.addEventListener;
    return {
        get count() { return count; },
        restore: () => { window.addEventListener = original; }
    };
}

afterEach(() => {
    act(() => { root?.unmount(); });
    host?.remove();
    root = null;
    host = null;
});

describe('useCarouselScroll', () => {
    it('sin flechas no instala listeners en el carril ni en window', async () => {
        const elements = captureElementScrolls();
        const resizes = captureWindowResizes();
        try {
            await mount(false);

            expect(elements.targets.filter((t) => (t as HTMLElement).hasAttribute('data-lane'))).toHaveLength(0);
            expect(resizes.count).toBe(0);
        } finally {
            elements.restore();
            resizes.restore();
        }
    });

    it('con flechas sí instala el listener del carril y el de resize', async () => {
        const elements = captureElementScrolls();
        const resizes = captureWindowResizes();
        try {
            await mount(true);

            expect(elements.targets.filter((t) => (t as HTMLElement).hasAttribute('data-lane'))).toHaveLength(1);
            expect(resizes.count).toBe(1);
        } finally {
            elements.restore();
            resizes.restore();
        }
    });
});
