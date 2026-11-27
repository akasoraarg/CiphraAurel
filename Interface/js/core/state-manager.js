/**
 * CIPHRA AUREL — STATE MANAGER
 * Manages:
 * 1. Assistant voice state: 'idle' | 'listening' | 'processing' | 'speaking'
 * 2. Active visual view: 'clock' | 'dashboard' | 'timer' | 'alarms' | 'pomodoro' | 'tasks' | 'weather'
 * 3. Session inactivity timeout (18s in listening mode → idle)
 */

const StateManager = (() => {
    const VALID_STATES = new Set(['idle', 'listening', 'processing', 'speaking']);
    const VALID_VIEWS = new Set(['clock', 'dashboard', 'timer', 'alarms', 'pomodoro', 'tasks', 'weather']);

    let currentState = 'idle';
    let currentView = 'clock';
    let sessionTimeoutTimer = null;
    const SESSION_TIMEOUT_MS = 18000;

    const listeners = {
        stateChanged: [],
        viewChanged: [],
        sessionTimeout: []
    };

    function on(event, callback) {
        if (listeners[event]) listeners[event].push(callback);
        return () => {
            if (listeners[event]) {
                listeners[event] = listeners[event].filter(cb => cb !== callback);
            }
        };
    }

    function emit(event, payload) {
        if (listeners[event]) {
            listeners[event].forEach(cb => {
                try { cb(payload); } catch (e) { console.error(`[StateManager] ${event}:`, e); }
            });
        }
        if (window.EventBus) {
            window.EventBus.emit(`state:${event}`, payload);
        }
    }

    function resetSessionTimeout() {
        if (sessionTimeoutTimer) {
            clearTimeout(sessionTimeoutTimer);
            sessionTimeoutTimer = null;
        }
        if (currentState === 'listening') {
            sessionTimeoutTimer = setTimeout(() => {
                console.log('[StateManager] Session timeout — returning to idle');
                emit('sessionTimeout', { from: currentState });
                setState('idle', { trigger: 'timeout' });
            }, SESSION_TIMEOUT_MS);
        }
    }

    function setState(newState, metadata = {}) {
        if (!VALID_STATES.has(newState)) {
            console.error('[StateManager] Unknown state:', newState);
            return false;
        }

        const previousState = currentState;
        currentState = newState;

        if (newState === 'listening') {
            resetSessionTimeout();
        } else if (sessionTimeoutTimer) {
            clearTimeout(sessionTimeoutTimer);
            sessionTimeoutTimer = null;
        }

        emit('stateChanged', { from: previousState, to: newState, metadata });
        return true;
    }

    function setView(newView, metadata = {}) {
        if (!VALID_VIEWS.has(newView)) {
            console.error('[StateManager] Unknown view:', newView);
            return false;
        }
        const previousView = currentView;
        currentView = newView;
        emit('viewChanged', { from: previousView, to: newView, metadata });
        return true;
    }

    return {
        on,
        setState,
        getState: () => currentState,
        setView,
        getView: () => currentView,
        resetSessionTimeout,
        VALID_STATES: [...VALID_STATES],
        VALID_VIEWS: [...VALID_VIEWS]
    };
})();

window.StateManager = StateManager;
