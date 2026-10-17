# Plan Maestro: Optimización, Reutilización y Corrección de Bugs en Frontend

> **REGLA DE ORO: GARANTÍA ABSOLUTA DE CERO PÉRDIDA DE CARACTERÍSTICAS (100% NON-REGRESSION)**
> Ninguna de las tareas de limpieza, refactorización, optimización o simplificación debe eliminar ni reducir características, controles, opciones, atajos, animaciones ni comportamientos existentes.

---

## Índice de Fases

1. [Fase 1: Memory Leaks y Bugs Críticos (Nuevos)](#fase-1-memory-leaks-y-bugs-críticos)
2. [Fase 2: Rendimiento — React.memo y Callbacks Estables](#fase-2-rendimiento--reactmemo-y-callbacks-estables)
3. [Fase 3: Duplicaciones y DRY (Nuevos)](#fase-3-duplicaciones-y-dry)
4. [Fase 4: Arquitectura MVVM y Calidad](#fase-4-arquitectura-mvvm-y-calidad)
5. [Fase 5: i18n — Strings Hardcodeados Restantes](#fase-5-i18n--strings-hardcodeados-restantes)
6. [Fase 6: Tipos y Props](#fase-6-tipos-y-props)
7. [Protocolo de Verificación y Control de Calidad](#protocolo-de-verificación-y-control-de-calidad)
8. [Historial: Fases Completadas](#historial-fases-completadas)

---

## Fase 1: Memory Leaks y Bugs Críticos

Prioridad: **ALTA** (Afecta a estabilidad y consumo de memoria/batería).

### 1.1 ~~Memory leak en `HomePage` — `heroTrailerVM.reset()` en lugar de `dispose()`~~ — FALSO POSITIVO
- **Verificación:** El listener `TRAILER_PREFS_EVENT` debe vivir durante toda la vida de la app: `DisplaySection` (Ajustes) depende de él para que al cambiar la preferencia de autoplay/audio, el `heroTrailerVM` actualice sus señales y la Home reaccione sin recargar. Ver comentario en `data/preferences/trailerPrefs.ts:42-45`. Llamar `dispose()` en el desmontaje de la Home rompería esa sincronización. El `reset()` actual es correcto.
- [x] Descartado tras análisis — no es un bug real.

### 1.2 `selectionVM` se resetea en cada actualización de items en `LibraryPage`
- **Ubicación:** `src/apps/frontend/presentation/pages/LibraryPage.tsx` (~líneas 41–53)
- **Problema:** El `useEffect` que llama a `selectionVM.setVisibleItems(selectable)` depende de `selectable` (un `useMemo` que cambia con cada recarga de items). Si el usuario tiene ítems seleccionados y la biblioteca refresca, la selección se pierde.
- **Acción:** Sincronizar `selectionVM` solo cuando cambia el tipo (`isSeries`), no en cada actualización de items. Cuando el contenido refresca, actualizar el VM sin resetear los ids seleccionados activos.
- **Garantía:** La selección múltiple sigue funcionando; los checkboxes no desaparecen al refrescar la vista.
- [x] Corregir sincronización de `selectionVM` en `LibraryPage.tsx`.

### 1.3 ~~Promesa `document.fonts.ready` sin cleanup en `CwCard`~~ — FALSO POSITIVO
- **Verificación:** El efecto ya declara `let active = true` y comprueba `if (active) measure()` dentro de la callback de `document.fonts.ready.then()`. El cleanup pone `active = false`, por lo que el `measure()` nunca se ejecuta sobre un nodo desmontado. El `.catch()` solo escribe en `logger.debug` sin tocar DOM. Código correcto.
- [x] Descartado tras análisis — no es un bug real.

### 1.4 Listeners condicionales en `useTrailerPeek` (limpieza de código)
- **Ubicación:** `src/apps/frontend/presentation/hooks/useTrailerPeek.ts` (~líneas 47–69)
- **Problema:** Los add/remove listeners se repetían condicionalmente en dos sitios del efecto. La simetría estaba garantizada por el closure, pero el código invitaba a divergir al añadir eventos nuevos.
- **Acción:** Construir una lista declarativa `{type, handler, opts}[]` al inicio del efecto e iterarla en add y en cleanup — así cualquier listener nuevo se registra y limpia en un único sitio.
- **Garantía:** El peek del trailer al mover el ratón, hacer tap o pulsar teclas sigue funcionando exactamente igual.
- [x] Refactorizar listeners en `useTrailerPeek.ts` a patrón add/remove simétrico.

---

## Fase 2: Rendimiento — React.memo y Callbacks Estables

Prioridad: **MEDIA-ALTA** (Elimina re-renders masivos en listas y carruseles).

### 2.1 `IconButton` sin `memo` — base de todos los botones
- **Ubicación:** `src/apps/frontend/presentation/components/controls/buttons/IconButton.tsx` (~línea 15)
- **Problema:** `IconButton` es el componente base del que heredan `FavButton`, `WatchedToggleIcon`, `PlayBtn` y más. Sin `memo`, cualquier re-render del padre rerenderiza todos los botones de cada tarjeta. Además, los handlers `onClick`, `onMouseEnter` y `onMouseLeave` se crean inline sin `useCallback`.
- **Acción:** Envolver con `memo()` y extraer los handlers a `useCallback`.
- **Garantía:** Hover y clicks siguen funcionando igual.
- [x] Memoizar `IconButton.tsx` y estabilizar sus handlers inline.

### 2.2 `LandscapeCardShell` y `PosterShell` sin `memo`
- **Ubicación:**
  - `src/apps/frontend/presentation/components/cards/LandscapeCardShell.tsx` (~línea 33, 125 LOC)
  - `src/apps/frontend/presentation/components/cards/PosterShell.tsx` (~línea 57, 152 LOC)
- **Problema:** Son los núcleos del sistema de tarjetas. Sin `memo`, cada interacción con cualquier elemento (scroll, hover en un botón) rerenderiza todos los shells visibles en carruseles.
- **Acción:** Envolver ambos con `memo()`.
- **Garantía:** Visualización de tarjetas 100% idéntica.
- [x] Memoizar `LandscapeCardShell.tsx` y `PosterShell.tsx`.

### 2.3 `EpisodeCarousel`, `FavButton`, `MoreButton` y familia `WatchedButton` sin `memo`
- **Ubicación:**
  - `src/apps/frontend/presentation/components/cards/EpisodeCarousel.tsx` (~línea 27)
  - `src/apps/frontend/presentation/components/controls/buttons/FavButton.tsx` (~línea 22)
  - `src/apps/frontend/presentation/components/controls/buttons/MoreButton.tsx` (~línea 61, 185 LOC)
  - `src/apps/frontend/presentation/components/controls/toggles/WatchedButton.tsx` (~línea 16)
  - `src/apps/frontend/presentation/components/controls/toggles/MovieWatchedButton.tsx` (~línea 13)
  - `src/apps/frontend/presentation/components/controls/toggles/SeasonWatchedButton.tsx` (~línea 13)
  - `src/apps/frontend/presentation/components/controls/toggles/ShowNavWatchedButton.tsx` (~línea 25)
  - `src/apps/frontend/presentation/components/controls/toggles/WatchedToggle.tsx` (~línea 18)
  - `src/apps/frontend/presentation/components/controls/toggles/WatchedToggleIcon.tsx` (~línea 24)
- **Problema:** Aparecen por pares (WatchedButton + FavButton) en cada tarjeta. Sin `memo` ni callbacks estables, un hover en cualquier tarjeta del carrusel puede triggear re-renders en todos.
- **Acción:** Añadir `memo()` a cada uno.
- **Garantía:** Toggles y favoritos siguen funcionando igual.
- [x] Memoizar `EpisodeCarousel`, `FavButton`, `MoreButton` y la familia `WatchedButton` (6 archivos).

### 2.4 Callbacks inline sin `useCallback` en `PlayBtn`
- **Ubicación:** `src/apps/frontend/presentation/components/controls/buttons/PlayBtn.tsx` (~líneas 42–43)
- **Problema:** `onMouseEnter={() => { setHover(true); onHover?.(); }}` y `onMouseLeave={() => setHover(false)}` son funciones nuevas en cada render.
- **Acción:** Extraer a `useCallback`.
- [x] Estabilizar handlers en `PlayBtn.tsx`.

### 2.5 Retorno de `useItemActions` sin `useMemo`
- **Ubicación:** `src/apps/frontend/presentation/hooks/useItemActions.ts` (~líneas 155–183)
- **Problema:** El hook retorna un objeto con ~18 propiedades creado de nuevo en cada render, aunque los callbacks internos sean estables. Cualquier componente que use `useItemActions` se re-renderiza aunque nada haya cambiado.
- **Acción:** Envolver el objeto retornado en `useMemo`.
- [x] Envolver retorno de `useItemActions.ts` en `useMemo`.

---

## Fase 3: Duplicaciones y DRY

Prioridad: **MEDIA** (Reduce código repetitivo sin tocar funcionalidades).

### 3.1 `FilmographyRow` reimplementa scroll horizontal en lugar de usar `HorizontalScroller`
- **Ubicación:** `src/apps/frontend/presentation/components/layout/FilmographyRow.tsx` (~líneas 32–45)
- **Problema:** Implementa manualmente `display: flex; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch` — exactamente lo que encapsula `HorizontalScroller`. Mantener dos implementaciones divergirá en comportamiento táctil y accesibilidad.
- **Acción:** Sustituir el `<div>` de scroll por `<HorizontalScroller>`.
- **Garantía:** El carrusel de filmografía conserva desplazamiento horizontal y snapping táctil.
- [x] Refactorizar `FilmographyRow.tsx` para usar `HorizontalScroller`.

### 3.2 ~~`PosterTile` — wrapper ultrafino sin valor añadido~~ — MANTENER
- **Verificación:** El wrapper no es trivial: adapta un objeto `interactions` (del hook `useCardInteractions`) a los props escalares de `PosterShell` (`onClick`, `onContextMenu`, `selecting`, `selected`, `contextMenu`). Eliminarlo duplicaría esa desestructuración en los 2 callsites (`SearchResultCard`, `ListPage`). Mantenerlo como adaptador.
- [x] Descartado — mantener como adaptador de props.

### 3.3 ~~Patrón `episodeKey + wKey + jfId fallback`~~ — DESCARTADO
- **Verificación:** El patrón es un `??` de 2 líneas con entradas y semánticas distintas en cada tarjeta (CwCard usa `slide.season`/`slide.episode` opcionales, EpCard tiene `show.id`/`season.n`/`ep.n` ya tipados, SeasonCard usa `seasonKey`). Extraer un helper común introduciría sobrecargas y complicaría la lectura más de lo que aporta. Mantener inline.
- [x] Descartado — abstraer dañaría la legibilidad.

### 3.4 Lógica de `selecting` absorbida por `LandscapeCardShell`
- **Ubicación:** `src/apps/frontend/presentation/components/cards/LandscapeCardShell.tsx` y sus consumidores `CwCard.tsx`, `EpCard.tsx`.
- **Problema:** `CwCard` y `EpCard` reimplementaban manualmente la condicional de modo selección: `selecting ? <SelectionMark /> : <WatchedButton />` en `topLeft`, y `selecting ? null : <FavButton />` en `topRight`. `PosterShell` ya hacía esto internamente; `LandscapeCardShell` no.
- **Acción:** Añadir props `selecting` y `selected` a `LandscapeCardShell`, igual que `PosterShell`. El shell sustituye automáticamente `topLeft` por `<SelectionMark />` y anula `topRight` cuando `selecting` es `true`. Los callsites pasan el contenido normal (WatchedButton, número de episodio, FavButton…) sin la condicional.
- **Garantía:** El modo selección se ve exactamente igual (marca redonda + outline); los callsites quedan más limpios.
- [x] Absorber el modo `selecting` en `LandscapeCardShell` y simplificar `CwCard`/`EpCard`.

### 3.5 ~~Inconsistencia entre `useShowEntity` y `useMovieEntity`~~ — INTENCIONAL
- **Verificación:** La diferencia es intencional: las películas pueden pertenecer a una saga que el proto no trae, por lo que `movieVM.load()` debe ejecutarse siempre para cargar la saga en paralelo. Las series proto ya traen todas las temporadas y episodios, así que `showVM.load()` se omite si hay proto. Además, la clase base `DetailViewModel.load()` ya protege contra cargas duplicadas con `canReuseCached`. No hay bug ni doble carga real.
- [x] Descartado — divergencia necesaria por la saga de películas.

---

## Fase 4: Arquitectura MVVM y Calidad

Prioridad: **MEDIA** (Código limpio y cumplimiento del patrón arquitectónico).

### 4.1 ~~IDs de filtros de búsqueda en español~~ — MANTENER (compat localStorage)
- **Verificación:** Los IDs se persisten en `localStorage` como parte de `SavedView` (vistas guardadas por el usuario). Renombrar rompería todas las vistas ya almacenadas. El propio archivo `viewsStore.ts` documenta que se preservan los formatos antiguos. Los IDs son opacos (no visibles al usuario, que ve siempre los labels traducidos por `globalize.translate()`). Mantener.
- [x] Descartado — IDs persistidos en localStorage, renombrar rompería vistas guardadas.

### 4.2 Lógica de transformación de URL y datos de persona en la capa de presentación
- **Ubicación:** `src/apps/frontend/presentation/pages/PersonPage.tsx` (~líneas 36–58)
- **Problema:** Dos bloques de lógica de dominio en la capa de presentación:
  1. Manipulación de URL de foto (eliminar `maxHeight`/`maxWidth`, añadir `quality=95`).
  2. Normalización de ciudad de nacimiento (si ciudad == país, mostrar solo país).
  Ambas deberían vivir en `PersonViewModel` como métodos o computed signals.
- **Acción:** Mover la transformación de URL al ViewModel y crear un computed `birthCity` que encapsule la normalización.
- [x] Mover lógica de URL y ciudad de `PersonPage.tsx` al `PersonViewModel` (computed signals `photo` y `birthCity`).

### 4.3 `PersonPage` — `credits` recalculados en cada render sin `useMemo`
- **Ubicación:** `src/apps/frontend/presentation/pages/PersonPage.tsx` (~líneas 29–31)
- **Problema:** 
  ```ts
  const credits = [...shows, ...movies]
    .map((item) => item?.cast?.find((c) => c?.name === name))
    .filter(Boolean);
  ```
  Recorrido O(n×m) ejecutado en cada render, incluso cuando `shows`, `movies` y `name` no han cambiado.
- **Acción:** Envolver en `useMemo([shows, movies, name])` o moverlo al ViewModel como computed.
- [x] Memoizar cálculo de `credits` en `PersonPage.tsx` (movido al ViewModel como `credits` computed signal).

### 4.4 ~~Mutación de `slide.jfEpisodeId` en `HomeViewModel`~~ — INTENCIONAL (memoización)
- **Verificación:** La mutación es memoización intencional: tras resolver el episodio concreto que toca reproducir de una serie en el hero, se marca en el slide para que las siguientes interacciones (prewarm del reproductor, lectura por `HeroSlide`) usen directamente el id del servidor sin volver a resolver. El valor se lee después de llamar a `getPlayable()`, nunca antes, así que la señal no necesita reaccionar al cambio. Cambiarlo a Map paralelo añadiría complejidad sin beneficio real.
- [x] Descartado — es memoización intencional.

### 4.5 ~~`DetailSections.tsx` — extraer hook de animación~~ — POSPUESTO
- **Verificación:** La lógica de `DetailBody` es un entramado de 5+ `useLayoutEffect` con refs compartidos (bandRef, sheetRef, contentRef, trackRef) y estado mutuamente dependiente (travel, trackHeight, rest, shownTravel, previousHeight, frame, shrinkTimer). Extraer un hook funcional preservando el comportamiento bit a bit es alto riesgo para un cambio puramente cosmético (no simplifica, solo mueve). Dejar para una iteración dedicada con tests de animación.
- [x] Pospuesto — alto riesgo de regresión visual para un cambio sin simplificación real.

---

## Fase 5: i18n — Strings Hardcodeados Restantes

Prioridad: **MEDIA-BAJA** (Afecta solo a usuarios en idiomas distintos al español).

### 5.1 "vistas" hardcodeado en `FilmographyRow`
- **Ubicación:** `src/apps/frontend/presentation/components/layout/FilmographyRow.tsx` (~línea 29)
- **Problema:** `{watchedCount} / {items.length} vistas` — el texto "vistas" está hardcodeado en español en el JSX.
- **Acción:** Registrar clave en `en-us.json` y `es.json`, y reemplazar por `globalize.translate()`.
- [x] Traducir "vistas" en `FilmographyRow.tsx` (nueva clave `ValueWatchedOfTotal`).

### 5.2 "Temporada" y "Episodio" hardcodeados en `breadcrumbs.ts`
- **Ubicación:** `src/apps/frontend/presentation/utils/breadcrumbs.ts` (~líneas 35, 44, 47)
- **Problema:** 
  ```ts
  { label: `Temporada ${season.n}` }
  { label: `Episodio ${episode.n}` }
  ```
  Strings en español usados en las migas de pan. Otros lados del código ya usan `globalize.translate('ValueSeason', n)`.
- **Acción:** Reemplazar por `globalize.translate('ValueSeason', season.n)` y `globalize.translate('ValueEpisode', episode.n)` (o la clave estándar existente).
- [x] Externalizar literales de migas de pan en `breadcrumbs.ts` (`ValueSeason` ya existía, nueva `ValueEpisode`).

### 5.3 Placeholders de `SearchInput` construidos dinámicamente
- **Ubicación:** `src/apps/frontend/presentation/components/search/SearchInput.tsx` (~líneas 48–53)
- **Problema:** Los placeholders se construyen concatenando traducciones: `${translate('Search')} ${translate('LabelType').toLowerCase()}...`. La concatenación puede no ser gramaticalmente correcta en todos los idiomas.
- **Acción:** Crear claves i18n específicas por categoría: `SearchPlaceholderType`, `SearchPlaceholderStatus`, `SearchPlaceholderGenres`, `SearchPlaceholderRating` en `en-us.json` y `es.json`.
- [x] Crear claves i18n dedicadas para cada placeholder de `SearchInput.tsx` (`SearchPlaceholderType/Status/Genres/Rating`).

---

## Fase 6: Tipos y Props

Prioridad: **BAJA** (Mejora la legibilidad y detecta errores en tiempo de compilación).

### 6.1 ~~`CardOverlay` — prop `right?: number` nunca usado~~ — FALSO POSITIVO
- **Verificación:** `SeasonCard.tsx:70` sí pasa `right={14}` para desplazar la insignia de temporada. La prop se usa y es necesaria.
- [x] Descartado — la prop sí se usa en `SeasonCard`.

### 6.2 `PosterShell` — `kindLabel` sin discriminated union
- **Ubicación:** `src/apps/frontend/presentation/components/cards/PosterShell.tsx` (~líneas 16–49)
- **Problema:** `kindLabel` solo tiene sentido cuando `variant === 'tile'`, pero el tipo no lo expresa. Los callsites en modo `full` pueden pasar `kindLabel` sin error de TypeScript.
- **Acción:** Usar discriminated union:
  ```ts
  type PosterShellProps =
    | { variant?: 'full'; kindLabel?: never; ... }
    | { variant: 'tile'; kindLabel: string; ... }
  ```
- [x] Convertir props de `PosterShell.tsx` a discriminated union para `variant` (impide pasar `kindLabel` en modo `full`).

---

## Protocolo de Verificación y Control de Calidad

Para cada tarea implementada, ejecutar y verificar:

1. **Chequeo de tipos estricto:**
   ```bash
   bun run build:check
   ```
   *Debe salir con código 0 sin ningún error de TypeScript.*

2. **Linter:**
   ```bash
   bun run lint
   ```
   *No debe haber nuevos errores ni violaciones de arquitectura.*

3. **Suite completa de tests:**
   ```bash
   bun run test
   ```
   *Los 269 ficheros de test y más de 2100 tests deben pasar.*

4. **Verificación de no-regresión funcional:**
   - Comprobar en UI que todos los botones, filtros, carruseles, tráilers y opciones siguen presentes y operativos.

---

## Historial: Fases Completadas

Las siguientes mejoras ya han sido implementadas en commits anteriores:

| # | Mejora | Commit |
|---|--------|--------|
| ✅ | Eliminar bucle rAF infinito en `DetailHero` → scroll/ResizeObserver pasivo | feat(frontend) |
| ✅ | Reactividad de Saga en `MoviePage` vía señales Preact | feat(frontend) |
| ✅ | Clave i18n `Relevancia` en `SearchResults` | feat(frontend) |
| ✅ | Desincronización de `activeTab` al navegar en `DetailTabs` | feat(frontend) |
| ✅ | Migrar `backgroundImage` CSS a `<img loading="lazy">` en LandscapeCardShell y SeasonCard | feat(frontend) |
| ✅ | Estabilizar refs en `useCardInteractions` y `useSelectionMode` | feat(frontend) |
| ✅ | Desacoplar scroll de scroll-animations entre `HomePage` y `HomeLibrary` | feat(frontend) |
| ✅ | Abstracción `useDetailHeroHeader` compartida por las 4 páginas de detalle | feat(frontend) |
| ✅ | Refactorizar `CollectionCard` y `SeasonCard` sobre `PosterShell` | feat(frontend) |
| ✅ | Unificar carruseles horizontales en `HorizontalScroller` | feat(frontend) |
| ✅ | Unificar toggles de visto en `WatchedButton` | feat(frontend) |
| ✅ | Integrar `SynopsisText` en `PersonBio` | feat(frontend) |
| ✅ | Crear `ListViewModel` y adaptar `ListPage` al patrón MVVM | feat(frontend) |
| ✅ | Externalizar literales hardcodeados a claves `globalize` (ronda 1) | feat(frontend) |
| ✅ | Limpiar estilos redundantes en páginas de detalle | feat(frontend) |
