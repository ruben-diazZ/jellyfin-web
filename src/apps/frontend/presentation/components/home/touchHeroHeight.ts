// Alto del hero táctil de la Home.
//
// En vertical el hero ocupa un 55% del alto de pantalla, suficiente para el
// póster. Con el tráiler en marcha se recorta, pero sin llegar al 16:9 exacto
// del vídeo: en un móvil eso deja una franja demasiado baja. El 40% es el
// término medio: el vídeo manda sin ocupar media pantalla. En apaisado no se
// toca, porque el hero ya llena la pantalla.

const VIEWPORT_HEIGHT = 'var(--jfp-viewport-h, 100vh)';

export function touchHeroHeight(landscape: boolean, trailerPlaying: boolean): string {
    if (trailerPlaying && !landscape) return `calc(${VIEWPORT_HEIGHT} * 0.4)`;
    return landscape ? VIEWPORT_HEIGHT : `calc(${VIEWPORT_HEIGHT} * 0.55)`;
}
