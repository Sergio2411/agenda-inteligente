// Shared Application State & Date/Time Utilities

export const state = {
  currentUser: null,
  viewMode: 'day', // 'day' | 'week'
  selectedDate: new Date(),
  weekStartDate: null,
  currentTasks: [],
  completedSet: new Set(),
  weekSchedules: {}, // { [dateStr]: { tasks: [], completedSet: Set } }
  aiChatHistory: [],
  aiLogs: [],
  pendingRolloverTasks: [],
  rolloverDismissed: false,
  currentFocusTaskId: null,
  editingTaskId: null
};

export function getStartOfWeek(d) {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(date.getFullYear(), date.getMonth(), diff);
}

state.weekStartDate = getStartOfWeek(state.selectedDate);

export function getFormattedDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPreviousDateStr(dateStr) {
  const parts = dateStr.split('-');
  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  d.setDate(d.getDate() - 1);
  return getFormattedDate(d);
}

export function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (isNaN(h) || isNaN(min) || h < 0 || h > 24 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function isTeachingRoutineEnabled() {
  if (!state.currentUser) return false;
  return localStorage.getItem(`agenda_teaching_routine_${state.currentUser.uid}`) === 'true';
}

export function setTeachingRoutineEnabled(enabled) {
  if (!state.currentUser) return;
  localStorage.setItem(`agenda_teaching_routine_${state.currentUser.uid}`, enabled ? 'true' : 'false');
}

export function getFixedClassesForDate(dateObj) {
  if (!isTeachingRoutineEnabled()) return [];
  const day = dateObj.getDay();
  if (day === 1 || day === 3 || day === 5) {
    return [{
      id: `fija_clase_${getFormattedDate(dateObj)}`,
      name: "Dictado de Clases 📚",
      hora_inicio: "18:30",
      hora_fin: "20:30",
      duracion_min: 120,
      categoria: "Docencia / Fija",
      es_fija: true,
      estado: "pendiente",
      notas: "🔒 Horario inamovible (Lun/Mié/Vie 6:30 PM - 8:30 PM)"
    }];
  }
  if (day === 2 || day === 4) {
    return [{
      id: `fija_clase_${getFormattedDate(dateObj)}`,
      name: "Dictado de Clases 📚",
      hora_inicio: "18:30",
      hora_fin: "19:30",
      duracion_min: 60,
      categoria: "Docencia / Fija",
      es_fija: true,
      estado: "pendiente",
      notas: "🔒 Horario inamovible (Mar/Jue 6:30 PM - 7:30 PM)"
    }];
  }
  return [];
}

function getRecurringStorageKey() {
  return state.currentUser ? `agenda_recurring_${state.currentUser.uid}` : null;
}

export function getRecurringTemplates() {
  const key = getRecurringStorageKey();
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

export function upsertRecurringTemplate(tpl) {
  const key = getRecurringStorageKey();
  if (!key || !tpl?.recurrenceId) return;
  const list = getRecurringTemplates().filter(t => t.recurrenceId !== tpl.recurrenceId);
  list.push(tpl);
  localStorage.setItem(key, JSON.stringify(list));
}

export function removeRecurringTemplate(recurrenceId) {
  const key = getRecurringStorageKey();
  if (!key || !recurrenceId) return;
  const list = getRecurringTemplates().filter(t => t.recurrenceId !== recurrenceId);
  localStorage.setItem(key, JSON.stringify(list));
}

export function getRecurringTasksForDate(dateObj) {
  const dateStr = getFormattedDate(dateObj);
  const dayOfWeek = dateObj.getDay();
  return getRecurringTemplates()
    .filter(tpl => {
      if (tpl.startDateStr && dateStr < tpl.startDateStr) return false;
      if (tpl.recurrence === 'daily') return true;
      if (tpl.recurrence === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
      if (tpl.recurrence === 'weekly') return dayOfWeek === tpl.dayOfWeek;
      if (tpl.recurrence === 'custom') {
        const days = Array.isArray(tpl.daysOfWeek) ? tpl.daysOfWeek : [];
        return days.includes(dayOfWeek);
      }
      return false;
    })
    .map(tpl => {
      const task = {
        id: `${tpl.recurrenceId}_${dateStr}`,
        recurrenceId: tpl.recurrenceId,
        recurrence: tpl.recurrence,
        es_fija: Boolean(tpl.es_fija),
        name: tpl.name,
        duracion_min: tpl.duracion_min,
        hora_inicio: tpl.hora_inicio,
        hora_fin: tpl.hora_fin,
        categoria: tpl.categoria,
        notas: tpl.notas,
        estado: 'pendiente'
      };
      if (Array.isArray(tpl.daysOfWeek) && tpl.daysOfWeek.length > 0) {
        task.daysOfWeek = tpl.daysOfWeek;
      }
      return task;
    });
}
