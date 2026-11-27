/**
 * CIPHRA AUREL — TIMER SERVICE
 * Persistent configurable H:M:S countdown timer.
 * Uses real wall-clock timestamps so navigating between screens never loses state.
 */

const TimerService = (() => {
    const STORAGE_KEY = 'timer_state';

    let state = {
        label: 'Temporizador',
        configuredMs: 5 * 60 * 1000,
        remainingMs: 5 * 60 * 1000,
        status: 'idle', // 'idle' | 'running' | 'paused' | 'finished'
        endAt: null
    };

    let tickInterval = null;

    function save() {
        StorageService.set(STORAGE_KEY, state);
    }

    function emitUpdate(event = 'timer:updated') {
        EventBus.emit(event, getSnapshot());
    }

    function computeRemaining() {
        if (state.status === 'running' && state.endAt) {
            return Math.max(0, state.endAt - Date.now());
        }
        return Math.max(0, state.remainingMs);
    }

    function tick() {
        if (state.status !== 'running') return;
        const rem = computeRemaining();
        state.remainingMs = rem;
        if (rem <= 0) {
            state.status = 'finished';
            state.endAt = null;
            stopLoop();
            save();
            emitUpdate('timer:finished');
        }
        emitUpdate();
    }

    function startLoop() {
        if (tickInterval) return;
        tickInterval = setInterval(tick, 250);
    }

    function stopLoop() {
        if (tickInterval) {
            clearInterval(tickInterval);
            tickInterval = null;
        }
    }

    function init() {
        const saved = StorageService.get(STORAGE_KEY, null);
        if (saved && typeof saved === 'object') {
            state = { ...state, ...saved };
            if (state.status === 'running') {
                const rem = computeRemaining();
                if (rem <= 0) {
                    state.remainingMs = 0;
                    state.status = 'finished';
                    state.endAt = null;
                    save();
                } else {
                    startLoop();
                }
            }
        }
        emitUpdate();
    }

    function setDuration(hours = 0, minutes = 0, seconds = 0, label = null) {
        const totalMs = Math.max(1000, ((Number(hours) || 0) * 3600 + (Number(minutes) || 0) * 60 + (Number(seconds) || 0)) * 1000);
        stopLoop();
        state.configuredMs = totalMs;
        state.remainingMs = totalMs;
        state.status = 'idle';
        state.endAt = null;
        if (label) state.label = String(label).trim();
        save();
        emitUpdate();
        return getSnapshot();
    }

    function start(totalSeconds = null, label = null) {
        if (totalSeconds !== null && Number(totalSeconds) > 0) {
            const ms = Math.round(Number(totalSeconds) * 1000);
            state.configuredMs = ms;
            state.remainingMs = ms;
        } else if (state.status === 'finished' || state.remainingMs <= 0) {
            state.remainingMs = state.configuredMs;
        }
        if (label) state.label = String(label).trim();
        state.status = 'running';
        state.endAt = Date.now() + state.remainingMs;
        save();
        startLoop();
        emitUpdate();
        return getSnapshot();
    }

    function pause() {
        if (state.status !== 'running') return getSnapshot();
        state.remainingMs = computeRemaining();
        state.status = 'paused';
        state.endAt = null;
        stopLoop();
        save();
        emitUpdate();
        return getSnapshot();
    }

    function resume() {
        if (state.status !== 'paused') return getSnapshot();
        if (state.remainingMs <= 0) return reset();
        state.status = 'running';
        state.endAt = Date.now() + state.remainingMs;
        save();
        startLoop();
        emitUpdate();
        return getSnapshot();
    }

    function reset() {
        stopLoop();
        state.remainingMs = state.configuredMs;
        state.status = 'idle';
        state.endAt = null;
        save();
        emitUpdate();
        return getSnapshot();
    }

    function dismissAlert() {
        if (state.status === 'finished') {
            return reset();
        }
        return getSnapshot();
    }

    function getSnapshot() {
        const remainingMs = computeRemaining();
        const progress = state.configuredMs > 0
            ? Math.min(1, Math.max(0, 1 - remainingMs / state.configuredMs))
            : 0;
        return {
            ...state,
            remainingMs,
            formatted: AurelUtils.formatCountdown(remainingMs, state.configuredMs >= 3600000),
            progress
        };
    }

    return {
        init,
        setDuration,
        start,
        pause,
        resume,
        reset,
        dismissAlert,
        getSnapshot
    };
})();

window.TimerService = TimerService;
