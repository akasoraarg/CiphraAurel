/**
 * CIPHRA AUREL — CALENDAR SERVICE
 * Local agenda persistence for upcoming events.
 * Explicitly notes that external calendars (Google/iCloud) are not connected yet.
 */

const CalendarService = (() => {
    const STORAGE_KEY = 'calendar_events';
    let events = [];

    function save() {
        StorageService.set(STORAGE_KEY, events);
    }

    function notify() {
        EventBus.emit('calendar:updated', {
            events: getUpcoming(),
            today: getTodayEvents()
        });
    }

    function init() {
        const saved = StorageService.get(STORAGE_KEY, []);
        events = Array.isArray(saved) ? saved : [];
        notify();
    }

    function createEvent({ title, date = AurelUtils.todayISO(), time = '09:00', notes = '' }) {
        const cleanTitle = String(title || '').trim();
        if (!cleanTitle) return null;
        const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : AurelUtils.todayISO();
        const cleanTime = /^\d{2}:\d{2}$/.test(time) ? time : '09:00';

        const ev = {
            id: AurelUtils.uid('evt'),
            title: cleanTitle,
            date: cleanDate,
            time: cleanTime,
            notes: String(notes || '').trim(),
            createdAt: Date.now()
        };
        events.push(ev);
        events.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
        save();
        notify();
        return ev;
    }

    function removeEvent(id) {
        const before = events.length;
        events = events.filter(e => e.id !== id);
        if (events.length !== before) {
            save();
            notify();
            return true;
        }
        return false;
    }

    function getTodayEvents(today = AurelUtils.todayISO()) {
        return events.filter(e => e.date === today);
    }

    function getUpcoming(fromDate = AurelUtils.todayISO(), limit = 10) {
        return events.filter(e => e.date >= fromDate).slice(0, limit);
    }

    return {
        init,
        createEvent,
        removeEvent,
        getTodayEvents,
        getUpcoming,
        getAll: () => [...events],
        isExternalConnected: () => false
    };
})();

window.CalendarService = CalendarService;
