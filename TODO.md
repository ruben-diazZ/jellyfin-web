# Plan Maestro: Optimización, Reutilización y Corrección de Bugs en Frontend

> **REGLA DE ORO: GARANTÍA ABSOLUTA DE CERO PÉRDIDA DE CARACTERÍSTICAS (100% NON-REGRESSION)**
> Ninguna de las tareas de limpieza, refactorización, optimización o simplificación debe eliminar ni reducir características, controles, opciones, atajos, animaciones ni comportamientos existentes.

---

## Índice de Fases

1. [Fase 1: Bugs Críticos](#fase-1-bugs-críticos)
2. [Fase 2: Duplicaciones y DRY](#fase-2-duplicaciones-y-dry)
3. [Fase 3: Simplificaciones](#fase-3-simplificaciones)
4. [Fase 4: Arquitectura](#fase-4-arquitectura)
5. [Protocolo de Verificación y Control de Calidad](#protocolo-de-verificación-y-control-de-calidad)
6. [Historial: Fases Completadas](#historial-fases-completadas)

---

## Fase 1: Bugs Críticos

Prioridad: **ALTA** (Crashes, memory leaks, comportamiento incorrecto).

**Estado:** ✅ COMPLETA (commit `refactor(frontend): Fase 1`)

> Los ítems 1.4, 1.5 y 1.6 se analizaron y resultaron ser falsos positivos:
> - **1.4** `PersonPage.name.split()`: `name` está tipado como `string` en Props, no puede ser null en TypeScript.
> - **1.5** `useFetch` race condition: el flag `alive` vive en el closure del efecto, así que sí protege contra cambios de dependencia, no solo contra unmount.
> - **1.6** `floatingPlayVisible`: el nombre ES correcto — es `true` cuando el botón flotante DEBE mostrarse (que coincide con que el bloque de contenido esté oculto bajo el tráiler). No hay inversión.

---

## Fase 2: Duplicaciones y DRY

Prioridad: **MEDIA** (Reduce superficie de bugs futuros al centralizar lógica).

**Estado:** ✅ COMPLETA (commit `refactor(frontend): Fase 2 — duplicaciones y DRY`)

> Los ítems 2.6 y 2.7 no se implementaron:
> - **2.6** `clamp` en `videoGestures.ts`: ya importa `clamp` de `math.ts`; `clamp01` es un wrapper thin `clamp(v, 0, 1)`. Falso positivo.
> - **2.7** Hook `useHeroPlayState`: la lógica de watched/progress difiere significativamente entre Movie, Show y Episode (estructuras de datos distintas, cálculos distintos). Extraer un hook unificado añadiría complejidad en vez de reducirla.

---

## Fase 3: Simplificaciones

Prioridad: **BAJA** (Mejora legibilidad y consistencia, sin impacto funcional).

**Estado:** ✅ COMPLETA (commit `refactor(frontend): Fase 3 — simplificaciones`)

> El ítem 3.3 no se implementó:
> - **3.3** `cachedFetch` wrapper: `mutations.ts` ya importa `listCache.ts`, por lo que añadir el helper en `listCache.ts` crearía un ciclo. No hay un lugar limpio para el wrapper sin crear un archivo nuevo para un alias de 1 línea.

---

## Fase 4: Arquitectura

Prioridad: **MEDIA** (Impide refactoring futuro y complica el grafo de módulos).

**Estado:** ✅ COMPLETA (incluida en commit de Fase 2)

> El ciclo `playback.ts ↔ playbackContext.ts` se rompió creando `data/api/trickplay.ts`.
> Todo el código de trickplay (`extractTrickplay`, `getTrickplayThumbnail`, `resolveTrickplayRaw`, tipos) vive ahora en ese módulo sin dependencias de los otros dos.

---

## Protocolo de Verificación y Control de Calidad

Para cada fase implementada, ejecutar:

1. **Chequeo de tipos estricto:**
   ```bash
   bun run build:check
   ```
   *Debe salir con código 0 sin ningún error de TypeScript.*

2. **Suite completa de tests:**
   ```bash
   bun run test
   ```

---

## Historial: Fases Completadas

| # | Mejora | Estado |
|---|--------|--------|
| ✅ | **[Fase 1]** B1: Eliminar `removeEventListener('orientationchange')` fantasma en `adaptiveLayout.ts` | Completado |
| ✅ | **[Fase 1]** B2: `initPwa()` devuelve cleanup; `AppLayout.tsx` lo registra en `useEffect` | Completado |
| ✅ | **[Fase 1]** B3: `nextEp` en `SeasonPage` usa `??` y optional chaining; guard antes de usar | Completado |
| ✅ | **[Fase 2]** D1: `getUserIdOrThrow()` en `http.ts`; elimina `loadSession+noSessionError` repetido en home/movies/shows | Completado |
| ✅ | **[Fase 2]** D2: `withSettledPlayback<T>` helper exportado desde `playback.ts` | Completado |
| ✅ | **[Fase 2]** D3: `watchedFraction()` de `itemMapping.ts` sustituye cálculo inline en `home.ts` | Completado |
| ✅ | **[Fase 2]** D4: `isValidSegment()` extraído a `segments.ts`, compartido con `chapterSegments.ts` | Completado |
| ✅ | **[Fase 2+4]** D5+C1: módulo `trickplay.ts` propio — rompe ciclo `playback↔playbackContext`, extrae `resolveTrickplayRaw` | Completado |
| ✅ | **[Fase 3]** S1: scroll reset en `App.tsx` simplificado a un solo `window.scrollTo(0, target)` | Completado |
| ✅ | **[Fase 3]** S3: `usePausedTrailerDismiss()` extrae los dos `useEffect` idénticos en `useDetailHeroHeader` | Completado |
| ✅ | Eliminar bucle rAF infinito en `DetailHero` → scroll/ResizeObserver pasivo | Completado |
| ✅ | Reactividad de Saga en `MoviePage` vía señales Preact | Completado |
| ✅ | Clave i18n `Relevancia` en `SearchResults` | Completado |
| ✅ | Desincronización de `activeTab` al navegar en `DetailTabs` | Completado |
| ✅ | Migrar `backgroundImage` CSS a `<img loading="lazy">` en LandscapeCardShell y SeasonCard | Completado |
| ✅ | Estabilizar refs en `useCardInteractions` y `useSelectionMode` | Completado |
| ✅ | Desacoplar scroll de scroll-animations entre `HomePage` y `HomeLibrary` | Completado |
| ✅ | Abstracción `useDetailHeroHeader` compartida por las 4 páginas de detalle | Completado |
| ✅ | Refactorizar `CollectionCard` y `SeasonCard` sobre `PosterShell` | Completado |
| ✅ | Unificar carruseles horizontales en `HorizontalScroller` | Completado |
| ✅ | Unificar toggles de visto en `WatchedButton` | Completado |
| ✅ | Integrar `SynopsisText` en `PersonBio` | Completado |
| ✅ | Crear `ListViewModel` y adaptar `ListPage` al patrón MVVM | Completado |
| ✅ | Externalizar literales hardcodeados a claves `globalize` (rondas 1–3) | Completado |
| ✅ | Limpiar estilos redundantes en páginas de detalle | Completado |
| ✅ | Memoizar `IconButton`, `LandscapeCardShell`, `PosterShell`, `EpisodeCarousel`, `FavButton`, `MoreButton` y familia `WatchedButton` | Completado |
| ✅ | Estabilizar handlers en `PlayBtn` y retorno de `useItemActions` con `useMemo` | Completado |
| ✅ | Absorber modo `selecting` en `LandscapeCardShell`; simplificar `CwCard`/`EpCard` | Completado |
| ✅ | Refactorizar `FilmographyRow` para usar `HorizontalScroller` | Completado |
| ✅ | Mover lógica de URL/ciudad de `PersonPage` al `PersonViewModel` | Completado |
| ✅ | Memoizar `credits` en `PersonPage` (moved al ViewModel como computed signal) | Completado |
| ✅ | Discriminated union para `variant`/`kindLabel` en `PosterShell` | Completado |
| ✅ | Corregir sincronización de `selectionVM` en `LibraryPage` | Completado |
| ✅ | Refactorizar listeners en `useTrailerPeek` a patrón add/remove simétrico | Completado |
