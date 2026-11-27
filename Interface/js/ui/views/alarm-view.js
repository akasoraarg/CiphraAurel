/**
 * CIPHRA AUREL — ALARMS VIEW
 * Create, edit, toggle, and delete alarms with repeat weekdays.
 */

const AlarmView = (() => {
    let editingId = null;

    function render(container) {
        const alarms = AlarmService.getAll();
        const next = AlarmService.getNextAlarm();
        const editing = editingId ? alarms.find(a => a.id === editingId) : null;
        const selectedDays = editing ? editing.days : [];

        container.innerHTML = `
            <div class="view-grid view-grid-split">
                <div class="aurel-card">
                    <div class="card-head">
                        <span class="card-title">ALARMAS (${alarms.length})</span>
                        <span class="card-tag">${next ? `PRÓX: ${next.timeStr} (${next.dayLabel})` : 'SIN PRÓXIMA'}</span>
                    </div>
                    ${alarms.length === 0
                        ? `<div class="empty-msg">No hay alarmas configuradas.</div>`
                        : `<ul class="scroll-list">
                            ${alarms.map(a => `
                                <li class="list-row ${a.enabled ? '' : 'is-off'}">
                                    <div class="row-main">
                                        <span class="alm-time">${a.timeStr}</span>
                                        <div>
                                            <div class="row-title">${AurelUtils.escapeHtml(a.name)}</div>
                                            <div class="row-sub">${a.daysLabel}</div>
                                        </div>
                                    </div>
                                    <div class="row-actions">
                                        <button class="btn-mini ${a.enabled ? 'is-on' : ''}" data-toggle-alm="${a.id}">${a.enabled ? 'ON' : 'OFF'}</button>
                                        <button class="btn-mini" data-edit-alm="${a.id}">EDIT</button>
                                        <button class="del-mini" data-del-alm="${a.id}">×</button>
                                    </div>
                                </li>
                            `).join('')}
                        </ul>`
                    }
                </div>

                <div class="aurel-card">
                    <div class="card-head">
                        <span class="card-title">${editing ? 'EDITAR ALARMA' : 'NUEVA ALARMA'}</span>
                        ${editing ? `<button class="btn-mini" id="alm-cancel-edit">CANCELAR</button>` : ''}
                    </div>
                    <form id="alm-form" class="stack-form">
                        <div class="form-row">
                            <input type="time" name="time" value="${editing ? editing.timeStr : '08:00'}" required />
                            <input type="text" name="name" placeholder="Nombre de alarma" value="${editing ? AurelUtils.escapeHtml(editing.name) : ''}" maxlength="32" />
                        </div>
                        <div class="days-picker">
                            ${AlarmService.DAY_LABELS.map((lbl, idx) => `
                                <label class="day-chip">
                                    <input type="checkbox" name="days" value="${idx}" ${selectedDays.includes(idx) ? 'checked' : ''} />
                                    <span>${lbl[0]}</span>
                                </label>
                            `).join('')}
                        </div>
                        <button type="submit" class="btn-accent">${editing ? 'GUARDAR CAMBIOS' : 'CREAR ALARMA'}</button>
                    </form>
                </div>
            </div>
        `;

        container.querySelectorAll('[data-toggle-alm]').forEach(b => {
            b.addEventListener('click', () => AlarmService.toggle(b.dataset.toggleAlm));
        });
        container.querySelectorAll('[data-del-alm]').forEach(b => {
            b.addEventListener('click', () => {
                if (editingId === b.dataset.delAlm) editingId = null;
                AlarmService.remove(b.dataset.delAlm);
            });
        });
        container.querySelectorAll('[data-edit-alm]').forEach(b => {
            b.addEventListener('click', () => {
                editingId = b.dataset.editAlm;
                render(container);
            });
        });
        container.querySelector('#alm-cancel-edit')?.addEventListener('click', () => {
            editingId = null;
            render(container);
        });

        container.querySelector('#alm-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const [h, m] = String(fd.get('time') || '08:00').split(':').map(Number);
            const days = fd.getAll('days').map(Number);
            const name = fd.get('name') || 'Alarma';

            if (editingId) {
                AlarmService.update(editingId, { hour: h, minute: m, name, days });
                editingId = null;
            } else {
                AlarmService.create({ hour: h, minute: m, name, days, enabled: true });
            }
        });
    }

    return { render };
})();

window.AlarmView = AlarmView;
