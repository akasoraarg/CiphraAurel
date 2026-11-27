/**
 * CIPHRA AUREL — TASK SERVICE
 * Manages tasks with title, priority (alta | media | baja), dueDate,
 * completion status, simple stats, and natural-language helpers for Commander.
 */

const TaskService = (() => {
    const STORAGE_KEY = 'tasks_list';
    const PRIORITIES = ['alta', 'media', 'baja'];
    const PRIORITY_WEIGHT = { alta: 0, media: 1, baja: 2 };

    let tasks = [];

    function save() {
        StorageService.set(STORAGE_KEY, tasks);
    }

    function notify(event = 'tasks:updated', extra = {}) {
        EventBus.emit(event, {
            tasks: getAll(),
            stats: getStats(),
            ...extra
        });
    }

    function init() {
        const saved = StorageService.get(STORAGE_KEY, []);
        tasks = Array.isArray(saved) ? saved : [];
        notify();
    }

    function create({ title, priority = 'media', dueDate = null }) {
        const cleanTitle = String(title || '').trim();
        if (!cleanTitle) return null;
        const cleanPriority = PRIORITIES.includes(priority) ? priority : 'media';
        const cleanDue = dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null;

        const task = {
            id: AurelUtils.uid('tsk'),
            title: cleanTitle,
            priority: cleanPriority,
            dueDate: cleanDue,
            completed: false,
            createdAt: Date.now(),
            completedAt: null
        };
        tasks.unshift(task);
        save();
        notify('tasks:created', { task });
        notify();
        return task;
    }

    function update(id, patch = {}) {
        const idx = tasks.findIndex(t => t.id === id);
        if (idx === -1) return null;
        const curr = tasks[idx];
        const nextTitle = patch.title !== undefined ? String(patch.title).trim() : curr.title;
        if (!nextTitle) return null;

        tasks[idx] = {
            ...curr,
            title: nextTitle,
            priority: PRIORITIES.includes(patch.priority) ? patch.priority : curr.priority,
            dueDate: patch.dueDate !== undefined
                ? (patch.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate) ? patch.dueDate : null)
                : curr.dueDate
        };
        save();
        notify();
        return tasks[idx];
    }

    function toggleComplete(id) {
        const task = tasks.find(t => t.id === id);
        if (!task) return null;
        task.completed = !task.completed;
        task.completedAt = task.completed ? Date.now() : null;
        save();
        if (task.completed) {
            EventBus.emit('tasks:completed', { task, stats: getStats() });
        }
        notify();
        return task;
    }

    function completeByQuery(query) {
        const q = AurelUtils.normalizeText(query);
        if (!q) return null;
        const pending = getPending();
        // Exact or substring match
        const match = pending.find(t => AurelUtils.normalizeText(t.title) === q)
            || pending.find(t => AurelUtils.normalizeText(t.title).includes(q))
            || pending.find(t => q.includes(AurelUtils.normalizeText(t.title)));

        if (!match) return null;
        if (!match.completed) {
            return toggleComplete(match.id);
        }
        return match;
    }

    function remove(id) {
        const before = tasks.length;
        tasks = tasks.filter(t => t.id !== id);
        if (tasks.length !== before) {
            save();
            notify();
            return true;
        }
        return false;
    }

    function clearCompleted() {
        const before = tasks.length;
        tasks = tasks.filter(t => !t.completed);
        if (tasks.length !== before) {
            save();
            notify();
        }
        return before - tasks.length;
    }

    function getPending() {
        return tasks
            .filter(t => !t.completed)
            .sort((a, b) => {
                const pw = (PRIORITY_WEIGHT[a.priority] ?? 1) - (PRIORITY_WEIGHT[b.priority] ?? 1);
                if (pw !== 0) return pw;
                if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
                    return a.dueDate.localeCompare(b.dueDate);
                }
                if (a.dueDate && !b.dueDate) return -1;
                if (!a.dueDate && b.dueDate) return 1;
                return b.createdAt - a.createdAt;
            });
    }

    function getCompleted() {
        return tasks
            .filter(t => t.completed)
            .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    }

    function getTodayTasks(today = AurelUtils.todayISO()) {
        return getPending().filter(t => !t.dueDate || t.dueDate <= today);
    }

    function getAll() {
        return [...tasks];
    }

    function getStats() {
        const total = tasks.length;
        const completedCount = tasks.filter(t => t.completed).length;
        const pendingCount = total - completedCount;
        const highPriorityPending = tasks.filter(t => !t.completed && t.priority === 'alta').length;
        const today = AurelUtils.todayISO();
        const completedToday = tasks.filter(t => t.completed && t.completedAt && AurelUtils.todayISO(new Date(t.completedAt)) === today).length;
        const completionRate = total > 0 ? Math.round((completedCount / total) * 100) : 0;

        return {
            total,
            pendingCount,
            completedCount,
            highPriorityPending,
            completedToday,
            completionRate
        };
    }

    return {
        init,
        create,
        update,
        toggleComplete,
        completeByQuery,
        remove,
        clearCompleted,
        getPending,
        getCompleted,
        getTodayTasks,
        getAll,
        getStats,
        PRIORITIES
    };
})();

window.TaskService = TaskService;
