// Base class for loadable ViewModels with loading state, error handling, and race-condition guards.
// MVVM: This class does not import React or presentation layer modules.

import { type Signal } from '@preact/signals-core';
import { guardedLoad, type GuardedBody, type GuardedOnError } from './utils/guardedLoad';
import { loadingError } from './utils/loadingState';
import { LoadGuard } from './utils/loadGuard';

export abstract class LoadableViewModel {
    loading: Signal<boolean>;
    error: Signal<string | null>;

    protected loads: LoadGuard;
    protected guarded: (body: GuardedBody, onError?: GuardedOnError) => Promise<void>;

    constructor({ loadsOnMount = false } = {}) {
        const state = loadingError(loadsOnMount);
        this.loading = state.loading;
        this.error = state.error;

        const gl = guardedLoad(this.loading, this.error);
        this.loads = gl.loads;
        this.guarded = gl.guarded;
    }
}
