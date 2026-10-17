import globalize from 'lib/globalize';

type RuntimeValue = string | number | undefined;

const HM_REGEX = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?/i;

// Extrae el número de minutos enteros de un valor de duración
// (ej. 70, "70 min", "2 h 56 min", "176 min", "45").
export function parseRuntimeMinutes(runtime: RuntimeValue): number | undefined {
    if (runtime == null) return undefined;
    if (typeof runtime === 'number') {
        return !isNaN(runtime) && runtime > 0 ? Math.round(runtime) : undefined;
    }
    const str = String(runtime).trim();
    if (!str || str === '—') return undefined;

    // Formato "2 h 56 min" o "2 h" o "56 min"
    const hm = HM_REGEX.exec(str);
    if (hm && (hm[1] || hm[2])) {
        const h = hm[1] ? parseInt(hm[1], 10) : 0;
        const m = hm[2] ? parseInt(hm[2], 10) : 0;
        const total = h * 60 + m;
        if (total > 0) return total;
    }

    // Número directo o con rango (ej. "47–51 min" → toma el primer valor)
    const direct = parseInt(str, 10);
    return (!isNaN(direct) && direct > 0) ? direct : undefined;
}

/** Formatea una temporada y episodio (ej. "T01 E01" o "S01 E01") según idioma. */
export function formatEpisodeCode(season: number, episode: number): string {
    return globalize.translate('ValueSeasonEpisode', season, String(episode).padStart(2, '0'));
}

/** Formatea un número entero de minutos en formato "X h Y min", "X h", o "Y min". */
export function formatHM(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

// Convierte "176 min" en "2 h 56 min" cuando supera los 60 min.
// Si el valor no es un número simple de minutos (p.ej. "47–51 min") se
// devuelve tal cual.
export function formatRuntime(runtime: RuntimeValue): string {
    if (runtime == null) return '';
    if (typeof runtime === 'number') {
        const t = Math.round(runtime);
        return t > 0 ? formatHM(t) : '';
    }
    const str = String(runtime).trim();
    if (!str || str === '—') return '';
    if (!/^\d+(\s*min)?$/.test(str)) return str;
    const t = parseInt(str, 10);
    return t > 0 ? formatHM(t) : str;
}

// Calcula y formatea a qué hora terminaría una reproducción si se inicia ahora.
export function formatEndTime(
    runtime: RuntimeValue,
    fromDate: Date = new Date()
): string | undefined {
    const mins = parseRuntimeMinutes(runtime);
    if (mins == null || mins <= 0) return undefined;
    const end = new Date(fromDate.getTime() + mins * 60 * 1000);
    const timeStr = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return globalize.translate('EndsAtValue', timeStr);
}

type EndTimeInfo = {
    prefix: string;
    time: string;
    full: string;
};

// Devuelve la hora de fin desglosada en prefijo ("Termina a las") y hora ("14:12")
// para permitir presentarlo en varias filas compactas en pantallas estrechas.
export function formatEndTimeInfo(
    runtime: RuntimeValue,
    fromDate: Date = new Date()
): EndTimeInfo | undefined {
    const mins = parseRuntimeMinutes(runtime);
    if (mins == null || mins <= 0) return undefined;
    const end = new Date(fromDate.getTime() + mins * 60 * 1000);
    const time = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const full = globalize.translate('EndsAtValue', time);
    const prefix = full.replace(time, '').trim();
    return { prefix, time, full };
}

// Calcula y formatea a qué hora terminará una reproducción a partir de los segundos restantes y la velocidad.
export function formatPlaybackEndTime(
    remainingSeconds: number | undefined,
    playbackRate = 1,
    fromDate: Date = new Date()
): string | undefined {
    if (remainingSeconds == null || !Number.isFinite(remainingSeconds) || remainingSeconds <= 0) {
        return undefined;
    }
    const rate = playbackRate > 0 ? playbackRate : 1;
    const realMs = (remainingSeconds / rate) * 1000;
    const end = new Date(fromDate.getTime() + realMs);
    const timeStr = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return globalize.translate('EndsAtValue', timeStr);
}

// Tiempo restante compacto para overlays: <60 min → "42 min";
// a partir de 60 → "1 h 12 min" (o "2 h" si cae en punto).
export function formatRemainingCompact(minutes: RuntimeValue): string {
    const m = parseInt(String(minutes ?? ''), 10);
    if (!m || m < 0) return '';
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h} h ${r} min` : `${h} h`;
}

// Convierte minutos restantes en "1 hora y 20 minutos restantes".
export function formatRemaining(
    minutes: RuntimeValue,
    { suffix }: { suffix?: string } = {}
): string {
    const m = parseInt(String(minutes ?? ''), 10);
    if (!m) return '';
    const text = m > 60 ?
        formatDurationLong(Math.floor(m / 60), m % 60) :
        formatDurationLong(0, m);
    if (suffix === '') return text;
    return suffix === undefined ? globalize.translate('ValueDurationRemaining', text) : `${text} ${suffix}`;
}

/** "1 hora y 20 minutos", "3 horas" o "45 minutos", según el idioma activo. */
function formatDurationLong(hours: number, minutes: number): string {
    const hourText = hours ?
        (hours === 1 ? globalize.translate('ValueDurationHour') : globalize.translate('ValueDurationHours', hours)) :
        '';
    const minuteText = minutes ?
        (minutes === 1 ? globalize.translate('ValueDurationMinute') : globalize.translate('ValueDurationMinutes', minutes)) :
        '';
    if (!hourText) return minuteText;
    if (!minuteText) return hourText;
    return globalize.translate('ValueDurationAnd', hourText, minuteText);
}

// Fecha larga en el idioma del usuario ("10 de julio de 2015") con caché:
// toLocaleDateString crea un Intl.DateTimeFormat en cada llamada y las páginas
// repiten la misma fecha varias veces por render. La clave lleva el idioma
// porque cambiarlo en caliente debe tirar la caché.
const dateCache = new Map<string, string>();

export function formatDateLong(date: string | undefined): string {
    if (!date) return '';
    const locale = globalize.getCurrentDateTimeLocale();
    const key = `${locale}|${date}`;
    const hit = dateCache.get(key);
    if (hit != null) return hit;
    const formatted = new Date(date).toLocaleDateString(locale, {
        year: 'numeric', month: 'long', day: 'numeric'
    });
    dateCache.set(key, formatted);
    return formatted;
}

/** Formatea el texto de cantidad de temporadas (ej. "1 temporada" o "3 temporadas") según el idioma. */
export function formatSeasonsCount(count: number): string {
    return count === 1 ?
        (globalize.translate('Season') ? `1 ${globalize.translate('Season').toLowerCase()}` : '1 temporada') :
        (globalize.translate('HeaderSeasons') ? `${count} ${globalize.translate('HeaderSeasons').toLowerCase()}` : `${count} temporadas`);
}
