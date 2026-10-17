import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MobileThemeProvider } from '../MobileThemeProvider';
import { useMobilePortrait, useResponsive, type Responsive } from '../responsive';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../../data/api/theme', () => ({
    getServerThemePrefs: () => Promise.resolve(null),
    saveServerThemePrefs: () => Promise.resolve()
}));

let seen: Responsive | null = null;

function Probe() {
    seen = useResponsive();
    return null;
}

let portrait: boolean | null = null;

function PortraitProbe() {
    portrait = useMobilePortrait();
    return null;
}

let root: Root | null = null;
let host: HTMLElement | null = null;

function render() {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
        root?.render(<MobileThemeProvider><Probe /></MobileThemeProvider>);
    });
}

describe('useResponsive', () => {
    beforeEach(() => {
        seen = null;
        document.documentElement.className = '';
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
        document.documentElement.className = '';
        document.getElementById('jfp-m3-tokens')?.remove();
    });

    it('mobile: 12px de margen, tarjetas de 190', () => {
        document.documentElement.classList.add('layout-mobile');
        render();
        expect(seen).toMatchObject({ touch: true, mobile: true, tablet: false, pagePad: 12, cardW: 190 });
    });

    it('tablet: 16px de margen, tarjetas de 243', () => {
        document.documentElement.classList.add('layout-mobile', 'layout-tablet');
        render();
        expect(seen).toMatchObject({ touch: true, mobile: false, tablet: true, pagePad: 16, cardW: 243 });
    });

    it('desktop: touch false (los componentes usan sus literales actuales)', () => {
        document.documentElement.classList.add('layout-desktop');
        render();
        expect(seen).toMatchObject({ touch: false, layout: null });
    });
});

describe('useMobilePortrait', () => {
    /** matchMedia de mentira: casa la query de orientación y nada más. */
    function stubLandscape(matches: boolean) {
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: query.includes('orientation') ? matches : false,
            media: query,
            onchange: null,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            addListener: () => undefined,
            removeListener: () => undefined,
            dispatchEvent: () => false
        }));
    }

    function renderProbe() {
        host = document.createElement('div');
        document.body.appendChild(host);
        root = createRoot(host);
        act(() => {
            root?.render(<MobileThemeProvider><PortraitProbe /></MobileThemeProvider>);
        });
    }

    beforeEach(() => {
        portrait = null;
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
        vi.unstubAllGlobals();
    });

    it('true en vertical, aunque el ancho sea de escritorio (iPad grande)', () => {
        stubLandscape(false);
        renderProbe();
        expect(portrait).toBe(true);
    });

    it('false en apaisado', () => {
        stubLandscape(true);
        renderProbe();
        expect(portrait).toBe(false);
    });
});
