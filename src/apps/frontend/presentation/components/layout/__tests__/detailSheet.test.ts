import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    DETAIL_HERO_BLOCK_VAR, DETAIL_SHEET_ATTR, DETAIL_SHEET_BODY_ATTR, DETAIL_SHEET_GAP,
    DETAIL_SHEET_TOP_RATIO, DETAIL_TOP_MARGIN, HERO_SPACER_ATTR,
    detailContentPin, detailContentTopLimit, detailHeroClip, detailNavGivesWay,
    detailSheetFitMaxHeight, detailSheetMaxHeight, detailSheetRest, detailSheetTop
} from '../detailSheet';

/** jsdom no calcula layout: se le da a cada caja el alto que tendría de verdad. */
function stubRect(el: HTMLElement, height: number) {
    el.getBoundingClientRect = () => ({
        x: 0, y: 0, top: 0, left: 0, right: 0, bottom: height,
        width: 0, height, toJSON: () => ({})
    });
}

/** Hero de verdad: el espaciador que reserva su alto en el flujo. */
function mountHero(height: number, scrollY = 0) {
    const spacer = document.createElement('div');
    spacer.setAttribute(HERO_SPACER_ATTR, '');
    // El hero es fijo y el espaciador vive en el flujo: en pantalla acaba a su
    // alto menos el scroll de la página.
    spacer.getBoundingClientRect = () => ({
        x: 0, y: -scrollY, top: -scrollY, left: 0, right: 0, bottom: height - scrollY,
        width: 1000, height, toJSON: () => ({})
    });
    document.body.appendChild(spacer);
}

function mountSheet(bandTopPx: number, bandHeight: number, sheetHeight: number) {
    const band = document.createElement('section');
    band.setAttribute(DETAIL_SHEET_ATTR, '');
    band.style.top = `${bandTopPx}px`;
    stubRect(band, bandHeight);

    const sheet = document.createElement('div');
    sheet.setAttribute(DETAIL_SHEET_BODY_ATTR, '');
    stubRect(sheet, sheetHeight);

    band.appendChild(sheet);
    document.body.appendChild(band);
    return { band, sheet };
}

describe('detailSheet', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('ancla la banda a media pantalla', () => {
        // El 48 % es donde la hoja se apoya cuando le sobra altura, no un
        // límite de tamaño: una pestaña larga crece por encima.
        expect(DETAIL_SHEET_TOP_RATIO).toBe(0.48);
        expect(detailSheetTop(false)).toBe('48vh');
    });

    it('en táctil mide contra --jfp-viewport-h, no contra vh', () => {
        // svh y vh no coinciden en móvil: el hero y la hoja tienen que usar
        // el mismo alto de referencia.
        expect(detailSheetTop(true)).toContain('--jfp-viewport-h');
        expect(detailSheetMaxHeight(true)).toBe('var(--jfp-viewport-h, 100vh)');
    });

    it('deja que la hoja crezca hasta la pantalla entera', () => {
        // Con `maxHeight: 100%` de la banda se quedaba en 52 vh y el contenido
        // largo había que buscarlo con el scroll interno.
        expect(detailSheetMaxHeight(false)).toBe('100vh');
    });
});

describe('detailSheetFitMaxHeight', () => {
    // El bloque que va pegado encima del panel mide este alto. La hoja lo
    // descuenta de su tope para no partirle los botones por la mitad.
    const fits = (viewport: string) => (
        `calc(${viewport} - var(${DETAIL_HERO_BLOCK_VAR}, 0px) - ${DETAIL_TOP_MARGIN + DETAIL_SHEET_GAP}px)`
    );

    it('reserva el bloque entero, el margen de arriba y el hueco hasta el panel', () => {
        expect(detailSheetFitMaxHeight(false, 0)).toBe(`max(0px, ${fits('100vh')})`);
    });

    it('en táctil mide contra --jfp-viewport-h, igual que el hero y la banda', () => {
        expect(detailSheetFitMaxHeight(true, 0))
            .toBe(`max(0px, ${fits('var(--jfp-viewport-h, 100vh)')})`);
    });

    it('nunca encoge la hoja por debajo del hueco que deja el hero', () => {
        // Con el tráiler el hero se queda corto y la hoja tiene que llenar ese
        // hueco: si el bloque la limitara más, aparecería una franja negra
        // entre el vídeo y el contenido.
        expect(detailSheetFitMaxHeight(false, 300)).toBe(`max(300px, ${fits('100vh')})`);
    });

    it('redondea el hueco del hero: no deja medio píxel de franja', () => {
        expect(detailSheetFitMaxHeight(false, 299.6)).toContain('max(300px,');
    });
});

describe('detailSheetRest', () => {
    let originalInnerHeight: number;
    let originalScrollY: number;

    beforeEach(() => {
        originalInnerHeight = window.innerHeight;
        originalScrollY = window.scrollY;
        // jsdom no mide ventana; la de los tests es de 1000.
        Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
    });

    afterEach(() => {
        document.body.innerHTML = '';
        Object.defineProperty(window, 'innerHeight', { value: originalInnerHeight, configurable: true });
        Object.defineProperty(window, 'scrollY', { value: originalScrollY, configurable: true });
    });

    it('es el hueco que el hero deja por debajo (70 % en vertical)', () => {
        mountHero(700);

        expect(detailSheetRest()).toBe(300);
    });

    it('es 0 con el hero a pantalla completa', () => {
        mountHero(1000);

        expect(detailSheetRest()).toBe(0);
    });

    it('no toma por hueco el recorte de las barras del navegador', () => {
        // `100svh` mide menos que la ventana en iPad/iPhone: esos 90 px no son
        // sitio para el panel y hacían que asomara sin deslizar en horizontal.
        mountHero(910);

        expect(detailSheetRest()).toBe(0);
    });

    it('no cambia con el scroll', () => {
        // El espaciador está en el flujo: al bajar por la ficha su borde sube en
        // pantalla, pero el hueco que dejó el hero sigue siendo el mismo.
        Object.defineProperty(window, 'scrollY', { value: 400, configurable: true });
        mountHero(700, 400);

        expect(detailSheetRest()).toBe(300);
    });

    it('mide contra el borde de la banda, no contra la ventana', () => {
        // Caso iPad: la ventana mide 1000 pero `svh` (con lo que están hechos
        // el hero y la banda) acaba en 930. El hueco son los 230 que quedan
        // entre el hero (700) y la banda, no 300.
        mountHero(700);
        mountSheet(410, 520, 300);

        expect(detailSheetRest()).toBe(230);
    });

    it('no se cree una banda más alta que la ventana (entrada de página)', () => {
        // Mientras corre `jfp-slide-in`, el `transform` del wrapper hace que la
        // banda `fixed` se mida contra el documento entero: 410 + 820 = 1230
        // en una ventana de 1000. El hueco son los 300 reales, no 530.
        mountHero(700);
        mountSheet(410, 820, 300);

        expect(detailSheetRest()).toBe(300);
    });

    it('es 0 sin hero (otras páginas)', () => {
        expect(detailSheetRest()).toBe(0);
    });
});

describe('detailContentPin', () => {
    // Bloque que acaba en 880 y hoja que todavía está por debajo de la ventana.
    const base = { sheetScreenTop: 1000, contentBottom: 880 };

    it('no mueve el bloque mientras la hoja está por debajo', () => {
        expect(detailContentPin(base)).toBe(0);
    });

    it('sube el bloque lo justo para dejarlo encima de la hoja', () => {
        // La hoja ya ha subido hasta 850: el bloque la acompaña y su borde
        // inferior se queda siempre 20px por encima.
        const pin = detailContentPin({ ...base, sheetScreenTop: 850 });

        expect(pin).toBe(-50);
        expect(base.contentBottom + pin).toBe(850 - DETAIL_SHEET_GAP);
    });

    it('nunca empuja el bloque hacia abajo', () => {
        // Bloque ya por encima de la hoja: se queda donde el diseño lo puso.
        expect(detailContentPin({ sheetScreenTop: 500, contentBottom: 200 })).toBe(0);
    });

    it('deja el hueco pedido esté donde esté la hoja', () => {
        // Vale cualquier borde medido, incluso uno imposible: el bloque nunca
        // queda por debajo ni más pegado de la cuenta.
        for (const top of [1200, 1000, 900, 850, 700, 480, 120]) {
            const pin = detailContentPin({ sheetScreenTop: top, contentBottom: 880 });
            expect(880 + pin).toBeLessThanOrEqual(top - DETAIL_SHEET_GAP + 0.001);
            expect(880 + pin).toBeLessThanOrEqual(880);
        }
    });
});

describe('detailHeroClip', () => {
    // Hero a pantalla completa (0..1000) con la hoja ya apoyada en 700.
    const base = { heroBottom: 1000, heroHeight: 1000, sheetScreenTop: 700, pin: 0 };

    it('recorta justo lo que la hoja tapa del hero', () => {
        expect(detailHeroClip(base)).toBe(300);
    });

    it('descuenta lo que el bloque ha subido: el corte sigue en el borde de la hoja', () => {
        // Con el bloque arriba (pin de -200), el recorte se queda en 100: la
        // capa ha subido con él, así que su borde recortado sigue cayendo en el
        // borde de la hoja (700) y no en el alto del hero.
        expect(detailHeroClip({ ...base, pin: -200 })).toBe(100);
    });

    it('no recorta nada si la hoja aún está por debajo del hero', () => {
        expect(detailHeroClip({ ...base, sheetScreenTop: 1000 })).toBe(0);
        expect(detailHeroClip({ ...base, sheetScreenTop: 1200 })).toBe(0);
    });

    it('no recorta más que el propio hero', () => {
        // Hoja por encima del hero entero: no queda bloque que enseñar.
        expect(detailHeroClip({ ...base, sheetScreenTop: -200 })).toBe(1000);
    });
});

describe('detailContentTopLimit', () => {
    // Bloque que va de 100 a 600 en pantalla.
    const blockTop = 100;

    it('deja que el bloque suba hasta el margen de arriba, no más', () => {
        // La hoja pediría -270 (el bloque acabaría en -170, con los géneros
        // cortados): se queda justo en el margen, con su aire arriba.
        expect(detailContentTopLimit({ pin: -270, blockTop })).toBe(DETAIL_TOP_MARGIN - blockTop);
        expect(blockTop + detailContentTopLimit({ pin: -270, blockTop })).toBe(DETAIL_TOP_MARGIN);
    });

    it('no pega el bloque al borde: siempre deja el margen', () => {
        expect(DETAIL_TOP_MARGIN).toBeGreaterThan(0);
        const pin = detailContentTopLimit({ pin: -9999, blockTop: 300 });
        expect(300 + pin).toBe(DETAIL_TOP_MARGIN);
    });

    it('no toca el pin si la hoja no pide tanto', () => {
        expect(detailContentTopLimit({ pin: -40, blockTop })).toBe(-40);
        expect(detailContentTopLimit({ pin: 0, blockTop })).toBe(0);
    });

    it('no empuja el bloque hacia abajo si ya desbordaba por arriba', () => {
        // Sin sitio ni para los géneros: no se mueve de su sitio natural (pin 0)
        // y el degradado disimula el recorte, como antes.
        expect(detailContentTopLimit({ pin: -50, blockTop: -30 })).toBe(0);
    });
});

describe('detailNavGivesWay', () => {
    // Nav de escritorio: 22 de relleno, 24 de logo y 22 más abajo.
    const navBottom = 68;

    it('aparta la nav cuando el bloque entra en su franja', () => {
        expect(detailNavGivesWay({
            blockTop: 70, blockBottom: 300, navBottom, hidden: false
        })).toBe(true);
    });

    it('la deja en paz mientras el bloque esté por debajo, con aire', () => {
        expect(detailNavGivesWay({
            blockTop: 100, blockBottom: 300, navBottom, hidden: false
        })).toBe(false);
    });

    it('no la devuelve hasta que el bloque sale de la franja', () => {
        // 90 sigue dentro del margen de vuelta (68 + 16 de aire + 8); 95 ya no.
        expect(detailNavGivesWay({
            blockTop: 90, blockBottom: 300, navBottom, hidden: true
        })).toBe(true);
        expect(detailNavGivesWay({
            blockTop: 95, blockBottom: 300, navBottom, hidden: true
        })).toBe(false);
    });

    it('la devuelve cuando la hoja ya se ha llevado el bloque por arriba', () => {
        // Lo que cruza la franja ya no es el bloque, es la hoja: la nav vuelve.
        expect(detailNavGivesWay({
            blockTop: -400, blockBottom: -10, navBottom, hidden: true
        })).toBe(false);
    });
});
