// Geometría del panel de contenido de las fichas de detalle (película, serie,
// temporada y episodio).
//
// La banda que lo coloca es fija y va del tope de media pantalla al borde
// inferior. Dentro, la hoja visible se apoya abajo y mide lo que mide su
// contenido: una pestaña con pocas filas queda pegada al borde en vez de dejar
// una franja vacía, y una larga crece por encima del tope hasta llenar la
// pantalla (ver `detailSheetMaxHeight`), de modo que el contenido nunca queda
// cortado mientras quepa. El bloque del hero (logo, metadatos, botones) sube
// con ella y se queda pegado justo encima.
//
// Si el hero no llena la pantalla —en vertical ocupa el 70 %—, ese hueco de
// abajo no se queda vacío: la hoja ya asoma ahí desde el principio, así que sus
// pestañas se ven sin deslizar nada (`detailSheetRest`). Su borde superior cae
// justo en el borde del hero, y sigue al hero cuando cambia de alto (el tráiler
// lo encoge a 16:9 y, ya pausado, lo estira para que el bloque de texto se apoye
// sobre el fundido del fotograma), de modo que el contenido nunca queda con una
// franja negra en medio.
//
// El bloque del hero no calcula ese borde por su cuenta: lo mide del DOM en
// cada fotograma (`detailContentPin`). Es la única forma de que las dos piezas
// no discrepen —svh contra clientHeight, el estiramiento de la hoja, la
// animación de su alto— y los textos no acaben pintados sobre el panel.

/** Fracción del alto de ventana donde se ancla el borde superior del panel. */
export const DETAIL_SHEET_TOP_RATIO = 0.48;

/**
 * Fracción táctil: en móvil portrait el panel baja un poco más para que el
 * bloque del hero (logo, metadatos, play) quede más centrado visualmente en
 * pantallas cortas (≤ 425 px). No puede superar 0.55 sin violar
 * DETAIL_SHEET_REST_RATIO con el hero al 75 %.
 */
export const DETAIL_SHEET_TOP_RATIO_TOUCH = 0.54;

/** Hueco entre el bloque del hero y el borde superior del panel. */
export const DETAIL_SHEET_GAP = 20;

/**
 * Cuánto sube el bloque sobre el fotograma cuando el tráiler está pausado en
 * vertical. El bloque deja de vivir debajo del vídeo y se apoya encima del
 * fundido a negro: así el logo queda pegado a la imagen que se está viendo y no
 * en una franja negra aparte. En vw porque el vídeo mantiene 16:9 con el ancho.
 */
export const DETAIL_VIDEO_CONTENT_OVERLAP = '10vw';

/**
 * `top` del panel. En táctil se mide contra `--jfp-viewport-h` (definido en
 * global.css como `svh`), igual que el hero, para que ambos usen el mismo
 * alto de referencia aunque el navegador móvil esconda la barra de dirección.
 */
export function detailSheetTop(touch: boolean): string {
    return touch ?
        `calc(var(--jfp-viewport-h, 100vh) * ${DETAIL_SHEET_TOP_RATIO_TOUCH})` :
        `${DETAIL_SHEET_TOP_RATIO * 100}vh`;
}

/**
 * Alto máximo de la hoja: el viewport entero.
 *
 * `detailSheetTop` no es un límite de tamaño, solo el sitio donde la hoja se
 * apoya cuando le sobra altura. Una pestaña con mucho contenido (un reparto
 * largo, todas las temporadas) crece por encima de ese tope —la banda no
 * recorta nada— y solo si aun así no cabe se desplaza por dentro.
 */
export function detailSheetMaxHeight(touch: boolean): string {
    return touch ? 'var(--jfp-viewport-h, 100vh)' : '100vh';
}

/**
 * Alto del bloque del hero pegado, publicado por `HeroFrame` sobre la hoja.
 *
 * Va como variable CSS y no como un número que la hoja reciba por props: quien
 * puede medirlo es el hero (es su contenido), y la hoja solo tiene que
 * descontarlo.
 */
export const DETAIL_HERO_BLOCK_VAR = '--jfp-hero-block-h';

/**
 * Aviso de que el bloque cambió de alto.
 *
 * La hoja limita su alto con el bloque, pero el alto no lo mide ella: sin este
 * aviso se entera tarde (el logo termina de cargar, se despliega la sinopsis o
 * el tráiler cambia el hero) y su alto aplicado se queda con el de antes,
 * dejando una franja entre el bloque y el panel.
 */
export const DETAIL_HERO_BLOCK_EVENT = 'jfp-hero-block-height';

/**
 * Marca con la que el hero localiza el panel. Su `top` sale de un `calc()`
 * sobre `--jfp-viewport-h` (que en móvil es `svh`, no `vh`), así que en vez de
 * repetir esa cuenta —y equivocarse de unidad— se lee el valor ya resuelto.
 */
export const DETAIL_SHEET_ATTR = 'data-jfp-detail-sheet';

/** Marca de la hoja visible, anclada abajo dentro de la banda fija. */
export const DETAIL_SHEET_BODY_ATTR = 'data-jfp-detail-sheet-body';

/** Marca del espaciador que reserva el alto del hero en el flujo. */
export const HERO_SPACER_ATTR = 'data-jfp-hero-spacer';

/** Marca de la ficha entera, para que global.css pinte el documento en negro. */
export const DETAIL_PAGE_ATTR = 'data-jfp-detail-page';

/**
 * Fracción de la pantalla por debajo de la cual un hueco no se considera sitio.
 *
 * Un hueco de unos pocos píxeles —o de la altura de la barra del navegador— no
 * es un trozo de pantalla que el diseño haya dejado libre: es ruido. Sin este
 * margen, el panel asomaba sin deslizar en escritorio y en horizontal por culpa
 * de las diferencias entre cómo mide el hero (`svh`) y cómo mide el navegador
 * el resto del documento.
 */
export const DETAIL_SHEET_REST_RATIO = 0.2;

/**
 * Borde inferior real de la banda, sin el desplazamiento del recorrido.
 *
 * La banda llega al borde de la ventana, pero `getBoundingClientRect()` incluye
 * el `translateY()` con el que la hoja se esconde: se reconstruye desde su `top`
 * ya resuelto —que es un `calc()` sobre `--jfp-viewport-h`, o sea `svh`— y su
 * alto. `documentElement.clientHeight` no vale para esto: en iPad/iPhone mide el
 * viewport grande y `svh` el pequeño, y esa diferencia (70-80 px) desalineaba la
 * hoja con el hero y hacía que su bloque de texto se metiera debajo del panel.
 */
function detailBandBottom(): number | null {
    const band = document.querySelector<HTMLElement>(`[${DETAIL_SHEET_ATTR}]`);
    if (!band) return null;
    const top = Number.parseFloat(getComputedStyle(band).top);
    if (!Number.isFinite(top)) return null;
    return top + band.getBoundingClientRect().height;
}

/**
 * Hueco que el hero deja libre por debajo: lo que la hoja puede asomar antes de
 * deslizar nada.
 *
 * Con el hero a pantalla completa (escritorio, horizontal) es 0 y la hoja sigue
 * naciendo bajo la ventana. En vertical el hero ocupa el 70 % y ese 30 % de
 * abajo es el que aprovecha el panel: las pestañas ya se ven al entrar, sin
 * tener que subir la hoja a mano. Con el tráiler, el hero se queda en 16:9 y
 * el hueco crece: la hoja sube con él y la lista queda pegada al vídeo. Pausado,
 * el hero crece para alojar el bloque de texto y el hueco vuelve a encogerse.
 */
export function detailSheetRest(): number {
    if (typeof document === 'undefined') return 0;
    const spacer = document.querySelector<HTMLElement>(`[${HERO_SPACER_ATTR}]`);
    if (!spacer) return 0;
    // El espaciador está en el flujo (el hero que reserva es fijo), así que su
    // borde inferior en el documento es el alto del hero; se pasa a pantalla
    // descontando el scroll para que el dato no cambie al bajar por la ficha.
    const rect = spacer.getBoundingClientRect();
    const heroBottom = rect.height > 0 ?
        rect.bottom + window.scrollY :
        spacer.offsetHeight;
    // Se mide contra el borde de la banda (la referencia real de la hoja), no
    // contra la ventana, para que las dos cuentas usen el mismo alto.
    const fallback = document.documentElement.clientHeight || window.innerHeight;
    // El borde de la banda es el del viewport, pero mientras corre la entrada
    // de página (`jfp-slide-in` en App.tsx) el wrapper lleva `transform` y pasa
    // a ser containing block de la banda `fixed`: su `bottom: 0` se resuelve
    // contra el alto del documento (~962 px) y no contra la ventana (715), así
    // que se cree 576 px de alto. Ese sobrante inflaba el hueco del hero (426
    // en vez de 179) y la hoja estiraba una pestaña corta hasta media pantalla,
    // con el bloque pegado al techo. Nunca puede pasar del viewport.
    const bottom = Math.min(detailBandBottom() ?? fallback, fallback);
    const free = bottom - heroBottom;
    return free >= bottom * DETAIL_SHEET_REST_RATIO ? free : 0;
}

/**
 * Cuánto hay que subir el bloque del hero para que su borde inferior quede
 * pegado a la hoja.
 *
 * Recibe el borde de la hoja ya medido en pantalla (`getBoundingClientRect`),
 * no una predicción. Cualquier cuenta propia —alto de la banda, `svh` contra
 * `clientHeight`, el estiramiento de la hoja, la animación de su alto— acaba
 * discrepando en algún navegador, y con ella el bloque se metía bajo el panel y
 * los textos del hero se veían sobre las pestañas y las carátulas.
 *
 * El `min` impide que el bloque baje de su sitio natural: solo se mueve hacia
 * arriba.
 */
export function detailContentPin(args: {
    sheetScreenTop: number;
    contentBottom: number;
}): number {
    return Math.min(0, args.sheetScreenTop - DETAIL_SHEET_GAP - args.contentBottom);
}

/**
 * Aire que el bloque deja por encima cuando llega arriba del todo. Pegado al
 * borde, los géneros parecían cortados por el propio encuadre.
 */
export const DETAIL_TOP_MARGIN = 16;

/**
 * Tope superior del pin: el bloque no sube más allá del margen de arriba.
 *
 * Lo primero del bloque son los géneros y, con el logo debajo, cortarlos deja
 * el título sin contexto. Cuando el bloque no cabe entero entre ese margen y el
 * panel, se prefiere perder la parte de abajo —la hoja la tapa y
 * `detailHeroClip` la recorta— antes que la de arriba.
 *
 * Nunca empuja el bloque hacia abajo: si ya desbordaba por arriba sin pin (una
 * ventana muy baja), se queda donde estaba y el degradado lo disimula.
 */
export function detailContentTopLimit(args: {
    /** Pin que pediría la hoja. */
    pin: number;
    /** Borde superior del bloque en pantalla, todavía sin el pin. */
    blockTop: number;
}): number {
    return Math.min(0, Math.max(args.pin, DETAIL_TOP_MARGIN - args.blockTop));
}

/**
 * Alto máximo de la hoja sin comerse el bloque del hero.
 *
 * Una pestaña larga (todo el reparto) hacía crecer la hoja por encima del
 * bloque pegado y su borde partía los botones por la mitad. Ahora la hoja se
 * detiene justo debajo: reserva el margen de arriba, el bloque entero y el
 * hueco hasta el panel, y lo que no cabe se desplaza por dentro.
 *
 * Nunca baja del hueco que el hero deja libre por debajo (`rest`): con el
 * tráiler el hero se encoge y la hoja tiene que llenar ese hueco, no dejar una
 * franja negra entre el vídeo y el contenido.
 */
export function detailSheetFitMaxHeight(touch: boolean, rest: number): string {
    const fits = `calc(${detailSheetMaxHeight(touch)} - var(${DETAIL_HERO_BLOCK_VAR}, 0px) - ${DETAIL_TOP_MARGIN + DETAIL_SHEET_GAP}px)`;
    return `max(${Math.max(0, Math.round(rest))}px, ${fits})`;
}

/** Aire que se deja entre la nav y el bloque del hero antes de apartarla. */
export const DETAIL_NAV_CLEARANCE = 16;

/** Margen extra para devolver la nav: sin él temblaría al rozar el umbral. */
const DETAIL_NAV_HYSTERESIS = 8;

/**
 * Si el bloque del hero invade la franja de la nav.
 *
 * El bloque sube pegado a la hoja y, cuando esta crece o se desliza, asoma por
 * encima de la ventana: el logo del título acaba justo debajo de la marca y de
 * los iconos, y los dos se pisan (los clics de la nav quedan además debajo del
 * logo). En vez de encoger el logo —que bailaría con cada fotograma de scroll—
 * se aparta la barra mientras dure el cruce, y vuelve en cuanto hay hueco.
 *
 * Todo entra ya medido en pantalla: el borde superior e inferior del bloque y
 * el inferior de la nav. Nada de cuentas propias que discrepen del navegador.
 */
export function detailNavGivesWay(args: {
    /** Borde superior del bloque del hero, en pantalla. */
    blockTop: number;
    /** Borde inferior del bloque del hero, en pantalla. */
    blockBottom: number;
    /** Borde inferior de la nav, en pantalla. */
    navBottom: number;
    /** Si ya estaba apartada en el fotograma anterior. */
    hidden: boolean;
}): boolean {
    const limit = args.navBottom + DETAIL_NAV_CLEARANCE;
    // Apartada, se le pide más margen para volver: con un solo umbral, rozar la
    // franja la hacía aparecer y desaparecer en fotogramas alternos.
    if (args.hidden) {
        return args.blockTop < limit + DETAIL_NAV_HYSTERESIS
            && args.blockBottom > -DETAIL_NAV_HYSTERESIS;
    }
    // Si el bloque ya ha salido por arriba del todo, la hoja lo tapa: la nav
    // vuelve aunque el borde superior siga estando por encima de la franja.
    return args.blockTop < limit && args.blockBottom > 0;
}

/**
 * Recorte inferior de la capa del hero, en píxeles.
 *
 * Red de seguridad del pin: aunque la medida llegue un fotograma tarde —o no
 * llegue—, el texto no puede pintarse sobre la hoja. El recorte va en la misma
 * capa que lleva el `translateY` y `clip-path` se transforma con ella, así que
 * al alto tapado por la hoja hay que sumarle lo que el bloque ha subido: el
 * borde recortado tiene que caer sobre el de la hoja EN PANTALLA, no antes.
 */
export function detailHeroClip(args: {
    /** Borde inferior del hero ya resuelto en pantalla. */
    heroBottom: number;
    /** Alto del hero (`heroBottom - heroTop`). */
    heroHeight: number;
    sheetScreenTop: number;
    /** Desplazamiento que lleva la capa (0 o negativo). */
    pin: number;
}): number {
    const covered = args.heroBottom + args.pin - args.sheetScreenTop;
    return Math.min(args.heroHeight, Math.max(0, covered));
}
