/**
 * CIPHRA AUREL — ALARM SERVICE
 * Persistent alarms with hour/minute, label, repeat weekdays (0=DOM..6=SÁB),
 * next-alarm calculation, and active ringing alert state.
 */

const AlarmService = (() => {
    const STORAGE_KEY = 'alarms_list';
    const DAY_LABELS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];

    let alarms = [];
    let activeRinging = null;
    let lastTriggeredKey = '';
    let checkInterval = null;

    function save() {
        StorageService.set(STORAGE_KEY, alarms);
    }

    function notify(event = 'alarms:updated') {
        EventBus.emit(event, { alarms: getAll(), next: getNextAlarm(), ringing: activeRinging });
    }

    function computeNextTrigger(alarm, now = new Date()) {
        if (!alarm.enabled) return null;
        const days = Array.isArray(alarm.days) ? alarm.days : [];

        for (let offset = 0; offset <= 7; offset++) {
            const candidate = new Date(
                now.getFullYear(),
                now.getMonth(),
                now.getDate() + offset,
                alarm.hour,
                alarm.minute,
                0,
                0
            );
            if (candidate.getTime() <= now.getTime()) continue;
            if (days.length === 0 || days.includes(candidate.getDay())) {
                return candidate;
            }
        }
        return null;
    }

    function checkAlarms() {
        const now = new Date();
        const hh = now.getHours();
        const mm = now.getMinutes();
        const dow = now.getDay();
        const sec = now.getSeconds();
        if (sec > 3) return; // Fire only at top of matching minute

        const triggerKey = `${AurelUtils.todayISO(now)}_${AurelUtils.pad2(hh)}:${AurelUtils.pad2(mm)}`;
        if (triggerKey === lastTriggeredKey) return;

        for (const alarm of alarms) {
            if (!alarm.enabled) continue;
            if (alarm.hour !== hh || alarm.minute !== mm) continue;
            const days = Array.isArray(alarm.days) ? alarm.days : [];
            if (days.length > 0 && !days.includes(dow)) continue;

            lastTriggeredKey = triggerKey;
            activeRinging = { ...alarm, triggeredAt: Date.now() };

            // One-shot alarms disable automatically once triggered
            if (days.length === 0) {
                alarm.enabled = false;
                save();
            }

            EventBus.emit('alarm:ringing', activeRinging);
            notify();
            break;
        }
    }

    function init() {
        const saved = StorageService.get(STORAGE_KEY, []);
        alarms = Array.isArray(saved) ? saved : [];
        if (!checkInterval) {
            checkInterval = setInterval(checkAlarms, 1000);
        }
        notify();
    }

    function create({ hour, minute, name = 'Alarma', days = [], enabled = true }) {
        const h = Math.max(0, Math.min(23, Number(hour) || 0));
        const m = Math.max(0, Math.min(59, Number(minute) || 0));
        const cleanDays = Array.isArray(days)
            ? [...new Set(days.map(Number).filter(d => d >= 0 && d <= 6))].sort()
            : [];

        const alarm = {
            id: AurelUtils.uid('alm'),
            hour: h,
            minute: m,
            name: (name || 'Alarma').trim(),
            days: cleanDays,
            enabled: Boolean(enabled),
            createdAt: Date.now()
        };
        alarms.push(alarm);
        sortAlarms();
        save();
        notify();
        return alarm;
    }

    function update(id, patch = {}) {
        const idx = alarms.findIndex(a => a.id === id);
        if (idx === -1) return null;
        const curr = alarms[idx];
        alarms[idx] = {
            ...curr,
            hour: patch.hour !== undefined ? Math.max(0, Math.min(23, Number(patch.hour) || 0)) : curr.hour,
            minute: patch.minute !== undefined ? Math.max(0, Math.min(59, Number(patch.minute) || 0)) : curr.minute,
            name: patch.name !== undefined ? String(patch.name).trim() || 'Alarma' : curr.name,
            days: Array.isArray(patch.days)
                ? [...new Set(patch.days.map(Number).filter(d => d >= 0 && d <= 6))].sort()
                : curr.days,
            enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : curr.enabled
        };
        sortAlarms();
        save();
        notify();
        return alarms.find(a => a.id === id) || null;
    }

    function toggle(id) {
        const alarm = alarms.find(a => a.id === id);
        if (!alarm) return null;
        alarm.enabled = !alarm.enabled;
        save();
        notify();
        return alarm;
    }

    function remove(id) {
        const before = alarms.length;
        alarms = alarms.filter(a => a.id !== id);
        if (alarms.length !== before) {
            save();
            notify();
            return true;
        }
        return false;
    }

    function dismissRinging() {
        if (!activeRinging) return;
        activeRinging = null;
        EventBus.emit('alarm:dismissed');
        notify();
    }

    function snoozeRinging(minutes = 5) {
        if (!activeRinging) return null;
        const now = new Date(Date.now() + minutes * 60 * 1000);
        const snoozed = create({
            hour: now.getHours(),
            minute: now.getMinutes(),
            name: `${activeRinging.name} (Posponer)`,
            days: [],
            enabled: true
        });
        dismissRinging();
        return snoozed;
    }

    function sortAlarms() {
        alarms.sort((a, b) => (a.hour * 60 + a.minute) - (b.hour * 60 + b.minute));
    }

    function getAll() {
        return alarms.map(a => ({
            ...a,
            timeStr: `${AurelUtils.pad2(a.hour)}:${AurelUtils.pad2(a.minute)}`,
            daysLabel: a.days.length === 0
                ? 'UNA VEZ'
                : (a.days.length === 7 ? 'TODOS LOS DÍAS' : a.days.map(d => DAY_LABELS[d]).join(' '))
        }));
    }

    function getNextAlarm(now = new Date()) {
        let best = null;
        let bestTime = Infinity;
        for (const a of alarms) {
            const trigger = computeNextTrigger(a, now);
            if (trigger && trigger.getTime() < bestTime) {
                bestTime = trigger.getTime();
                best = {
                    ...a,
                    timeStr: `${AurelUtils.pad2(a.hour)}:${AurelUtils.pad2(a.minute)}`,
                    nextTimestamp: bestTime,
                    dayLabel: DAY_LABELS[trigger.getDay()]
                };
            }
        }
        return best;
    }

    return {
        init,
        create,
        update,
        toggle,
        remove,
        dismissRinging,
        snoozeRinging,
        getAll,
        getNextAlarm,
        getRinging: () => activeRinging,
        DAY_LABELS
    };
})();

window.AlarmService = AlarmService;
