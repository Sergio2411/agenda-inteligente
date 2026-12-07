// Bulk CSV Import Module (Normal, Recurring & Fixed Events)

import {
  state,
  getFormattedDate,
  parseTimeToMinutes,
  upsertRecurringTemplate
} from "./state.js";
import { playTapSound, playCheckSound } from "./audio-theme.js";
import { appendTasksToDate, syncToFirestore, loadWeekSchedules } from "./firebase.js";
import { render } from "./timeline.js";
import { escapeHtml, showToast } from "./ui-helpers.js";

export const DEMO_CSV_TEXT = [
  'nombre,tipo,fecha,hora_inicio,hora_fin,duracion_min,categoria,repeticion,dias,notas',
  'Revisión de correo,normal,,08:30,09:00,30,Personal,daily,,Todos los días',
  'Almuerzo en familia,fijo,,13:00,14:00,60,Familiar,weekdays,,Bloque fijo L-V',
  'Clases de Matemática,fijo,,18:30,20:30,120,Docencia / Fija,custom,"lun,mie,vie",Horario inamovible',
  'Cita médica,fijo,2026-12-10,10:00,11:00,60,Salud,none,,Bloque fijo fecha puntual',
  'Entrega de informe,normal,2026-12-08,15:00,,90,Académico,none,,Evento normal con duración'
].join('\n');

const DAY_TOKEN_MAP = {
  '0': 0, '7': 0, 'dom': 0, 'domingo': 0, 'd': 0, 'sun': 0,
  '1': 1, 'lun': 1, 'lunes': 1, 'l': 1, 'mon': 1,
  '2': 2, 'mar': 2, 'martes': 2, 'm': 2, 'tue': 2,
  '3': 3, 'mie': 3, 'mié': 3, 'miercoles': 3, 'miércoles': 3, 'x': 3, 'wed': 3,
  '4': 4, 'jue': 4, 'jueves': 4, 'j': 4, 'thu': 4,
  '5': 5, 'vie': 5, 'viernes': 5, 'v': 5, 'fri': 5,
  '6': 6, 'sab': 6, 'sáb': 6, 'sabado': 6, 'sábado': 6, 's': 6, 'sat': 6
};

function splitCsvLine(line, delimiter) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeTimeStr(val) {
  if (!val) return '';
  const m = String(val).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function minutesToTimeStr(totalMin) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMin));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function parseDaysList(raw) {
  if (!raw) return [];
  const tokens = String(raw).toLowerCase().split(/[\s,;|/]+/).filter(Boolean);
  const days = new Set();
  tokens.forEach(tok => {
    if (tok in DAY_TOKEN_MAP) days.add(DAY_TOKEN_MAP[tok]);
  });
  return Array.from(days).sort((a, b) => a - b);
}

function normalizeRecurrence(raw, hasCustomDays) {
  const val = String(raw || '').trim().toLowerCase();
  if (!val || val === 'none' || val === 'unico' || val === 'único') {
    return hasCustomDays ? 'custom' : 'none';
  }
  if (['daily', 'diario', 'todos', 'everyday'].includes(val)) return 'daily';
  if (['weekdays', 'lun-vie', 'lv', 'laboral', 'semana'].includes(val)) return 'weekdays';
  if (['weekly', 'semanal'].includes(val)) return 'weekly';
  if (['custom', 'especifico', 'específicos', 'dias', 'días'].includes(val)) return 'custom';
  return hasCustomDays ? 'custom' : 'none';
}

export function parseCsvEvents(rawText) {
  const lines = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return { events: [], errors: [] };

  const headerLine = lines[0];
  const delimiter = headerLine.includes(';') && !headerLine.includes(',') ? ';' : ',';
  const firstCols = splitCsvLine(headerLine, delimiter).map(c => c.toLowerCase());
  const hasHeader = firstCols.some(c => ['nombre', 'name', 'titulo', 'título', 'evento'].includes(c));

  const colIndex = {};
  if (hasHeader) {
    firstCols.forEach((h, idx) => { colIndex[h] = idx; });
  }

  const getField = (cols, names, fallbackIdx) => {
    if (hasHeader) {
      for (const n of names) {
        if (n in colIndex) return cols[colIndex[n]] ?? '';
      }
      return '';
    }
    return cols[fallbackIdx] ?? '';
  };

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const defaultDate = getFormattedDate(state.selectedDate);
  const events = [];
  const errors = [];

  dataLines.forEach((line, idx) => {
    const rowNum = hasHeader ? idx + 2 : idx + 1;
    const cols = splitCsvLine(line, delimiter);
    const name = getField(cols, ['nombre', 'name', 'titulo', 'título', 'evento'], 0).trim();
    if (!name) {
      errors.push(`Fila ${rowNum}: falta el nombre del evento.`);
      return;
    }

    const rawType = getField(cols, ['tipo', 'type', 'es_fija', 'fijo'], 1).trim().toLowerCase();
    const esFija = ['fijo', 'fija', 'fixed', 'true', '1', 'si', 'sí'].includes(rawType);

    const rawDate = getField(cols, ['fecha', 'date'], 2).trim();
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : defaultDate;
    if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      errors.push(`Fila ${rowNum}: fecha "${rawDate}" inválida (usa YYYY-MM-DD).`);
      return;
    }

    const horaInicio = normalizeTimeStr(getField(cols, ['hora_inicio', 'inicio', 'start'], 3));
    let horaFin = normalizeTimeStr(getField(cols, ['hora_fin', 'fin', 'end'], 4));
    let durMin = parseInt(getField(cols, ['duracion_min', 'duracion', 'duración', 'duration'], 5), 10);

    if (!horaInicio) {
      errors.push(`Fila ${rowNum} ("${name}"): hora_inicio inválida o vacía (usa HH:MM).`);
      return;
    }

    const startMin = parseTimeToMinutes(horaInicio);
    if (horaFin) {
      const endMin = parseTimeToMinutes(horaFin);
      if (endMin > startMin && (Number.isNaN(durMin) || durMin <= 0)) {
        durMin = endMin - startMin;
      }
    }
    if (Number.isNaN(durMin) || durMin <= 0) durMin = 30;
    if (!horaFin) {
      horaFin = minutesToTimeStr(startMin + durMin);
    }

    const categoria = getField(cols, ['categoria', 'categoría', 'category'], 6).trim() || (esFija ? 'Docencia / Fija' : 'General');
    const daysOfWeek = parseDaysList(getField(cols, ['dias', 'días', 'days'], 8));
    const recurrence = normalizeRecurrence(getField(cols, ['repeticion', 'repetición', 'recurrence'], 7), daysOfWeek.length > 0);
    if (recurrence === 'custom' && daysOfWeek.length === 0) {
      errors.push(`Fila ${rowNum} ("${name}"): repetición "custom" requiere columna "dias" (ej. lun,mie,vie).`);
      return;
    }

    const notas = getField(cols, ['notas', 'nota', 'notes'], 9).trim() || (esFija ? '🔒 Bloque fijo (CSV)' : 'Importado desde CSV');

    events.push({
      name,
      es_fija: esFija,
      fecha,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
      duracion_min: durMin,
      categoria,
      recurrence,
      daysOfWeek,
      notas
    });
  });

  return { events, errors };
}

export function openCsvImportModal() {
  playTapSound();
  const modal = document.getElementById('csv-import-modal');
  const demoEl = document.getElementById('csv-demo-preview');
  if (demoEl) demoEl.textContent = DEMO_CSV_TEXT;
  if (modal) modal.classList.remove('hidden');
  previewCsvImport();
}

export function closeCsvImportModal() {
  playTapSound();
  const modal = document.getElementById('csv-import-modal');
  if (modal) modal.classList.add('hidden');
}

export async function copyDemoCsv() {
  playTapSound();
  try {
    await navigator.clipboard.writeText(DEMO_CSV_TEXT);
    showToast('Demo CSV copiado al portapapeles.', 'success');
  } catch (e) {
    showToast('No se pudo copiar automáticamente.', 'warning');
  }
}

export function useDemoCsvInInput() {
  playTapSound();
  const input = document.getElementById('csv-text-input');
  if (input) {
    input.value = DEMO_CSV_TEXT;
    previewCsvImport();
  }
}

export function downloadDemoCsv() {
  playTapSound();
  const blob = new Blob([DEMO_CSV_TEXT], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'demo_agenda.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Archivo demo_agenda.csv descargado.', 'success');
}

export function handleCsvFileUpload(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const input = document.getElementById('csv-text-input');
    if (input) {
      input.value = String(e.target?.result || '');
      previewCsvImport();
    }
  };
  reader.readAsText(file, 'UTF-8');
}

export function previewCsvImport() {
  const text = document.getElementById('csv-text-input')?.value || '';
  const box = document.getElementById('csv-preview-box');
  if (!box) return;

  if (!text.trim()) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }

  const { events, errors } = parseCsvEvents(text);
  const fixedCount = events.filter(e => e.es_fija).length;
  const recCount = events.filter(e => e.recurrence !== 'none').length;
  const normalCount = events.length - fixedCount;

  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex flex-wrap items-center gap-2 text-slate-200 font-semibold">
      <span class="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300">✅ ${events.length} válidos</span>
      <span class="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300">Normales: ${normalCount}</span>
      <span class="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300">🔒 Fijos: ${fixedCount}</span>
      <span class="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300">🔁 Recurrentes: ${recCount}</span>
    </div>
    ${errors.length > 0 ? `<div class="text-rose-400 text-[11px] space-y-0.5 pt-1">${errors.map(err => `<div>⚠️ ${escapeHtml(err)}</div>`).join('')}</div>` : ''}
  `;
}

export async function executeCsvImport() {
  const text = document.getElementById('csv-text-input')?.value || '';
  if (!text.trim()) {
    showToast('Pega un texto CSV o sube un archivo primero.', 'warning');
    return;
  }

  const { events, errors } = parseCsvEvents(text);
  if (events.length === 0) {
    showToast(errors[0] || 'No se encontraron eventos válidos en el CSV.', 'error');
    return;
  }

  const activeDateStr = getFormattedDate(state.selectedDate);
  const activeDayOfWeek = state.selectedDate.getDay();
  const baseTs = Date.now();
  const byDate = new Map();
  let importedCount = 0;

  events.forEach((ev, idx) => {
    if (ev.recurrence !== 'none') {
      const recurrenceId = `rec_csv_${baseTs}_${idx}`;
      const [y, m, d] = ev.fecha.split('-').map(Number);
      const startDayOfWeek = new Date(y, m - 1, d).getDay();

      upsertRecurringTemplate({
        recurrenceId,
        recurrence: ev.recurrence,
        daysOfWeek: ev.daysOfWeek,
        es_fija: ev.es_fija,
        startDateStr: ev.fecha,
        dayOfWeek: startDayOfWeek,
        name: ev.name,
        duracion_min: ev.duracion_min,
        hora_inicio: ev.hora_inicio,
        hora_fin: ev.hora_fin,
        categoria: ev.categoria,
        notas: ev.notas
      });

      const appliesActiveDate =
        activeDateStr >= ev.fecha && (
          ev.recurrence === 'daily' ||
          (ev.recurrence === 'weekdays' && activeDayOfWeek >= 1 && activeDayOfWeek <= 5) ||
          (ev.recurrence === 'weekly' && activeDayOfWeek === startDayOfWeek) ||
          (ev.recurrence === 'custom' && ev.daysOfWeek.includes(activeDayOfWeek))
        );

      if (appliesActiveDate) {
        const list = byDate.get(activeDateStr) || [];
        list.push({
          id: `${recurrenceId}_${activeDateStr}`,
          recurrenceId,
          recurrence: ev.recurrence,
          daysOfWeek: ev.recurrence === 'custom' ? ev.daysOfWeek : undefined,
          es_fija: ev.es_fija,
          name: ev.name,
          duracion_min: ev.duracion_min,
          hora_inicio: ev.hora_inicio,
          hora_fin: ev.hora_fin,
          categoria: ev.categoria,
          notas: ev.notas,
          estado: 'pendiente'
        });
        byDate.set(activeDateStr, list);
      }
      importedCount++;
    } else {
      const list = byDate.get(ev.fecha) || [];
      list.push({
        id: `csv_${baseTs}_${idx}`,
        es_fija: ev.es_fija,
        name: ev.name,
        duracion_min: ev.duracion_min,
        hora_inicio: ev.hora_inicio,
        hora_fin: ev.hora_fin,
        categoria: ev.categoria,
        notas: ev.notas,
        estado: 'pendiente'
      });
      byDate.set(ev.fecha, list);
      importedCount++;
    }
  });

  for (const [dateStr, tasksToAdd] of byDate.entries()) {
    if (dateStr === activeDateStr) {
      state.currentTasks = [...state.currentTasks, ...tasksToAdd];
    } else {
      await appendTasksToDate(dateStr, tasksToAdd);
    }
  }

  render();
  if (byDate.has(activeDateStr)) {
    await syncToFirestore();
  }
  if (state.viewMode === 'week') {
    loadWeekSchedules(state.weekStartDate);
  }

  playCheckSound();
  closeCsvImportModal();
  const input = document.getElementById('csv-text-input');
  if (input) input.value = '';
  const fileInput = document.getElementById('csv-file-input');
  if (fileInput) fileInput.value = '';
  showToast(`Se importaron ${importedCount} evento(s) correctamente.`, 'success');
}
