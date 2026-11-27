/**
 * CIPHRA AUREL — STATE MANAGER
 * Manages idle ↔ listening transitions, session timeout,
 * and event dispatch. Compatible with future ESP32-S3 / LVGL state machine.
 */

const StateManager = (() => {
    let currentState = 'idle';
    let sessionTimeoutTimer = null;
    const SESSION_TIMEOUT_MS = 18000; // 18s silence → back to idle

    const listeners = {
        stateChanged: [],
        sessionTimeout: []
    };

    function on(event, callback) {
        if (listeners[event]) listeners[event].push(callback);
    }

    function emit(event, ...args) {
        if (listeners[event]) {
            listeners[event].forEach(cb => {
                try { cb(...args); } catch (e) { console.error(`[StateManager] ${event}:`, e); }
            });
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
                emit('sessionTimeout');
                setState('idle');
            }, SESSION_TIMEOUT_MS);
        }
    }

    function setState(newState, metadata = {}) {
        if (newState !== 'idle' && newState !== 'listening') {
            console.error('[StateManager] Unknown state:', newState);
            return false;
        }

        const previousState = currentState;
        currentState = newState;
        console.log(`[StateManager] ${previousState} → ${newState}`);

        if (newState === 'listening') {
            resetSessionTimeout();
        } else if (sessionTimeoutTimer) {
            clearTimeout(sessionTimeoutTimer);
            sessionTimeoutTimer = null;
        }

        emit('stateChanged', { from: previousState, to: newState, metadata });
        return true;
    }

    function getState() {
        return currentState;
    }

    return {
        on,
        setState,
        getState,
        resetSessionTimeout
    };
})();

window.StateManager = StateManager;
