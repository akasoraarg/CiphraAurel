/**
 * CIPHRA AUREL — WIDGET MANAGER
 * Dynamic view/panel router inside #stage (800×480) without rebuilding the clock or canvas.
 * Handles:
 *   - View switching (clock | dashboard | timer | alarms | pomodoro | tasks | weather)
 *   - Persistent top nav + privacy/mic status pill + manual Commander command input
 *   - Alert overlays (Ringing Alarm, Finished Timer, Toast confirmations, Privacy Consent modal)
 */

const WidgetManager = (() => {
    let viewLayerEl = null;
    let viewContentEl = null;
    let toastEl = null;
    let alertBannerEl = null;
    let privacyModalEl = null;
    let toastTimer = null;
    let activeViewMeta = {};

    const VIEW_COMPONENTS = {
        dashboard: () => window.DashboardView,
        timer: () => window.TimerView,
        alarms: () => window.AlarmView,
        pomodoro: () => window.PomodoroView,
        tasks: () => window.TasksView,
        weather: () => window.WeatherView
    };

    function init() {
        viewLayerEl = document.getElementById('view-layer');
        viewContentEl = document.getElementById('view-content');
        toastEl = document.getElementById('aurel-toast');
        alertBannerEl = document.getElementById('aurel-alert-banner');
        privacyModalEl = document.getElementById('privacy-modal');

        bindNavEvents();
        bindBusEvents();
        renderCurrentView();
        updateHeaderStatus();
    }

    function bindNavEvents() {
        document.querySelectorAll('[data-view-btn]').forEach(btn => {
            btn.addEventListener('click', () => {
                StateManager.setView(btn.dataset.viewBtn);
            });
        });

        // Touch/tap on the pure Clock opens Dashboard (Waveshare touchscreen navigation)
        document.getElementById('group')?.addEventListener('click', () => {
            if (StateManager.getView() === 'clock') {
                StateManager.setView('dashboard');
            }
        });

        document.getElementById('btn-mic-privacy')?.addEventListener('click', () => {
            openPrivacyModal();
        });

        document.getElementById('commander-cmd-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const input = e.target.querySelector('input');
            const text = input?.value.trim();
            if (!text) return;
            input.value = '';
            await AgentService.processCommand(text);
        });
    }

    function bindBusEvents() {
        StateManager.on('viewChanged', ({ to, metadata }) => {
            activeViewMeta = metadata || {};
            renderCurrentView();
        });

        StateManager.on('stateChanged', () => updateHeaderStatus());
        EventBus.on('audio:statusChanged', () => updateHeaderStatus());
        EventBus.on('voice:statusChange', () => updateHeaderStatus());
        EventBus.on('agent:statusChanged', () => updateHeaderStatus());

        // Refresh active view when relevant data changes
        EventBus.on('timer:updated', () => {
            updateClockCornerBadges();
            if (StateManager.getView() === 'timer' || StateManager.getView() === 'dashboard') {
                renderCurrentView();
            }
        });
        EventBus.on('pomodoro:updated', () => {
            updateClockCornerBadges();
            if (StateManager.getView() === 'pomodoro' || StateManager.getView() === 'dashboard') {
                renderCurrentView();
            }
        });
        EventBus.on('alarms:updated', () => {
            if (StateManager.getView() === 'alarms' || StateManager.getView() === 'dashboard') {
                renderCurrentView();
            }
        });
        EventBus.on('tasks:updated', () => {
            if (StateManager.getView() === 'tasks' || StateManager.getView() === 'dashboard') {
                renderCurrentView();
            }
        });
        EventBus.on('calendar:updated', () => {
            if (StateManager.getView() === 'dashboard') renderCurrentView();
        });
        EventBus.on('weather:updated', () => {
            if (StateManager.getView() === 'weather' || StateManager.getView() === 'dashboard') {
                renderCurrentView();
            }
        });

        // Visual confirmations & alerts
        EventBus.on('tasks:completed', ({ task }) => {
            showToast(`✓ Tarea completada: ${task.title}`);
            VoiceEngine.playAlert('complete');
            VoiceEngine.playRandomTaskCompleted();
        });

        EventBus.on('timer:finished', (snap) => {
            VoiceEngine.playAlert('timer');
            showAlertBanner(`⏱ Temporizador finalizado (${snap.label})`, [
                { label: 'ACEPTAR', primary: true, action: () => TimerService.dismissAlert() }
            ]);
        });

        EventBus.on('pomodoro:phaseCompleted', ({ finishedPhase, nextPhase, snapshot }) => {
            VoiceEngine.playAlert('pomodoro');
            showToast(`🍅 Fase "${PomodoroService.PHASE_LABELS[finishedPhase]}" completada → Siguiente: ${PomodoroService.PHASE_LABELS[nextPhase]} (Ciclos: ${snapshot.todayCycles})`);
        });

        EventBus.on('alarm:ringing', (alarm) => {
            VoiceEngine.startAlarmLoop();
            showAlertBanner(`⏰ ALARMA ${AurelUtils.pad2(alarm.hour)}:${AurelUtils.pad2(alarm.minute)} — ${alarm.name}`, [
                { label: 'POSPONER 5 MIN', primary: false, action: () => { VoiceEngine.stopAlarmLoop(); AlarmService.snoozeRinging(5); } },
                { label: 'DETENER', primary: true, action: () => { VoiceEngine.stopAlarmLoop(); AlarmService.dismissRinging(); } }
            ]);
        });

        EventBus.on('alarm:dismissed', () => {
            VoiceEngine.stopAlarmLoop();
            hideAlertBanner();
        });

        EventBus.on('agent:response', (res) => {
            if (res?.reply) showToast(`COMMANDER: ${res.reply}`, 4200);
            if (res?.voiceCategory) {
                VoiceEngine.playCategory(res.voiceCategory, {
                    queue: AgentService.getStatus().llmConnected
                });
            }
        });
    }

    function renderCurrentView() {
        const view = StateManager.getView();
        const isClock = view === 'clock';

        if (viewLayerEl) {
            viewLayerEl.classList.toggle('active', !isClock);
        }

        document.querySelectorAll('[data-view-btn]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.viewBtn === view);
        });

        if (!isClock && viewContentEl) {
            const compFactory = VIEW_COMPONENTS[view];
            const comp = compFactory ? compFactory() : null;
            if (comp && typeof comp.render === 'function') {
                comp.render(viewContentEl, activeViewMeta);
            }
        }
        updateClockCornerBadges();
    }

    function updateClockCornerBadges() {
        const badgeEl = document.getElementById('clock-active-badge');
        if (!badgeEl) return;
        const t = TimerService.getSnapshot();
        const p = PomodoroService.getSnapshot();
        const parts = [];
        if (t.status === 'running' || t.status === 'paused') parts.push(`⏱ ${t.formatted}`);
        if (p.status === 'running' || p.status === 'paused') parts.push(`🍅 ${p.formatted}`);
        badgeEl.textContent = parts.join(' · ');
        badgeEl.style.display = parts.length ? 'inline-flex' : 'none';
    }

    function updateHeaderStatus() {
        const miniClock = document.getElementById('nav-mini-clock');
        if (miniClock) {
            const d = new Date();
            miniClock.textContent = `${AurelUtils.pad2(d.getHours())}:${AurelUtils.pad2(d.getMinutes())}`;
        }

        const micBtn = document.getElementById('btn-mic-privacy');
        const clockMicBtn = document.getElementById('btn-clock-mic');
        const micActive = AudioCapture.isActive();
        const srActive = WakeWordDetector.isRunning();

        const label = micActive
            ? (srActive ? 'MIC + VOZ' : 'MIC LOCAL')
            : (AudioCapture.isMuted() ? 'MIC MUTE' : 'MIC OFF');

        if (micBtn) {
            micBtn.textContent = label;
            micBtn.classList.toggle('is-on', micActive);
        }
        if (clockMicBtn) {
            clockMicBtn.textContent = label;
            clockMicBtn.classList.toggle('is-on', micActive);
        }
    }

    function showToast(message, durationMs = 3400) {
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.classList.add('visible');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('visible'), durationMs);
    }

    function showAlertBanner(text, buttons = []) {
        if (!alertBannerEl) return;
        alertBannerEl.innerHTML = `
            <span class="alert-text">${AurelUtils.escapeHtml(text)}</span>
            <div class="alert-actions"></div>
        `;
        const actionsEl = alertBannerEl.querySelector('.alert-actions');
        buttons.forEach(b => {
            const btn = document.createElement('button');
            btn.className = b.primary ? 'btn-accent' : 'btn-ghost';
            btn.textContent = b.label;
            btn.addEventListener('click', () => {
                b.action?.();
                hideAlertBanner();
            });
            actionsEl.appendChild(btn);
        });
        alertBannerEl.classList.add('visible');
    }

    function hideAlertBanner() {
        alertBannerEl?.classList.remove('visible');
    }

    function openPrivacyModal() {
        if (!privacyModalEl) return;
        const consent = WakeWordDetector.hasSpeechConsent();
        const micActive = AudioCapture.isActive();
        const agentStatus = AgentService.getStatus();
        const profile = StorageService.get('user_profile', {
            name: 'BENJAMÍN BORACCO',
            initials: 'BS'
        });

        privacyModalEl.innerHTML = `
            <div class="modal-box">
                <div class="card-head">
                    <span class="card-title">SETTINGS — PRIVACIDAD, PERFIL & AGENTE</span>
                    <button class="btn-mini" id="priv-close">CERRAR</button>
                </div>
                <p class="modal-note">
                    <b>Micrófono local:</b> Web Audio analiza frecuencias solo en RAM para el visualizador. Nunca graba ni guarda audio.<br>
                    <b>Reconocimiento de voz (Web Speech API):</b> en Chrome/Safari el navegador envía audio a servidores de Google/Apple para transcribir "Hey Commander" y comandos.
                </p>
                <div class="controls-row">
                    <button class="btn-ghost" id="priv-toggle-mic">${micActive ? 'DESACTIVAR MICRÓFONO' : 'ACTIVAR MICRÓFONO LOCAL'}</button>
                    <button class="btn-accent" id="priv-toggle-sr">${consent ? 'REVOCAR VOZ EXTERNA' : 'AUTORIZAR VOZ (WEB SPEECH)'}</button>
                </div>
                <hr class="modal-sep" />
                <form id="profile-cfg-form" class="form-row">
                    <input type="text" name="name" placeholder="Nombre en Dashboard" value="${AurelUtils.escapeHtml(profile.name)}" maxlength="30" />
                    <input type="text" name="initials" placeholder="Iniciales" value="${AurelUtils.escapeHtml(profile.initials)}" maxlength="2" style="max-width:74px;text-align:center" />
                    <button type="submit" class="btn-ghost" style="max-width:120px">PERFIL</button>
                </form>
                <div class="card-title" style="margin-top:2px">IA / COMMANDER: ${AurelUtils.escapeHtml(agentStatus.label)}</div>
                <form id="llm-cfg-form" class="stack-form">
                    <div class="form-row">
                        <select name="mode" id="llm-mode-select">
                            <option value="mock-local" ${agentStatus.mode === 'mock-local' ? 'selected' : ''}>Modo Mock Local (sin IA)</option>
                            <option value="gemini" ${agentStatus.mode === 'gemini' ? 'selected' : ''}>Gemini (Google AI Studio)</option>
                            <option value="ollama" ${agentStatus.mode === 'ollama' ? 'selected' : ''}>Ollama (Server Vercel / Remoto)</option>
                        </select>
                        <input type="text" name="model" placeholder="Modelo (ej: gemini-2.0-flash)" value="${AurelUtils.escapeHtml(agentStatus.model || 'gemini-2.0-flash')}" />
                    </div>
                    <div class="form-row" id="llm-row-apikey">
                        <input type="password" name="apiKey" placeholder="Gemini API Key (aistudio.google.com/app/apikey)" />
                    </div>
                    <div class="form-row" id="llm-row-endpoint" style="display:none">
                        <input type="url" name="endpoint" placeholder="URL Server Ollama (ej: https://mi-ollama.vercel.app)" value="${AurelUtils.escapeHtml(agentStatus.endpoint || '')}" />
                    </div>
                    <div class="form-row">
                        <button type="button" class="btn-ghost" id="btn-test-llm" style="max-width:110px">PROBAR</button>
                        <button type="submit" class="btn-accent" style="max-width:110px">GUARDAR</button>
                    </div>
                </form>
            </div>
        `;
        privacyModalEl.classList.add('visible');

        privacyModalEl.querySelector('#priv-close')?.addEventListener('click', () => {
            privacyModalEl.classList.remove('visible');
        });
        privacyModalEl.querySelector('#profile-cfg-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            StorageService.set('user_profile', {
                name: String(fd.get('name') || 'BENJAMÍN BORACCO').trim(),
                initials: String(fd.get('initials') || 'BS').trim().slice(0, 2).toUpperCase()
            });
            renderCurrentView();
            showToast('Perfil actualizado.');
        });
        privacyModalEl.querySelector('#priv-toggle-mic')?.addEventListener('click', async () => {
            if (AudioCapture.isActive()) {
                AudioCapture.stop();
                WakeWordDetector.stop();
            } else {
                const res = await AudioCapture.init();
                if (res.success) AudioAnalyzer.attach(res.audioContext, res.sourceNode);
                if (WakeWordDetector.hasSpeechConsent()) WakeWordDetector.start();
            }
            openPrivacyModal();
        });
        privacyModalEl.querySelector('#priv-toggle-sr')?.addEventListener('click', async () => {
            const next = !WakeWordDetector.hasSpeechConsent();
            WakeWordDetector.setSpeechConsent(next);
            if (next) {
                if (!AudioCapture.isActive()) {
                    const res = await AudioCapture.init();
                    if (res.success) AudioAnalyzer.attach(res.audioContext, res.sourceNode);
                }
                WakeWordDetector.start();
            }
            openPrivacyModal();
        });
        // Show/hide rows depending on selected mode
        const modeSelect = privacyModalEl.querySelector('#llm-mode-select');
        const rowApiKey = privacyModalEl.querySelector('#llm-row-apikey');
        const rowEndpoint = privacyModalEl.querySelector('#llm-row-endpoint');
        function syncModeRows() {
            const m = modeSelect?.value || 'mock-local';
            if (rowApiKey) rowApiKey.style.display = (m === 'gemini') ? '' : 'none';
            if (rowEndpoint) rowEndpoint.style.display = (m === 'ollama') ? '' : 'none';
        }
        // Set initial state based on saved config
        if (modeSelect) {
            syncModeRows();
            modeSelect.addEventListener('change', syncModeRows);
        }

        privacyModalEl.querySelector('#btn-test-llm')?.addEventListener('click', async () => {
            const form = privacyModalEl.querySelector('#llm-cfg-form');
            if (!form) return;
            const fd = new FormData(form);
            const mode = String(fd.get('mode') || 'mock-local');
            AgentService.updateConfig({
                mode,
                model: String(fd.get('model') || 'gemini-2.0-flash').trim(),
                endpoint: String(fd.get('endpoint') || '').trim(),
                apiKey: String(fd.get('apiKey') || '').trim() || undefined
            });
            showToast(`Probando conexión con ${mode === 'gemini' ? 'Gemini' : 'Ollama'}…`);
            try {
                const res = await AgentService.testConnection();
                showToast(res.message, 4500);
            } catch (err) {
                showToast(`Error conexión: ${err.message}`, 4500);
            }
        });
        privacyModalEl.querySelector('#llm-cfg-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const mode = String(fd.get('mode') || 'mock-local');
            const model = String(fd.get('model') || 'gemini-2.0-flash').trim();
            const endpoint = String(fd.get('endpoint') || '').trim();
            const apiKey = String(fd.get('apiKey') || '').trim();
            const nextCfg = { mode, model, endpoint };
            if (apiKey) nextCfg.apiKey = apiKey;
            // Fallback to mock-local if required fields are missing
            if (mode === 'gemini' && !apiKey && !AgentService.getStatus().hasApiKey) nextCfg.mode = 'mock-local';
            if (mode === 'ollama' && !endpoint) nextCfg.mode = 'mock-local';
            AgentService.updateConfig(nextCfg);
            const labels = { gemini: `Gemini (${model})`, ollama: `Ollama (${model})`, 'mock-local': 'Modo Mock Local' };
            showToast(`${labels[nextCfg.mode] || 'Modo Mock'} configurado.`);
            privacyModalEl.classList.remove('visible');
        });
    }

    setInterval(updateHeaderStatus, 5000);

    return {
        init,
        renderCurrentView,
        showToast,
        openPrivacyModal
    };
})();

window.WidgetManager = WidgetManager;
