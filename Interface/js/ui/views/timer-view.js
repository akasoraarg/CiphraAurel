/**
 * CIPHRA AUREL — TIMER VIEW
 * Configurable H:M:S countdown timer, presets, and persistent controls.
 */

const TimerView = (() => {
    function render(container) {
        const snap = TimerService.getSnapshot();
        const totalSec = Math.round(snap.configuredMs / 1000);
        const defH = Math.floor(totalSec / 3600);
        const defM = Math.floor((totalSec % 3600) / 60);
        const defS = totalSec % 60;

        container.innerHTML = `
            <div class="aurel-card single-focus">
                <div class="card-head">
                    <span class="card-title">${AurelUtils.escapeHtml(snap.label.toUpperCase())}</span>
                    <span class="card-tag">${snap.status.toUpperCase()}</span>
                </div>

                <div class="big-countdown">${snap.formatted}</div>
                <div class="progress-track">
                    <div class="progress-fill" style="width:${Math.round(snap.progress * 100)}%"></div>
                </div>

                <div class="controls-row">
                    ${snap.status === 'running'
                        ? `<button class="btn-accent" id="tm-pause">PAUSAR</button>`
                        : snap.status === 'paused'
                            ? `<button class="btn-accent" id="tm-resume">REANUDAR</button>`
                            : `<button class="btn-accent" id="tm-start">INICIAR</button>`
                    }
                    <button class="btn-ghost" id="tm-reset">REINICIAR</button>
                </div>

                <div class="presets-row">
                    <button class="btn-mini" data-preset="60">1 MIN</button>
                    <button class="btn-mini" data-preset="300">5 MIN</button>
                    <button class="btn-mini" data-preset="600">10 MIN</button>
                    <button class="btn-mini" data-preset="1500">25 MIN</button>
                </div>

                <form class="hms-form" id="tm-config-form">
                    <label>H <input type="number" name="h" min="0" max="23" value="${defH}"></label>
                    <label>M <input type="number" name="m" min="0" max="59" value="${defM}"></label>
                    <label>S <input type="number" name="s" min="0" max="59" value="${defS}"></label>
                    <button type="submit" class="btn-ghost">APLICAR</button>
                </form>
            </div>
        `;

        container.querySelector('#tm-start')?.addEventListener('click', () => TimerService.start());
        container.querySelector('#tm-pause')?.addEventListener('click', () => TimerService.pause());
        container.querySelector('#tm-resume')?.addEventListener('click', () => TimerService.resume());
        container.querySelector('#tm-reset')?.addEventListener('click', () => TimerService.reset());

        container.querySelectorAll('[data-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                TimerService.start(Number(btn.dataset.preset));
            });
        });

        container.querySelector('#tm-config-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            TimerService.setDuration(fd.get('h'), fd.get('m'), fd.get('s'));
        });
    }

    return { render };
})();

window.TimerView = TimerView;
