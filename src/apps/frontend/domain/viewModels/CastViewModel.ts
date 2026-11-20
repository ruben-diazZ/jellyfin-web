// Chromecast with Jellyfin's custom receiver (self-resolves playback, transcoding, subtitles).
// MVVM rule: no React imports.

import { signal } from '@preact/signals-core';

import { apiService, type ApiService } from '../../data/api/ApiService';
import {
    JELLYFIN_CAST_NAMESPACE, loadCastSender, type CastSession
} from '../../data/cast';
import { logger } from '../logger';

type CastState = 'unavailable' | 'disconnected' | 'connecting' | 'connected';

/** Comandos del protocolo del receptor que usamos. */
type CastCommand = 'PlayNow' | 'Unpause' | 'Pause' | 'Stop' | 'Seek';

export class CastViewModel {
    available = signal(false); // At least one receiver found on network.
    state = signal<CastState>('unavailable');
    deviceName = signal<string | null>(null); // For OSD display.
    error = signal<string | null>(null);

    private session: CastSession | null = null;
    private initialized = false;

    constructor(private api: ApiService) {}

    // Load Cast SDK and initialize session. Silent if unsupported.
    async init(): Promise<void> {
        if (this.initialized) return;
        this.initialized = true;

        const cast = await loadCastSender();
        if (!cast) return;

        const receiverId = await this.receiverId();
        if (!receiverId) {
            logger.warn('[cast] no CastReceiverId configured');
            return;
        }

        const config = new cast.ApiConfig(
            new cast.SessionRequest(receiverId),
            // Auto-join on page reload.
            (session) => this.adoptSession(session),
            (availability) => {
                this.available.value = availability === cast.ReceiverAvailability.AVAILABLE;
                if (this.state.value === 'unavailable' && this.available.value) {
                    this.state.value = 'disconnected';
                }
            }
        );

        await new Promise<void>((resolve) => {
            cast.initialize(config, () => resolve(), (err) => {
                logger.warn('[cast] initialize falló', err);
                resolve();
            });
        });
    }

    // Open device selector.
    prompt = async (): Promise<void> => {
        const cast = await loadCastSender();
        if (!cast) return;
        this.state.value = 'connecting';
        this.error.value = null;
        cast.requestSession(
            (session) => this.adoptSession(session),
            (err) => {
                // User cancellation also goes here.
                this.state.value = this.available.value ? 'disconnected' : 'unavailable';
                logger.debug('[cast] requestSession cancelled or failed', err);
            }
        );
    };

    // Send item to receiver. Requires active session.
    async playItem(itemId: string, startTicks = 0): Promise<void> {
        await this.send('PlayNow', {
            items: [{ Id: itemId }],
            startPositionTicks: startTicks
        });
    }

    pause = () => this.send('Pause');
    unpause = () => this.send('Unpause');
    seek = (positionTicks: number) => this.send('Seek', undefined, { positionTicks });

    // Stop casting and return playback to this browser.
    stopCasting = async (): Promise<void> => {
        const session = this.session;
        if (!session) return;
        await new Promise<void>((resolve) => {
            session.stop(() => resolve(), () => resolve());
        });
        this.clearSession();
    };

    private adoptSession(session: CastSession) {
        this.session = session;
        this.state.value = 'connected';
        this.deviceName.value = session.receiver?.friendlyName ?? null;
        session.addUpdateListener((isAlive) => {
            if (!isAlive) this.clearSession();
        });
        session.addMessageListener(JELLYFIN_CAST_NAMESPACE, (_ns, raw) => {
            this.onReceiverMessage(raw);
        });
    }

    private onReceiverMessage(raw: string) {
        try {
            const message = JSON.parse(raw) as { type?: string };
            // Only handle playback and connection errors.
            if (message.type === 'playbackerror' || message.type === 'connectionerror') {
                this.error.value = message.type;
            }
        } catch {
            // Non-JSON message, ignore.
        }
    }

    private clearSession() {
        this.session = null;
        this.deviceName.value = null;
        this.state.value = this.available.value ? 'disconnected' : 'unavailable';
    }

    // Send command via Jellyfin namespace (receiver requires credentials per message).
    private async send(
        command: CastCommand,
        options?: Record<string, unknown>,
        extra?: Record<string, unknown>
    ): Promise<void> {
        const session = this.session;
        if (!session) throw new Error('cast: no session');

        const auth = this.api.session.load();
        if (!auth?.accessToken || !auth.userId) throw new Error('cast: no auth');

        const message = {
            command,
            options,
            userId: auth.userId,
            accessToken: auth.accessToken,
            // localhost unreachable from Chromecast; warn in console.
            serverAddress: auth.serverUrl,
            serverId: auth.serverId,
            deviceId: this.api.playback.getDeviceId(),
            receiverName: session.receiver?.friendlyName ?? null,
            maxBitrate: this.api.playback.getMaxStreamingBitrate(),
            ...extra
        };

        if (isLoopback(auth.serverUrl)) {
            logger.warn('[cast] serverAddress es localhost: el receptor no podrá alcanzar el servidor');
        }

        await new Promise<void>((resolve, reject) => {
            session.sendMessage(
                JELLYFIN_CAST_NAMESPACE,
                message,
                () => resolve(),
                (err) => reject(err instanceof Error ? err : new Error(String(err)))
            );
        });
    }

    private async receiverId(): Promise<string | null> {
        try {
            const user = await this.api.users.getCurrentUser();
            const id = user.config.CastReceiverId;
            return typeof id === 'string' && id ? id : null;
        } catch {
            return null;
        }
    }
}

function isLoopback(url: string): boolean {
    try {
        const { hostname } = new URL(url);
        return hostname === 'localhost' || hostname.startsWith('127.') || hostname === '[::1]';
    } catch {
        return false;
    }
}

export const castVM = new CastViewModel(apiService);
