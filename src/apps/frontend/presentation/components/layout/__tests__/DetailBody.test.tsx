// El cuerpo de la ficha es una banda fija con una hoja anclada abajo: la hoja
// nace por debajo de la ventana y sube con el scroll hasta apoyarse en el borde
// inferior, midiendo lo que mide su contenido. Estas pruebas fijan ese
// recorrido y el track, que es lo que impide cortar el contenido o dejar scroll
// de más.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DetailBody } from '../DetailSections';
import {
    DETAIL_HERO_BLOCK_EVENT, DETAIL_HERO_BLOCK_VAR, DETAIL_SHEET_ATTR,
    DETAIL_SHEET_BODY_ATTR, HERO_SPACER_ATTR, detailSheetFitMaxHeight
} from '../detailSheet';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

const BAND_HEIGHT = 520; // 52 % de una ventana de 1000
const TRACK_TOP = 1000; // justo bajo el hero
const SHEET_HEIGHT = 300; // pestaña corta

function rect(height: number, top = 0): DOMRect {
    return {
        top, bottom: top + height, height, width: 1000,
        x: 0, y: top, left: 0, right: 1000,
        toJSON: () => ({})
    } as DOMRect;
}

function render() {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    return act(async () => {
        root?.render(<DetailBody><p>contenido</p></DetailBody>);
    });
}

function band(): HTMLElement {
    return host?.querySelector(`[${DETAIL_SHEET_ATTR}]`) as HTMLElement;
}

function sheet(): HTMLElement {
    return host?.querySelector(`[${DETAIL_SHEET_BODY_ATTR}]`) as HTMLElement;
}

function track(): HTMLElement {
    return host?.querySelector('[aria-hidden="true"]') as HTMLElement;
}

async function scrollTo(y: number) {
    await act(async () => {
        window.scrollY = y;
        window.dispatchEvent(new Event('scroll'));
        await new Promise((resolve) => requestAnimationFrame(resolve));
    });
}

/** Deja terminar el cambio de alto animado (320 ms, más la espera al encoger). */
async function settle(ms = 450) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
}

/**
 * El hero de verdad: su espaciador en el flujo. Devuelve un setter para simular
 * que cambia de alto (al arrancar el tráiler se queda en 16:9).
 */
function mountHero(height: number) {
    const spacer = document.createElement('div');
    spacer.setAttribute(HERO_SPACER_ATTR, '');
    let current = height;
    Object.defineProperty(spacer, 'offsetHeight', { get: () => current, configurable: true });
    document.body.appendChild(spacer);
    return (next: number) => { current = next; };
}

// jsdom no trae ResizeObserver y el cuerpo lo necesita para enterarse de que
// la pestaña ha cambiado de alto: se simula y se dispara a mano.
type ObserverEntry = { callback: () => void; targets: Element[] };
let observers: ObserverEntry[] = [];

class TestResizeObserver {
    private readonly entry: ObserverEntry;

    constructor(callback: ResizeObserverCallback) {
        this.entry = {
            callback: () => callback([], this as unknown as ResizeObserver),
            targets: []
        };
        observers.push(this.entry);
    }

    observe(target: Element) { this.entry.targets.push(target); }
    unobserve() { /* no hace falta */ }
    disconnect() { this.entry.targets = []; }
}

/** Simula que el contenido de la pestaña ha cambiado de alto. */
async function contentResized() {
    await act(async () => {
        for (const observer of observers) {
            if (observer.targets.length > 0) observer.callback();
        }
    });
}

describe('DetailBody', () => {
    beforeEach(() => {
        document.documentElement.className = '';
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
        // jsdom no calcula cliente ni layout: la ventana de scroll se simula.
        Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
        observers = [];
        vi.stubGlobal('ResizeObserver', TestResizeObserver);
    });

    afterEach(() => {
        act(() => { root?.unmount(); });
        host?.remove();
        document.querySelectorAll(`[${HERO_SPACER_ATTR}]`).forEach((el) => { el.remove(); });
        root = null;
        host = null;
        observers = [];
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    // jsdom no calcula layout: se le dan a la banda y a la hoja las cajas que
    // tendrían de verdad y se fuerza la medición.
    async function renderMeasured(sheetHeight = SHEET_HEIGHT) {
        await render();
        band().getBoundingClientRect = () => rect(BAND_HEIGHT);
        // jsdom no resuelve el `top: 48vh` de la banda; se le da el píxel que
        // daría el navegador (48 % de una ventana de 1000) para que la
        // geometría del panel —que lo lee como valor ya calculado— cuadre.
        band().style.top = '480px';
        sheet().getBoundingClientRect = () => rect(sheetHeight);
        // El track vive en el documento: su posición en pantalla baja con el
        // scroll (jsdom no lo mueve solo).
        track().getBoundingClientRect = () => rect(0, TRACK_TOP - window.scrollY);
        await act(async () => { window.dispatchEvent(new Event('resize')); });
    }

    it('deja la hoja naciendo bajo la ventana y la sube con el scroll', async () => {
        await renderMeasured();

        // Su recorrido es su alto: nace justo por debajo del borde inferior.
        expect(band().style.transform).toBe(`translateY(${SHEET_HEIGHT}px)`);

        await scrollTo(150);
        expect(band().style.transform).toBe('translateY(150px)');
    });

    it('se apoya en el borde inferior y pasa a scrollear por dentro', async () => {
        await renderMeasured();
        expect(sheet().style.overflowY).toBe('hidden');

        await scrollTo(SHEET_HEIGHT);
        expect(band().style.transform).toBe('translateY(0px)');
        expect(sheet().style.overflowY).toBe('auto');

        // Más allá del recorrido ya no se mueve: el contenido se desplaza dentro.
        await scrollTo(1200);
        expect(band().style.transform).toBe('translateY(0px)');
    });

    it('la banda llega al 48 % y la hoja se ancla abajo midiendo su contenido', async () => {
        await renderMeasured();

        // El 48 % (`detailSheetTop`, con su `calc` intacto) se comprueba en
        // `detailSheet.test.ts`; aquí la banda ya lleva el píxel resuelto.
        expect(band().style.top).toBe('480px');
        // Hasta el borde real de la ventana (no 52vh): en móvil la barra del
        // navegador cambia el alto y la hoja no puede despegarse de abajo.
        expect(band().style.bottom).toBe('0px');
        expect(band().style.height).toBe('');
        // La hoja no reserva el alto entero de la banda: mide su contenido y se
        // pega a su borde inferior. El alto va en píxeles para poder animarlo.
        expect(sheet().style.height).toBe(`${SHEET_HEIGHT}px`);
        // Puede crecer hasta llenar la pantalla, pero nunca por encima del
        // bloque pegado: su borde partiría los botones por la mitad (el 48 %
        // es el sitio donde se apoya, no un tope de tamaño).
        expect(sheet().style.maxHeight).toBe(detailSheetFitMaxHeight(false, 0));
        // Si no, la hoja se encogería al alto de la banda al pasarse.
        expect(sheet().style.flexShrink).toBe('0');
        expect(band().style.justifyContent).toBe('flex-end');
        // El panel no oscurece nada: lo que se ve detrás es el hero y su
        // degradado, no un velo de la hoja.
        expect(sheet().style.background).toBe('transparent');
    });

    it('el track deja justo el scroll que necesita la hoja, ni uno más', async () => {
        await renderMeasured();

        // El documento sobresale `ventana + alto de la hoja`: ese es su recorrido.
        expect(track().style.height).toBe(`${SHEET_HEIGHT}px`);
    });

    it('con una pestaña más alta el recorrido crece con ella', async () => {
        await renderMeasured(520);

        expect(track().style.height).toBe('520px');
        expect(band().style.transform).toBe('translateY(520px)');
    });

    it('aprovecha el hueco del hero: las pestañas ya se ven sin deslizar', async () => {
        // Hero del 70 % en una ventana de 1000: deja 300 px libres por debajo.
        mountHero(700);

        await renderMeasured(520);

        // La hoja de 520 ya asoma 300 al entrar: su principio (las pestañas) a
        // la vista y solo 220 de scroll para apoyarla del todo.
        expect(band().style.transform).toBe('translateY(220px)');
        expect(track().style.height).toBe('220px');

        await scrollTo(220);
        expect(band().style.transform).toBe('translateY(0px)');
    });

    it('si la hoja cabe en el hueco del hero, ya está apoyada al entrar', async () => {
        mountHero(700);

        await renderMeasured(SHEET_HEIGHT);

        // 300 de hoja en 300 de hueco: no queda nada que deslizar.
        expect(band().style.transform).toBe('translateY(0px)');
        expect(track().style.height).toBe('0px');
        // Y el contenido puede desplazarse por dentro desde el principio.
        expect(sheet().style.overflowY).toBe('auto');
    });

    it('no asoma cuando el hero casi llena la pantalla', async () => {
        // 90 px de hueco: es el recorte de las barras del navegador en iPad, no
        // sitio para el panel. Antes asomaba ahí sin deslizar (en horizontal).
        mountHero(910);

        await renderMeasured(520);

        expect(band().style.transform).toBe('translateY(520px)');
        expect(track().style.height).toBe('520px');
    });

    it('sube con el hero cuando el tráiler lo encoge y pega la lista debajo', async () => {
        // Vertical con el hero al 70 %: hueco de 300 y hoja de 520, asomada.
        const shrinkHero = mountHero(700);
        await renderMeasured(520);
        expect(band().style.transform).toBe('translateY(220px)');

        // Arranca el tráiler: el hero se queda en 16:9 (462 px) y deja 538.
        shrinkHero(462);
        await act(async () => {
            for (const observer of observers) {
                if (observer.targets.some((t) => t.hasAttribute(HERO_SPACER_ATTR))) observer.callback();
            }
        });

        // La hoja sube con él: su borde superior queda en el del hero y no hay
        // franja negra entre el vídeo y la lista.
        expect(band().style.transform).toBe('translateY(0px)');
        // Se estira hasta el hueco para que el contenido arranque arriba.
        expect(sheet().style.height).toBe('538px');
        expect(track().style.height).toBe('0px');
    });

    it('la medición inicial no mueve la página', async () => {
        const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
        await renderMeasured();

        expect(scrollBy).not.toHaveBeenCalled();
    });

    it('vuelve a medir cuando la pestaña cambia de alto y la deja pegada abajo', async () => {
        await renderMeasured();

        // "Reparto" mide más que "Detalles": al entrar, la hoja tiene que
        // crecer hasta el contenido entero (carta y nombre incluidos) y no
        // quedarse con el alto de la pestaña anterior.
        sheet().getBoundingClientRect = () => rect(SHEET_HEIGHT + 120);
        await contentResized();
        await settle();

        expect(sheet().style.height).toBe(`${SHEET_HEIGHT + 120}px`);
    });

    it('vuelve a medir cuando el hero publica el alto de su bloque', async () => {
        await renderMeasured();

        // El alto del bloque lo mide el hero y lo deja en una variable CSS: si
        // cambia (logo cargado, sinopsis desplegada) y la hoja no vuelve a
        // medir, su tope se queda con el valor anterior y su borde acaba
        // partiendo el bloque por la mitad.
        sheet().style.setProperty(DETAIL_HERO_BLOCK_VAR, '420px');
        sheet().getBoundingClientRect = () => rect(420);
        await act(async () => {
            window.dispatchEvent(new Event(DETAIL_HERO_BLOCK_EVENT));
        });
        await settle();

        expect(sheet().style.height).toBe('420px');
    });

    it('observa la caja del contenido, no la de la hoja', async () => {
        await renderMeasured();

        // La hoja lleva el alto en píxeles: su caja no cambia al cambiar de
        // pestaña, así que observarla no avisaría nunca (era el fallo: el
        // reparto se quedaba cortado a la altura de la pestaña anterior).
        const targets = observers.flatMap((observer) => observer.targets);
        expect(targets).toContain(sheet().firstElementChild);
        expect(targets).not.toContain(sheet());
    });

    it('anima el alto al cambiar de pestaña en vez de saltar de golpe', async () => {
        await renderMeasured();

        sheet().getBoundingClientRect = () => rect(SHEET_HEIGHT + 100);
        await act(async () => {
            window.dispatchEvent(new Event('resize'));
            await new Promise((resolve) => setTimeout(resolve, 96));
        });

        // A mitad del cambio la hoja está entre los dos altos.
        const mid = Number.parseFloat(sheet().style.height);
        expect(mid).toBeGreaterThan(SHEET_HEIGHT);
        expect(mid).toBeLessThan(SHEET_HEIGHT + 100);

        await settle();
        expect(sheet().style.height).toBe(`${SHEET_HEIGHT + 100}px`);
    });

    it('al crecer con la hoja ya apoyada compensa el scroll para no cortarse', async () => {
        await renderMeasured();
        await scrollTo(SHEET_HEIGHT);

        const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
        sheet().getBoundingClientRect = () => rect(SHEET_HEIGHT + 100);
        await act(async () => { window.dispatchEvent(new Event('resize')); });
        await settle();

        // La compensación va por pasos, uno por fotograma, pero suma el alto
        // que ha crecido: ni más scroll del necesario ni hoja cortada.
        const total = scrollBy.mock.calls.reduce((sum, [, dy]) => sum + dy, 0);
        expect(total).toBeCloseTo(100, 0);
    });

    it('al encoger no fuerza scroll ni recorta el track a mitad del cambio', async () => {
        await renderMeasured(SHEET_HEIGHT + 100);
        await scrollTo(SHEET_HEIGHT + 100);

        const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
        sheet().getBoundingClientRect = () => rect(SHEET_HEIGHT);
        await act(async () => { window.dispatchEvent(new Event('resize')); });

        // Mientras dura el cambio el track no encoge: si lo hiciera, el scroll
        // se recortaría a media animación y la hoja se despegaría de abajo.
        expect(track().style.height).toBe(`${SHEET_HEIGHT + 100}px`);

        await settle(700);
        expect(scrollBy).not.toHaveBeenCalled();
        expect(track().style.height).toBe(`${SHEET_HEIGHT}px`);
    });

    it('no encoge mientras la pestaña nueva carga: sube desde donde está', async () => {
        await renderMeasured(SHEET_HEIGHT + 60);
        await scrollTo(SHEET_HEIGHT + 60);
        vi.spyOn(window, 'scrollBy').mockImplementation(() => {});

        // "Más como este" entra vacío (reservando 200) y luego crece con las
        // sugerencias. Sin la espera, la hoja bajaba a 200 y volvía a subir.
        sheet().getBoundingClientRect = () => rect(200);
        await contentResized();
        sheet().getBoundingClientRect = () => rect(0);
        await contentResized();
        await settle(120);

        // El hueco de la carga no mueve la hoja.
        expect(sheet().style.height).toBe(`${SHEET_HEIGHT + 60}px`);

        // Llegan las tarjetas: crece desde el alto en el que estaba.
        sheet().getBoundingClientRect = () => rect(520);
        await contentResized();
        await settle();

        expect(sheet().style.height).toBe('520px');
    });

    it('sí encoge cuando el contenido se queda corto de verdad', async () => {
        await renderMeasured(SHEET_HEIGHT + 60);
        await scrollTo(SHEET_HEIGHT + 60);

        sheet().getBoundingClientRect = () => rect(SHEET_HEIGHT);
        await contentResized();
        await settle(700);

        expect(sheet().style.height).toBe(`${SHEET_HEIGHT}px`);
    });
});
