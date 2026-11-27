/**
 * CIPHRA AUREL — TOOL REGISTRY
 * Strict, JSON-Schema-validated registry of controlled tools for AgentService (Ollama / LLM / Mock).
 * No arbitrary code execution is ever permitted.
 */

const ToolRegistry = (() => {
    const tools = new Map();

    function register(def) {
        if (!def || !def.name || typeof def.execute !== 'function') {
            throw new Error('Invalid tool definition');
        }
        tools.set(def.name, def);
    }

    async function execute(name, params = {}) {
        const tool = tools.get(name);
        if (!tool) {
            return { ok: false, error: `Herramienta desconocida: "${name}"` };
        }
        try {
            const parsed = typeof params === 'string' ? JSON.parse(params || '{}') : (params || {});
            const result = await tool.execute(parsed);
            return { ok: true, tool: name, result };
        } catch (err) {
            console.error(`[ToolRegistry] Error running "${name}":`, err);
            return { ok: false, tool: name, error: err.message || 'Error al ejecutar herramienta' };
        }
    }

    function listSchemas() {
        return [...tools.values()].map(({ name, description, jsonSchema }) => ({
            name,
            description,
            parameters: jsonSchema || { type: 'object', properties: {} }
        }));
    }

    function initDefaultTools() {
        if (tools.size > 0) return;

        register({
            name: 'get_datetime',
            description: 'Consulta la hora y fecha actual del sistema.',
            jsonSchema: { type: 'object', properties: {} },
            execute: () => {
                const now = new Date();
                return {
                    time: `${AurelUtils.pad2(now.getHours())}:${AurelUtils.pad2(now.getMinutes())}`,
                    date: now.toLocaleDateString('es-AR', {
                        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                    })
                };
            }
        });

        register({
            name: 'set_view',
            description: 'Cambia la vista o panel activo en la pantalla de AUREL.',
            jsonSchema: {
                type: 'object',
                properties: {
                    view: {
                        type: 'string',
                        enum: ['clock', 'dashboard', 'timer', 'alarms', 'pomodoro', 'tasks', 'weather'],
                        description: 'Vista a mostrar en pantalla'
                    },
                    filter: {
                        type: 'string',
                        description: 'Filtro opcional (ej: "today", "pending", "completed")'
                    }
                },
                required: ['view']
            },
            execute: ({ view, filter }) => {
                const ok = StateManager.setView(view, { filter, source: 'agent' });
                if (!ok) throw new Error(`Vista inválida: ${view}`);
                return { view, filter: filter || null };
            }
        });

        register({
            name: 'get_dashboard_summary',
            description: 'Obtiene el resumen de tareas pendientes, eventos de hoy, próxima alarma, timer, pomodoro y clima.',
            jsonSchema: { type: 'object', properties: {} },
            execute: () => ({
                timer: TimerService.getSnapshot(),
                pomodoro: PomodoroService.getSnapshot(),
                nextAlarm: AlarmService.getNextAlarm(),
                tasksStats: TaskService.getStats(),
                pendingTasks: TaskService.getPending().slice(0, 5),
                todayEvents: CalendarService.getTodayEvents(),
                upcomingEvents: CalendarService.getUpcoming(AurelUtils.todayISO(), 5),
                weather: WeatherService.getSnapshot()
            })
        });

        register({
            name: 'manage_timer',
            description: 'Inicia, pausa, reanuda, reinicia o consulta el temporizador.',
            jsonSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['start', 'pause', 'resume', 'reset', 'status'],
                        description: 'Acción sobre el temporizador'
                    },
                    durationSeconds: {
                        type: 'number',
                        description: 'Duración en segundos (ej: 600 para 10 minutos)'
                    },
                    label: {
                        type: 'string',
                        description: 'Etiqueta opcional del temporizador'
                    }
                },
                required: ['action']
            },
            execute: ({ action = 'status', durationSeconds = null, label = null }) => {
                if (action === 'start') return TimerService.start(durationSeconds, label);
                if (action === 'pause') return TimerService.pause();
                if (action === 'resume') return TimerService.resume();
                if (action === 'reset') return TimerService.reset();
                return TimerService.getSnapshot();
            }
        });

        register({
            name: 'manage_alarm',
            description: 'Crea, activa/desactiva, elimina o lista alarmas.',
            jsonSchema: {
                type: 'object',
                properties: {
                    action: { type: 'string', enum: ['create', 'toggle', 'delete', 'list'] },
                    hour: { type: 'number', description: 'Hora 0-23' },
                    minute: { type: 'number', description: 'Minuto 0-59' },
                    name: { type: 'string', description: 'Nombre de la alarma' },
                    days: {
                        type: 'array',
                        items: { type: 'number' },
                        description: 'Días de repetición (0=DOM..6=SÁB)'
                    },
                    id: { type: 'string' }
                },
                required: ['action']
            },
            execute: ({ action = 'list', hour, minute, name, days = [], id }) => {
                if (action === 'create') return AlarmService.create({ hour, minute, name, days, enabled: true });
                if (action === 'toggle') return AlarmService.toggle(id);
                if (action === 'delete') return AlarmService.remove(id);
                return { alarms: AlarmService.getAll(), next: AlarmService.getNextAlarm() };
            }
        });

        register({
            name: 'manage_pomodoro',
            description: 'Controla o consulta el temporizador Pomodoro.',
            jsonSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['start', 'pause', 'skip', 'reset', 'status', 'configure']
                    },
                    focusMin: { type: 'number' },
                    shortBreakMin: { type: 'number' },
                    longBreakMin: { type: 'number' }
                },
                required: ['action']
            },
            execute: ({ action = 'status', focusMin, shortBreakMin, longBreakMin }) => {
                if (action === 'start') return PomodoroService.start();
                if (action === 'pause') return PomodoroService.pause();
                if (action === 'skip') return PomodoroService.skipPhase();
                if (action === 'reset') return PomodoroService.resetSession();
                if (action === 'configure') return PomodoroService.updateConfig({ focusMin, shortBreakMin, longBreakMin });
                return PomodoroService.getSnapshot();
            }
        });

        register({
            name: 'manage_tasks',
            description: 'Crea, completa, lista o consulta estadísticas de tareas.',
            jsonSchema: {
                type: 'object',
                properties: {
                    action: { type: 'string', enum: ['create', 'complete', 'list', 'stats'] },
                    title: { type: 'string', description: 'Título o búsqueda de la tarea' },
                    priority: { type: 'string', enum: ['alta', 'media', 'baja'] },
                    dueDate: { type: 'string', description: 'Fecha YYYY-MM-DD' },
                    filter: { type: 'string', enum: ['pending', 'completed', 'today'] }
                },
                required: ['action']
            },
            execute: ({ action = 'list', title, priority = 'media', dueDate = null, filter = 'pending' }) => {
                if (action === 'create') {
                    const created = TaskService.create({ title, priority, dueDate });
                    if (!created) throw new Error('Se requiere un título válido para la tarea.');
                    return created;
                }
                if (action === 'complete') {
                    const completed = TaskService.completeByQuery(title);
                    if (!completed) throw new Error(`No encontré una tarea pendiente que coincida con "${title}".`);
                    return completed;
                }
                if (action === 'stats') return TaskService.getStats();
                if (filter === 'completed') return TaskService.getCompleted();
                if (filter === 'today') return TaskService.getTodayTasks();
                return TaskService.getPending();
            }
        });

        register({
            name: 'manage_calendar',
            description: 'Consulta eventos de hoy o próximos, o crea un evento local.',
            jsonSchema: {
                type: 'object',
                properties: {
                    action: { type: 'string', enum: ['list_today', 'list_upcoming', 'create'] },
                    title: { type: 'string' },
                    date: { type: 'string', description: 'YYYY-MM-DD' },
                    time: { type: 'string', description: 'HH:MM' }
                },
                required: ['action']
            },
            execute: ({ action = 'list_today', title, date, time }) => {
                if (action === 'create') {
                    const ev = CalendarService.createEvent({ title, date, time });
                    if (!ev) throw new Error('Título de evento inválido.');
                    return ev;
                }
                if (action === 'list_upcoming') return CalendarService.getUpcoming();
                return CalendarService.getTodayEvents();
            }
        });

        register({
            name: 'get_weather',
            description: 'Consulta el clima actual o configura una ciudad en Open-Meteo.',
            jsonSchema: {
                type: 'object',
                properties: {
                    city: { type: 'string', description: 'Nombre de ciudad opcional' }
                }
            },
            execute: async ({ city }) => {
                if (city) return await WeatherService.searchCityAndConfigure(city);
                return WeatherService.getSnapshot();
            }
        });
    }

    return {
        register,
        execute,
        listSchemas,
        initDefaultTools
    };
})();

window.ToolRegistry = ToolRegistry;
