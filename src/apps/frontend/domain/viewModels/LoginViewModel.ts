// Multi-step login: server selection → user/manual login → password/Quick Connect.
// View paints signals; VM does not import React or presentation layer modules.

import globalize from 'lib/globalize';

import { signal } from '@preact/signals-core';
import { apiService, type ApiService, type DiscoveredServer, type PublicUser } from '../../data/api/ApiService';

const SERVER_URL_KEY = 'jfp-server-url';

type LoginStep = 'server' | 'users' | 'password' | 'manual' | 'login';
type LoginResult = { ok: boolean; message: string };
export type { DiscoveredServer, PublicUser };

export class LoginViewModel {
    step = signal<LoginStep>('server');
    serverUrl = signal('');
    serverName = signal('');
    username = signal('');
    password = signal('');
    busy = signal(false);

    // Discovered/saved servers and their online status.
    servers = signal<DiscoveredServer[]>([]);
    checkingServers = signal(false);

    // Public users of selected server.
    publicUsers = signal<PublicUser[]>([]);
    loadingUsers = signal(false);
    selectedUser = signal<PublicUser | null>(null);

    // Quick Connect availability and pending approval code.
    quickConnectAvailable = signal(false);
    quickConnectCode = signal<string | null>(null);

    // Abort controller for Quick Connect polling; last checked server.
    private quickConnectAbort: AbortController | null = null;
    private quickConnectCheckedFor = '';

    constructor(private api: ApiService) {
        const saved = typeof localStorage !== 'undefined' ?
            localStorage.getItem(SERVER_URL_KEY) :
            null;
        if (saved) {
            this.serverUrl.value = saved;
            this.step.value = 'users';
        } else {
            this.step.value = 'server';
        }
        if (this.api.auth.getSavedServers) {
            this.servers.value = this.api.auth.getSavedServers();
        }
    }

    // Initialize async server and user checks after construction.
    init = () => {
        if (this.step.value === 'users' && this.serverUrl.value) {
            void this.loadPublicUsers(this.serverUrl.value);
        }
        void this.loadServers();
    };

    setServerUrl = (v: string) => { this.serverUrl.value = v; };
    setUsername = (v: string) => { this.username.value = v; };
    setPassword = (v: string) => { this.password.value = v; };

    // Load saved servers and check online status in parallel, updating signal as responses arrive.
    loadServers = async () => {
        const list = this.api.auth.getSavedServers ? this.api.auth.getSavedServers() : [];
        if (list.length === 0) {
            this.servers.value = [];
            this.checkingServers.value = false;
            return;
        }

        this.checkingServers.value = true;
        const currentServers: DiscoveredServer[] = [...list];

        const updateServers = () => {
            const uniqueServers: DiscoveredServer[] = [];
            const seenIds = new Set<string>();
            for (const s of currentServers) {
                if (s.id && seenIds.has(s.id)) continue;
                if (s.id) seenIds.add(s.id);
                uniqueServers.push(s);
            }
            this.servers.value = uniqueServers;
        };

        try {
            await Promise.all(
                list.map(async (srv, index) => {
                    if (!this.api.auth.validateServer) {
                        currentServers[index] = { ...srv, online: true };
                        updateServers();
                        return;
                    }
                    const res = await this.api.auth.validateServer(srv.url);
                    currentServers[index] = {
                        ...srv,
                        id: res.id || srv.id,
                        name: res.ok && res.name ? res.name : srv.name,
                        version: res.version,
                        online: res.ok
                    };
                    updateServers();
                })
            );
        } finally {
            this.checkingServers.value = false;
        }
    };

    // Return to server selection screen.
    backToServer = () => {
        this.cancelQuickConnect();
        this.quickConnectAvailable.value = false;
        this.quickConnectCheckedFor = '';
        this.selectedUser.value = null;
        this.password.value = '';
        this.step.value = 'server';
        void this.loadServers();
    };

    // Return from password or manual login screen to user selection.
    backToUsers = () => {
        this.cancelQuickConnect();
        this.selectedUser.value = null;
        this.password.value = '';
        if (this.publicUsers.value.length > 0) {
            this.step.value = 'users';
        } else {
            this.step.value = 'server';
        }
    };

    // Switch to manual credential entry screen.
    goToManualLogin = () => {
        this.cancelQuickConnect();
        this.selectedUser.value = null;
        this.username.value = '';
        this.password.value = '';
        this.step.value = 'manual';
    };

    // Select a server from list or validate new one and advance to user selection.
    selectServer = async (server: DiscoveredServer): Promise<LoginResult> => {
        const normalized = this.api.auth.normalizeServerUrl(server.url);
        if (!normalized) {
            return { ok: false, message: globalize.translate('MessageInvalidServer') };
        }

        this.busy.value = true;
        try {
            if (this.api.auth.validateServer) {
                const validation = await this.api.auth.validateServer(normalized);
                if (!validation.ok) {
                    this.busy.value = false;
                    return { ok: false, message: validation.error || globalize.translate('MessageInvalidServer') };
                }
                if (validation.name) {
                    server.name = validation.name;
                }
            }

            this.serverUrl.value = normalized;
            this.serverName.value = server.name || normalized;

            if (this.api.auth.saveServer) {
                this.api.auth.saveServer({ ...server, url: normalized, online: true });
            }
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(SERVER_URL_KEY, normalized);
            }

            await this.loadPublicUsers(normalized);

            if (this.publicUsers.value.length > 0) {
                this.step.value = 'users';
            } else {
                this.step.value = 'login';
            }
            this.busy.value = false;
            return { ok: true, message: '' };
        } catch (err) {
            this.busy.value = false;
            return {
                ok: false,
                message: (err as Error).message || globalize.translate('MessageInvalidServer')
            };
        }
    };

    // Normalize, validate and save server URL; advance if public users exist.
    chooseServer = (): boolean => {
        const normalized = this.api.auth.normalizeServerUrl(this.serverUrl.value);
        if (!normalized) return false;
        this.serverUrl.value = normalized;
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(SERVER_URL_KEY, normalized);
        }
        if (this.api.auth.saveServer) {
            this.api.auth.saveServer({ name: normalized, url: normalized });
        }
        void this.loadPublicUsers(normalized).then(() => {
            if (this.publicUsers.value.length > 0) {
                this.step.value = 'users';
            } else {
                this.step.value = 'login';
            }
        });
        return true;
    };

    // Remove a saved server and refresh the server list.
    removeServer = (url: string) => {
        if (this.api.auth.removeSavedServer) {
            this.api.auth.removeSavedServer(url);
        }
        void this.loadServers();
    };

    // Load public user profiles for Netflix-style selection screen.
    loadPublicUsers = async (url: string) => {
        this.loadingUsers.value = true;
        try {
            const users = this.api.auth.getPublicUsers ?
                await this.api.auth.getPublicUsers(url) :
                [];
            this.publicUsers.value = users;
        } catch {
            this.publicUsers.value = [];
        } finally {
            this.loadingUsers.value = false;
        }
    };

    // Select user profile; login directly if no password required, else prompt for password.
    selectUser = async (user: PublicUser): Promise<LoginResult | null> => {
        this.selectedUser.value = user;
        this.username.value = user.name;
        this.password.value = '';

        if (!user.hasPassword) {
            // No password: login immediately.
            return this.submitLogin();
        }

        // Password required: advance to password entry screen.
        this.step.value = 'password';
        return null;
    };

    // Get avatar URL for a public user.
    getUserAvatarUrl = (user: PublicUser): string => {
        if (this.api.auth.avatarUrlForUser) {
            return this.api.auth.avatarUrlForUser(this.serverUrl.value, user.id, user.primaryImageTag);
        }
        return '';
    };

    // Authenticate against server; on success global session changes and app exits login (busy remains active).
    submitLogin = async (): Promise<LoginResult> => {
        const user = this.username.value.trim();
        if (!user) {
            return { ok: false, message: globalize.translate('MessageMissingCredentials') };
        }
        this.busy.value = true;
        try {
            const auth = await this.api.auth.authenticate(
                this.serverUrl.value.trim(), user, this.password.value
            );
            this.api.session.notifyChanged();
            return { ok: true, message: globalize.translate('MessageSignedInAs', auth.displayName) };
        } catch (err) {
            this.busy.value = false;
            return { ok: false, message: (err as Error).message || globalize.translate('MessageSignInFailed') };
        }
    };

    // Check if server supports Quick Connect (once per server; called on entering password step).
    checkQuickConnect = async () => {
        const url = this.serverUrl.value.trim();
        if (!url || this.quickConnectCheckedFor === url) return;
        this.quickConnectCheckedFor = url;
        this.quickConnectAvailable.value = await this.api.auth.isQuickConnectEnabled(url);
    };

    // Request Quick Connect code and wait for server approval; return null if canceled (user action).
    // On success global session changes and app exits login (busy remains active).
    startQuickConnect = async (): Promise<LoginResult | null> => {
        const url = this.serverUrl.value.trim();
        if (!url) return null;

        this.cancelQuickConnect();
        const abort = new AbortController();
        this.quickConnectAbort = abort;
        this.busy.value = true;

        try {
            const { code, secret } = await this.api.auth.startQuickConnect(url);
            if (abort.signal.aborted) return null;
            this.quickConnectCode.value = code;

            const approved = await this.api.auth.waitForQuickConnect(url, secret, abort.signal);
            if (abort.signal.aborted) return null;
            if (!approved) {
                this.resetQuickConnect();
                return { ok: false, message: globalize.translate('MessageQuickConnectExpired') };
            }

            const auth = await this.api.auth.authenticateWithQuickConnect(url, secret);
            this.api.session.notifyChanged();
            return { ok: true, message: globalize.translate('MessageSignedInAs', auth.displayName) };
        } catch (err) {
            if (abort.signal.aborted) return null;
            this.resetQuickConnect();
            return {
                ok: false,
                message: (err as Error).message || globalize.translate('MessageQuickConnectFailed')
            };
        }
    };

    // Cancel Quick Connect polling and reset state.
    cancelQuickConnect = () => {
        this.quickConnectAbort?.abort();
        this.quickConnectAbort = null;
        this.resetQuickConnect();
    };

    private resetQuickConnect() {
        this.quickConnectCode.value = null;
        this.busy.value = false;
    }
}

export const loginVM = new LoginViewModel(apiService);
