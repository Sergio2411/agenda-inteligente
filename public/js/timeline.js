// Timeline Rendering, Date Navigation, Task CRUD & Modals

import {
  state,
  getStartOfWeek,
  getFormattedDate,
  parseTimeToMinutes,
  upsertRecurringTemplate,
  removeRecurringTemplate
} from "./state.js";
import {
  playTapSound,
  playCheckSound,
  playUncheckSound
} from "./audio-theme.js";
import {
  loadDateSchedule,
  syncToFirestore,
  loadWeekSchedules,
  unsubscribeWeekSchedules,
  duplicateTasksToDate
} from "./firebase.js";
import { renderWeekView } from "./week-view.js";
import { escapeHtml, showToast, showConfirmModal } from "./ui-helpers.js";

const CAT_META = {
  'Hogar': { badge: 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border-emerald-500/30', bar: 'bg-emerald-500', icon: '🏡' },
  'Doméstico': { badge: 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border-emerald-500/30', bar: 'bg-emerald-500', icon: '🧹' },
  'Sistema / PC': { badge: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30', bar: 'bg-cyan-500', icon: '💻' },
  'Salud': { badge: 'bg-rose-500/15 text-rose-500 dark:text-rose-400 border-rose-500/30', bar: 'bg-rose-500', icon: '🩺' },
  'Salud / Personal': { badge: 'bg-rose-500/15 text-rose-500 dark:text-rose-400 border-rose-500/30', bar: 'bg-rose-500', icon: '❤️' },
  'Académico': { badge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30', bar: 'bg-blue-500', icon: '📝' },
  'Docencia / Fija': { badge: 'bg-sky-500/20 text-sky-600 dark:text-sky-300 border-sky-500/40 font-semibold', bar: 'bg-sky-500', icon: '🔒' },
  'Dev': { badge: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30', bar: 'bg-cyan-500', icon: '⚡' },
  'Multimedia': { badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30', bar: 'bg-amber-500', icon: '🎬' },
  'Personal': { badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30', bar: 'bg-sky-500', icon: '✨' },
  'Familiar': { badge: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30', bar: 'bg-orange-500', icon: '🍲' },
  'Traslado': { badge: 'bg-slate-500/15 text-slate-500 dark:text-slate-400 border-slate-500/30', bar: 'bg-slate-400', icon: '🚶' },
  'Pareja ❤️': { badge: 'bg-rose-500/20 text-rose-500 dark:text-rose-400 border-rose-500/40', bar: 'bg-rose-500', icon: '💖' }
};
const DEFAULT_CAT = { badge: 'bg-slate-500/15 text-slate-500 dark:text-slate-300 border-slate-500/30', bar: 'bg-sky-500', icon: '📌' };

export function renderDateStrip() {
  const container = document.getElementById('date-strip-container');
  if (!container) return;
  container.innerHTML = '';

  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  const monthLabel = document.getElementById('calendar-month-label');
  if (monthLabel) {
    monthLabel.innerText = `${monthNames[state.selectedDate.getMonth()]} ${state.selectedDate.getFullYear()}`;
  }

  for (let i = 0; i < 7; i++) {
    const d = new Date(state.weekStartDate);
    d.setDate(state.weekStartDate.getDate() + i);

    const isSelected = getFormattedDate(d) === getFormattedDate(state.selectedDate);
    const isToday = getFormattedDate(d) === getFormattedDate(new Date());

    const pill = document.createElement('button');
    pill.onclick = () => selectDate(d);
    pill.className = `py-2 px-1 rounded-xl flex flex-col items-center justify-center border-[1.5px] cursor-pointer relative ${
      isSelected
        ? 'bg-sky-500 text-white border-sky-400 shadow-sm'
        : (isToday
            ? 'surface-card !border-sky-400/60 hover:opacity-85'
            : 'surface-card hover:opacity-85')
    }`;

    const textSecCls = isSelected ? 'text-sky-100' : '';
    const textMainCls = isSelected ? 'text-white' : '';
    pill.innerHTML = `
      <span class="text-[10px] uppercase font-semibold tracking-wider ${textSecCls}" ${!isSelected ? 'style="color: var(--text-secondary);"' : ''}>${dayNames[d.getDay()]}</span>
      <span class="text-sm font-bold mt-0.5 tabular-nums ${textMainCls}" ${!isSelected ? 'style="color: var(--text-primary);"' : ''}>${d.getDate()}</span>
      <div class="flex items-center gap-1 mt-1 h-1.5">
        ${isToday ? `<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-cyan-200' : 'bg-emerald-400'}" title="Hoy"></span>` : ''}
      </div>
    `;
    container.appendChild(pill);
  }
}

export function refreshWeekView() {
  if (state.viewMode !== 'week') return;
  renderWeekView({
    onSelectDay: (d) => {
      state.selectedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      state.weekStartDate = getStartOfWeek(state.selectedDate);
      setViewMode('day');
    },
    onOpenAddForDate: (d, hourStr) => {
      state.selectedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      state.weekStartDate = getStartOfWeek(state.selectedDate);
      loadDateSchedule(getFormattedDate(state.selectedDate));
      openAddTaskModal(hourStr);
    },
    onEditEvent: (d, taskId) => {
      state.selectedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      state.weekStartDate = getStartOfWeek(state.selectedDate);
      const dayEntry = state.weekSchedules[getFormattedDate(state.selectedDate)];
      if (dayEntry) {
        state.currentTasks = [...(dayEntry.tasks || [])];
        state.completedSet = new Set(dayEntry.completedSet || []);
      }
      loadDateSchedule(getFormattedDate(state.selectedDate));
      openEditEventModal(taskId);
    }
  });
  updateStickyDayHeader();
}

export function setViewMode(mode) {
  playTapSound();
  state.viewMode = mode === 'week' ? 'week' : 'day';
  const dayContainer = document.getElementById('daily-timeline-container');
  const weekContainer = document.getElementById('weekly-timeline-container');
  const btnDay = document.getElementById('view-btn-day');
  const btnWeek = document.getElementById('view-btn-week');
  const weekNav = document.getElementById('sticky-week-nav');
  const filterBar = document.getElementById('timeline-filter-bar');

  if (state.viewMode === 'week') {
    dayContainer?.classList.add('hidden');
    filterBar?.classList.add('hidden');
    weekContainer?.classList.remove('hidden');
    weekNav?.classList.remove('hidden');
    weekNav?.classList.add('flex');
    btnWeek?.classList.add('bg-sky-500', 'text-white');
    btnWeek?.style.removeProperty('color');
    btnDay?.classList.remove('bg-sky-500', 'text-white');
    if (btnDay) btnDay.style.color = 'var(--text-secondary)';
    loadWeekSchedules(state.weekStartDate);
    refreshWeekView();
  } else {
    weekContainer?.classList.add('hidden');
    dayContainer?.classList.remove('hidden');
    filterBar?.classList.remove('hidden');
    weekNav?.classList.add('hidden');
    weekNav?.classList.remove('flex');
    btnDay?.classList.add('bg-sky-500', 'text-white');
    btnDay?.style.removeProperty('color');
    btnWeek?.classList.remove('bg-sky-500', 'text-white');
    if (btnWeek) btnWeek.style.color = 'var(--text-secondary)';
    unsubscribeWeekSchedules();
    renderDateStrip();
    loadDateSchedule(getFormattedDate(state.selectedDate));
  }
}

export function selectDate(d) {
  playTapSound();
  state.selectedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  state.weekStartDate = getStartOfWeek(state.selectedDate);
  renderDateStrip();
  loadDateSchedule(getFormattedDate(state.selectedDate));
  if (state.viewMode === 'week') {
    loadWeekSchedules(state.weekStartDate);
  }
}

export function prevWeek() {
  playTapSound();
  state.weekStartDate.setDate(state.weekStartDate.getDate() - 7);
  renderDateStrip();
  if (state.viewMode === 'week') {
    loadWeekSchedules(state.weekStartDate);
    updateStickyDayHeader();
  }
}

export function nextWeek() {
  playTapSound();
  state.weekStartDate.setDate(state.weekStartDate.getDate() + 7);
  renderDateStrip();
  if (state.viewMode === 'week') {
    loadWeekSchedules(state.weekStartDate);
    updateStickyDayHeader();
  }
}

export function goToToday() {
  playTapSound();
  state.selectedDate = new Date();
  state.weekStartDate = getStartOfWeek(state.selectedDate);
  renderDateStrip();
  loadDateSchedule(getFormattedDate(state.selectedDate));
  if (state.viewMode === 'week') {
    loadWeekSchedules(state.weekStartDate);
    updateStickyDayHeader();
  } else {
    setTimeout(scrollToNowInTimeline, 220);
  }
}

export function scrollToNowInTimeline() {
  if (state.viewMode !== 'day') return;
  if (getFormattedDate(state.selectedDate) !== getFormattedDate(new Date())) return;
  const anchor = document.querySelector('#daily-timeline-container [data-now-anchor="1"]');
  if (anchor) {
    anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

export function setTimelineFilter() {
  const searchVal = document.getElementById('timeline-search-input')?.value.trim() || '';
  const catVal = document.getElementById('timeline-category-filter')?.value || '';
  const clearBtn = document.getElementById('timeline-clear-filter-btn');
  if (clearBtn) clearBtn.classList.toggle('hidden', !searchVal && !catVal);
  render();
}

export function clearTimelineFilter() {
  playTapSound();
  const searchEl = document.getElementById('timeline-search-input');
  const catEl = document.getElementById('timeline-category-filter');
  if (searchEl) searchEl.value = '';
  if (catEl) catEl.value = '';
  setTimelineFilter();
}

export function updateStickyDayHeader() {
  const dayNameEl = document.getElementById('sticky-day-name');
  const dayDateEl = document.getElementById('sticky-day-date');
  const todayPillEl = document.getElementById('sticky-today-pill');
  const goTodayBtn = document.getElementById('sticky-go-today-btn');
  if (!dayNameEl) return;

  const fullDayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  if (state.viewMode === 'week') {
    const start = state.weekStartDate;
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const currentWeekStart = getStartOfWeek(new Date());
    const isCurrentWeek = getFormattedDate(start) === getFormattedDate(currentWeekStart);

    dayNameEl.innerText = 'Semana';
    if (dayDateEl) {
      dayDateEl.innerText = `${start.getDate()} ${monthNames[start.getMonth()].slice(0, 3)} – ${end.getDate()} ${monthNames[end.getMonth()].slice(0, 3)}`;
    }
    if (todayPillEl) todayPillEl.classList.toggle('hidden', !isCurrentWeek);
    if (goTodayBtn) goTodayBtn.classList.toggle('hidden', isCurrentWeek);
    return;
  }

  const d = state.selectedDate instanceof Date ? state.selectedDate : new Date();
  const isToday = getFormattedDate(d) === getFormattedDate(new Date());

  dayNameEl.innerText = fullDayNames[d.getDay()];
  if (dayDateEl) {
    dayDateEl.innerText = `${d.getDate()} de ${monthNames[d.getMonth()]}`;
  }
  if (todayPillEl) todayPillEl.classList.toggle('hidden', !isToday);
  if (goTodayBtn) goTodayBtn.classList.toggle('hidden', isToday);
}

function getTaskTimeBounds(task) {
  const startMin = parseTimeToMinutes(task.hora_inicio);
  if (startMin === null) return null;
  const clampedStart = Math.max(0, Math.min(1440, startMin));
  let endMin = parseTimeToMinutes(task.hora_fin);
  if (endMin === null || endMin <= clampedStart) {
    const dur = parseInt(task.duracion_min, 10) || 30;
    endMin = Math.min(1440, clampedStart + dur);
  }
  return { startMin: clampedStart, endMin: Math.min(1440, endMin) };
}

function findOverlappingTasks(startMin, endMin, excludeTaskId = null) {
  return state.currentTasks.filter(t => {
    if (excludeTaskId && String(t.id) === String(excludeTaskId)) return false;
    const bounds = getTaskTimeBounds(t);
    if (!bounds) return false;
    return startMin < bounds.endMin && bounds.startMin < endMin;
  });
}

function computeClampedEndTime(startH, startM, dur) {
  const startTotal = startH * 60 + startM;
  const clampedEnd = Math.min(1440, startTotal + dur);
  const endH = String(Math.floor(clampedEnd / 60)).padStart(2, '0');
  const endM = String(clampedEnd % 60).padStart(2, '0');
  return {
    horaInicio: `${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}`,
    horaFin: `${endH}:${endM}`,
    startTotal,
    endTotal: clampedEnd
  };
}

function createCardElement(task, { hasConflict = false, isNextActivity = false, nextActivityLabel = 'SIGUIENTE ACTIVIDAD' } = {}) {
  const taskIdStr = String(task.id);
  const isDone = state.completedSet.has(taskIdStr);
  const isFixed = Boolean(task.es_fija);
  const isSystemFixed = taskIdStr.startsWith('fija_clase');
  const cat = CAT_META[task.categoria || task.cat] || DEFAULT_CAT;
  const displayTime = task.hora_inicio && task.hora_fin
    ? `${task.hora_inicio} – ${task.hora_fin}`
    : (task.time || task.hora_inicio || '');
  const displayDur = task.duracion_min ? `${task.duracion_min}m` : (task.dur || '');
  const safeName = escapeHtml(task.name);
  const safeNotes = escapeHtml(task.notas || task.note || '');
  const safeCategory = escapeHtml(task.categoria || task.cat || 'General');

  const card = document.createElement('div');
  card.className = `task-card relative overflow-hidden flex items-start justify-between p-4 rounded-2xl border-[1.5px] gap-3.5 ${
    isDone
      ? 'completed surface-card !opacity-50'
      : (isNextActivity
          ? 'surface-card next-activity-pulse !border-sky-400'
          : (hasConflict
              ? 'surface-card !border-amber-500/70'
              : (isFixed ? 'surface-card !border-sky-500/40' : 'surface-card')))
  }`;

  card.innerHTML = `
    <div class="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-2xl ${isDone ? 'bg-slate-300 dark:bg-slate-700' : (hasConflict ? 'bg-amber-500' : cat.bar)}"></div>

    <div class="flex items-start gap-3.5 flex-1 min-w-0 pl-2">
      <button ${isFixed ? 'disabled title="Evento fijo (sin check)"' : `onclick="window.toggleTask('${taskIdStr}')"`} class="w-8 h-8 mt-0.5 rounded-xl flex items-center justify-center flex-shrink-0 ${isFixed ? 'cursor-default' : 'cursor-pointer'} border-[1.5px] ${
        isDone
          ? 'bg-sky-500 text-white border-sky-400 shadow-sm'
          : (isFixed
              ? 'border-sky-500/50 bg-sky-500/10 text-sky-500'
              : 'border-slate-300 dark:border-slate-600 bg-transparent hover:border-sky-400 text-transparent hover:text-sky-400/60')
      }">
        ${isDone
          ? '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>'
          : (isFixed ? '<span class="text-xs">🔒</span>' : '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>')}
      </button>

      <div class="min-w-0 flex-1 ${isFixed ? '' : 'cursor-pointer'}" ${isFixed ? '' : `onclick="window.toggleTask('${taskIdStr}')"`}>
        <div class="flex items-center gap-2 flex-wrap">
          ${displayTime ? `<span class="text-xs font-semibold tabular-nums text-sky-600 dark:text-sky-400">${escapeHtml(displayTime)}</span>` : ''}
          <span class="text-[11px] px-2.5 py-0.5 rounded-full border ${cat.badge} font-medium inline-flex items-center gap-1">
            <span>${cat.icon}</span>
            <span>${safeCategory}</span>
          </span>
          ${hasConflict && !isDone ? '<span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/40 font-bold">⚠️ Choque de horario</span>' : ''}
          ${isNextActivity && !isDone ? `
            <span class="inline-flex items-center gap-1.5 text-[10px] px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-500 dark:text-sky-300 border border-sky-400/50 font-bold tracking-wide">
              <span class="relative flex h-2 w-2">
                <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                <span class="relative inline-flex rounded-full h-2 w-2 bg-sky-400"></span>
              </span>
              <span>${escapeHtml(nextActivityLabel)}</span>
            </span>
          ` : ''}
          ${task.recurrence && task.recurrence !== 'none' ? '<span class="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 font-semibold" title="Evento recurrente">🔁</span>' : ''}
        </div>
        <div class="task-text text-sm sm:text-base font-semibold mt-1 truncate" style="color: var(--text-primary);">${safeName}</div>
        ${safeNotes ? `<div class="text-xs truncate mt-1" style="color: var(--text-secondary);">${safeNotes}</div>` : ''}
      </div>
    </div>

    <div class="text-right flex-shrink-0 flex items-center gap-1.5 mt-0.5">
      ${displayDur ? `<span class="text-xs tabular-nums font-semibold px-2.5 py-1 rounded-lg" style="background: var(--bg-pill); color: var(--text-secondary); border: 1px solid var(--border-card);">${escapeHtml(displayDur)}</span>` : ''}
      ${!isSystemFixed ? `
        <button onclick="window.openEditEventModal('${taskIdStr}')" title="Modificar evento" class="w-7 h-7 flex items-center justify-center rounded-lg hover:text-sky-500 hover:bg-sky-500/10 transition-colors cursor-pointer" style="color: var(--text-secondary);">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
        </button>
        <button onclick="window.deleteTask('${taskIdStr}')" title="Eliminar tarea" class="w-7 h-7 flex items-center justify-center rounded-lg hover:text-rose-500 hover:bg-rose-500/10 text-lg leading-none cursor-pointer" style="color: var(--text-secondary);">
          &times;
        </button>
      ` : ''}
    </div>
  `;
  return card;
}

export function render() {
  const containers = [
    document.getElementById('tasks-container'),
    document.getElementById('other-days-tasks-container')
  ].filter(Boolean);

  state.currentTasks.sort((a, b) => (a.hora_inicio || '').localeCompare(b.hora_inicio || ''));

  containers.forEach(c => {
    c.innerHTML = '';
    if (state.currentTasks.length === 0) {
      c.innerHTML = `
        <div class="p-8 text-center rounded-2xl surface-card space-y-2">
          <span class="text-2xl inline-block">☕</span>
          <div class="text-sm sm:text-base font-semibold" style="color: var(--text-primary);">No hay tareas programadas para este día</div>
          <p class="text-xs" style="color: var(--text-secondary);">Toca "+ Nueva" o pídeselo al Asistente IA.</p>
        </div>
      `;
    } else {
      state.currentTasks.forEach(task => c.appendChild(createCardElement(task)));
    }
  });

  updateStickyDayHeader();

  // Render chronological timeline (00:00 - 24:00) collapsing empty gaps into single blocks
  const timeline = document.getElementById('daily-timeline-container');
  if (timeline) {
    timeline.innerHTML = '';

    const now = new Date();
    const isViewingToday = getFormattedDate(state.selectedDate) === getFormattedDate(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();

    const formatMinToHHMM = (totalMin) => {
      const clamped = Math.max(0, Math.min(1440, totalMin));
      const h = Math.floor(clamped / 60);
      const m = clamped % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    };

    const formatDurationLabel = (mins) => {
      if (mins >= 60) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return m > 0 ? `${h}h ${m}m` : `${h}h`;
      }
      return `${mins}m`;
    };

    const createFreeBlock = (startMin, endMin) => {
      const startStr = formatMinToHHMM(startMin);
      const endStr = formatMinToHHMM(endMin);
      const durMin = endMin - startMin;
      const isNowInside = isViewingToday && nowMin >= startMin && nowMin < endMin;

      const slot = document.createElement('button');
      slot.type = 'button';
      if (isNowInside) slot.dataset.nowAnchor = '1';
      slot.onclick = () => openAddTaskModal(startStr);
      slot.className = `w-full text-left px-4 py-3.5 rounded-2xl border border-dashed flex items-center justify-between gap-3 hover:border-sky-500/60 transition-colors cursor-pointer group ${
        isNowInside ? 'ring-1 ring-sky-500/40 bg-sky-500/[0.04]' : ''
      }`;
      slot.style.borderColor = 'var(--border-card)';
      slot.innerHTML = `
        <div class="flex items-center gap-3 min-w-0">
          <span class="text-xs sm:text-sm font-bold tabular-nums ${isNowInside ? 'text-sky-500' : ''}" ${!isNowInside ? 'style="color: var(--text-secondary);"' : ''}>
            ${startStr} – ${endStr}
          </span>
          <span class="text-xs font-medium opacity-70 group-hover:opacity-100 transition-opacity truncate" style="color: var(--text-secondary);">
            Sin eventos (${formatDurationLabel(durMin)})
          </span>
          ${isNowInside ? '<span class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-500 flex-shrink-0">Ahora</span>' : ''}
        </div>
        <span class="text-xs font-semibold text-sky-500 opacity-75 group-hover:opacity-100 transition-opacity flex-shrink-0">+ Agregar</span>
      `;
      return slot;
    };

    const searchQuery = (document.getElementById('timeline-search-input')?.value || '').trim().toLowerCase();
    const categoryFilter = document.getElementById('timeline-category-filter')?.value || '';
    const isFiltering = Boolean(searchQuery || categoryFilter);

    const matchesFilter = (t) => {
      if (categoryFilter && (t.categoria || t.cat || 'General') !== categoryFilter) return false;
      if (searchQuery) {
        const hay = `${t.name || ''} ${t.notas || t.note || ''} ${t.categoria || ''}`.toLowerCase();
        if (!hay.includes(searchQuery)) return false;
      }
      return true;
    };

    const tasksWithTime = [];
    const tasksWithoutTime = [];
    state.currentTasks.forEach(task => {
      if (isFiltering && !matchesFilter(task)) return;
      const bounds = getTaskTimeBounds(task);
      if (!bounds) {
        tasksWithoutTime.push(task);
      } else {
        tasksWithTime.push({ task, ...bounds });
      }
    });

    tasksWithTime.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

    if (isFiltering && tasksWithTime.length === 0 && tasksWithoutTime.length === 0) {
      timeline.innerHTML = `
        <div class="p-8 text-center rounded-2xl surface-card space-y-2">
          <span class="text-2xl inline-block">🔍</span>
          <div class="text-sm font-semibold" style="color: var(--text-primary);">No hay eventos que coincidan con el filtro</div>
          <button type="button" onclick="window.clearTimelineFilter()" class="px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-500 text-xs font-bold cursor-pointer">Limpiar filtro</button>
        </div>
      `;
    } else {
      const conflictIds = new Set();
      for (let i = 0; i < tasksWithTime.length; i++) {
        for (let j = i + 1; j < tasksWithTime.length; j++) {
          if (tasksWithTime[j].startMin < tasksWithTime[i].endMin) {
            conflictIds.add(String(tasksWithTime[i].task.id));
            conflictIds.add(String(tasksWithTime[j].task.id));
          } else {
            break;
          }
        }
      }

      if (conflictIds.size > 0) {
        const olderConflicts = findOlderOverlappingTasks(tasksWithTime);
        const listTasks = olderConflicts.length > 0
          ? olderConflicts
          : tasksWithTime.filter(item => conflictIds.has(String(item.task.id))).map(item => item.task);
        const banner = document.createElement('div');
        banner.className = 'mb-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-2.5';
        banner.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs sm:text-sm font-bold text-amber-400">⚠️ Hay eventos anteriores que se traslapan (${listTasks.length}):</span>
            ${olderConflicts.length > 0 ? `
              <button type="button" onclick="window.deleteOlderOverlappingTasksInTimeline()" class="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-bold text-xs transition-all active:scale-95 cursor-pointer">
                🗑️ Eliminar los eventos antiguos traslapados
              </button>
            ` : ''}
          </div>
          <ul class="space-y-1 text-xs">
            ${listTasks.map(t => {
              const range = t.hora_inicio && t.hora_fin ? `${t.hora_inicio} – ${t.hora_fin}` : (t.hora_inicio || '--:--');
              return `
                <li class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-black/20 border border-amber-500/20" style="color: var(--text-primary);">
                  <span class="font-mono text-amber-400 font-semibold flex-shrink-0">${escapeHtml(range)}</span>
                  <span class="truncate font-medium">${escapeHtml(t.name)}</span>
                </li>
              `;
            }).join('')}
          </ul>
        `;
        timeline.appendChild(banner);
      }

      const { focusTask, focusStatusLabel } = getFocusTaskInfo();

      if (tasksWithoutTime.length > 0) {
        const unscheduledBlock = document.createElement('div');
        unscheduledBlock.className = 'mb-2 space-y-2';
        unscheduledBlock.innerHTML = `<div class="text-xs font-bold uppercase tracking-wider px-1" style="color: var(--text-secondary);">Sin horario asignado</div>`;
        tasksWithoutTime.forEach(t => {
          const isNextActivity = isViewingToday && focusTask && String(focusTask.id) === String(t.id);
          unscheduledBlock.appendChild(createCardElement(t, { isNextActivity, nextActivityLabel: focusStatusLabel }));
        });
        timeline.appendChild(unscheduledBlock);
      }

      let cursor = 0;
      tasksWithTime.forEach(item => {
        if (!isFiltering && item.startMin > cursor) {
          timeline.appendChild(createFreeBlock(cursor, item.startMin));
        }
        const isNextActivity = isViewingToday && focusTask && String(focusTask.id) === String(item.task.id);
        const cardEl = createCardElement(item.task, {
          hasConflict: conflictIds.has(String(item.task.id)),
          isNextActivity,
          nextActivityLabel: focusStatusLabel
        });
        if (isViewingToday && nowMin >= item.startMin && nowMin < item.endMin) {
          cardEl.dataset.nowAnchor = '1';
        }
        timeline.appendChild(cardEl);
        cursor = Math.max(cursor, item.endMin);
      });

      if (!isFiltering && cursor < 1440) {
        timeline.appendChild(createFreeBlock(cursor, 1440));
      }
    }
  }

  updateStats();
}

export function toggleTask(id) {
  const idStr = String(id);
  if (state.completedSet.has(idStr)) {
    state.completedSet.delete(idStr);
    playUncheckSound();
  } else {
    state.completedSet.add(idStr);
    playCheckSound();
  }
  render();
  syncToFirestore();
}

export async function deleteTask(id) {
  const idStr = String(id);
  const task = state.currentTasks.find(t => String(t.id) === idStr);
  const confirmed = await showConfirmModal({
    title: 'Eliminar evento',
    message: task ? `¿Eliminar "${task.name}" de la agenda?` : '¿Eliminar esta tarea de la agenda?',
    confirmText: 'Eliminar',
    danger: true
  });
  if (confirmed) {
    if (task?.recurrenceId) {
      removeRecurringTemplate(task.recurrenceId);
    }
    state.currentTasks = state.currentTasks.filter(t => String(t.id) !== idStr);
    state.completedSet.delete(idStr);
    playTapSound();
    render();
    syncToFirestore();
    showToast('Evento eliminado.', 'info');
  }
}

function getFocusTaskInfo() {
  const now = new Date();
  const isViewingToday = getFormattedDate(state.selectedDate) === getFormattedDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const sortedPending = [...state.currentTasks]
    .filter(t => !state.completedSet.has(String(t.id)))
    .sort((a, b) => (a.hora_inicio || '').localeCompare(b.hora_inicio || ''));

  let focusTask = null;
  let focusStatusLabel = 'SIGUIENTE ACTIVIDAD';

  if (isViewingToday && sortedPending.length > 0) {
    const withBounds = sortedPending.map(t => {
      const bounds = getTaskTimeBounds(t);
      return bounds ? { t, startMin: bounds.startMin, endMin: bounds.endMin } : { t, startMin: null, endMin: null };
    });

    const activeNow = withBounds.find(x => x.startMin !== null && x.startMin <= nowMin && nowMin < x.endMin);
    if (activeNow) {
      focusTask = activeNow.t;
      focusStatusLabel = 'EN CURSO AHORA';
    } else {
      const nextUpcoming = withBounds.find(x => x.startMin !== null && x.startMin >= nowMin);
      if (nextUpcoming) {
        focusTask = nextUpcoming.t;
        focusStatusLabel = 'SIGUIENTE ACTIVIDAD';
      } else {
        focusTask = sortedPending[0];
        focusStatusLabel = 'PENDIENTE';
      }
    }
  } else if (sortedPending.length > 0) {
    focusTask = sortedPending[0];
  }

  return { focusTask, focusStatusLabel, isViewingToday };
}

export function updateStats() {
  const total = state.currentTasks.length;
  const done = state.completedSet.size;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  let totalMinutes = 0;
  let doneMinutes = 0;
  state.currentTasks.forEach(t => {
    const m = parseInt(t.duracion_min, 10) || 0;
    totalMinutes += m;
    if (state.completedSet.has(String(t.id))) doneMinutes += m;
  });
  const hoursDone = (doneMinutes / 60).toFixed(1).replace('.0', '');
  const hoursTotal = (totalMinutes / 60).toFixed(1).replace('.0', '');

  const pStats = document.getElementById('progress-stats');
  const pBadge = document.getElementById('progress-badge');
  const pRing = document.getElementById('progress-ring-circle');
  const pCurrent = document.getElementById('current-task-name');
  const pMeta = document.getElementById('current-task-meta');
  const heroBtn = document.getElementById('hero-complete-btn');
  const heroFocusLabel = document.getElementById('hero-focus-label');
  const tasksCountLabel = document.getElementById('tasks-count-label');

  if (pStats) {
    pStats.innerText = totalMinutes > 0 ? `${done} de ${total} (${hoursDone}h / ${hoursTotal}h)` : `${done} de ${total}`;
  }
  if (pBadge) pBadge.innerText = `${pct}%`;

  if (pRing) {
    const circumference = 2 * Math.PI * 18;
    pRing.style.strokeDasharray = `${circumference}`;
    pRing.style.strokeDashoffset = `${circumference - (pct / 100) * circumference}`;
  }

  if (tasksCountLabel) {
    tasksCountLabel.innerText = total > 0 ? `${total} actividades` : 'Sin actividades';
  }

  const btnProgressSub = document.getElementById('btn-progress-sub');
  if (btnProgressSub) btnProgressSub.innerText = `${pct}%`;

  const stickyCounts = document.getElementById('sticky-day-counts');
  if (stickyCounts) stickyCounts.innerText = total > 0 ? `${done} de ${total} listas` : 'Sin tareas';

  const { focusTask, focusStatusLabel } = getFocusTaskInfo();

  if (pCurrent) {
    pCurrent.innerText = focusTask
      ? focusTask.name
      : (total > 0 ? '🎉 ¡Todo completado!' : 'Sin tareas pendientes');
  }
  if (pMeta) {
    if (focusTask) {
      const timePart = focusTask.hora_inicio && focusTask.hora_fin
        ? `${focusTask.hora_inicio} – ${focusTask.hora_fin}`
        : (focusTask.hora_inicio || '');
      const durPart = focusTask.duracion_min ? `${focusTask.duracion_min} min` : '';
      const catPart = focusTask.categoria || focusTask.cat || '';
      pMeta.innerText = [timePart, durPart, catPart].filter(Boolean).join('  •  ');
    } else {
      const firstName = state.currentUser?.displayName?.split(' ')[0] || 'hoy';
      pMeta.innerText = total > 0 ? `¡Excelente día, ${firstName}!` : 'Toca "+ Nueva" o usa el Asistente IA';
    }
  }
  if (heroFocusLabel) {
    heroFocusLabel.innerText = focusTask ? focusStatusLabel : (total > 0 ? 'DÍA COMPLETADO' : 'SIN ACTIVIDADES');
  }
  if (heroBtn) {
    if (focusTask) {
      const isFixedFocus = Boolean(focusTask.es_fija);
      heroBtn.style.display = 'flex';
      heroBtn.setAttribute('data-task-id', String(focusTask.id));
      heroBtn.disabled = isFixedFocus;
      if (isFixedFocus) {
        heroBtn.className = 'px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-white/25 text-white/80 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 flex-shrink-0 cursor-not-allowed border border-white/20';
        heroBtn.innerHTML = '<span class="hidden sm:inline">Bloqueado</span><span>🔒</span>';
        heroBtn.title = 'Evento fijo (no requiere marcar listo)';
      } else {
        heroBtn.className = 'px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-white text-sky-700 hover:bg-sky-50 font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-1.5 flex-shrink-0 cursor-pointer active:scale-95 transition-transform';
        heroBtn.innerHTML = '<span class="hidden sm:inline">Marcar listo</span><span>✓</span>';
        heroBtn.title = 'Marcar como completada';
      }
    } else {
      heroBtn.style.display = 'none';
    }
  }

  state.currentFocusTaskId = focusTask ? String(focusTask.id) : null;
}

export function completeCurrentTask() {
  if (!state.currentFocusTaskId) return;
  const task = state.currentTasks.find(t => String(t.id) === String(state.currentFocusTaskId));
  if (task?.es_fija) return;
  toggleTask(state.currentFocusTaskId);
}

export function showRolloverBanner(uncompleted) {
  const container = document.getElementById('rollover-banner-container');
  if (!container) return;
  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const dayName = dayNames[state.selectedDate.getDay()];

  container.innerHTML = `
    <div id="rollover-banner" class="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-indigo-950/70 via-purple-950/50 to-[#0a0e1c] border border-indigo-500/30 shadow-2xl backdrop-blur-xl space-y-3 mb-4 ring-1 ring-white/10 relative overflow-hidden">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500/20 to-purple-500/20 border border-indigo-500/40 flex items-center justify-center text-xl flex-shrink-0 shadow-inner">
            🌅
          </div>
          <div>
            <div class="text-[10px] sm:text-[11px] uppercase font-mono font-black tracking-wider text-indigo-400">Nuevo Día &bull; ${dayName.toUpperCase()}</div>
            <h4 class="text-sm sm:text-base font-black text-white tracking-tight">Quedaron ${uncompleted.length} tareas pendientes sin realizar de ayer</h4>
          </div>
        </div>
        <button onclick="window.hideRolloverBanner()" class="text-slate-400 hover:text-white text-xl font-bold px-2 py-1 transition-colors">&times;</button>
      </div>

      <div class="flex flex-wrap gap-1.5 py-1">
        ${uncompleted.slice(0, 5).map(t => `<span class="px-2.5 py-1 rounded-xl bg-white/[0.04] text-xs text-slate-300 border border-white/[0.08] truncate max-w-[220px] font-medium">${escapeHtml(t.name)}</span>`).join('')}
        ${uncompleted.length > 5 ? `<span class="px-2.5 py-1 rounded-xl bg-indigo-500/10 text-xs text-indigo-300 font-bold border border-indigo-500/30">+${uncompleted.length - 5} más</span>` : ''}
      </div>

      <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
        <p class="text-xs text-slate-300 leading-relaxed">
          ¿Deseas que la IA las reprograme con un horario adecuado y diferente para hoy?
        </p>
        <div class="flex items-center gap-2 flex-shrink-0">
          <button onclick="window.reschedulePendingTasksWithAi()" class="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#071409] hover:bg-[#0d2411] text-[#39FF14] font-black text-xs sm:text-sm border-2 border-[#39FF14] ia-btn-glow transition-all flex items-center justify-center gap-2 active:scale-95">
            <span class="ia-badge px-1.5 py-0.5 rounded text-[10px]">IA</span>
            <span>Reprogramar con IA</span>
          </button>
          <button onclick="window.applySmartAutomaticReschedule()" class="px-3.5 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 font-semibold text-xs border border-white/[0.08] transition-all active:scale-95">
            ⚡ Horario Auto
          </button>
        </div>
      </div>
    </div>
  `;
}

export function hideRolloverBanner() {
  const container = document.getElementById('rollover-banner-container');
  if (container) container.innerHTML = '';
}

export function openTodayTasksModal() {
  playTapSound();
  if (getFormattedDate(state.selectedDate) !== getFormattedDate(new Date())) {
    goToToday();
  }
  document.getElementById('today-tasks-modal')?.classList.remove('hidden');
}

export function closeTodayTasksModal() {
  document.getElementById('today-tasks-modal')?.classList.add('hidden');
}

export function openProgressModal() {
  playTapSound();
  updateStats();
  document.getElementById('progress-modal')?.classList.remove('hidden');
}

export function closeProgressModal() {
  document.getElementById('progress-modal')?.classList.add('hidden');
}

export function openOtherDaysModal() {
  playTapSound();
  renderDateStrip();
  render();
  document.getElementById('other-days-modal')?.classList.remove('hidden');
}

export function closeOtherDaysModal() {
  document.getElementById('other-days-modal')?.classList.add('hidden');
}

function getModalIntervalBounds(startInputId, durInputId) {
  const startInput = document.getElementById(startInputId);
  const durInput = document.getElementById(durInputId);
  if (!startInput || !durInput) return null;

  const start = startInput.value.trim();
  const dur = Math.max(1, parseInt(durInput.value, 10) || 30);
  if (!start || !start.includes(':')) {
    return { valid: false, dur };
  }

  const [hRaw, mRaw] = start.split(':').map(Number);
  const h = isNaN(hRaw) ? 0 : hRaw;
  const m = isNaN(mRaw) ? 0 : mRaw;
  return { valid: true, dur, ...computeClampedEndTime(h, m, dur) };
}

function renderIntervalPreview({
  startInputId,
  durInputId,
  previewId,
  boxId,
  overlapContainerId = null,
  overlapListId = null,
  deleteOverlapBtnId = null,
  excludeTaskId = null,
  baseBoxClass
}) {
  const previewText = document.getElementById(previewId);
  const box = document.getElementById(boxId);
  const overlapContainer = overlapContainerId ? document.getElementById(overlapContainerId) : null;
  const overlapList = overlapListId ? document.getElementById(overlapListId) : null;
  const deleteOverlapBtn = deleteOverlapBtnId ? document.getElementById(deleteOverlapBtnId) : null;
  const bounds = getModalIntervalBounds(startInputId, durInputId);
  if (!previewText || !bounds) return;

  const clearOverlapUI = () => {
    if (overlapContainer) overlapContainer.classList.add('hidden');
    if (overlapList) overlapList.innerHTML = '';
    if (deleteOverlapBtn) deleteOverlapBtn.classList.add('hidden');
  };

  if (bounds.valid) {
    const { horaInicio, horaFin, startTotal, endTotal, dur } = bounds;
    const conflicts = findOverlappingTasks(startTotal, endTotal, excludeTaskId);
    if (conflicts.length > 0) {
      const conflictSummary = conflicts.length === 1
        ? `⚠️ Choca con "${conflicts[0].name}"`
        : `⚠️ Choca con ${conflicts.length} eventos`;
      previewText.innerText = `Intervalo: ${horaInicio} - ${horaFin} (${dur} min) • ${conflictSummary}`;
      if (box) box.className = 'p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-mono text-amber-300 font-bold flex items-center gap-2';

      if (overlapContainer && overlapList) {
        overlapContainer.classList.remove('hidden');
        overlapList.innerHTML = conflicts.map(t => {
          const timeRange = t.hora_inicio && t.hora_fin
            ? `${t.hora_inicio} – ${t.hora_fin}`
            : (t.hora_inicio || '--:--');
          const badges = [
            t.es_fija ? '<span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-semibold">🔒 Fija</span>' : '',
            t.recurrence && t.recurrence !== 'none' ? '<span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-semibold">🔁</span>' : ''
          ].filter(Boolean).join('');
          return `
            <li class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#070912]/80 border border-amber-500/20 text-slate-200">
              <div class="min-w-0 flex items-center gap-2">
                <span class="font-mono text-amber-300 font-semibold flex-shrink-0">${escapeHtml(timeRange)}</span>
                <span class="truncate font-medium">${escapeHtml(t.name)}</span>
              </div>
              ${badges ? `<div class="flex items-center gap-1 flex-shrink-0">${badges}</div>` : ''}
            </li>
          `;
        }).join('');

        if (deleteOverlapBtn) {
          const hasDeletable = conflicts.some(t => !String(t.id).startsWith('fija_clase'));
          deleteOverlapBtn.classList.toggle('hidden', !hasDeletable);
        }
      }
    } else {
      previewText.innerText = `Intervalo: ${horaInicio} - ${horaFin} (${dur} min)`;
      if (box && baseBoxClass) box.className = baseBoxClass;
      clearOverlapUI();
    }
  } else {
    previewText.innerText = `Duración: ${bounds.dur} min (asignación automática)`;
    if (box && baseBoxClass) box.className = baseBoxClass;
    clearOverlapUI();
  }
}

export function updateAddTaskIntervalPreview() {
  renderIntervalPreview({
    startInputId: 'new-task-start',
    durInputId: 'new-task-dur',
    previewId: 'interval-preview-text',
    boxId: 'new-task-interval-preview',
    overlapContainerId: 'new-task-overlap-container',
    overlapListId: 'new-task-overlap-list',
    deleteOverlapBtnId: 'delete-overlapping-btn',
    baseBoxClass: 'p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs font-mono text-indigo-300 font-bold flex items-center gap-2'
  });
}

function deleteTasksList(tasksToDelete) {
  if (!tasksToDelete || tasksToDelete.length === 0) return 0;
  const idsToDelete = new Set(tasksToDelete.map(t => String(t.id)));
  tasksToDelete.forEach(t => {
    if (t.recurrenceId) {
      removeRecurringTemplate(t.recurrenceId);
    }
    state.completedSet.delete(String(t.id));
  });

  state.currentTasks = state.currentTasks.filter(t => !idsToDelete.has(String(t.id)));
  playTapSound();
  render();
  if (state.viewMode === 'week') loadWeekSchedules(state.weekStartDate);
  syncToFirestore();
  return tasksToDelete.length;
}

function findOlderOverlappingTasks(tasksWithTime) {
  const olderIds = new Set();
  const orderMap = new Map();
  state.currentTasks.forEach((t, idx) => orderMap.set(String(t.id), idx));

  for (let i = 0; i < tasksWithTime.length; i++) {
    for (let j = i + 1; j < tasksWithTime.length; j++) {
      if (tasksWithTime[j].startMin < tasksWithTime[i].endMin) {
        const a = tasksWithTime[i].task;
        const b = tasksWithTime[j].task;
        const aFixedSys = String(a.id).startsWith('fija_clase');
        const bFixedSys = String(b.id).startsWith('fija_clase');
        if (aFixedSys && !bFixedSys) {
          olderIds.add(String(b.id));
        } else if (bFixedSys && !aFixedSys) {
          olderIds.add(String(a.id));
        } else if (!aFixedSys && !bFixedSys) {
          const idxA = orderMap.get(String(a.id)) ?? 0;
          const idxB = orderMap.get(String(b.id)) ?? 0;
          olderIds.add(idxA <= idxB ? String(a.id) : String(b.id));
        }
      } else {
        break;
      }
    }
  }
  return state.currentTasks.filter(t => olderIds.has(String(t.id)));
}

export function deleteOlderOverlappingTasksInTimeline() {
  const tasksWithTime = state.currentTasks
    .map(task => {
      const bounds = getTaskTimeBounds(task);
      return bounds ? { task, ...bounds } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const older = findOlderOverlappingTasks(tasksWithTime);
  const count = deleteTasksList(older);
  if (count === 0) return;

  showToast(
    count === 1 ? 'Se eliminó 1 evento antiguo traslapado.' : `Se eliminaron ${count} eventos antiguos traslapados.`,
    'info'
  );
}

export function deleteOverlappingTasksInAddModal() {
  const bounds = getModalIntervalBounds('new-task-start', 'new-task-dur');
  if (!bounds || !bounds.valid) return;

  const deletable = findOverlappingTasks(bounds.startTotal, bounds.endTotal)
    .filter(t => !String(t.id).startsWith('fija_clase'));
  const count = deleteTasksList(deletable);
  if (count === 0) return;

  updateAddTaskIntervalPreview();
  showToast(
    count === 1 ? 'Se eliminó 1 evento traslapado.' : `Se eliminaron ${count} eventos traslapados.`,
    'info'
  );
}

export function toggleCustomDays(prefix, preselectedDays = null) {
  const recEl = document.getElementById(`${prefix}-task-recurrence`);
  const container = document.getElementById(`${prefix}-task-days-container`);
  if (!recEl || !container) return;
  const isCustom = recEl.value === 'custom';
  container.classList.toggle('hidden', !isCustom);
  if (Array.isArray(preselectedDays)) {
    const set = new Set(preselectedDays.map(Number));
    container.querySelectorAll(`input[name="${prefix}-task-day"]`).forEach(cb => {
      cb.checked = set.has(Number(cb.value));
    });
  }
}

function getSelectedCustomDays(prefix) {
  const container = document.getElementById(`${prefix}-task-days-container`);
  if (!container) return [];
  return Array.from(container.querySelectorAll(`input[name="${prefix}-task-day"]:checked`))
    .map(cb => Number(cb.value))
    .filter(n => !Number.isNaN(n))
    .sort((a, b) => a - b);
}

export function openAddTaskModal(prefillStart) {
  playTapSound();
  const modal = document.getElementById('add-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  document.getElementById('new-task-name')?.focus();

  let suggestedStart = typeof prefillStart === 'string' && prefillStart.includes(':') ? prefillStart : '';
  if (!suggestedStart && state.currentTasks.length > 0) {
    const sorted = [...state.currentTasks].filter(t => t.hora_fin && t.hora_fin.includes(':')).sort((a, b) => a.hora_fin.localeCompare(b.hora_fin));
    if (sorted.length > 0) suggestedStart = sorted[sorted.length - 1].hora_fin;
  }
  if (!suggestedStart) {
    const now = new Date();
    const curH = String(now.getHours()).padStart(2, '0');
    const curM = String((Math.ceil(now.getMinutes() / 5) * 5) % 60).padStart(2, '0');
    suggestedStart = `${curH}:${curM}`;
  }
  const startInput = document.getElementById('new-task-start');
  if (startInput) startInput.value = suggestedStart;
  const typeInput = document.getElementById('new-task-type');
  if (typeInput) typeInput.value = 'normal';
  const catInput = document.getElementById('new-task-category');
  if (catInput) catInput.value = 'General';
  const recInput = document.getElementById('new-task-recurrence');
  if (recInput) recInput.value = 'none';
  toggleCustomDays('new', []);
  updateAddTaskIntervalPreview();
}

export function closeAddTaskModal() {
  playTapSound();
  const modal = document.getElementById('add-modal');
  if (modal) {
    modal.classList.add('hidden');
    const nameEl = document.getElementById('new-task-name');
    const noteEl = document.getElementById('new-task-note');
    if (nameEl) nameEl.value = '';
    if (noteEl) noteEl.value = '';
  }
}

export function saveNewTask() {
  try {
    const nameInput = document.getElementById('new-task-name');
    if (!nameInput) return;
    const name = nameInput.value.trim();
    if (!name) {
      showToast('Por favor escribe el nombre de la tarea.', 'warning');
      nameInput.focus();
      return;
    }

    const dur = Math.max(1, parseInt(document.getElementById('new-task-dur').value, 10) || 30);
    const eventType = document.getElementById('new-task-type')?.value || 'normal';
    const esFija = eventType === 'fixed';
    const categoria = document.getElementById('new-task-category')?.value || 'General';
    const recurrence = document.getElementById('new-task-recurrence')?.value || 'none';
    const daysOfWeek = recurrence === 'custom' ? getSelectedCustomDays('new') : [];
    if (recurrence === 'custom' && daysOfWeek.length === 0) {
      showToast('Selecciona al menos un día para la repetición.', 'warning');
      return;
    }
    const note = document.getElementById('new-task-note').value.trim();
    const customStart = document.getElementById('new-task-start') ? document.getElementById('new-task-start').value.trim() : '';

    playCheckSound();

    const newId = String(Date.now());
    let horaInicio = '';
    let horaFin = '';

    if (customStart && customStart.includes(':')) {
      const parts = customStart.split(':').map(Number);
      const h = isNaN(parts[0]) ? 0 : parts[0];
      const m = isNaN(parts[1]) ? 0 : parts[1];
      ({ horaInicio, horaFin } = computeClampedEndTime(h, m, dur));
    } else {
      if (state.currentTasks.length > 0) {
        const sorted = [...state.currentTasks].filter(t => t.hora_fin && t.hora_fin.includes(':')).sort((a, b) => a.hora_fin.localeCompare(b.hora_fin));
        if (sorted.length > 0) {
          const [h, m] = sorted[sorted.length - 1].hora_fin.split(':').map(Number);
          ({ horaInicio, horaFin } = computeClampedEndTime(h, m, dur));
        }
      }
      if (!horaInicio) {
        const now = new Date();
        const startH = now.getHours();
        const startM = Math.ceil(now.getMinutes() / 5) * 5;
        ({ horaInicio, horaFin } = computeClampedEndTime(startH, startM % 60, dur));
      }
    }

    const notas = note || (esFija ? '🔒 Bloque fijo' : 'Añadida manualmente');
    const recurrenceId = recurrence !== 'none' ? `rec_${newId}` : null;

    if (recurrenceId) {
      upsertRecurringTemplate({
        recurrenceId,
        recurrence,
        daysOfWeek,
        es_fija: esFija,
        startDateStr: getFormattedDate(state.selectedDate),
        dayOfWeek: state.selectedDate.getDay(),
        name,
        duracion_min: dur,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        categoria,
        notas
      });
    }

    const appliesToday = recurrence !== 'custom' || daysOfWeek.includes(state.selectedDate.getDay());
    if (appliesToday) {
      const newTask = {
        id: recurrenceId ? `${recurrenceId}_${getFormattedDate(state.selectedDate)}` : newId,
        recurrenceId,
        recurrence,
        es_fija: esFija,
        name,
        duracion_min: dur,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        categoria,
        notas,
        estado: 'pendiente'
      };
      if (recurrence === 'custom') newTask.daysOfWeek = daysOfWeek;
      state.currentTasks.push(newTask);
    }

    render();
    if (state.viewMode === 'week') loadWeekSchedules(state.weekStartDate);
    syncToFirestore();
    closeAddTaskModal();
    showToast(esFija ? 'Bloque fijo agregado.' : 'Evento agregado.', 'success');
  } catch (err) {
    console.error('Error al guardar tarea:', err);
    showToast('Error al guardar la tarea: ' + err.message, 'error');
  }
}

export function openEditEventModal(id) {
  const idStr = String(id);
  const task = state.currentTasks.find(t => String(t.id) === idStr);
  if (!task || idStr.startsWith('fija_clase')) return;

  playTapSound();
  state.editingTaskId = idStr;

  const subtitle = document.getElementById('edit-event-subtitle');
  if (subtitle) {
    const timeRange = task.hora_inicio && task.hora_fin ? `${task.hora_inicio} – ${task.hora_fin}` : (task.hora_inicio || 'Sin hora');
    subtitle.innerText = `${task.name} (${timeRange})`;
  }

  // Prefill manual form
  const nameEl = document.getElementById('edit-task-name');
  const startEl = document.getElementById('edit-task-start');
  const durEl = document.getElementById('edit-task-dur');
  const typeEl = document.getElementById('edit-task-type');
  const catEl = document.getElementById('edit-task-category');
  const recEl = document.getElementById('edit-task-recurrence');
  const noteEl = document.getElementById('edit-task-note');

  if (nameEl) nameEl.value = task.name || '';
  if (startEl) startEl.value = task.hora_inicio || '';
  if (durEl) durEl.value = task.duracion_min || 30;
  if (typeEl) typeEl.value = task.es_fija ? 'fixed' : 'normal';
  if (catEl) {
    const catVal = task.categoria || task.cat || 'General';
    catEl.value = [...catEl.options].some(o => o.value === catVal) ? catVal : 'General';
  }
  if (recEl) recEl.value = task.recurrence || 'none';
  toggleCustomDays('edit', Array.isArray(task.daysOfWeek) ? task.daysOfWeek : []);
  if (noteEl) noteEl.value = task.notas || task.note || '';

  updateEditTaskIntervalPreview();

  // Reset AI edit prompt & status
  const aiPrompt = document.getElementById('edit-ai-prompt');
  const aiStatus = document.getElementById('edit-ai-status');
  if (aiPrompt) aiPrompt.value = '';
  if (aiStatus) {
    aiStatus.classList.add('hidden');
    aiStatus.innerHTML = '';
  }

  selectEditMode('choice');
  document.getElementById('edit-event-modal')?.classList.remove('hidden');
}

export function closeEditEventModal() {
  playTapSound();
  state.editingTaskId = null;
  document.getElementById('edit-event-modal')?.classList.add('hidden');
}

export function selectEditMode(mode) {
  playTapSound();
  const choiceView = document.getElementById('edit-choice-view');
  const manualView = document.getElementById('edit-manual-view');
  const aiView = document.getElementById('edit-ai-view');

  choiceView?.classList.toggle('hidden', mode !== 'choice');
  manualView?.classList.toggle('hidden', mode !== 'manual');
  aiView?.classList.toggle('hidden', mode !== 'ai');

  if (mode === 'manual') {
    document.getElementById('edit-task-name')?.focus();
  } else if (mode === 'ai') {
    document.getElementById('edit-ai-prompt')?.focus();
  }
}

export function updateEditTaskIntervalPreview() {
  renderIntervalPreview({
    startInputId: 'edit-task-start',
    durInputId: 'edit-task-dur',
    previewId: 'edit-interval-preview-text',
    boxId: 'edit-task-interval-preview',
    excludeTaskId: state.editingTaskId,
    baseBoxClass: 'p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs font-mono text-sky-300 font-bold flex items-center gap-2'
  });
}

export function saveManualTaskEdit() {
  const idStr = state.editingTaskId;
  if (!idStr) return;
  const idx = state.currentTasks.findIndex(t => String(t.id) === idStr);
  if (idx === -1) return;

  const name = document.getElementById('edit-task-name')?.value.trim() || '';
  if (!name) {
    showToast('Por favor escribe el nombre del evento.', 'warning');
    document.getElementById('edit-task-name')?.focus();
    return;
  }

  const dur = Math.max(1, parseInt(document.getElementById('edit-task-dur')?.value, 10) || 30);
  const startVal = document.getElementById('edit-task-start')?.value.trim() || '';
  const esFija = (document.getElementById('edit-task-type')?.value || 'normal') === 'fixed';
  const categoria = document.getElementById('edit-task-category')?.value || 'General';
  const recurrence = document.getElementById('edit-task-recurrence')?.value || 'none';
  const daysOfWeek = recurrence === 'custom' ? getSelectedCustomDays('edit') : [];
  if (recurrence === 'custom' && daysOfWeek.length === 0) {
    showToast('Selecciona al menos un día para la repetición.', 'warning');
    return;
  }
  const notas = document.getElementById('edit-task-note')?.value.trim() || '';

  let horaInicio = '';
  let horaFin = '';
  if (startVal && startVal.includes(':')) {
    const [hRaw, mRaw] = startVal.split(':').map(Number);
    const h = isNaN(hRaw) ? 0 : hRaw;
    const m = isNaN(mRaw) ? 0 : mRaw;
    ({ horaInicio, horaFin } = computeClampedEndTime(h, m, dur));
  }

  let recurrenceId = state.currentTasks[idx].recurrenceId || null;
  if (recurrence === 'none') {
    if (recurrenceId) removeRecurringTemplate(recurrenceId);
    recurrenceId = null;
  } else {
    recurrenceId = recurrenceId || `rec_${Date.now()}`;
    upsertRecurringTemplate({
      recurrenceId,
      recurrence,
      daysOfWeek,
      es_fija: esFija,
      startDateStr: getFormattedDate(state.selectedDate),
      dayOfWeek: state.selectedDate.getDay(),
      name,
      duracion_min: dur,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
      categoria,
      notas
    });
  }

  const updatedTask = {
    ...state.currentTasks[idx],
    recurrenceId,
    recurrence,
    es_fija: esFija,
    name,
    duracion_min: dur,
    hora_inicio: horaInicio,
    hora_fin: horaFin,
    categoria,
    notas
  };
  if (recurrence === 'custom') {
    updatedTask.daysOfWeek = daysOfWeek;
  } else {
    delete updatedTask.daysOfWeek;
  }
  state.currentTasks[idx] = updatedTask;

  playCheckSound();
  render();
  if (state.viewMode === 'week') loadWeekSchedules(state.weekStartDate);
  syncToFirestore();
  closeEditEventModal();
  showToast('Evento actualizado.', 'success');
}

export function openDuplicateDayModal() {
  playTapSound();
  const nonFixed = state.currentTasks.filter(t => !t.es_fija);
  if (nonFixed.length === 0) {
    showToast('No hay eventos para duplicar en este día.', 'info');
    return;
  }
  const input = document.getElementById('duplicate-target-date');
  if (input) {
    const tomorrow = new Date(state.selectedDate);
    tomorrow.setDate(tomorrow.getDate() + 1);
    input.value = getFormattedDate(tomorrow);
  }
  document.getElementById('duplicate-day-modal')?.classList.remove('hidden');
}

export function closeDuplicateDayModal() {
  playTapSound();
  document.getElementById('duplicate-day-modal')?.classList.add('hidden');
}

export async function confirmDuplicateDay() {
  const targetDateStr = document.getElementById('duplicate-target-date')?.value || '';
  if (!targetDateStr) {
    showToast('Selecciona una fecha de destino.', 'warning');
    return;
  }
  if (targetDateStr === getFormattedDate(state.selectedDate)) {
    showToast('Elige una fecha diferente a la actual.', 'warning');
    return;
  }
  const nonFixed = state.currentTasks.filter(t => !t.es_fija);
  if (nonFixed.length === 0) return;

  try {
    const count = await duplicateTasksToDate(targetDateStr, nonFixed);
    closeDuplicateDayModal();
    showToast(`Se copiaron ${count} eventos al ${targetDateStr}.`, 'success');
  } catch (err) {
    console.error('Error duplicando día:', err);
    showToast('Error al duplicar eventos: ' + err.message, 'error');
  }
}

export function startClock() {
  let lastDateStr = getFormattedDate(new Date());
  let lastMinute = new Date().getMinutes();

  const update = () => {
    const now = new Date();
    const nowDateStr = getFormattedDate(now);
    const clockEl = document.getElementById('live-clock');
    if (clockEl) {
      const h = String(now.getHours()).padStart(2, '0');
      const m = String(now.getMinutes()).padStart(2, '0');
      clockEl.innerText = `${h}:${m}`;
    }

    if (nowDateStr !== lastDateStr) {
      const wasViewingPrevToday = getFormattedDate(state.selectedDate) === lastDateStr;
      lastDateStr = nowDateStr;
      if (state.currentUser && wasViewingPrevToday) {
        goToToday();
        return;
      }
    }

    if (state.currentUser && getFormattedDate(state.selectedDate) === nowDateStr) {
      if (now.getMinutes() !== lastMinute) {
        lastMinute = now.getMinutes();
        render();
      } else {
        updateStats();
      }
    }
  };
  update();
  setInterval(update, 30000);
}
