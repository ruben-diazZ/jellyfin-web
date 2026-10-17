// Capa de la biblioteca en la Home táctil: tapa la línea que deja el vídeo
// del tráiler en el borde inferior del hero.
//
// El tráiler va en su propia capa de composición (un `<video>` con
// `transform`), y al recortarlo contra el borde del hero el compositor
// redondea hacia fuera: asoma una fila de píxeles del fotograma justo debajo,
// que sobre el negro de «Novedades» se lee como una línea de color. Con el
// hero estático no pasa porque detrás solo hay una imagen de fondo.
//
// La biblioteca es la capa que va POR ENCIMA del hero. Se sube 2px (el
// redondeo puede caer a un lado u otro del borde según el DPR) y arranca en
// negro 3px para cubrir tanto la fila que asoma por fuera como la que pueda
// quedar dentro del hero. A partir de ahí sigue el degradado de siempre.

import type { CSSProperties } from 'react';

export const TOUCH_HERO_SEAM_STYLE: CSSProperties = {
    marginTop: -2,
    background: 'linear-gradient(to bottom, #000 0px, #000 3px, transparent 3px, #000 32px)'
};
