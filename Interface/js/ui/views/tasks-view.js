/**
 * CIPHRA AUREL — TASKS VIEW
 * Pending & Completed tasks, priority, due date, edit/delete, and simple stats.
 */

const TasksView = (() => {
    let activeTab = 'pending'; // 'pending' | 'completed'
    let editingId = null;

    function render(container, meta = {}) {
        if (meta.filter === 'completed') activeTab = 'completed';
        else if (meta.filter === 'pending') activeTab = 'pending';

        const stats = TaskService.getStats();
        const list = activeTab === 'completed' ? TaskService.getCompleted() : TaskService.getPending();
        const editing = editingId ? TaskService.getAll().find(t => t.id === editingId) : null;

        container.innerHTML = `
            <div class="view-grid view-grid-split">
                <div class="aurel-card">
                    <div class="card-head">
                        <div class="tab-group">
                            <button class="btn-mini ${activeTab === 'pending' ? 'is-on' : ''}" data-tab="pending">PENDIENTES (${stats.pendingCount})</button>
                            <button class="btn-mini ${activeTab === 'completed' ? 'is-on' : ''}" data-tab="completed">COMPLETADAS (${stats.completedCount})</button>
                        </div>
                        <span class="card-tag">${stats.completionRate}%</span>
                    </div>

                    ${list.length === 0
                        ? `<div class="empty-msg">No hay tareas ${activeTab === 'completed' ? 'completadas' : 'pendientes'}.</div>`
                        : `<ul class="scroll-list">
                            ${list.map(t => `
                                <li class="list-row ${t.completed ? 'is-done' : ''}">
                                    <div class="row-main">
                                        <button class="chk-btn" data-toggle-task="${t.id}">${t.completed ? '✓' : '○'}</button>
                                        <div>
                                            <div class="row-title">${AurelUtils.escapeHtml(t.title)}</div>
                                            <div class="row-sub">
                                                <span class="prio-dot prio-${t.priority}">${t.priority.toUpperCase()}</span>
                                                ${t.dueDate ? ` · VENCE ${t.dueDate}` : ''}
                                            </div>
                                        </div>
                                    </div>
                                    <div class="row-actions">
                                        ${!t.completed ? `<button class="btn-mini" data-edit-task="${t.id}">EDIT</button>` : ''}
                                        <button class="del-mini" data-del-task="${t.id}">×</button>
                                    </div>
                                </li>
                            `).join('')}
                        </ul>`
                    }
                    ${activeTab === 'completed' && stats.completedCount > 0
                        ? `<button class="btn-ghost btn-sm" id="tsk-clear-done">LIMPIAR COMPLETADAS</button>`
                        : ''
                    }
                </div>

                <div class="aurel-card">
                    <div class="card-head">
                        <span class="card-title">${editing ? 'EDITAR TAREA' : 'NUEVA TAREA'}</span>
                        ${editing ? `<button class="btn-mini" id="tsk-cancel-edit">CANCELAR</button>` : ''}
                    </div>
                    <form id="tsk-form" class="stack-form">
                        <input type="text" name="title" placeholder="Descripción de la tarea..." value="${editing ? AurelUtils.escapeHtml(editing.title) : ''}" maxlength="64" required />
                        <div class="form-row">
                            <select name="priority">
                                <option value="alta" ${editing?.priority === 'alta' ? 'selected' : ''}>Prioridad Alta</option>
                                <option value="media" ${(!editing || editing?.priority === 'media') ? 'selected' : ''}>Prioridad Media</option>
                                <option value="baja" ${editing?.priority === 'baja' ? 'selected' : ''}>Prioridad Baja</option>
                            </select>
                            <input type="date" name="dueDate" value="${editing?.dueDate || ''}" />
                        </div>
                        <button type="submit" class="btn-accent">${editing ? 'GUARDAR' : 'AGREGAR TAREA'}</button>
                    </form>

                    <div class="stats-box">
                        <div><span>Hoy completadas:</span><b>${stats.completedToday}</b></div>
                        <div><span>Alta prioridad pend.:</span><b>${stats.highPriorityPending}</b></div>
                        <div><span>Progreso total:</span><b>${stats.completionRate}%</b></div>
                    </div>
                </div>
            </div>
        `;

        container.querySelectorAll('[data-tab]').forEach(b => {
            b.addEventListener('click', () => {
                activeTab = b.dataset.tab;
                render(container);
            });
        });
        container.querySelectorAll('[data-toggle-task]').forEach(b => {
            b.addEventListener('click', () => TaskService.toggleComplete(b.dataset.toggleTask));
        });
        container.querySelectorAll('[data-del-task]').forEach(b => {
            b.addEventListener('click', () => {
                if (editingId === b.dataset.delTask) editingId = null;
                TaskService.remove(b.dataset.delTask);
            });
        });
        container.querySelectorAll('[data-edit-task]').forEach(b => {
            b.addEventListener('click', () => {
                editingId = b.dataset.editTask;
                render(container);
            });
        });
        container.querySelector('#tsk-cancel-edit')?.addEventListener('click', () => {
            editingId = null;
            render(container);
        });
        container.querySelector('#tsk-clear-done')?.addEventListener('click', () => {
            TaskService.clearCompleted();
        });

        container.querySelector('#tsk-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const title = fd.get('title');
            const priority = fd.get('priority');
            const dueDate = fd.get('dueDate') || null;
            if (editingId) {
                TaskService.update(editingId, { title, priority, dueDate });
                editingId = null;
            } else {
                TaskService.create({ title, priority, dueDate });
            }
        });
    }

    return { render };
})();

window.TasksView = TasksView;
