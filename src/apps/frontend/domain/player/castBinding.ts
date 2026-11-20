// RemotePlayback (Cast / AirPlay): estado de conexión y disponibilidad.

import { signal } from '@preact/signals-core';
import { logger } from '../../shared/logger';

export class CastBinding {
    /** Hay receptores de Remote Playback (Chromecast/AirPlay) alcanzables. */
    castAvailable = signal(false);
    castState = signal<RemotePlaybackState>('disconnected');

    /** Monitorea disponibilidad de receptores remotos y devuelve cleanup. */
    watch(video: HTMLVideoElement): () => void {
        const remote = video.remote;
        if (!remote || typeof remote.watchAvailability !== 'function') {
            return () => {};
        }

        this.castState.value = remote.state;
        const onConnecting = () => { this.castState.value = 'connecting'; };
        const onConnect = () => { this.castState.value = 'connected'; };
        const onDisconnect = () => { this.castState.value = 'disconnected'; };
        remote.addEventListener('connecting', onConnecting);
        remote.addEventListener('connect', onConnect);
        remote.addEventListener('disconnect', onDisconnect);

        let watchId: number | null = null;
        let cleaned = false;
        remote.watchAvailability((available) => {
            if (!cleaned) this.castAvailable.value = available;
        })
            .then((id) => {
                if (cleaned) {
                    void remote.cancelWatchAvailability(id).catch((e) => {
                        logger.debug('Error canceling watch availability', e);
                    });
                } else {
                    watchId = id;
                }
            })
            .catch((e) => {
                if (!cleaned) this.castAvailable.value = false;
                logger.debug('Error in watchAvailability', e);
            });

        return () => {
            cleaned = true;
            remote.removeEventListener('connecting', onConnecting);
            remote.removeEventListener('connect', onConnect);
            remote.removeEventListener('disconnect', onDisconnect);
            if (watchId != null) {
                void remote.cancelWatchAvailability(watchId).catch((e) => {
                    logger.debug('Error canceling watch availability on cleanup', e);
                });
            }
        };
    }

    /** Abre el selector de receptores del navegador (Cast/AirPlay). */
    prompt(video: HTMLVideoElement | null): void {
        const remote = video?.remote;
        if (!remote) return;
        void remote.prompt().catch((e) => {
            logger.debug('Error prompting for cast', e);
        });
    }

    /** Pausa local al delegar a Chromecast. */
    pauseForCast(video: HTMLVideoElement | null, stopProgressTimer: () => void): void {
        video?.pause();
        stopProgressTimer();
    }

    reset(): void {
        this.castAvailable.value = false;
        this.castState.value = 'disconnected';
    }
}
