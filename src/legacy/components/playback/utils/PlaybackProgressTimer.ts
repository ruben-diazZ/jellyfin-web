import type { Player } from '../types/player';

/** Report progress every 10s (also on pause, volume, track change). */
export const PROGRESS_REPORT_INTERVAL_MS = 10_000;

/** Progress heartbeat per player (interval stored here, not on player object). */
export class PlaybackProgressTimer {
    private readonly timers = new Map<Player, ReturnType<typeof setInterval>>();

    /** Start or restart player heartbeat (restarts on new track). */
    start(player: Player, tick: () => void): void {
        this.stop(player);
        this.timers.set(player, setInterval(tick, PROGRESS_REPORT_INTERVAL_MS));
    }

    /** Stop player heartbeat (no-op if not running). */
    stop(player: Player): void {
        const timer = this.timers.get(player);
        if (timer === undefined) return;

        clearInterval(timer);
        this.timers.delete(player);
    }

    /** Count of active reporting players. */
    get active(): number {
        return this.timers.size;
    }
}
