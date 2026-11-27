/**
 * CIPHRA AUREL — STORAGE SERVICE
 * Safe namespaced persistence over localStorage (with in-memory fallback for Node/private mode).
 */

const StorageService = (() => {
    const PREFIX = 'aurel_v1_';
    const memoryFallback = new Map();

    function hasLocalStorage() {
        try {
            return typeof window !== 'undefined' && !!window.localStorage;
        } catch {
            return false;
        }
    }

    function get(key, defaultValue = null) {
        const fullKey = PREFIX + key;
        try {
            if (hasLocalStorage()) {
                const raw = window.localStorage.getItem(fullKey);
                if (raw === null) return defaultValue;
                return JSON.parse(raw);
            }
            return memoryFallback.has(fullKey) ? JSON.parse(memoryFallback.get(fullKey)) : defaultValue;
        } catch (err) {
            console.warn(`[StorageService] Failed reading "${key}":`, err);
            return defaultValue;
        }
    }

    function set(key, value) {
        const fullKey = PREFIX + key;
        try {
            const serialized = JSON.stringify(value);
            if (hasLocalStorage()) {
                window.localStorage.setItem(fullKey, serialized);
            } else {
                memoryFallback.set(fullKey, serialized);
            }
            return true;
        } catch (err) {
            console.warn(`[StorageService] Failed writing "${key}":`, err);
            return false;
        }
    }

    function remove(key) {
        const fullKey = PREFIX + key;
        try {
            if (hasLocalStorage()) {
                window.localStorage.removeItem(fullKey);
            }
            memoryFallback.delete(fullKey);
        } catch (err) {
            console.warn(`[StorageService] Failed removing "${key}":`, err);
        }
    }

    return { get, set, remove, PREFIX };
})();

window.StorageService = StorageService;
