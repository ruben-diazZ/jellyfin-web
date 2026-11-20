// Tipos y lógica de trickplay (miniaturas de preview en la barra de progreso).
//
// Módulo separado para romper la dependencia circular playback ↔ playbackContext:
// ambos necesitan extractTrickplay, pero playbackContext ya importa mapMediaStream
// de playback. Tenerlo aquí deja el grafo de dependencias sin ciclos.

import { clamp } from '../../shared/math';
import { trimSlash } from './http';

type TrickplayResolutionInfo = {
    width: number;
    height: number;
    tileWidth: number;
    tileHeight: number;
    thumbnailCount: number;
    interval: number;
    bandwidth?: number;
};

export type TrickplayData = {
    itemId: string;
    mediaSourceId?: string;
    resolutions: Record<string, TrickplayResolutionInfo>;
};

export type TrickplayThumbnail = {
    url: string;
    x: number;
    y: number;
    width: number;
    height: number;
    sheetWidth: number;
    sheetHeight: number;
    isSingleImage?: boolean;
};

function parseResolutionInfo(val: unknown): TrickplayResolutionInfo | null {
    if (!val || typeof val !== 'object') return null;
    const v = val as Record<string, unknown>;
    const width = Number(v.Width ?? v.width);
    const height = Number(v.Height ?? v.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return null;
    }
    const tileWidth = Number(v.TileWidth ?? v.tileWidth) || 10;
    const tileHeight = Number(v.TileHeight ?? v.tileHeight) || 10;
    const thumbnailCount = Number(v.ThumbnailCount ?? v.thumbnailCount) || 0;
    const interval = Number(v.Interval ?? v.interval) || 10000;
    const bandwidth = v.Bandwidth ?? v.bandwidth;
    return {
        width,
        height,
        tileWidth,
        tileHeight,
        thumbnailCount,
        interval,
        bandwidth: typeof bandwidth === 'number' ? bandwidth : undefined
    };
}

/**
 * Extrae el raw del trickplay del objeto fuente (MediaSource) y la respuesta
 * padre (MediaSources container), normalizando casing (Trickplay vs trickplay).
 * Se usa tanto en getPlaybackDecision como en getPlaybackContext.
 */
export function resolveTrickplayRaw(
    source: { Trickplay?: unknown } | null | undefined,
    response: { Trickplay?: unknown }
): unknown {
    return source?.Trickplay
        ?? (source as unknown as Record<string, unknown>)?.trickplay
        ?? response.Trickplay
        ?? (response as unknown as Record<string, unknown>).trickplay;
}

export function extractTrickplay(
    itemId: string,
    mediaSourceId: string | undefined,
    rawTrickplay: unknown
): TrickplayData | undefined {
    if (!rawTrickplay || typeof rawTrickplay !== 'object') return undefined;
    const raw = rawTrickplay as Record<string, unknown>;

    // 1. Caso A: ya es un mapa de resoluciones directamente (ej: { '320': { Width: 320, ... } })
    let resolutionMap: Record<string, unknown> | null = null;
    const firstKey = Object.keys(raw)[0];
    if (firstKey && Number(firstKey) > 0 && typeof raw[firstKey] === 'object') {
        resolutionMap = raw;
    } else {
        // 2. Caso B: mapa indexado por mediaSourceId (ej: { '<sourceId>': { '320': { ... } } })
        if (mediaSourceId) {
            const cleanId = mediaSourceId.toLowerCase().replace(/-/g, '');
            for (const [sKey, sVal] of Object.entries(raw)) {
                if (sKey.toLowerCase().replace(/-/g, '') === cleanId && sVal && typeof sVal === 'object') {
                    resolutionMap = sVal as Record<string, unknown>;
                    break;
                }
            }
        }
        // Fallback: si no coincide el ID exacto, tomar el primer mapa de fuentes que contenga resoluciones
        if (!resolutionMap && firstKey && typeof raw[firstKey] === 'object') {
            resolutionMap = raw[firstKey] as Record<string, unknown>;
        }
    }

    if (!resolutionMap) return undefined;

    const resolutions: Record<string, TrickplayResolutionInfo> = {};
    for (const [key, val] of Object.entries(resolutionMap)) {
        const info = parseResolutionInfo(val);
        if (info) {
            resolutions[key] = info;
        }
    }

    if (Object.keys(resolutions).length === 0) return undefined;
    return { itemId, mediaSourceId, resolutions };
}

export function getTrickplayThumbnail(
    trickplay: TrickplayData | null | undefined,
    timeSeconds: number,
    serverUrl: string
): TrickplayThumbnail | null {
    if (!trickplay || !trickplay.resolutions) return null;
    const widths = Object.keys(trickplay.resolutions);
    if (widths.length === 0) return null;
    const targetWidthKey = widths.includes('320') ? '320' : widths[0];
    const res = trickplay.resolutions[targetWidthKey];
    if (!res || res.interval <= 0 || res.tileWidth <= 0 || res.tileHeight <= 0) return null;

    const timeMs = Math.max(0, timeSeconds * 1000);
    const thumbIndex = Math.floor(timeMs / res.interval);
    const clampedIndex = clamp(thumbIndex, 0, Math.max(0, res.thumbnailCount - 1));
    const tilesPerSheet = res.tileWidth * res.tileHeight;
    const sheetIndex = Math.floor(clampedIndex / tilesPerSheet);
    const indexInSheet = clampedIndex % tilesPerSheet;
    const col = indexInSheet % res.tileWidth;
    const row = Math.floor(indexInSheet / res.tileWidth);

    const cleanBase = trimSlash(serverUrl || '');
    const sourceParam = trickplay.mediaSourceId ? `?MediaSourceId=${encodeURIComponent(trickplay.mediaSourceId)}` : '';
    const url = `${cleanBase}/Videos/${trickplay.itemId}/Trickplay/${res.width}/${sheetIndex}.jpg${sourceParam}`;

    return {
        url,
        x: col * res.width,
        y: row * res.height,
        width: res.width,
        height: res.height,
        sheetWidth: res.width * res.tileWidth,
        sheetHeight: res.height * res.tileHeight
    };
}
