/**
 * CIPHRA AUREL — POMODORO SERVICE
 * Configurable focus / shortBreak / longBreak cycles (default 25 / 5 / 15 min).
 * Tracks completed cycles, advances phase automatically upon completion, and persists progress.
 */

const PomodoroService = (() => {
    const STORAGE_KEY = 'pomodoro_state';

    const PHASE_LABELS = {
        focus: 'CONCENTRACIÓN',
        shortBreak: 'DESCANSO CORTO',
        longBreak: 'DESCANSO LARGO'
    };

    let state = {
        config: {
            focusMin: 25,
            shortBreakMin: 5,
            longBreakMin: 15,
            cyclesBeforeLong: 4
        },
        phase: 'focus', // 'focus' | 'shortBreak' | 'longBreak'
        status: 'idle', // 'idle' | 'running' | 'paused'
        remainingMs: 25 * 60 * 1000,
        endAt: null,
        completedCycles: 0,
        todayCycles: 0,
        statsDate: AurelUtils.todayISO()
    };

    let tickInterval = null;

    function save() {
        StorageService.set(STORAGE_KEY, state);
    }

    function phaseDurationMs(phase = state.phase) {
        if (phase === 'shortBreak') return state.config.shortBreakMin * 60 * 1000;
        if (phase === 'longBreak') return state.config.longBreakMin * 60 * 1000;
        return state.config.focusMin * 60 * 1000;
    }

    function rollDailyStatsIfNeeded() {
        const today = AurelUtils.todayISO();
        if (state.statsDate !== today) {
            state.statsDate = today;
            state.todayCycles = 0;
        }
    }

    function computeRemaining() {
        if (state.status === 'running' && state.endAt) {
            return Math.max(0, state.endAt - Date.now());
        }
        return Math.max(0, state.remainingMs);
    }

    function emitUpdate(event = 'pomodoro:updated') {
        EventBus.emit(event, getSnapshot());
    }

    function advancePhase(fromNaturalCompletion = false) {
        rollDailyStatsIfNeeded();
        const finishedPhase = state.phase;

        if (finishedPhase === 'focus') {
            if (fromNaturalCompletion) {
                state.completedCycles += 1;
                state.todayCycles += 1;
            }
            const nextIsLong = state.completedCycles > 0 &&
                (state.completedCycles % state.config.cyclesBeforeLong === 0);
            state.phase = nextIsLong ? 'longBreak' : 'shortBreak';
        } else {
            state.phase = 'focus';
        }

        state.remainingMs = phaseDurationMs(state.phase);
        state.status = 'idle';
        state.endAt = null;
        stopLoop();
        save();

        if (fromNaturalCompletion) {
            EventBus.emit('pomodoro:phaseCompleted', {
                finishedPhase,
                nextPhase: state.phase,
                snapshot: getSnapshot()
            });
        }
        emitUpdate();
    }

    function tick() {
        if (state.status !== 'running') return;
        const rem = computeRemaining();
        state.remainingMs = rem;
        if (rem <= 0) {
            advancePhase(true);
            return;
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
            state = {
                ...state,
                ...saved,
                config: { ...state.config, ...(saved.config || {}) }
            };
            rollDailyStatsIfNeeded();
            if (state.status === 'running') {
                const rem = computeRemaining();
                if (rem <= 0) {
                    advancePhase(true);
                } else {
                    startLoop();
                }
            }
        }
        emitUpdate();
    }

    function start() {
        rollDailyStatsIfNeeded();
        if (state.remainingMs <= 0) {
            state.remainingMs = phaseDurationMs(state.phase);
        }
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

    function skipPhase() {
        advancePhase(false);
        return getSnapshot();
    }

    function resetSession() {
        stopLoop();
        state.phase = 'focus';
        state.status = 'idle';
        state.remainingMs = phaseDurationMs('focus');
        state.endAt = null;
        save();
        emitUpdate();
        return getSnapshot();
    }

    function updateConfig({ focusMin, shortBreakMin, longBreakMin, cyclesBeforeLong }) {
        if (focusMin !== undefined) state.config.focusMin = Math.max(1, Math.min(120, Number(focusMin) || 25));
        if (shortBreakMin !== undefined) state.config.shortBreakMin = Math.max(1, Math.min(60, Number(shortBreakMin) || 5));
        if (longBreakMin !== undefined) state.config.longBreakMin = Math.max(1, Math.min(90, Number(longBreakMin) || 15));
        if (cyclesBeforeLong !== undefined) state.config.cyclesBeforeLong = Math.max(1, Math.min(10, Number(cyclesBeforeLong) || 4));

        if (state.status === 'idle') {
            state.remainingMs = phaseDurationMs(state.phase);
        }
        save();
        emitUpdate();
        return getSnapshot();
    }

    function getSnapshot() {
        rollDailyStatsIfNeeded();
        const totalMs = phaseDurationMs(state.phase);
        const remainingMs = computeRemaining();
        const progress = totalMs > 0 ? Math.min(1, Math.max(0, 1 - remainingMs / totalMs)) : 0;
        return {
            ...state,
            config: { ...state.config },
            phaseLabel: PHASE_LABELS[state.phase] || state.phase,
            totalMs,
            remainingMs,
            formatted: AurelUtils.formatCountdown(remainingMs, totalMs >= 3600000),
            progress
        };
    }

    return {
        init,
        start,
        pause,
        skipPhase,
        resetSession,
        updateConfig,
        getSnapshot,
        PHASE_LABELS
    };
})();

window.PomodoroService = PomodoroService;
