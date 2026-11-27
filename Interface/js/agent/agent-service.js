/**
 * CIPHRA AUREL — AGENT SERVICE (COMMANDER)
 * Supports:
 *   - 'mock-local': deterministic local Spanish parser (no external AI connected).
 *   - 'ollama': Ollama server (e.g. hosted on Vercel proxy or remote/local URL)
 *     using native /api/chat or /v1/chat/completions with JSON-schema tool calling.
 * All tool calls are strictly validated and executed via ToolRegistry.
 */

const AgentService = (() => {
    const CONFIG_KEY = 'agent_config';

    let config = {
        mode: 'mock-local', // 'mock-local' | 'ollama'
        endpoint: '',       // e.g. https://tu-ollama.vercel.app (or full /api/chat URL)
        model: 'qwen2.5:7b',
        apiKey: ''          // Optional Bearer token if Vercel endpoint is protected
    };

    function init() {
        ToolRegistry.initDefaultTools();
        const saved = StorageService.get(CONFIG_KEY, null);
        if (saved && typeof saved === 'object') {
            config = { ...config, ...saved };
        }
    }

    function getStatus() {
        const ollamaReady = config.mode === 'ollama' && Boolean(config.endpoint && config.model);
        return {
            mode: ollamaReady ? 'ollama' : 'mock-local',
            llmConnected: ollamaReady,
            label: ollamaReady
                ? `OLLAMA (${config.model})`
                : 'MODO LOCAL / MOCK (SIN IA CONECTADA)',
            endpoint: config.endpoint,
            model: config.model,
            hasApiKey: Boolean(config.apiKey)
        };
    }

    function updateConfig(patch = {}) {
        config = { ...config, ...patch };
        StorageService.set(CONFIG_KEY, config);
        EventBus.emit('agent:statusChanged', getStatus());
        return getStatus();
    }

    function resolveOllamaUrl(rawEndpoint) {
        const clean = String(rawEndpoint || '').trim().replace(/\/+$/, '');
        if (!clean) return '';
        if (clean.endsWith('/api/chat') || clean.endsWith('/v1/chat/completions')) {
            return clean;
        }
        return `${clean}/api/chat`;
    }

    function buildLiveContext() {
        const now = new Date();
        const timer = TimerService.getSnapshot();
        const pomo = PomodoroService.getSnapshot();
        const nextAlarm = AlarmService.getNextAlarm();
        const stats = TaskService.getStats();
        return [
            `Hora: ${AurelUtils.pad2(now.getHours())}:${AurelUtils.pad2(now.getMinutes())}`,
            `Fecha: ${AurelUtils.todayISO(now)}`,
            `Vista actual: ${StateManager.getView()}`,
            `Timer: ${timer.status} (${timer.formatted})`,
            `Pomodoro: ${pomo.phaseLabel} ${pomo.status} (${pomo.formatted})`,
            `Próxima alarma: ${nextAlarm ? nextAlarm.timeStr : 'ninguna'}`,
            `Tareas pendientes: ${stats.pendingCount}`
        ].join(' | ');
    }

    function parseDurationSeconds(norm) {
        let total = 0;
        const hMatch = norm.match(/(\d+)\s*(?:hora|horas|h)\b/);
        const mMatch = norm.match(/(\d+)\s*(?:minuto|minutos|min|m)\b/);
        const sMatch = norm.match(/(\d+)\s*(?:segundo|segundos|seg|s)\b/);
        if (hMatch) total += Number(hMatch[1]) * 3600;
        if (mMatch) total += Number(mMatch[1]) * 60;
        if (sMatch) total += Number(sMatch[1]);
        return total;
    }

    function parseTimeHM(norm) {
        const m = norm.match(/\b(\d{1,2})[:.](\d{2})\b/) || norm.match(/\ba las (\d{1,2})(?:\s*y\s*(\d{1,2}))?\b/);
        if (!m) return null;
        return {
            hour: Math.max(0, Math.min(23, Number(m[1]))),
            minute: m[2] ? Math.max(0, Math.min(59, Number(m[2]))) : 0
        };
    }

    async function runMockLocal(rawInput) {
        const norm = AurelUtils.normalizeText(rawInput);

        if (/\b(que hora|hora es|que dia|fecha es|fecha de hoy)\b/.test(norm)) {
            const res = await ToolRegistry.execute('get_datetime');
            return {
                mode: 'mock-local',
                voiceCategory: 'confirmations',
                reply: `Son las ${res.result.time} — ${res.result.date}.`,
                actions: [res]
            };
        }

        if (/\b(mostra|ver|abre|abrir|cuales son|mis)\b.*\btareas?\b/.test(norm) || norm === 'tareas') {
            const wantDone = /\bcompletad/.test(norm);
            const listRes = await ToolRegistry.execute('manage_tasks', {
                action: 'list',
                filter: wantDone ? 'completed' : 'pending'
            });
            const viewRes = await ToolRegistry.execute('set_view', {
                view: 'tasks',
                filter: wantDone ? 'completed' : 'pending'
            });
            const count = listRes.result.length;
            return {
                mode: 'mock-local',
                voiceCategory: 'confirmations',
                reply: wantDone
                    ? `Mostrando tareas completadas (${count}).`
                    : `Tenés ${count} tarea${count === 1 ? '' : 's'} pendiente${count === 1 ? '' : 's'}.`,
                actions: [listRes, viewRes]
            };
        }

        const createTaskMatch = norm.match(/(?:crea|agrega|anota|anade|nueva)\s+(?:una\s+)?tarea(?:\s+de)?\s+(.+)/);
        if (createTaskMatch) {
            let title = createTaskMatch[1].trim();
            let priority = 'media';
            if (/\bprioridad\s+alta\b/.test(title)) {
                priority = 'alta';
                title = title.replace(/\b(?:con\s+)?prioridad\s+alta\b/, '').trim();
            } else if (/\bprioridad\s+baja\b/.test(title)) {
                priority = 'baja';
                title = title.replace(/\b(?:con\s+)?prioridad\s+baja\b/, '').trim();
            }
            const tRes = await ToolRegistry.execute('manage_tasks', { action: 'create', title, priority });
            const vRes = await ToolRegistry.execute('set_view', { view: 'tasks' });
            return {
                mode: 'mock-local',
                voiceCategory: tRes.ok ? 'task_completed' : 'errors',
                reply: tRes.ok ? `Tarea creada: "${tRes.result.title}" (${priority}).` : tRes.error,
                actions: [tRes, vRes]
            };
        }

        const doneTaskMatch = norm.match(/(?:completa|termina|marca(?:\s+como)?\s+completada|finaliza)\s+(?:la\s+tarea\s+)?(.+)/);
        if (doneTaskMatch) {
            const query = doneTaskMatch[1].trim();
            const tRes = await ToolRegistry.execute('manage_tasks', { action: 'complete', title: query });
            const vRes = await ToolRegistry.execute('set_view', { view: 'tasks' });
            return {
                mode: 'mock-local',
                voiceCategory: tRes.ok ? 'task_completed' : 'errors',
                reply: tRes.ok ? `Tarea completada: "${tRes.result.title}".` : tRes.error,
                actions: [tRes, vRes]
            };
        }

        if (/\bpomodoro\b/.test(norm)) {
            let action = 'status';
            if (/\b(inicia|empeza|arranca|pone|pon|comenza|activa|abrir|abri|abre)\b/.test(norm)) {
                action = /\b(abrir|abri|abre|mostra|ver)\b/.test(norm) && !/\b(activa|inicia|empeza|arranca|pone|pon|comenza)\b/.test(norm)
                    ? 'status'
                    : 'start';
            }
            else if (/\b(pausa|detene|frena)\b/.test(norm)) action = 'pause';
            else if (/\b(salta|siguiente)\b/.test(norm)) action = 'skip';
            else if (/\b(reinicia|resetea)\b/.test(norm)) action = 'reset';

            const pRes = await ToolRegistry.execute('manage_pomodoro', { action });
            const vRes = await ToolRegistry.execute('set_view', { view: 'pomodoro' });
            const snap = pRes.result;
            return {
                mode: 'mock-local',
                voiceCategory: action === 'start' ? 'task_completed' : 'confirmations',
                reply: action === 'start'
                    ? `Pomodoro iniciado (${snap.phaseLabel}): ${snap.formatted}.`
                    : `Pomodoro (${snap.phaseLabel}): ${snap.formatted} restantes — ${snap.todayCycles} ciclo(s) hoy.`,
                actions: [pRes, vRes]
            };
        }

        if (/\b(temporizador|timer|cuenta regresiva)\b/.test(norm)) {
            const secs = parseDurationSeconds(norm);
            let action = 'status';
            if (secs > 0 || /\b(pone|pon|inicia|empeza|crea|arranca|activa)\b/.test(norm)) action = 'start';
            else if (/\bpausa\b/.test(norm)) action = 'pause';
            else if (/\breanuda\b/.test(norm)) action = 'resume';
            else if (/\breinicia\b/.test(norm)) action = 'reset';

            const tRes = await ToolRegistry.execute('manage_timer', {
                action,
                durationSeconds: secs > 0 ? secs : null
            });
            const vRes = await ToolRegistry.execute('set_view', { view: 'timer' });
            return {
                mode: 'mock-local',
                voiceCategory: action !== 'status' ? 'task_completed' : 'confirmations',
                reply: action === 'status'
                    ? `Temporizador abierto (${tRes.result.status}): ${tRes.result.formatted}.`
                    : `Temporizador (${tRes.result.status}): ${tRes.result.formatted}.`,
                actions: [tRes, vRes]
            };
        }

        if (/\balarma\b/.test(norm)) {
            const hm = parseTimeHM(norm);
            if (hm && /\b(crea|pone|agrega|programa|configura)\b/.test(norm)) {
                const aRes = await ToolRegistry.execute('manage_alarm', {
                    action: 'create',
                    hour: hm.hour,
                    minute: hm.minute,
                    name: 'Alarma Commander'
                });
                const vRes = await ToolRegistry.execute('set_view', { view: 'alarms' });
                return {
                    mode: 'mock-local',
                    voiceCategory: 'task_completed',
                    reply: `Alarma configurada para las ${AurelUtils.pad2(hm.hour)}:${AurelUtils.pad2(hm.minute)}.`,
                    actions: [aRes, vRes]
                };
            }
            const aRes = await ToolRegistry.execute('manage_alarm', { action: 'list' });
            const vRes = await ToolRegistry.execute('set_view', { view: 'alarms' });
            return {
                mode: 'mock-local',
                voiceCategory: 'confirmations',
                reply: aRes.result.next
                    ? `Próxima alarma: ${aRes.result.next.timeStr} (${aRes.result.next.name}).`
                    : 'No hay alarmas activas configuradas.',
                actions: [aRes, vRes]
            };
        }

        if (/\b(dashboard|panel)\b/.test(norm)) {
            const vRes = await ToolRegistry.execute('set_view', { view: 'dashboard' });
            return {
                mode: 'mock-local',
                voiceCategory: 'task_completed',
                reply: 'Dashboard abierto.',
                actions: [vRes]
            };
        }

        if (/\b(que tengo para hoy|agenda|eventos|resumen)\b/.test(norm)) {
            const sum = await ToolRegistry.execute('get_dashboard_summary');
            const vRes = await ToolRegistry.execute('set_view', { view: 'dashboard', filter: 'today' });
            const evCount = sum.result.todayEvents.length;
            const tCount = sum.result.tasksStats.pendingCount;
            return {
                mode: 'mock-local',
                voiceCategory: 'confirmations',
                reply: `Para hoy tenés ${evCount} evento(s) y ${tCount} tarea(s) pendiente(s).`,
                actions: [sum, vRes]
            };
        }

        if (/\b(clima|tiempo|temperatura|pronostico)\b/.test(norm)) {
            const wRes = await ToolRegistry.execute('get_weather');
            const vRes = await ToolRegistry.execute('set_view', { view: 'weather' });
            const w = wRes.result;
            let msg = 'Panel del clima abierto. Todavía no configuraste una ubicación.';
            if (w.status === 'ready' && w.data) {
                msg = `Clima en ${w.config.city}: ${w.data.temperature}°C, ${w.data.condition}.`;
            }
            return {
                mode: 'mock-local',
                voiceCategory: 'confirmations',
                reply: msg,
                actions: [wRes, vRes]
            };
        }

        if (/\b(reloj|pantalla principal|volver|ocultar|inicio)\b/.test(norm)) {
            const vRes = await ToolRegistry.execute('set_view', { view: 'clock' });
            return {
                mode: 'mock-local',
                voiceCategory: 'task_completed',
                reply: 'Volviendo al reloj principal.',
                actions: [vRes]
            };
        }

        return {
            mode: 'mock-local',
            voiceCategory: 'errors',
            reply: `Sin IA externa conectada: no reconocí "${rawInput}".`,
            actions: []
        };
    }

    /**
     * Calls Ollama server (Vercel proxy or remote/local Ollama) with JSON-schema tools.
     * Supports both native `/api/chat` and OpenAI-compatible `/v1/chat/completions`.
     */
    async function runOllama(rawInput) {
        const url = resolveOllamaUrl(config.endpoint);
        const toolsPayload = ToolRegistry.listSchemas().map(t => ({
            type: 'function',
            function: {
                name: t.name,
                description: t.description,
                parameters: t.parameters
            }
        }));

        const headers = { 'Content-Type': 'application/json' };
        if (config.apiKey) {
            headers.Authorization = `Bearer ${config.apiKey}`;
        }

        const systemPrompt = [
            'Sos COMMANDER, el asistente de escritorio AUREL en español rioplatense.',
            'Respondé breve y ejecutá las herramientas necesarias mediante tool calls.',
            'Si abrís o modificás un módulo (timer, pomodoro, alarms, tasks, weather, dashboard), llamá también a set_view para mostrarlo en pantalla.',
            `Contexto actual: ${buildLiveContext()}`
        ].join('\n');

        const res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                model: config.model,
                stream: false,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: rawInput }
                ],
                tools: toolsPayload
            })
        });

        if (!res.ok) throw new Error(`HTTP ${res.status} desde Ollama`);
        const json = await res.json();

        // Normalize native /api/chat (`json.message`) vs OpenAI-compat (`json.choices[0].message`)
        const msg = json.message || json.choices?.[0]?.message || {};
        const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
        const actions = [];

        for (const call of toolCalls) {
            const fnName = call.function?.name;
            const fnArgs = call.function?.arguments || {};
            if (fnName) {
                actions.push(await ToolRegistry.execute(fnName, fnArgs));
            }
        }

        const hasAction = actions.some(a => a.ok && a.tool !== 'get_datetime');
        return {
            mode: 'ollama',
            voiceCategory: actions.some(a => !a.ok) ? 'errors' : (hasAction ? 'task_completed' : 'confirmations'),
            reply: (msg.content && msg.content.trim())
                || (actions.length ? 'Listo.' : 'No recibí respuesta de Ollama.'),
            actions
        };
    }

    async function testConnection() {
        const status = getStatus();
        if (!status.llmConnected) {
            return { ok: false, message: 'Configurá la URL de Ollama (Vercel) y el modelo.' };
        }
        const url = resolveOllamaUrl(config.endpoint);
        const headers = { 'Content-Type': 'application/json' };
        if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

        const res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                model: config.model,
                stream: false,
                messages: [{ role: 'user', content: 'Respondé solo OK.' }]
            })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const text = json.message?.content || json.choices?.[0]?.message?.content || 'OK';
        return { ok: true, message: `Conectado a ${config.model}: ${text.trim().slice(0, 40)}` };
    }

    async function processCommand(rawInput) {
        const text = String(rawInput || '').trim();
        if (!text) return null;

        EventBus.emit('agent:processing', { input: text, status: getStatus() });

        try {
            const status = getStatus();
            const result = status.llmConnected
                ? await runOllama(text)
                : await runMockLocal(text);

            EventBus.emit('agent:response', result);
            return result;
        } catch (err) {
            const errResult = {
                mode: getStatus().mode,
                voiceCategory: 'errors',
                reply: `Error Ollama: ${err.message}`,
                actions: []
            };
            EventBus.emit('agent:response', errResult);
            return errResult;
        }
    }

    return {
        init,
        processCommand,
        testConnection,
        resolveOllamaUrl,
        getStatus,
        updateConfig
    };
})();

window.AgentService = AgentService;
