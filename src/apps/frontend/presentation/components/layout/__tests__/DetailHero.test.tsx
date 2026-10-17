import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HeroFrame, HeroSynopsis, heroHeight } from '../DetailHero';
import { DETAIL_HERO_BLOCK_VAR, HERO_SPACER_ATTR } from '../detailSheet';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../../../data/api/theme', () => ({
    getServerThemePrefs: () => Promise.resolve(null),
    saveServerThemePrefs: () => Promise.resolve()
}));

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(ui: React.ReactNode) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    return act(async () => {
        root?.render(ui);
    });
}

describe('HeroFrame', () => {
    let originalInnerHeight: number;

    beforeEach(() => {
        document.documentElement.className = '';
        originalInnerHeight = window.innerHeight;
        Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
        Object.defineProperty(window, 'innerHeight', { value: originalInnerHeight, configurable: true });
    });

    it('renderiza el contenedor hero fijo, el nav y el espaciador en reposo (scroll 0)', async () => {
        await render(
            <HeroFrame
                backdrop='https://example.com/backdrop.jpg'
                nav={<div data-testid='nav-bar'>Nav</div>}
                footer={<div data-testid='scroll-hint'>Detalles</div>}
            >
                <div data-testid='hero-title'>Título de prueba</div>
            </HeroFrame>
        );

        expect(host?.querySelector('[data-testid="nav-bar"]')).toBeTruthy();
        expect(host?.querySelector('[data-testid="hero-title"]')).toBeTruthy();
        expect(host?.querySelector('[data-testid="scroll-hint"]')).toBeTruthy();

        const section = host?.querySelector('section');
        expect(section).toBeTruthy();
        expect(section?.style.position).toBe('fixed');
        expect(section?.style.opacity).toBe('1');

        const content = host?.querySelector('.jfp-hero-content') as HTMLElement | null;
        expect(content).toBeTruthy();
        expect(content?.style.opacity).toBe('1');
    });

    it('interpola la opacidad del contenido y del fondo con el scroll', async () => {
        await render(
            <HeroFrame
                backdrop='https://example.com/backdrop.jpg'
                nav={<div data-testid='nav-bar'>Nav</div>}
                footer={<div data-testid='scroll-hint'>Detalles</div>}
            >
                <div data-testid='hero-title'>Título de prueba</div>
            </HeroFrame>
        );

        await act(async () => {
            window.scrollY = 450;
            window.dispatchEvent(new Event('scroll'));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });

        const section = host?.querySelector('section');
        const content = host?.querySelector('.jfp-hero-content') as HTMLElement | null;

        expect(Number(section?.style.opacity)).toBeLessThan(1);
        expect(Number(content?.style.opacity)).toBeLessThan(0.5);
    });

    it('calcula la altura adecuada en función de si es táctil o no', () => {
        expect(heroHeight(false)).toBe('100vh');
        expect(heroHeight(true)).toBe('var(--jfp-viewport-h, 100vh)');
    });
});

describe('HeroFrame con pinContent', () => {
    // jsdom no calcula layout: el alto de cada hijo y la caja de la hoja se
    // simulan para tener números con los que comprobar la cuenta.
    function stubOffsets() {
        Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
            configurable: true,
            get(this: HTMLElement) { return Number(this.dataset.top ?? 0); }
        });
        Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
            configurable: true,
            get(this: HTMLElement) {
                // El espaciador del hero reserva su alto: aquí el hero ocupa la
                // pantalla entera, así que no deja hueco para el panel.
                if (this.hasAttribute(HERO_SPACER_ATTR)) return window.innerHeight;
                return Number(this.dataset.height ?? 0);
            }
        });
    }

    // Banda de 480 a 1000 con una hoja de 300: se apoya en 700 y su recorrido
    // es su propio alto.
    const BAND_TOP = 480;
    const BAND_HEIGHT = 520;
    const SHEET_HEIGHT = 300;

    let band: HTMLElement | null = null;
    let sheet: HTMLElement | null = null;
    // Borde superior de la hoja tal como lo ve el navegador. Lo mueve el propio
    // test a la vez que el scroll, que es justo lo que el hero mide.
    let sheetTop = 1000;

    function box(height: number): DOMRect {
        return {
            top: 0, bottom: height, height, width: 0, x: 0, y: 0, left: 0, right: 0,
            toJSON: () => ({})
        } as DOMRect;
    }

    beforeEach(() => {
        document.documentElement.className = '';
        Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
        stubOffsets();
        sheetTop = 1000;
        // Panel de contenido ya montado: banda arriba y hoja apoyada abajo.
        band = document.createElement('section');
        band.setAttribute('data-jfp-detail-sheet', '');
        band.style.top = `${BAND_TOP}px`;
        band.getBoundingClientRect = () => box(BAND_HEIGHT);

        sheet = document.createElement('div');
        sheet.setAttribute('data-jfp-detail-sheet-body', '');
        sheet.getBoundingClientRect = () => ({
            ...box(SHEET_HEIGHT), top: sheetTop, y: sheetTop, bottom: sheetTop + SHEET_HEIGHT
        });

        band.appendChild(sheet);
        document.body.appendChild(band);
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        band?.remove();
        root = null;
        host = null;
        band = null;
        sheet = null;
        delete (HTMLElement.prototype as { offsetTop?: unknown }).offsetTop;
        delete (HTMLElement.prototype as { offsetHeight?: unknown }).offsetHeight;
    });

    async function renderPinned() {
        await render(
            <HeroFrame pinContent backdrop='https://example.com/backdrop.jpg' nav={<div data-testid='nav-bar'>Nav</div>}>
                <div data-testid='hero-title' data-top='500' data-height='380'>Título de prueba</div>
            </HeroFrame>
        );
        // El hero, fijo, ocupa la pantalla entera: jsdom no calcula layout, así
        // que se le da la caja que tendría.
        const section = host?.querySelector('section') as HTMLElement;
        section.getBoundingClientRect = () => ({
            ...box(1000), top: 0, y: 0, bottom: 1000
        });
        // El pin se comprueba en cada fotograma, sin esperar a que nada avise.
        await pumpFrames();
    }

    /** Deja correr fotogramas: es lo que revisa la posición de la hoja. */
    async function pumpFrames(count = 2) {
        await act(async () => {
            for (let i = 0; i < count; i++) {
                await new Promise((resolve) => requestAnimationFrame(resolve));
            }
        });
    }

    async function scrollTo(y: number) {
        // La hoja sube con la página y se apoya a los 300px: su borde superior
        // es lo que el hero lee para pegarse encima.
        sheetTop = 1000 - Math.min(y, 300);
        await act(async () => {
            window.scrollY = y;
            window.dispatchEvent(new Event('scroll'));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });
        return host?.querySelector('.jfp-hero-content') as HTMLElement;
    }

    it('deja el bloque quieto mientras la hoja está por debajo', async () => {
        await renderPinned();
        const content = host?.querySelector('.jfp-hero-content') as HTMLElement;

        expect(content.style.transform).toBe('');
        expect(content.style.clipPath).toBe('');
    });

    it('publica el alto del bloque para que la hoja no lo corte', async () => {
        await renderPinned();

        // El bloque va de 500 a 880: 380 px. La hoja los descuenta de su tope,
        // así que su borde se detiene debajo de los botones en vez de partirlos.
        expect(sheet?.style.getPropertyValue(DETAIL_HERO_BLOCK_VAR)).toBe('380px');
    });

    it('sube el bloque con la hoja y lo clava cuando esta se apoya', async () => {
        await renderPinned();

        // A 150px de scroll la hoja ha subido otros tantos: el bloque la
        // acompaña y su borde inferior queda 20px por encima.
        const content = await scrollTo(150);
        expect(content.style.transform).toBe('translateY(-50px)');

        // Con la hoja ya apoyada en 700, el bloque no baja más.
        const pinned = await scrollTo(300);
        expect(pinned.style.transform).toBe('translateY(-200px)');

        const past = await scrollTo(900);
        expect(past.style.transform).toBe('translateY(-200px)');
    });

    it('recorta la capa justo en el borde de la hoja, aunque el bloque haya subido', async () => {
        await renderPinned();

        // El hero mide 1000 y la hoja empieza en 700: tapa 300. El bloque ha
        // subido 200, así que el recorte que queda por debajo de él es 100 y
        // su borde recortado sigue cayendo en 700, no en el alto del hero.
        const content = await scrollTo(300);
        expect(content.style.clipPath).toBe('inset(0 0 100px 0)');

        // Con la hoja todavía por debajo del hero no hay nada que recortar.
        const atTop = await scrollTo(0);
        expect(atTop.style.clipPath).toBe('');
    });

    // Regresión: la hoja se mueve también sin scroll y sin cambiar de tamaño
    // (cambio de pestaña, banda recolocada a mano, barra del navegador en
    // móvil). Ahí no hay ningún evento que avise; si el bloque se quedaba con
    // la medida anterior, sus textos se veían a través del panel, encima de las
    // pestañas y de las carátulas.
    it('acompaña a la hoja aunque se mueva sin scroll ni cambio de tamaño', async () => {
        await renderPinned();
        const content = host?.querySelector('.jfp-hero-content') as HTMLElement;

        expect(content.style.transform).toBe('');

        sheetTop = 700;
        await pumpFrames();

        expect(content.style.transform).toBe('translateY(-200px)');
        expect(content.style.clipPath).toBe('inset(0 0 100px 0)');
    });

    it('no deja que el bloque se corte por arriba: los géneros se quedan a la vista', async () => {
        await renderPinned();
        const content = host?.querySelector('.jfp-hero-content') as HTMLElement;

        // El bloque va de 500 a 880. Con la hoja en 300 pediría subir 600, o
        // sea empezar en -100 y perder los géneros: se queda en -484, que deja
        // el borde del bloque 16px por debajo del borde de la ventana.
        sheetTop = 300;
        await pumpFrames();

        expect(content.style.transform).toBe('translateY(-484px)');
        // Y el fondo se recorta en el borde de la hoja, que es quien tapa la
        // parte de abajo del bloque: 1000 - 484 - 300.
        expect(content.style.clipPath).toBe('inset(0 0 216px 0)');
    });

    it('aparta la nav cuando el bloque se mete en su franja, y la devuelve al salir', async () => {
        await renderPinned();
        const navWrap = (host?.querySelector('[data-testid="nav-bar"]') as HTMLElement)
            .parentElement as HTMLElement;
        expect(navWrap.style.opacity).toBe('1');

        // La hoja sube hasta el tope: el bloque (de 500 a 880) queda pegado a
        // ella y su borde superior cae dentro de la franja de la nav.
        sheetTop = 400;
        await pumpFrames();

        expect(navWrap.style.opacity).toBe('0');
        expect(navWrap.getAttribute('aria-hidden')).toBe('true');
        // Apartada también para el teclado: invisible no puede ser enfocable.
        expect(navWrap.hasAttribute('inert')).toBe(true);

        // Con la hoja abajo hay hueco otra vez: la nav vuelve.
        sheetTop = 1000;
        await pumpFrames();

        expect(navWrap.style.opacity).toBe('1');
        expect(navWrap.getAttribute('aria-hidden')).toBeNull();
        expect(navWrap.hasAttribute('inert')).toBe(false);
    });

    it('con contentBelowVideo crece lo justo para apoyar el bloque sobre el fundido', async () => {
        await render(
            <HeroFrame
                pinContent
                contentBelowVideo
                backdrop='https://example.com/backdrop.jpg'
                nav={<div data-testid='nav-bar'>Nav</div>}
            >
                <div data-testid='hero-title' data-top='500' data-height='380'>Título de prueba</div>
            </HeroFrame>
        );
        await pumpFrames();

        const section = host?.querySelector('section') as HTMLElement;
        const spacer = host?.querySelector(`[${HERO_SPACER_ATTR}]`) as HTMLElement;
        // 56.25vw de vídeo − 10vw de solape sobre el fundido + 380 del bloque
        // + 20 del pin. jsdom reordena los términos del calc, de ahí el orden
        // de la cadena.
        expect(section.style.height).toBe('calc(400px + 56.25vw - 10vw)');
        expect(spacer.style.height).toBe('calc(400px + 56.25vw - 10vw)');
    });

    it('sin contentBelowVideo conserva el alto de siempre', async () => {
        await renderPinned();

        const section = host?.querySelector('section') as HTMLElement;
        const spacer = host?.querySelector(`[${HERO_SPACER_ATTR}]`) as HTMLElement;
        expect(section.style.height).toBe('100vh');
        expect(spacer.style.height).toBe('100vh');
    });

    it('mantiene visible el bloque y funde el fondo justo en la hoja, sin negro puro', async () => {
        await renderPinned();
        const content = await scrollTo(450);
        // En el hero normal el contenido se desvanece con el scroll; pegado a
        // la hoja tiene que seguir leyéndose.
        expect(content.style.opacity).toBe('1');

        const section = host?.querySelector('section');
        expect(section?.style.opacity).toBe('1');

        // El fondo no se apaga: son capas de degradado que acaban en el borde
        // de la hoja (700px, ya apoyada). No llegan a negro puro porque la
        // hoja es translúcida y detrás tiene que quedar algo de imagen.
        const overlay = Array.from(section?.children ?? [])
            .find((el) => el.getAttribute('aria-hidden') === 'true') as HTMLElement;
        expect(overlay).toBeTruthy();
        expect(overlay.style.opacity).toBe('');
        expect(overlay.style.backgroundImage.match(/linear-gradient/g)).toHaveLength(2);
        expect(overlay.style.backgroundImage).toMatch(/rgba\(0, 0, 0, 0\.36\) 700px/);
        expect(overlay.style.backgroundImage).not.toContain('rgb(0, 0, 0)');
    });
});

// jsdom no calcula layout, así que el desbordamiento se simula devolviendo un
// scrollHeight mayor que el clientHeight del párrafo.
function stubParagraphOverflow(overflow: boolean) {
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
        configurable: true,
        get(this: HTMLElement) { return overflow && this.tagName === 'P' ? 60 : 0; }
    });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
        configurable: true,
        get(this: HTMLElement) { return overflow && this.tagName === 'P' ? 30 : 0; }
    });
}

describe('HeroSynopsis', () => {
    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        root = null;
        host = null;
        delete (HTMLElement.prototype as { scrollHeight?: unknown }).scrollHeight;
        delete (HTMLElement.prototype as { clientHeight?: unknown }).clientHeight;
    });

    it('pinta el texto justificado al ancho del logo', async () => {
        await render(<HeroSynopsis text='Una sinopsis cualquiera de la película.' maxWidth={520} />);
        const p = host?.querySelector('p') as HTMLElement;
        expect(p.textContent).toBe('Una sinopsis cualquiera de la película.');
        expect(p.style.textAlign).toBe('justify');
        expect((p.parentElement as HTMLElement).style.width).toBe('520px');
    });

    it('no ofrece los puntos cuando el texto cabe entero', async () => {
        await render(<HeroSynopsis text='Corta.' maxWidth={520} />);
        expect(host?.querySelector('button')).toBeNull();
        // Sin recorte el texto usa todo el ancho: no se reserva hueco alguno.
        expect((host?.querySelector('p') as HTMLElement).style.paddingRight).toBe('0px');
    });

    it('asoma los puntos si se recorta y despliega la sinopsis al pulsarlos', async () => {
        stubParagraphOverflow(true);
        await render(<HeroSynopsis text='Una sinopsis bastante larga que no cabe en dos líneas.' maxWidth={520} />);

        const btn = host?.querySelector('button') as HTMLElement;
        expect(btn.textContent).toBe('…');
        expect(btn.getAttribute('aria-expanded')).toBe('false');
        // El párrafo reserva el hueco de los puntos: ninguna palabra queda tapada.
        expect((host?.querySelector('p') as HTMLElement).style.paddingRight).toBe('28px');

        act(() => { btn.click(); });

        const after = host?.querySelector('button') as HTMLElement;
        expect(after.getAttribute('aria-expanded')).toBe('true');
        expect((host?.querySelector('p') as HTMLElement).style.maxHeight).toBe('min(36vh, 40em)');
        // El diccionario de test carga en-US.
        expect(after.textContent).toBe('Show less');
    });
});
