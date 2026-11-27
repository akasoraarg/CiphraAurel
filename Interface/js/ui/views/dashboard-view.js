/**
 * CIPHRA AUREL — DASHBOARD VIEW (FIGMA BENTO REFERENCE)
 * 800×480 Bento Grid matching the Figma mockup:
 *   - Top-Left (#DCDCDC): TEMP (Weather status or '+')
 *   - Top-Center (#FFD84A): TO DO (Pending tasks or '+')
 *   - Bottom-Left (#2B2B2B): Live 7-segment mini clock + active Timer/Pomodoro/Alarm pill
 *   - Bottom-Center (#DCDCDC): AGENTS (Agent status + quick module launchers)
 *   - Right Sidebar (#2B2B2B): Avatar (#CE84DB 'BS'), Name, and SETTINGS pill
 */

const DashboardView = (() => {
    const MAP = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
    const SEGS = [
        'M 18.5 8 L 26.5 0 L 64.5 0 L 72.5 8 L 64.5 16 L 26.5 16 Z',
        'M 83 2 L 91 10 L 91 63 L 83 71 L 75 63 L 75 10 Z',
        'M 83 79 L 91 87 L 91 140 L 83 148 L 75 140 L 75 87 Z',
        'M 18.5 142 L 26.5 134 L 64.5 134 L 72.5 142 L 64.5 150 L 26.5 150 Z',
        'M 8 79 L 16 87 L 16 140 L 8 148 L 0 140 L 0 87 Z',
        'M 8 2 L 16 10 L 16 63 L 8 71 L 0 63 L 0 10 Z',
        'M 18.5 75 L 26.5 67 L 64.5 67 L 72.5 75 L 64.5 83 L 26.5 83 Z'
    ];

    function miniDigitSvg(digit) {
        const lit = MAP[digit] || '';
        const paths = SEGS.map((d, i) =>
            lit.includes('abcdefg'[i]) ? `<path d="${d}" fill="#D4D4D4"/>` : ''
        ).join('');
        return `<svg viewBox="0 0 91 150" class="bento-seg-svg">${paths}</svg>`;
    }

    function renderMiniClockSvg() {
        const d = new Date();
        const hh = AurelUtils.pad2(d.getHours());
        const mm = AurelUtils.pad2(d.getMinutes());
        return `
            <div class="bento-clock-wrap">
                ${miniDigitSvg(Number(hh[0]))}
                ${miniDigitSvg(Number(hh[1]))}
                <div class="bento-colon"><i></i><i></i></div>
                ${miniDigitSvg(Number(mm[0]))}
                ${miniDigitSvg(Number(mm[1]))}
            </div>
        `;
    }

    function render(container, meta = {}) {
        const timer = TimerService.getSnapshot();
        const pomo = PomodoroService.getSnapshot();
        const nextAlarm = AlarmService.getNextAlarm();
        const pendingTasks = TaskService.getPending().slice(0, 3);
        const taskStats = TaskService.getStats();
        const todayEvents = CalendarService.getTodayEvents();
        const weather = WeatherService.getSnapshot();
        const agentStatus = AgentService.getStatus();
        const profile = StorageService.get('user_profile', {
            name: 'BENJAMÍN BORACCO',
            initials: 'BS'
        });

        const showTodayFocus = meta.filter === 'today';

        container.innerHTML = `
            <div class="figma-bento">
                <div class="bento-main">
                    <!-- Top-Left: TEMP (Weather) -->
                    <button class="bento-tile bento-light bento-temp" data-nav="weather" title="Abrir Clima">
                        <span class="bento-label-dark">TEMP</span>
                        ${weather.status === 'ready' && weather.data
                            ? `<div class="bento-temp-val">${Math.round(weather.data.temperature)}°</div>
                               <div class="bento-sub-dark">${AurelUtils.escapeHtml(weather.config?.city || '')}</div>`
                            : `<span class="bento-plus">+</span>`
                        }
                    </button>

                    <!-- Top-Center: TO DO (Tasks / Today) -->
                    <div class="bento-tile bento-yellow bento-todo">
                        <div class="bento-head-row">
                            <button class="bento-label-btn" data-nav="tasks">${showTodayFocus ? 'HOY' : 'TO DO'} (${taskStats.pendingCount})</button>
                            <button class="bento-icon-plus" data-nav="tasks" title="Agregar o ver tareas">+</button>
                        </div>
                        ${pendingTasks.length === 0 && (!showTodayFocus || todayEvents.length === 0)
                            ? `<button class="bento-plus-center" data-nav="tasks" title="Crear tarea">+</button>`
                            : `<ul class="bento-todo-list">
                                ${pendingTasks.map(t => `
                                    <li class="bento-todo-item">
                                        <button class="bento-chk" data-complete-task="${t.id}" title="Completar">○</button>
                                        <span class="bento-todo-txt">${AurelUtils.escapeHtml(t.title)}</span>
                                    </li>
                                `).join('')}
                                ${showTodayFocus ? todayEvents.slice(0, 2).map(ev => `
                                    <li class="bento-todo-item">
                                        <span class="bento-ev-time">${AurelUtils.escapeHtml(ev.time)}</span>
                                        <span class="bento-todo-txt">${AurelUtils.escapeHtml(ev.title)}</span>
                                    </li>
                                `).join('') : ''}
                            </ul>`
                        }
                    </div>

                    <!-- Bottom-Left: 7-Segment Clock + Active Timer/Pomo/Alarm -->
                    <div class="bento-tile bento-dark bento-clock-tile" data-nav="clock" title="Volver al Reloj principal">
                        ${renderMiniClockSvg()}
                        <div class="bento-clock-badges">
                            ${timer.status !== 'idle' ? `<span class="bento-mini-badge">⏱ ${timer.formatted}</span>` : ''}
                            ${pomo.status !== 'idle' ? `<span class="bento-mini-badge">🍅 ${pomo.formatted}</span>` : ''}
                            ${nextAlarm ? `<span class="bento-mini-badge">⏰ ${nextAlarm.timeStr}</span>` : ''}
                        </div>
                    </div>

                    <!-- Bottom-Center: AGENTS (GitHub AI Agents — pendiente de configurar) -->
                    <button class="bento-tile bento-light bento-agents" id="bento-github-agents" title="GitHub AI Agents (próximamente)">
                        <span class="bento-label-dark">AGENTS</span>
                        <span class="bento-plus">+</span>
                        <span class="bento-sub-dark">GITHUB · PRÓX.</span>
                    </button>
                </div>

                <!-- Right Full-Height Profile & Settings Sidebar -->
                <aside class="bento-tile bento-dark bento-sidebar">
                    <div class="bento-avatar">${AurelUtils.escapeHtml((profile.initials || 'BS').slice(0, 2).toUpperCase())}</div>
                    <div class="bento-username">${AurelUtils.escapeHtml(profile.name || 'BENJAMÍN BORACCO')}</div>
                    <div class="bento-mic-pill">${AudioCapture.isActive() ? '● MIC LOCAL' : '○ MIC OFF'}</div>
                    <button class="bento-settings-btn" id="bento-open-settings">SETTINGS</button>
                </aside>
            </div>
        `;

        container.querySelectorAll('[data-nav]').forEach(el => {
            el.addEventListener('click', (e) => {
                if (e.target.closest('[data-complete-task]')) return;
                StateManager.setView(el.dataset.nav);
            });
        });

        container.querySelectorAll('[data-complete-task]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                TaskService.toggleComplete(btn.dataset.completeTask);
            });
        });

        container.querySelector('#bento-open-settings')?.addEventListener('click', () => {
            WidgetManager.openPrivacyModal();
        });
        container.querySelector('#bento-github-agents')?.addEventListener('click', () => {
            WidgetManager.showToast('GitHub AI Agents: se configurará en la próxima etapa.');
        });
    }

    return { render };
})();

window.DashboardView = DashboardView;
