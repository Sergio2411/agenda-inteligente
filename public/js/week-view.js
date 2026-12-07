// Weekly 24-Hour Proportional Table View (Monday -> Sunday)

import {
  state,
  getFormattedDate,
  parseTimeToMinutes
} from "./state.js";
import {
  playTapSound,
  playCheckSound,
  playUncheckSound
} from "./audio-theme.js";
import { toggleTaskInDate } from "./firebase.js";
import { escapeHtml } from "./ui-helpers.js";

const CAT_COLORS = {
  'Hogar': 'bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-200',
  'Doméstico': 'bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-200',
  'Sistema / PC': 'bg-cyan-500/20 border-cyan-500/50 text-cyan-700 dark:text-cyan-200',
  'Salud': 'bg-rose-500/20 border-rose-500/50 text-rose-700 dark:text-rose-200',
  'Salud / Personal': 'bg-rose-500/20 border-rose-500/50 text-rose-700 dark:text-rose-200',
  'Académico': 'bg-blue-500/20 border-blue-500/50 text-blue-700 dark:text-blue-200',
  'Docencia / Fija': 'bg-sky-500/25 border-sky-500/60 text-sky-700 dark:text-sky-100',
  'Dev': 'bg-cyan-500/20 border-cyan-500/50 text-cyan-700 dark:text-cyan-200',
  'Multimedia': 'bg-amber-500/20 border-amber-500/50 text-amber-700 dark:text-amber-200',
  'Personal': 'bg-sky-500/20 border-sky-500/50 text-sky-700 dark:text-sky-200',
  'Familiar': 'bg-orange-500/20 border-orange-500/50 text-orange-700 dark:text-orange-200',
  'Traslado': 'bg-slate-500/20 border-slate-500/50 text-slate-700 dark:text-slate-200',
  'Pareja ❤️': 'bg-rose-500/25 border-rose-500/60 text-rose-700 dark:text-rose-200'
};
const DEFAULT_COLOR = 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-100';

// Assign side-by-side columns for overlapping events on the same day
function layoutDayEvents(timedEvents) {
  const sorted = [...timedEvents].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const columns = [];
  const clusters = [];
  let currentCluster = [];
  let clusterEnd = -1;

  sorted.forEach(ev => {
    if (ev.startMin >= clusterEnd) {
      if (currentCluster.length > 0) clusters.push(currentCluster);
      currentCluster = [ev];
      clusterEnd = ev.endMin;
    } else {
      currentCluster.push(ev);
      clusterEnd = Math.max(clusterEnd, ev.endMin);
    }
  });
  if (currentCluster.length > 0) clusters.push(currentCluster);

  clusters.forEach(cluster => {
    const colEnds = [];
    cluster.forEach(ev => {
      let placedCol = colEnds.findIndex(end => end <= ev.startMin);
      if (placedCol === -1) {
        placedCol = colEnds.length;
        colEnds.push(ev.endMin);
      } else {
        colEnds[placedCol] = ev.endMin;
      }
      ev.colIndex = placedCol;
    });
    const totalCols = Math.max(1, colEnds.length);
    cluster.forEach(ev => {
      ev.totalCols = totalCols;
      columns.push(ev);
    });
  });

  return columns;
}

export function renderWeekView({ onSelectDay, onOpenAddForDate, onEditEvent }) {
  const container = document.getElementById('weekly-timeline-container');
  if (!container || state.viewMode !== 'week') return;

  const weekStart = state.weekStartDate;
  const dayLabels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const todayStr = getFormattedDate(new Date());
  const selectedStr = getFormattedDate(state.selectedDate);

  // Build 7-day descriptors (Monday -> Sunday)
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const dateStr = getFormattedDate(d);
    const entry = state.weekSchedules[dateStr] || { tasks: [], completedSet: new Set() };
    const timed = [];
    (entry.tasks || []).forEach(task => {
      const startMin = parseTimeToMinutes(task.hora_inicio);
      if (startMin === null) return;
      const clampedStart = Math.max(0, Math.min(1435, startMin));
      let endMin = parseTimeToMinutes(task.hora_fin);
      if (endMin === null || endMin <= clampedStart) {
        const dur = parseInt(task.duracion_min, 10) || 30;
        endMin = Math.min(1440, clampedStart + dur);
      }
      timed.push({
        task,
        startMin: clampedStart,
        endMin: Math.min(1440, endMin),
        durMin: Math.max(5, Math.min(1440, endMin) - clampedStart)
      });
    });

    const laidOut = layoutDayEvents(timed);
    days.push({
      date: d,
      dateStr,
      label: dayLabels[i],
      isToday: dateStr === todayStr,
      isSelected: dateStr === selectedStr,
      completedSet: entry.completedSet || new Set(),
      events: laidOut
    });
  }

  // Compute adaptive pxPerHour so event text is completely visible while preserving proportional hour lengths
  const containerWidth = container.clientWidth || window.innerWidth || 960;
  const timeAxisWidth = 48;
  const approxColWidth = Math.max(42, (containerWidth - timeAxisWidth) / 7);

  let requiredPxPerMin = 44 / 60; // Base: 44px per hour when sparse
  days.forEach(day => {
    day.events.forEach(ev => {
      const subColWidth = Math.max(36, approxColWidth / (ev.totalCols || 1));
      const charsPerLine = Math.max(6, Math.floor((subColWidth - 8) / 5.8));
      const titleLen = (ev.task.name || '').length;
      const lines = Math.max(1, Math.ceil(titleLen / charsPerLine));
      const neededPx = 14 + lines * 13 + 14 + 8; // start time + wrapped title + end time + padding
      ev.neededPx = neededPx;

      // Scale pxPerHour smoothly for events >= 15 min
      if (ev.durMin >= 15) {
        requiredPxPerMin = Math.max(requiredPxPerMin, neededPx / ev.durMin);
      }
    });
  });

  const pxPerHour = Math.max(44, Math.min(180, Math.ceil(requiredPxPerMin * 60)));
  const pxPerMin = pxPerHour / 60;
  const totalHeight = 24 * pxPerHour;

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  container.innerHTML = '';

  // Scrollable wrapper: vertical scroll for 24h, fixed sticky day headers on top
  const scrollWrap = document.createElement('div');
  scrollWrap.className = 'surface-card rounded-2xl overflow-y-auto overflow-x-hidden relative max-h-[calc(100vh-245px)] custom-scroll';

  // Fixed (sticky) Monday-Sunday Header Row
  const headerRow = document.createElement('div');
  headerRow.className = 'sticky top-0 z-20 grid border-b backdrop-blur-md';
  headerRow.style.gridTemplateColumns = `${timeAxisWidth}px repeat(7, minmax(0, 1fr))`;
  headerRow.style.backgroundColor = 'var(--bg-header)';
  headerRow.style.borderColor = 'var(--border-card)';

  const cornerCell = document.createElement('div');
  cornerCell.className = 'py-2.5 px-1 text-[10px] font-bold uppercase text-center border-r flex items-center justify-center';
  cornerCell.style.borderColor = 'var(--border-card)';
  cornerCell.style.color = 'var(--text-secondary)';
  cornerCell.innerText = 'Hora';
  headerRow.appendChild(cornerCell);

  days.forEach(day => {
    const dayCell = document.createElement('button');
    dayCell.type = 'button';
    dayCell.onclick = () => {
      playTapSound();
      if (onSelectDay) onSelectDay(day.date);
    };
    dayCell.className = `py-2 px-0.5 sm:px-1.5 text-center border-r last:border-r-0 cursor-pointer transition-colors hover:bg-sky-500/10 flex flex-col items-center justify-center ${
      day.isToday ? 'bg-sky-500/15' : ''
    }`;
    dayCell.style.borderColor = 'var(--border-card)';
    dayCell.innerHTML = `
      <span class="text-[10px] sm:text-xs font-bold uppercase tracking-wider ${day.isToday ? 'text-sky-500' : ''}" ${!day.isToday ? 'style="color: var(--text-secondary);"' : ''}>${day.label}</span>
      <span class="text-xs sm:text-sm font-extrabold tabular-nums mt-0.5 px-1.5 py-0.5 rounded-full ${
        day.isToday ? 'bg-sky-500 text-white' : ''
      }" ${!day.isToday ? 'style="color: var(--text-primary);"' : ''}>${day.date.getDate()}</span>
    `;
    headerRow.appendChild(dayCell);
  });

  scrollWrap.appendChild(headerRow);

  // 24-Hour Body Grid
  const bodyGrid = document.createElement('div');
  bodyGrid.className = 'grid relative';
  bodyGrid.style.gridTemplateColumns = `${timeAxisWidth}px repeat(7, minmax(0, 1fr))`;
  bodyGrid.style.height = `${totalHeight}px`;

  // Left Time Axis Column
  const timeCol = document.createElement('div');
  timeCol.className = 'relative border-r';
  timeCol.style.borderColor = 'var(--border-card)';
  for (let h = 0; h < 24; h++) {
    const hourTick = document.createElement('div');
    hourTick.className = 'absolute left-0 right-0 pr-1.5 text-right text-[10px] sm:text-[11px] font-bold tabular-nums border-t';
    hourTick.style.top = `${h * pxPerHour}px`;
    hourTick.style.height = `${pxPerHour}px`;
    hourTick.style.borderColor = 'var(--border-card)';
    hourTick.style.color = 'var(--text-secondary)';
    hourTick.innerHTML = `<span class="inline-block pt-1">${String(h).padStart(2, '0')}:00</span>`;
    timeCol.appendChild(hourTick);
  }
  bodyGrid.appendChild(timeCol);

  // 7 Day Columns (Monday -> Sunday)
  days.forEach(day => {
    const col = document.createElement('div');
    col.className = `relative border-r last:border-r-0 ${day.isToday ? 'bg-sky-500/[0.03]' : ''}`;
    col.style.borderColor = 'var(--border-card)';

    // Hour slot backgrounds (clickable to add task on that day & hour)
    for (let h = 0; h < 24; h++) {
      const slot = document.createElement('div');
      slot.className = 'absolute left-0 right-0 border-t hover:bg-sky-500/[0.06] cursor-pointer transition-colors';
      slot.style.top = `${h * pxPerHour}px`;
      slot.style.height = `${pxPerHour}px`;
      slot.style.borderColor = 'var(--border-card)';
      slot.title = `Agregar tarea el ${day.label} ${day.date.getDate()} a las ${String(h).padStart(2, '0')}:00`;
      slot.onclick = () => {
        if (onOpenAddForDate) {
          onOpenAddForDate(day.date, `${String(h).padStart(2, '0')}:00`);
        }
      };
      col.appendChild(slot);
    }

    // Current time marker line on Today's column
    if (day.isToday) {
      const nowLine = document.createElement('div');
      nowLine.className = 'absolute left-0 right-0 z-10 pointer-events-none flex items-center';
      nowLine.style.top = `${nowMin * pxPerMin}px`;
      nowLine.innerHTML = `
        <span class="w-2 h-2 rounded-full bg-rose-500 -ml-1"></span>
        <div class="flex-1 h-[1.5px] bg-rose-500"></div>
      `;
      col.appendChild(nowLine);
    }

    // Proportional Event Blocks
    day.events.forEach(ev => {
      const t = ev.task;
      const isDone = day.completedSet.has(String(t.id));
      const colorCls = CAT_COLORS[t.categoria || t.cat] || DEFAULT_COLOR;
      const topPx = ev.startMin * pxPerMin;
      const propHeight = ev.durMin * pxPerMin;
      const finalHeight = Math.max(propHeight, ev.neededPx || 32);

      const widthPct = 100 / (ev.totalCols || 1);
      const leftPct = (ev.colIndex || 0) * widthPct;

      const block = document.createElement('div');
      block.role = 'button';
      block.tabIndex = 0;
      block.onclick = async (e) => {
        e.stopPropagation();
        if (t.es_fija) {
          playTapSound();
          return;
        }
        if (isDone) playUncheckSound();
        else playCheckSound();
        await toggleTaskInDate(day.dateStr, t.id);
      };
      block.className = `group/ev absolute z-10 rounded-lg border px-1.5 py-1 text-left flex flex-col justify-between items-start transition-opacity shadow-sm ${colorCls} ${
        t.es_fija ? 'cursor-default' : 'cursor-pointer'
      } ${
        isDone ? 'opacity-45 line-through' : 'hover:brightness-110'
      }`;
      block.style.top = `${topPx}px`;
      block.style.minHeight = `${finalHeight}px`;
      block.style.left = `calc(${leftPct}% + 2px)`;
      block.style.width = `calc(${widthPct}% - 4px)`;
      block.title = `${t.hora_inicio}–${t.hora_fin || ''} ${t.name}${t.es_fija ? ' (Evento fijo)' : ''}`;

      const isSystemFixed = String(t.id).startsWith('fija_clase');
      block.innerHTML = `
        <div class="w-full flex items-center justify-between gap-1">
          <span class="text-[9px] sm:text-[10px] font-bold tabular-nums opacity-85 leading-none">${t.es_fija ? '🔒 ' : ''}${escapeHtml(t.hora_inicio || '')}</span>
          ${!isSystemFixed && onEditEvent ? `<button type="button" data-edit-ev="1" title="Modificar evento" class="opacity-80 sm:opacity-0 sm:group-hover/ev:opacity-100 px-1 py-0.5 rounded bg-black/25 hover:bg-black/45 text-white text-[9px] leading-none transition-opacity cursor-pointer">✏️</button>` : ''}
        </div>
        <div class="text-[10px] sm:text-[11px] font-semibold leading-tight whitespace-normal break-words my-0.5 w-full">${escapeHtml(t.name)}</div>
        <div class="text-[9px] sm:text-[10px] font-bold tabular-nums opacity-75 leading-none">${escapeHtml(t.hora_fin || '')}</div>
      `;
      if (!isSystemFixed && onEditEvent) {
        const editBtn = block.querySelector('[data-edit-ev]');
        if (editBtn) {
          editBtn.onclick = (e) => {
            e.stopPropagation();
            onEditEvent(day.date, t.id);
          };
        }
      }
      col.appendChild(block);
    });

    bodyGrid.appendChild(col);
  });

  scrollWrap.appendChild(bodyGrid);
  container.appendChild(scrollWrap);
}
