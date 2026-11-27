/**
 * CIPHRA AUREL — POMODORO VIEW
 * Configurable focus (25m), short break (5m), long break (15m),
 * phase indicator, progress bar, and completed cycles counter.
 */

const PomodoroView = (() => {
    function render(container) {
        const snap = PomodoroService.getSnapshot();

        container.innerHTML = `
            <div class="aurel-card single-focus">
                <div class="card-head">
                    <span class="card-title">POMODORO — ${snap.phaseLabel}</span>
                    <span class="card-tag">CICLOS HOY: ${snap.todayCycles} · TOTAL: ${snap.completedCycles}</span>
                </div>

                <div class="big-countdown">${snap.formatted}</div>
                <div class="progress-track">
                    <div class="progress-fill" style="width:${Math.round(snap.progress * 100)}%"></div>
                </div>

                <div class="controls-row">
                    ${snap.status === 'running'
                        ? `<button class="btn-accent" id="pomo-pause">PAUSAR</button>`
                        : `<button class="btn-accent" id="pomo-start">${snap.status === 'paused' ? 'REANUDAR' : 'INICIAR'}</button>`
                    }
                    <button class="btn-ghost" id="pomo-skip">SALTAR FASE</button>
                    <button class="btn-ghost" id="pomo-reset">REINICIAR</button>
                </div>

                <form class="hms-form" id="pomo-cfg">
                    <label>FOCO <input type="number" name="focusMin" min="1" max="120" value="${snap.config.focusMin}"></label>
                    <label>CORTO <input type="number" name="shortBreakMin" min="1" max="60" value="${snap.config.shortBreakMin}"></label>
                    <label>LARGO <input type="number" name="longBreakMin" min="1" max="90" value="${snap.config.longBreakMin}"></label>
                    <button type="submit" class="btn-ghost">GUARDAR MIN</button>
                </form>
            </div>
        `;

        container.querySelector('#pomo-start')?.addEventListener('click', () => PomodoroService.start());
        container.querySelector('#pomo-pause')?.addEventListener('click', () => PomodoroService.pause());
        container.querySelector('#pomo-skip')?.addEventListener('click', () => PomodoroService.skipPhase());
        container.querySelector('#pomo-reset')?.addEventListener('click', () => PomodoroService.resetSession());

        container.querySelector('#pomo-cfg')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            PomodoroService.updateConfig({
                focusMin: fd.get('focusMin'),
                shortBreakMin: fd.get('shortBreakMin'),
                longBreakMin: fd.get('longBreakMin')
            });
        });
    }

    return { render };
})();

window.PomodoroView = PomodoroView;
