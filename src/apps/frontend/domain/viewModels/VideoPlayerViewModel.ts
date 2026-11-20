// Video player VM: controls native HTMLVideoElement with custom playback layer (DirectPlay/HLS, subtitles, progress reporting).

import { signal } from '@preact/signals-core';
import { apiService, type ApiService } from '../../data/api/ApiService';
import type { ItemChapter } from '../../data/api/playbackContext';
import { getSkipLengths, getShowRemainingTime } from '../../data/api/playbackPrefs';
import { TICKS_PER_SECOND } from '../player/format';
import { MediaSessionBinding } from '../player/mediaSession';
import { AutoNextTracker } from '../player/autoNext';
import { CastBinding } from '../player/castBinding';
import { SegmentTracker } from '../player/segmentTracker';
import { SubtitlesBinding } from '../player/subtitlesBinding';
import { TitlePreferences } from '../player/titlePreferences';
import { PlayerEventBinding } from '../player/PlayerEventBinding';
import { logger } from '../logger';
import { clamp } from '../../shared/math';
import { SleepTimerTracker, type SleepTimerMode } from '../player/sleepTimer';
import { VideoFilters } from '../player/VideoFilters';
import { ProgressReporter } from '../player/ProgressReporter';
import { TrickplayManager } from '../player/TrickplayManager';
import { AudioTrackManager } from '../player/AudioTrackManager';
import { PlaybackEngine } from '../player/PlaybackEngine';

const VOLUME_KEY = 'jfp-volume';

/** Video ownership marker: only owner can clean up after multiple VM instances. */
type OwnedVideo = HTMLVideoElement & { jfpOwner?: number };

function videoOwner(video: HTMLVideoElement): number | undefined {
    return (video as OwnedVideo).jfpOwner;
}

let nextInstanceId = 0;

/** Publish time only on 1-second steps (not every 4Hz timeupdate) to reduce OSD repaints. */
const TIME_STEP_SECONDS = 1;

export class VideoPlayerViewModel {
    private readonly segments = new SegmentTracker();
    private readonly prefs = new TitlePreferences(() => this.api.session.load()?.userId ?? '');
    private readonly autoNext = new AutoNextTracker(
        (duration, tail) => this.segments.outroStart(duration, tail)
    );
    private readonly cast = new CastBinding();
    private readonly subtitles = new SubtitlesBinding();
    private readonly sleepTimer = new SleepTimerTracker(() => this.onSleepTimerExpire());
    private readonly filters = new VideoFilters();
    private readonly progress: ProgressReporter;
    private readonly trickplayMgr: TrickplayManager;
    private readonly audioTracksMgr: AudioTrackManager;
    private engine!: PlaybackEngine;
    currentTime = signal(0);
    duration = signal(0);
    /**
     * Cuánto salta cada botón y si el reloj cuenta hacia atrás. Son ajustes
     * del usuario (Ajustes → Reproducción), y están aquí como signals porque
     * la View pinta el número dentro del propio icono: cambiarlos tiene que
     * repintar los botones, no solo cambiar lo que hacen.
     */
    skip = signal(getSkipLengths());
    showRemainingTime = signal(getShowRemainingTime());
    playing = signal(false);
    volume = signal(1);
    muted = signal(false);
    fullscreen = signal(false);
    buffering = signal(false);
    loading = signal(true);
    error = signal<string | null>(null);
    title = signal('');
    get audioTracks() { return this.audioTracksMgr.audioTracks; }
    subtitleTracks = this.subtitles.subtitleTracks;
    get selectedAudio() { return this.audioTracksMgr.selectedAudio; }
    selectedSubtitle = this.subtitles.selectedSubtitle;
    subtitleUrl = this.subtitles.subtitleUrl;
    subtitleOffset = this.subtitles.subtitleOffset;
    sleepTimerMode = this.sleepTimer.mode;
    sleepTimerRemaining = this.sleepTimer.remainingSeconds;
    get trickplay() { return this.trickplayMgr.trickplay; }

    playbackRate = this.filters.playbackRate;
    aspectRatio = this.filters.aspectRatio;
    brightness = this.filters.brightness;
    pipAvailable = signal(false);
    pipActive = signal(false);
    castAvailable = this.cast.castAvailable;
    castState = this.cast.castState;

    activeSegment = this.segments.active;
    segmentList = this.segments.list;
    chapters = signal<ItemChapter[]>([]);
    nextEpisode = this.autoNext.next;
    autoNextProgress = this.autoNext.progress;
    ended = signal(false);
    titlePref = this.prefs.pref;
    titleIsSeries = this.prefs.isSeries;

    get currentItemId(): string {
        return this.engine.itemId;
    }

    get video() { return this.engineVideo; }
    private engineVideo: HTMLVideoElement | null = null;
    private container: HTMLElement | null = null;
    private detachFns: (() => void)[] = [];

    private closed = false;

    /** Identifica a esta instancia como dueña del <video> (ver OwnedVideo). */
    private readonly instanceId = ++nextInstanceId;

    /** System controls: lock screen, PiP window, media keys, browser hub. */
    private mediaSession = new MediaSessionBinding({
        title: () => this.title.value,
        artwork: () => ([192, 512] as const).flatMap((size) => {
            const src = this.api.images.imageUrl(this.engine.itemId, 'Primary', { maxWidth: size });
            return src ? [{ src, sizes: `${size}x${size}`, type: 'image/webp' }] : [];
        }),
        paused: () => !!this.video?.paused,
        position: () => {
            const duration = this.duration.value;
            if (!Number.isFinite(duration) || duration <= 0) return null;
            const position = this.video?.currentTime ?? 0;
            return {
                duration,
                position: clamp(position, 0, duration),
                playbackRate: this.playbackRate.value || 1
            };
        },
        play: () => {
            const v = this.video;
            if (v?.paused) void v.play().catch(() => { /* autoplay denied */ });
        },
        pause: () => { this.video?.pause(); },
        seekBy: (delta) => this.seekBy(delta),
        seekTo: (seconds) => this.seek(seconds)
    });

    constructor(private api: ApiService) {
        this.progress = new ProgressReporter(api);
        this.trickplayMgr = new TrickplayManager(api);
        this.audioTracksMgr = new AudioTrackManager(this.prefs, (opts) => this.engine.reload(opts));

        this.engine = new PlaybackEngine(api, {
            video: null,
            loading: this.loading,
            error: this.error,
            title: this.title,
            ended: this.ended,
            playing: this.playing,
            chapters: this.chapters,
            buffering: this.buffering,
            trickplayMgr: this.trickplayMgr,
            audioTracksMgr: this.audioTracksMgr,
            subtitles: this.subtitles,
            segments: this.segments,
            autoNext: this.autoNext,
            progress: this.progress,
            prefs: this.prefs,
            mediaSessionStart: () => this.mediaSession.start()
        });
    }

    private eventBinding = new PlayerEventBinding();

    /** Attach VM to video element and container; returns cleanup function. */
    attach(video: HTMLVideoElement, container: HTMLElement): () => void {
        this.engineVideo = video;
        this.engine['state'].video = video;
        this.container = container;
        this.closed = false;
        (video as OwnedVideo).jfpOwner = this.instanceId;

        this.filters.attach(video);
        this.progress.attach(video);

        const detach = this.eventBinding.attach(
            video,
            container,
            {
                duration: this.duration,
                volume: this.volume,
                muted: this.muted,
                playing: this.playing,
                buffering: this.buffering,
                loading: this.loading,
                ended: this.ended,
                playbackRate: this.playbackRate,
                pipAvailable: this.pipAvailable,
                pipActive: this.pipActive,
                fullscreen: this.fullscreen,
                error: this.error,
                publishTime: (t) => this.publishTime(t),
                syncSegments: (t) => this.segments.syncTo(t),
                syncAutoNext: (t, d) => this.autoNext.syncTo(t, d),
                startProgressTimer: this.progress.startProgressTimer,
                stopProgressTimer: this.progress.stopProgressTimer,
                reportProgress: this.progress.reportProgress,
                flushPendingSubtitle: () => this.subtitles.flushPendingSubtitle(),
                handleEpisodeEnd: () => this.sleepTimer.handleEpisodeEnd(),
                syncMediaSessionPlayback: () => this.mediaSession.syncPlayback(),
                syncMediaSessionPosition: (opts) => this.mediaSession.syncPosition(opts),
                watchCast: (v) => this.cast.watch(v),
                retrySource: () => this.engine.retrySource(),
                isClosed: () => this.engine.isClosed,
                setHasStarted: (v) => this.engine.setHasStarted(v)
            },
            VOLUME_KEY
        );
        this.detachFns.push(detach);

        return () => this.close();
    }

    /** Load and play item; startTicks resumes from that position. */
    async open(itemId: string, opts: { startTicks?: number; title?: string } = {}) {
        await this.engine.open(itemId, opts);
    }

    clearTitlePref = this.prefs.clear;
    dismissAutoNext = this.autoNext.dismiss;

    // ── Comandos ────────────────────────────────────────────────────────────

    togglePlay = () => {
        const v = this.video;
        if (!v) return;
        if (v.paused) {
            void v.play().catch(() => {
                this.playing.value = false;
            });
        } else {
            v.pause();
        }
    };

    play = () => {
        const v = this.video;
        if (!v) return;
        if (v.paused) {
            void v.play().catch(() => {
                this.playing.value = false;
            });
        }
    };

    pause = () => {
        const v = this.video;
        if (!v) return;
        if (!v.paused) v.pause();
    };

    setSleepTimer = (mode: SleepTimerMode) => { this.sleepTimer.setMode(mode); };
    setSubtitleOffset = (seconds: number) => { this.subtitles.setSubtitleOffset(seconds); };
    adjustSubtitleOffset = (delta: number) => { this.subtitles.adjustSubtitleOffset(delta); };
    resetSubtitleOffset = () => { this.subtitles.resetSubtitleOffset(); };

    cycleSubtitles = () => {
        this.subtitles.cycleSubtitles((opts) => this.engine.reload(opts));
    };

    toggleSubtitles = () => {
        this.subtitles.toggleSubtitles((opts) => this.engine.reload(opts));
    };

    getThumbnail = (seconds: number) => this.trickplayMgr.getThumbnail(seconds);

    private onSleepTimerExpire = () => {
        this.pause();
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('jfp-sleep-timer-expired'));
        }
    };

    /** User seek (bar, arrows, chapters, system controls); unskips segments at destination. */
    seek = (seconds: number) => {
        this.segments.unskipFrom(seconds);
        this.seekTo(seconds);
    };

    /** Move position without unskipping already-skipped segments. */
    private seekTo(seconds: number) {
        const v = this.video;
        if (!v || !Number.isFinite(seconds)) return;
        v.currentTime = clamp(seconds, 0, this.duration.value || seconds);
        this.publishTime(v.currentTime);
        this.mediaSession.syncPosition({ immediate: true });
    }

    /** Publish time quantized to TIME_STEP_SECONDS (reduces OSD repaints from 4Hz to 1Hz). */
    private publishTime(seconds: number) {
        const step = Math.floor(seconds / TIME_STEP_SECONDS) * TIME_STEP_SECONDS;
        if (step !== this.currentTime.value) this.currentTime.value = step;
    }

    seekBy = (delta: number) => this.seek((this.video?.currentTime ?? 0) + delta);

    skipBackward = () => this.seekBy(-this.skip.value.back);
    skipForward = () => this.seekBy(this.skip.value.forward);

    reloadPlaybackPrefs = () => {
        this.skip.value = getSkipLengths();
        this.showRemainingTime.value = getShowRemainingTime();
    };

    setVolume = (value: number) => {
        const v = this.video;
        if (!v) return;
        v.volume = clamp(value, 0, 1);
        if (v.volume > 0) v.muted = false;
    };

    toggleMute = () => {
        const v = this.video;
        if (!v) return;
        v.muted = !v.muted;
    };

    setPlaybackRate = this.filters.setPlaybackRate;
    setAspectRatio = this.filters.setAspectRatio;
    setBrightness = this.filters.setBrightness;

    toggleFullscreen = () => {
        const el = this.container;
        if (!el) return;
        if (document.fullscreenElement) {
            void document.exitFullscreen?.().catch((e) => { logger.debug('Error exiting fullscreen', e); });
        } else {
            void el.requestFullscreen?.().catch((e) => { logger.debug('Error requesting fullscreen', e); });
        }
    };

    togglePip = () => {
        const v = this.video;
        if (!v || !this.pipAvailable.value) return;
        if (document.pictureInPictureElement === v) {
            void document.exitPictureInPicture().catch((e) => { logger.debug('Error exiting PiP', e); });
        } else {
            void v.requestPictureInPicture().catch((e) => { logger.debug('Error requesting PiP', e); });
        }
    };

    /** Set next track handler for system controls and PiP window; null disables button. */
    setNextTrack = (handler: (() => void) | null) => {
        this.mediaSession.setNextTrack(handler);
    };

    /** Skip active segment to its end; remains skipped. */
    skipActiveSegment = () => {
        const target = this.segments.skipActive(this.duration.value);
        if (target === null) return;
        this.seekTo(target);
    };

    /** Pause local playback for Chromecast (receiver reports progress). */
    pauseForCast = () => {
        this.cast.pauseForCast(this.video, () => this.progress.stopProgressTimer());
    };

    /** Open browser's receiver selector (Cast/AirPlay). */
    promptCast = () => {
        this.cast.prompt(this.video);
    };

    /** Switch audio track (new PlaybackInfo, preserve position); language saved. */
    setAudioTrack = (index: number) => this.audioTracksMgr.setAudioTrack(index);

    /** Switch subtitle track (text→VTT external, image→server burns in transcode). */
    setSubtitleTrack = (index: number | null) => {
        this.subtitles.setSubtitleTrack(
            index,
            (opts) => this.engine.reload(opts),
            (patch) => this.prefs.remember(patch),
            (streamIdx) => this.engine.decision ? this.api.playback.subtitleVttUrl(this.engine.itemId, this.engine.decision.mediaSourceId, streamIdx) : null
        );
    };

    /** Reload subtitle tracks from server (useful after upload during playback). */
    refreshSubtitleTracks = async (selectNewest = true) => {
        if (!this.engine.itemId || this.closed) return;
        const previousIndexes = new Set(this.subtitleTracks.value.map((s) => s.index));
        const video = this.video;
        if (!video) return;
        await this.engine.loadSource({
            audioStreamIndex: this.selectedAudio.value ?? undefined,
            subtitleStreamIndex: this.selectedSubtitle.value ?? -1,
            mediaSourceId: this.engine.decision?.mediaSourceId
        }, { fresh: true });

        if (selectNewest) {
            const newStream = this.subtitleTracks.value.find((s) => !previousIndexes.has(s.index));
            if (newStream) {
                this.setSubtitleTrack(newStream.index);
            }
        }
    };

    /** Stop playback and report stop to server; idempotent. */
    close() {
        if (this.closed) return;
        this.closed = true;
        this.progress.stopProgressTimer();
        const position = Math.floor((this.video?.currentTime ?? 0) * TICKS_PER_SECOND);
        if (this.engine.itemId) {
            void this.api.playback.reportPlaybackStop(
                this.engine.itemId, position, this.engine.decision?.playSessionId
            );
        }

        this.engine.close();
        this.mediaSession.stop();
        this.sleepTimer.dispose();
        this.detachFns.forEach((fn) => { fn(); });
        this.detachFns = [];

        if (this.video && videoOwner(this.video) === this.instanceId) {
            if (document.pictureInPictureElement === this.video) {
                void document.exitPictureInPicture().catch((e) => { logger.debug('Error exiting PiP on dispose', e); });
            }
            this.video.pause();
            this.video.removeAttribute('src');
            this.video.load();
        }
        this.filters.detach();
        this.progress.detach();
        this.engineVideo = null;
        this.engine['state'].video = null;
        this.container = null;

        this.currentTime.value = 0;
        this.duration.value = 0;
        this.playing.value = false;
        this.buffering.value = false;
        this.loading.value = true;
        this.error.value = null;
        this.audioTracksMgr.reset();
        this.filters.reset();
        this.pipActive.value = false;
        this.subtitles.reset();
        this.cast.reset();
        this.segments.reset();
        this.sleepTimer.reset();
        this.trickplayMgr.reset();
        this.chapters.value = [];
        this.autoNext.reset();
        this.ended.value = false;
        this.prefs.reset('');
    }
}

export const videoPlayerVM = new VideoPlayerViewModel(apiService);
