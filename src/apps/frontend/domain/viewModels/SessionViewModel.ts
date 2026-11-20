// Session VM: exposes active session and login/logout commands.

import { signal } from '@preact/signals-core';
import { apiService, type ApiService, type Session } from '../../data/api/ApiService';
import { logger } from '../../shared/logger';

export class SessionViewModel {
    session = signal<Session | null>(null);
    hydrating = signal(true);

    private started = false;
    private hydrated = false;
    private profiledUser: string | null = null;

    constructor(private api: ApiService) {}

    /** Restore session from localStorage; idempotent. */
    hydrate() {
        if (this.hydrated) return;
        this.hydrated = true;
        this.refresh();
        void this.api.session.restore().then((session) => {
            this.adopt(session ?? this.api.session.load());
            this.hydrating.value = false;
        });
    }

    /** Subscribe to session change events; returns cleanup function. */
    start(): () => void {
        this.refresh();
        if (this.started || typeof window === 'undefined') return () => {};
        this.started = true;
        this.api.session.wireServerConnectionsEvents();
        window.addEventListener(this.api.session.changeEvent, this.refresh);
        return () => {
            window.removeEventListener(this.api.session.changeEvent, this.refresh);
            this.started = false;
        };
    }

    refresh = () => {
        this.adopt(this.api.session.load());
    };

    /** Adopt session; hydrate favorites if user changed. */
    private adopt(session: Session | null) {
        const otherUser = session?.userId !== this.session.peek()?.userId;
        this.session.value = session;
        if (session?.accessToken && otherUser) {
            void this.api.items.hydrateFavorites().catch((e) => {
                logger.debug('Failed to hydrate favorites on session adopt', e);
            });
        }
        this.ensureUserProfile(session);
    }

    /** Fetch user profile (name, avatar) once per user; needed after page reload. */
    private ensureUserProfile(session: Session | null) {
        if (!session?.accessToken || !session.userId) {
            this.profiledUser = null;
            return;
        }
        if (this.profiledUser === session.userId) return;
        this.profiledUser = session.userId;
        void this.api.users.getCurrentUser()
            .then((user) => {
                this.api.session.setUser(user.name || session.displayName, user.avatarTag);
            })
            .catch(() => {
                // Retry on next session event if server down or token expired.
                this.profiledUser = null;
            });
    }

    logout = () => {
        this.api.catalog.clearShowCache();
        this.api.catalog.invalidateLists();
        this.api.session.clear();
    };
}

export const sessionVM = new SessionViewModel(apiService);
