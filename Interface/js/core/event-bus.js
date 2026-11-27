/**
 * CIPHRA AUREL — EVENT BUS & SHARED UTILITIES
 * Central pub/sub event bus decoupling services, audio, agent, and UI views.
 * Also provides shared time/string helpers to avoid duplication across modules.
 */

const EventBus = (() => {
    const channels = new Map();

    function on(event, handler) {
        if (typeof handler !== 'function') return () => {};
        if (!channels.has(event)) channels.set(event, new Set());
        channels.get(event).add(handler);
        return () => off(event, handler);
    }

    function off(event, handler) {
        const set = channels.get(event);
        if (set) set.delete(handler);
    }

    function emit(event, payload) {
        const set = channels.get(event);
        if (!set) return;
        for (const handler of set) {
            try {
                handler(payload);
            } catch (err) {
                console.error(`[EventBus] Error in listener for "${event}":`, err);
            }
        }
    }

    return { on, off, emit };
})();

const AurelUtils = (() => {
    const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');

    function formatCountdown(ms, forceHours = false) {
        const totalSec = Math.max(0, Math.ceil(ms / 1000));
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        if (h > 0 || forceHours) {
            return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
        }
        return `${pad2(m)}:${pad2(s)}`;
    }

    function todayISO(date = new Date()) {
        return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    }

    function normalizeText(str) {
        if (!str) return '';
        const map = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u', 'ñ': 'n' };
        let out = String(str).toLowerCase().trim();
        for (const [k, v] of Object.entries(map)) {
            out = out.replaceAll(k, v);
        }
        return out.replace(/[^a-z0-9:\s/.-]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function uid(prefix = 'id') {
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    return { pad2, formatCountdown, todayISO, normalizeText, uid, escapeHtml };
})();

window.EventBus = EventBus;
window.AurelUtils = AurelUtils;
