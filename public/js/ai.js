// Gemini AI Assistant, Cascading Model Fallback, Rescheduling & Logs

import {
  state,
  getFormattedDate,
  getFixedClassesForDate,
  isTeachingRoutineEnabled,
  setTeachingRoutineEnabled,
  upsertRecurringTemplate
} from "./state.js";
import {
  playTapSound,
  playCheckSound
} from "./audio-theme.js";
import {
  syncToFirestore,
  loadDateSchedule,
  logAiOperation,
  deleteAllUserAiLogs
} from "./firebase.js";
import {
  render,
  hideRolloverBanner
} from "./timeline.js";
import {
  escapeHtml,
  showToast,
  showConfirmModal
} from "./ui-helpers.js";

const GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash'
];

function getApiKeyStorageKey() {
  return state.currentUser ? `agenda_gemini_key_${state.currentUser.uid}` : 'sergio_gemini_api_key';
}

export function getApiKey() {
  return localStorage.getItem(getApiKeyStorageKey()) || localStorage.getItem('sergio_gemini_api_key') || '';
}

export function saveApiKey() {
  const input = document.getElementById('gemini-api-key-input');
  if (!input) return;
  const key = input.value.trim();
  if (!key) {
    showToast('Por favor ingresa una API Key válida.', 'warning');
    return;
  }
  localStorage.setItem(getApiKeyStorageKey(), key);
  checkApiKeyBanner();
  showToast('API Key guardada de forma segura en tu navegador.', 'success');
  closeSettingsModal();
}

export function getPreferredModel() {
  const stored = localStorage.getItem('agenda_gemini_preferred_model') || localStorage.getItem('sergio_gemini_preferred_model');
  if (stored && GEMINI_MODELS.includes(stored)) {
    return stored;
  }
  localStorage.setItem('agenda_gemini_preferred_model', GEMINI_MODELS[0]);
  return GEMINI_MODELS[0];
}

export function savePreferredModel() {
  const select = document.getElementById('gemini-model-select');
  if (!select) return;
  const model = select.value;
  localStorage.setItem('agenda_gemini_preferred_model', model);
  updateModelBadges(model);
}

export function saveTeachingRoutineSetting() {
  const toggle = document.getElementById('teaching-routine-toggle');
  if (!toggle) return;
  setTeachingRoutineEnabled(toggle.checked);
  loadDateSchedule(getFormattedDate(state.selectedDate));
}

export function updateModelBadges(modelName) {
  const currentBadge = document.getElementById('current-model-badge');
  if (currentBadge) currentBadge.innerText = modelName;
  const aiBadge = document.getElementById('ai-active-model');
  if (aiBadge) aiBadge.innerText = `⚡ ${modelName}`;
  const select = document.getElementById('gemini-model-select');
  if (select && select.value !== modelName) select.value = modelName;
}

export function toggleKeyVisibility() {
  const input = document.getElementById('gemini-api-key-input');
  if (input) {
    input.classList.toggle('masked-secret');
  }
}

export function checkApiKeyBanner() {
  const banner = document.getElementById('ai-apikey-banner');
  const key = getApiKey();
  if (banner) {
    banner.className = key ? 'hidden' : 'p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs sm:text-sm text-amber-300 space-y-1.5 flex-shrink-0';
  }
  const keyInput = document.getElementById('gemini-api-key-input');
  if (keyInput && key) {
    keyInput.value = key;
  }
  const routineToggle = document.getElementById('teaching-routine-toggle');
  if (routineToggle) {
    routineToggle.checked = isTeachingRoutineEnabled();
  }
  updateModelBadges(getPreferredModel());
}

export function renderLogsModal() {
  const container = document.getElementById('logs-list-container');
  const countBadge = document.getElementById('logs-count-badge');
  const avgBadge = document.getElementById('logs-avg-time');
  if (!container) return;

  const logs = state.aiLogs || [];
  if (logs.length === 0) {
    container.innerHTML = `
      <div class="p-10 text-center rounded-3xl bg-white/[0.02] border border-white/[0.06] text-slate-400 space-y-3">
        <span class="text-4xl inline-block">☕</span>
        <div class="text-base font-bold text-white">No hay logs de IA registrados aún</div>
        <p class="text-xs text-slate-400">Cada instrucción o consulta que le pidas al Asistente IA registrará aquí su trazabilidad, tiempos de respuesta y estados en Firebase.</p>
      </div>
    `;
    if (countBadge) countBadge.innerText = '0 registros';
    if (avgBadge) avgBadge.innerText = 'Promedio: --';
    return;
  }

  let totalDur = 0;
  let validDurCount = 0;
  logs.forEach(l => {
    if (l.total_duration_ms && typeof l.total_duration_ms === 'number') {
      totalDur += l.total_duration_ms;
      validDurCount++;
    }
  });
  const avgSec = validDurCount > 0 ? (totalDur / validDurCount / 1000).toFixed(1) : '--';

  if (countBadge) countBadge.innerText = `${logs.length} ${logs.length === 1 ? 'registro' : 'registros'}`;
  if (avgBadge) avgBadge.innerText = `Promedio: ${avgSec}s`;

  container.innerHTML = '';
  logs.forEach(log => {
    const isSuccess = log.status === 'success';
    const isFallback = log.status === 'fallback_success';

    const statusBadge = isSuccess
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1"><span>✅</span> Éxito directo</span>'
      : (isFallback
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1"><span>⚠️</span> Fallback / Reintento</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center gap-1"><span>❌</span> Error</span>');

    const durationStr = log.total_duration_ms ? `${(log.total_duration_ms / 1000).toFixed(1)}s` : '--';
    const ts = log.timestamp || log.created_at;
    const dateFormatted = ts ? new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: 'short' }) : '';

    const attemptsHtml = (log.attempts || []).map(att => {
      const ok = att.status_code === 200;
      const is429 = att.status_code === 429;
      const time = att.duration_ms ? `${(att.duration_ms / 1000).toFixed(1)}s` : '';
      return `
        <div class="flex items-center justify-between py-1 px-2.5 rounded-lg ${ok ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20' : (is429 ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20' : 'bg-rose-500/10 text-rose-300 border border-rose-500/20')} text-[11px] font-mono">
          <span class="flex items-center gap-1.5 truncate">
            <span>${ok ? '✔' : (is429 ? '⚠' : '✖')}</span>
            <span class="font-bold">${att.model}</span>
            <span class="opacity-75">${att.status_code ? `(HTTP ${att.status_code}${is429 ? ' - Saturado' : ''})` : ''}</span>
          </span>
          <span class="flex-shrink-0 ml-2 font-bold">${time}</span>
        </div>
      `;
    }).join('');

    const card = document.createElement('div');
    card.className = "p-3.5 sm:p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-2.5 backdrop-blur-md hover:border-white/20 transition-all";
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-2">
          ${statusBadge}
          <span class="text-xs font-mono font-bold text-indigo-300 px-2.5 py-0.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
            ⚡ ${log.model_used || log.model || 'Desconocido'}
          </span>
          <span class="text-xs font-mono text-slate-400">⏱️ ${durationStr}</span>
        </div>
        <span class="text-[11px] font-mono text-slate-500">${dateFormatted}</span>
      </div>

      <div class="p-2.5 rounded-xl bg-black/40 border border-white/[0.06] text-xs font-mono text-slate-200">
        <span class="text-indigo-400 font-bold">Instrucción:</span> "${escapeHtml(log.prompt || '')}"
      </div>

      ${attemptsHtml ? `
        <div class="space-y-1">
          <div class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Trazabilidad de Modelos Evaluados:</div>
          <div class="space-y-1">${attemptsHtml}</div>
        </div>
      ` : ''}

      ${log.thought ? `
        <div class="p-2.5 rounded-xl bg-purple-950/20 border border-purple-500/25 text-xs text-purple-200 space-y-1">
          <div class="text-[10px] uppercase font-bold text-purple-400 tracking-wider flex items-center gap-1.5">
            <span class="ia-badge px-1.5 py-0.5 rounded text-[9px]">IA</span> Razonamiento interno (Thinking Process):
          </div>
          <div class="font-mono text-[11px] opacity-90 whitespace-pre-wrap max-h-36 overflow-y-auto custom-scroll">${escapeHtml(log.thought)}</div>
        </div>
      ` : ''}

      ${log.explanation ? `
        <div class="text-xs text-slate-300 leading-relaxed pt-1 border-t border-white/[0.06]">
          <span class="text-emerald-400 font-bold">Respuesta IA:</span> ${escapeHtml(log.explanation)}
        </div>
      ` : ''}
      ${log.error ? `
        <div class="text-xs text-rose-300 leading-relaxed pt-1 border-t border-rose-500/20">
          <span class="text-rose-400 font-bold">Error:</span> ${escapeHtml(log.error)}
        </div>
      ` : ''}
    `;
    container.appendChild(card);
  });
}

export function openLogsModal() {
  playTapSound();
  document.getElementById('logs-modal')?.classList.remove('hidden');
  renderLogsModal();
}

export function closeLogsModal() {
  playTapSound();
  document.getElementById('logs-modal')?.classList.add('hidden');
}

export async function clearAiLogs() {
  const confirmed = await showConfirmModal({
    title: 'Limpiar logs de IA',
    message: '¿Seguro que deseas eliminar tus logs de IA en Firebase Firestore?',
    confirmText: 'Limpiar',
    danger: true
  });
  if (!confirmed) return;
  try {
    await deleteAllUserAiLogs();
    state.aiLogs = [];
    renderLogsModal();
  } catch (e) {
    console.error('Error al limpiar logs:', e);
    state.aiLogs = [];
    renderLogsModal();
  }
}

function parseAiJsonResponse(text) {
  if (!text || typeof text !== 'string') throw new Error("Texto de respuesta vacío de la IA.");
  let clean = text.trim();
  if (clean.startsWith('```')) {
    clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  const firstBrace = clean.indexOf('{');
  const lastBrace = clean.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1) {
    clean = clean.substring(firstBrace, lastBrace + 1);
  }
  return JSON.parse(clean);
}

async function callGeminiApiWithFallback(promptText, currentTasksContext, progressCallback = null) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("Por favor configura tu API Key de Google Gemini en ⚙️ Ajustes.");
  }

  const activeDateStr = getFormattedDate(state.selectedDate);
  const dayOfWeekNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const dayName = dayOfWeekNames[state.selectedDate.getDay()];
  const userName = state.currentUser?.displayName || 'el usuario';
  const routineNote = isTeachingRoutineEnabled()
    ? `REGLAS DE DOCENCIA (BLOQUES FIJOS INAMOVIBLES):
- LUNES, MIÉRCOLES Y VIERNES: Clases de 18:30 a 20:30 (2 horas). No muevas ni superpongas tareas en este horario.
- MARTES Y JUEVES: Clases de 18:30 a 19:30 (1 hora). No muevas ni superpongas tareas en este horario.`
    : `Las tareas marcadas con "es_fija": true son inamovibles.`;

  const systemInstruction = `Eres el Asistente Experto de Gestión de Agenda de ${userName}.
Tu misión es interpretar instrucciones en lenguaje natural para hacer operaciones CRUD (crear, modificar, reprogramar o eliminar) sobre la agenda del día ${dayName} (${activeDateStr}).

${routineNote}

EVENTOS FIJOS Y RECURRENTES:
- Si el usuario pide agregar o marcar un evento como **fijo**, **bloque fijo**, **inamovible**, **obligatorio** o **sin check** (de cualquier categoría: gimnasio, trabajo, clases, familia, etc.), asigna "es_fija": true en ese objeto de tarea. Las tareas con "es_fija": true no requieren marcarse como completadas y tienen el botón de completar bloqueado.
- Si el usuario pide que un evento (normal o fijo) se repita (ej. "todos los días", "lunes a viernes", "cada semana", o en días específicos como "lunes, miércoles y viernes"), asigna:
  - "recurrence": "none" | "daily" | "weekdays" | "weekly" | "custom"
  - "days_of_week": arreglo de números [0..6] donde 0=Domingo, 1=Lunes, 2=Martes, 3=Miércoles, 4=Jueves, 5=Viernes, 6=Sábado (obligatorio si recurrence es "custom").

REGLA VITAL DE CONSERVACIÓN Y PLANIFICACIÓN:
- En "updated_tasks" DEBES DEVOLVER LA LISTA COMPLETA DE TODAS LAS TAREAS DEL DÍA (${activeDateStr}).
- Si el usuario pide AGREGAR una tarea: MANTÉN todas las tareas que ya existen e INSERTA la nueva tarea en la lista.
- Si el usuario pide REPROGRAMAR o INICIAR DÍA con tareas pendientes de ayer: asigna horarios cómodos y secuenciales para hoy, sin superposiciones y todas en estado "pendiente".
- Si el usuario pide MODIFICAR: Mantén todas las demás tareas intactas y modifica solo los campos correspondientes.
- Si el usuario pide ELIMINAR: Devuelve la lista completa de tareas excepto la eliminada.

TAREAS ACTUALES DEL DÍA (${currentTasksContext.length} tareas):
${JSON.stringify(currentTasksContext, null, 2)}

INSTRUCCIÓN DEL USUARIO: "${promptText}"

DEBES RESPONDER EXCLUSIVAMENTE UN OBJETO JSON con esta estructura exacta:
{
  "explanation": "Explicación breve y amigable en español de los cambios aplicados.",
  "action_type": "full_schedule" | "added_tasks",
  "updated_tasks": [
    {
      "id": "string único",
      "name": "string",
      "hora_inicio": "HH:MM",
      "hora_fin": "HH:MM",
      "duracion_min": número,
      "categoria": "General" | "Académico" | "Familiar" | "Personal" | "Hogar" | "Doméstico" | "Dev" | "Sistema / PC" | "Multimedia" | "Salud" | "Salud / Personal" | "Traslado" | "Pareja ❤️" | "Docencia / Fija",
      "es_fija": booleano,
      "recurrence": "none" | "daily" | "weekdays" | "weekly" | "custom",
      "days_of_week": [1, 3, 5],
      "estado": "pendiente" | "completada",
      "notas": "string"
    }
  ]
}`;

  const preferred = getPreferredModel();
  const modelsQueue = [preferred, ...GEMINI_MODELS.filter(m => m !== preferred)];
  const startTimeTotal = Date.now();
  const attemptsLog = [];
  let lastError = null;

  for (let i = 0; i < modelsQueue.length; i++) {
    const model = modelsQueue[i];
    const attemptStart = Date.now();
    if (progressCallback) {
      progressCallback({
        step: 'attempting',
        model,
        index: i + 1,
        total: modelsQueue.length,
        message: `Consultando ${model} (ultra-rápido)...`
      });
    }

    try {
      const gcUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const fetchWithTimeout = async (payload, timeoutMs = 8500) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(gcUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            },
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          clearTimeout(timer);
          return res;
        } catch (err) {
          clearTimeout(timer);
          throw err;
        }
      };

      const fastPayload = {
        contents: [{ parts: [{ text: `${systemInstruction}\n\nINSTRUCCIÓN: "${promptText}"` }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingBudget: 0 }
        }
      };

      let gcResp;
      try {
        gcResp = await fetchWithTimeout(fastPayload, 8500);
      } catch (netErr) {
        if (netErr.name === 'AbortError') {
          const attemptDur = Date.now() - attemptStart;
          attemptsLog.push({
            model,
            api_type: 'generateContent',
            status_code: 408,
            duration_ms: attemptDur,
            error_message: 'Tiempo de espera excedido (>8.5s)',
            saturated: true
          });
          if (progressCallback) {
            progressCallback({
              step: 'saturated',
              model,
              duration_ms: attemptDur,
              message: `⚠️ ${model} demoró más de 8s. Activando respaldo inmediato...`
            });
          }
          continue;
        }
        throw netErr;
      }

      if (gcResp.status === 400) {
        const errData = await gcResp.clone().json().catch(() => ({}));
        const errMsg = errData.error?.message || '';
        if (errMsg.includes('argument') || errMsg.includes('thinking')) {
          const plainPayload = {
            contents: fastPayload.contents,
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json"
            }
          };
          gcResp = await fetchWithTimeout(plainPayload, 8500);
        }
      }

      if (gcResp.status === 429 || gcResp.status === 503) {
        const attemptDur = Date.now() - attemptStart;
        const is503 = gcResp.status === 503;
        attemptsLog.push({
          model,
          api_type: 'generateContent',
          status_code: gcResp.status,
          duration_ms: attemptDur,
          error_message: is503 ? 'Alta demanda temporal (HTTP 503)' : 'Saturación de cuota (HTTP 429)',
          saturated: true
        });
        if (progressCallback) {
          progressCallback({
            step: 'saturated',
            model,
            duration_ms: attemptDur,
            message: `⚠️ ${model} con ${is503 ? 'alta demanda (503)' : 'cuota agotada (429)'}. Probando respaldo...`
          });
        }
        lastError = new Error(`El modelo ${model} retornó HTTP ${gcResp.status}`);
        continue;
      }

      if (!gcResp.ok) {
        const errJson = await gcResp.json().catch(() => ({}));
        const msg = errJson.error?.message || `HTTP ${gcResp.status}`;
        const attemptDur = Date.now() - attemptStart;
        attemptsLog.push({
          model,
          api_type: 'generateContent',
          status_code: gcResp.status,
          duration_ms: attemptDur,
          error_message: msg,
          saturated: false
        });
        if (progressCallback) {
          progressCallback({
            step: 'error_fallback',
            model,
            duration_ms: attemptDur,
            message: `⚠️ ${model} error (${msg}). Probando respaldo...`
          });
        }
        lastError = new Error(msg);
        continue;
      }

      const gcData = await gcResp.json();
      let rawOutputText = '';
      let thoughtText = '';

      if (gcData.candidates?.[0]?.content?.parts) {
        for (const part of gcData.candidates[0].content.parts) {
          if (part.thought) {
            thoughtText += (thoughtText ? '\n' : '') + part.text;
          } else if (part.text) {
            rawOutputText += part.text;
          }
        }
      }

      if (!rawOutputText && gcData.candidates?.[0]?.content?.parts?.[0]?.text) {
        rawOutputText = gcData.candidates[0].content.parts[0].text;
      }

      if (!rawOutputText) {
        throw new Error(`Respuesta vacía del modelo ${model}.`);
      }

      const parsed = parseAiJsonResponse(rawOutputText);
      parsed.model_used = model;
      updateModelBadges(model);

      const attemptDur = Date.now() - attemptStart;
      attemptsLog.push({
        model,
        api_type: 'generateContent',
        status_code: 200,
        duration_ms: attemptDur,
        thought_recorded: Boolean(thoughtText),
        saturated: false
      });

      logAiOperation({
        prompt: promptText,
        model,
        status: i > 0 ? 'fallback_success' : 'success',
        model_used: model,
        api_type: 'generateContent',
        thought: thoughtText || null,
        total_duration_ms: Date.now() - startTimeTotal,
        attempts: attemptsLog,
        explanation: parsed.explanation || '',
        tasks_count: (parsed.updated_tasks || []).length,
        date: activeDateStr
      });

      return parsed;
    } catch (err) {
      const attemptDur = Date.now() - attemptStart;
      attemptsLog.push({
        model,
        status_code: 0,
        duration_ms: attemptDur,
        error_message: err.message,
        saturated: false
      });
      if (progressCallback) {
        progressCallback({
          step: 'error_fallback',
          model,
          duration_ms: attemptDur,
          message: `⚠️ Fallo con ${model}: ${err.message}`
        });
      }
      lastError = err;
    }
  }

  logAiOperation({
    prompt: promptText,
    model: 'ninguno',
    status: 'error',
    model_used: 'ninguno',
    total_duration_ms: Date.now() - startTimeTotal,
    attempts: attemptsLog,
    explanation: lastError ? lastError.message : 'Todos los modelos fallaron',
    tasks_count: 0,
    date: activeDateStr
  });

  throw lastError || new Error("No se pudo conectar con los modelos de Gemini. Verifica tu API Key o conexión.");
}

export async function reschedulePendingTasksWithAi() {
  const dateStr = getFormattedDate(state.selectedDate);
  const dayOfWeekNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const dayName = dayOfWeekNames[state.selectedDate.getDay()];

  if (state.pendingRolloverTasks.length === 0) {
    showToast("No se detectaron tareas no realizadas del día anterior.", "info");
    return;
  }

  const banner = document.getElementById('rollover-banner');
  if (banner) {
    banner.innerHTML = `
      <div class="flex items-center gap-3 p-3 text-indigo-300">
        <span class="w-5 h-5 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin flex-shrink-0"></span>
        <span class="text-sm font-semibold">Gemini IA está planificando y reprogramando tus ${state.pendingRolloverTasks.length} tareas pendientes para hoy ${dayName}...</span>
      </div>
    `;
  }

  const promptText = `Es un nuevo día: ${dayName} (${dateStr}).
Ayer quedaron ${state.pendingRolloverTasks.length} tareas pendientes sin realizar:
${JSON.stringify(state.pendingRolloverTasks.map(t => ({
  id: t.id,
  name: t.name,
  duracion_min: t.duracion_min,
  categoria: t.categoria,
  notas: t.notas
})))}

TU MISIÓN DE REPROGRAMACIÓN INTELIGENTE:
1. Reubica y programa ÚNICAMENTE estas tareas no realizadas en horarios adecuados y diferentes para hoy (${dayName}).
2. NUNCA repitas las tareas que ya fueron completadas ayer.
3. Todas las tareas deben comenzar en estado "pendiente".
4. Asigna horas realistas de inicio (hora_inicio) y fin (hora_fin), respetando pausas para comer o descansar.`;

  try {
    const result = await callGeminiApiWithFallback(promptText, []);
    if (result.updated_tasks && Array.isArray(result.updated_tasks)) {
      state.currentTasks = result.updated_tasks.map(t => ({ ...t, estado: 'pendiente' }));
      state.completedSet = new Set();

      const fixed = getFixedClassesForDate(state.selectedDate);
      fixed.forEach(f => {
        if (!state.currentTasks.some(t => t.id === f.id || (t.id && String(t.id).startsWith('fija_clase')))) {
          state.currentTasks.push(f);
        }
      });

      render();
      await syncToFirestore();
      hideRolloverBanner();
      playCheckSound();
      showToast(`¡Agenda de hoy creada con éxito usando ${result.model_used || 'Gemini'}!`, 'success');
    }
  } catch (err) {
    console.error("Error en reprogramación con IA:", err);
    const useFallback = await showConfirmModal({
      title: 'IA no disponible',
      message: `No se pudo conectar con la IA (${err.message}). ¿Deseas aplicar el Horario Automático Inteligente en su lugar?`,
      confirmText: 'Aplicar Horario Auto'
    });
    if (useFallback) {
      applySmartAutomaticReschedule();
    }
  }
}

export function applySmartAutomaticReschedule() {
  const dateStr = getFormattedDate(state.selectedDate);
  const fixed = getFixedClassesForDate(state.selectedDate);
  if (state.pendingRolloverTasks.length === 0) return;

  let currentHour = 10;
  let currentMin = 0;
  const now = new Date();
  if (getFormattedDate(now) === dateStr && (now.getHours() > 10 || (now.getHours() === 10 && now.getMinutes() > 0))) {
    currentHour = now.getHours();
    currentMin = Math.ceil(now.getMinutes() / 5) * 5 + 5;
    if (currentMin >= 60) {
      currentHour += 1;
      currentMin -= 60;
    }
  }

  const toTimeStr = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const addMinutes = (h, m, mins) => {
    const total = h * 60 + m + mins;
    return [Math.floor(total / 60) % 24, total % 60];
  };

  const rescheduled = [];
  let h = currentHour;
  let m = currentMin;

  const domestic = state.pendingRolloverTasks.filter(t => t.categoria === 'Doméstico' || t.categoria === 'Hogar');
  const others = state.pendingRolloverTasks.filter(t => !domestic.includes(t));

  domestic.forEach(t => {
    const dur = t.duracion_min || 30;
    const startStr = toTimeStr(h, m);
    const [endH, endM] = addMinutes(h, m, dur);
    rescheduled.push({
      ...t,
      hora_inicio: startStr,
      hora_fin: toTimeStr(endH, endM),
      estado: 'pendiente'
    });
    [h, m] = [endH, endM];
  });

  if (h < 13 || (h === 13 && m === 0)) {
    rescheduled.push({
      id: `almuerzo_${dateStr}`,
      name: "Almuerzo y descanso",
      duracion_min: 60,
      categoria: "Familiar",
      estado: "pendiente",
      hora_inicio: "12:30",
      hora_fin: "13:30",
      notas: "Pausa para comer con tranquilidad"
    });
    h = 14;
    m = 0;
  }

  others.forEach(t => {
    if (fixed.length > 0 && h >= 18 && h < 21) {
      h = 21;
      m = 0;
    }
    const dur = t.duracion_min || 30;
    const startStr = toTimeStr(h, m);
    const [endH, endM] = addMinutes(h, m, dur);
    rescheduled.push({
      ...t,
      hora_inicio: startStr,
      hora_fin: toTimeStr(endH, endM),
      estado: 'pendiente'
    });
    [h, m] = [endH, endM];
  });

  fixed.forEach(f => {
    if (!rescheduled.some(t => t.id === f.id || (t.id && String(t.id).startsWith('fija_clase')))) {
      rescheduled.push(f);
    }
  });

  state.currentTasks = rescheduled;
  state.completedSet = new Set();
  render();
  syncToFirestore();
  hideRolloverBanner();
  playCheckSound();
}

function syncAiRecurringTemplates(tasks) {
  if (!Array.isArray(tasks)) return tasks;
  const dateStr = getFormattedDate(state.selectedDate);
  const dayOfWeek = state.selectedDate.getDay();

  return tasks.map(t => {
    const rec = t.recurrence || 'none';
    const rawDays = Array.isArray(t.days_of_week) ? t.days_of_week : (Array.isArray(t.daysOfWeek) ? t.daysOfWeek : []);
    const daysOfWeek = rawDays.map(Number).filter(n => !Number.isNaN(n) && n >= 0 && n <= 6);
    const cleaned = { ...t };
    delete cleaned.days_of_week;
    if (daysOfWeek.length > 0) cleaned.daysOfWeek = daysOfWeek;

    if (rec !== 'none' && ['daily', 'weekdays', 'weekly', 'custom'].includes(rec)) {
      const recurrenceId = cleaned.recurrenceId || `rec_ai_${cleaned.id || Date.now()}`;
      cleaned.recurrenceId = recurrenceId;
      cleaned.recurrence = rec;
      upsertRecurringTemplate({
        recurrenceId,
        recurrence: rec,
        daysOfWeek,
        es_fija: Boolean(cleaned.es_fija),
        startDateStr: dateStr,
        dayOfWeek,
        name: cleaned.name,
        duracion_min: parseInt(cleaned.duracion_min, 10) || 30,
        hora_inicio: cleaned.hora_inicio || '',
        hora_fin: cleaned.hora_fin || '',
        categoria: cleaned.categoria || 'General',
        notas: cleaned.notas || ''
      });
    }
    return cleaned;
  });
}

export async function sendAiInstruction() {
  const input = document.getElementById('ai-prompt-input');
  const sendBtn = document.getElementById('ai-send-btn');
  const chatLog = document.getElementById('ai-chat-log');
  if (!input || !input.value.trim()) return;

  const promptText = input.value.trim();
  input.value = '';
  sendBtn.disabled = true;
  sendBtn.innerText = 'Pensando...';

  const userBubble = document.createElement('div');
  userBubble.className = "p-3 rounded-2xl bg-indigo-600/35 border border-indigo-500/40 text-white ml-6 text-right font-medium";
  userBubble.innerText = promptText;
  chatLog.appendChild(userBubble);
  chatLog.scrollTop = chatLog.scrollHeight;

  const thinkingBubble = document.createElement('div');
  thinkingBubble.id = 'ai-active-thinking-bubble';
  thinkingBubble.className = "p-3.5 rounded-2xl bg-indigo-950/40 border border-indigo-500/30 text-slate-200 mr-4 space-y-2 backdrop-blur-md";
  thinkingBubble.innerHTML = `
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2 font-bold text-white text-xs">
        <span class="w-3.5 h-3.5 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin"></span>
        <span id="ai-thinking-title">Conectando con Google Gemini...</span>
      </div>
      <span id="ai-thinking-timer" class="font-mono text-[11px] text-indigo-400 font-bold">0.0s</span>
    </div>
    <div id="ai-thinking-steps" class="space-y-1 text-[11px] font-mono text-slate-400"></div>
  `;
  chatLog.appendChild(thinkingBubble);
  chatLog.scrollTop = chatLog.scrollHeight;

  const startTime = Date.now();
  const timerInterval = setInterval(() => {
    const timerEl = document.getElementById('ai-thinking-timer');
    if (timerEl) timerEl.innerText = `${((Date.now() - startTime) / 1000).toFixed(1)}s`;
  }, 100);

  const updateProgress = (event) => {
    const titleEl = document.getElementById('ai-thinking-title');
    const stepsEl = document.getElementById('ai-thinking-steps');
    if (titleEl && event.message) titleEl.innerText = event.message;
    if (stepsEl && event.message) {
      const stepDiv = document.createElement('div');
      stepDiv.className = event.step === 'saturated'
        ? 'text-amber-400 font-bold'
        : (event.step === 'error_fallback' ? 'text-rose-400' : 'text-slate-400');
      stepDiv.innerText = `• ${event.message}`;
      stepsEl.appendChild(stepDiv);
      chatLog.scrollTop = chatLog.scrollHeight;
    }
  };

  try {
    const result = await callGeminiApiWithFallback(promptText, state.currentTasks, updateProgress);
    clearInterval(timerInterval);
    if (thinkingBubble.parentNode) thinkingBubble.parentNode.removeChild(thinkingBubble);

    if (result.updated_tasks && Array.isArray(result.updated_tasks)) {
      const incomingIds = new Set(result.updated_tasks.map(t => String(t.id)));
      const hasPreservedExisting = state.currentTasks.some(t => incomingIds.has(String(t.id)));

      if (!hasPreservedExisting && state.currentTasks.length > 0 && result.updated_tasks.length < state.currentTasks.length) {
        state.currentTasks = [...state.currentTasks, ...syncAiRecurringTemplates(result.updated_tasks)];
      } else {
        state.currentTasks = syncAiRecurringTemplates(result.updated_tasks);
      }

      const fixed = getFixedClassesForDate(state.selectedDate);
      fixed.forEach(f => {
        if (!state.currentTasks.some(t => t.id === f.id || (t.id && String(t.id).startsWith('fija_clase')))) {
          state.currentTasks.push(f);
        }
      });

      render();
      await syncToFirestore();
      playCheckSound();
    }

    const modelBadge = document.getElementById('ai-active-model');
    if (modelBadge && result.model_used) {
      modelBadge.innerText = `⚡ ${result.model_used} (Activo)`;
    }

    const totalSec = ((Date.now() - startTime) / 1000).toFixed(1);
    const aiBubble = document.createElement('div');
    aiBubble.className = "p-3.5 rounded-2xl bg-slate-900/90 border border-emerald-500/40 text-slate-200 mr-4 space-y-2 backdrop-blur-md";
    aiBubble.innerHTML = `
      <div class="flex items-center justify-between">
        <div class="text-xs text-emerald-400 font-bold uppercase flex items-center gap-1.5">
          <span>✨</span> Agenda actualizada con éxito (${result.model_used})
        </div>
        <span class="text-[11px] font-mono text-slate-400">⏱️ ${totalSec}s</span>
      </div>
      <div class="text-xs sm:text-sm text-slate-300 leading-relaxed">${escapeHtml(result.explanation)}</div>
      <div class="pt-1 flex items-center justify-between border-t border-white/[0.06] text-[11px]">
        <span class="text-slate-500 font-mono">Registro guardado en Firebase</span>
        <button onclick="window.openLogsModal()" class="text-indigo-400 hover:text-indigo-300 font-bold hover:underline flex items-center gap-1">
          <span>📋</span> Ver log
        </button>
      </div>
    `;
    chatLog.appendChild(aiBubble);
    chatLog.scrollTop = chatLog.scrollHeight;
  } catch (err) {
    clearInterval(timerInterval);
    if (thinkingBubble.parentNode) thinkingBubble.parentNode.removeChild(thinkingBubble);

    console.error("AI Assistant error:", err);
    const errBubble = document.createElement('div');
    errBubble.className = "p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 mr-4 text-xs sm:text-sm space-y-2 backdrop-blur-md";
    errBubble.innerHTML = `
      <div class="font-bold flex items-center gap-1.5"><span>❌</span> Error al procesar:</div>
      <div>${escapeHtml(err.message)}</div>
      <div class="pt-1 flex justify-end">
        <button onclick="window.openLogsModal()" class="text-rose-400 hover:underline font-bold text-xs flex items-center gap-1">
          <span>📋</span> Ver log en Firebase
        </button>
      </div>
    `;
    chatLog.appendChild(errBubble);
    chatLog.scrollTop = chatLog.scrollHeight;
  } finally {
    sendBtn.disabled = false;
    sendBtn.innerHTML = '<span class="ia-badge px-1.5 py-0.5 rounded text-[10px]">IA</span><span>Enviar</span>';
  }
}

export function useAiSuggestion(text) {
  const input = document.getElementById('ai-prompt-input');
  if (input) {
    input.value = text;
    input.focus();
  }
}

export function openAiModal() {
  playTapSound();
  checkApiKeyBanner();
  document.getElementById('ai-modal')?.classList.remove('hidden');
}

export function closeAiModal() {
  playTapSound();
  document.getElementById('ai-modal')?.classList.add('hidden');
}

export function openSettingsModal() {
  playTapSound();
  checkApiKeyBanner();
  document.getElementById('settings-modal')?.classList.remove('hidden');
}

export function closeSettingsModal() {
  playTapSound();
  document.getElementById('settings-modal')?.classList.add('hidden');
}

export function useEditAiSuggestion(text) {
  const input = document.getElementById('edit-ai-prompt');
  if (input) {
    input.value = text;
    input.focus();
  }
}

export async function submitAiTaskEdit() {
  const idStr = state.editingTaskId;
  if (!idStr) return;
  const task = state.currentTasks.find(t => String(t.id) === idStr);
  if (!task) return;

  const input = document.getElementById('edit-ai-prompt');
  const sendBtn = document.getElementById('edit-ai-send-btn');
  const statusEl = document.getElementById('edit-ai-status');
  const instruction = input?.value.trim() || '';

  if (!instruction) {
    input?.focus();
    return;
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    if (statusEl) {
      statusEl.classList.remove('hidden');
      statusEl.className = 'p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300';
      statusEl.innerText = 'Falta configurar tu Google Gemini API Key en Ajustes.';
    }
    return;
  }

  if (sendBtn) {
    sendBtn.disabled = true;
    sendBtn.innerHTML = '<span class="w-3.5 h-3.5 rounded-full border-2 border-[#39FF14] border-t-transparent animate-spin"></span><span>Aplicando...</span>';
  }
  if (statusEl) {
    statusEl.classList.remove('hidden');
    statusEl.className = 'p-3 rounded-xl bg-[#071409] border border-[#39FF14]/40 text-xs text-[#39FF14] font-medium';
    statusEl.innerText = 'Consultando IA para modificar el evento...';
  }

  const targetedPrompt = `Modifica ÚNICAMENTE el evento con id "${task.id}" llamado "${task.name}" (horario actual: ${task.hora_inicio || 'sin hora'} - ${task.hora_fin || ''}, duración: ${task.duracion_min || 30} min, categoría: ${task.categoria || 'General'}, notas: "${task.notas || ''}"). Mantén intactos todos los demás eventos de la agenda salvo que sea necesario evitar choques. Instrucción del usuario: ${instruction}`;

  try {
    const result = await callGeminiApiWithFallback(targetedPrompt, state.currentTasks, (ev) => {
      if (statusEl && ev.message) statusEl.innerText = ev.message;
    });

    if (result.updated_tasks && Array.isArray(result.updated_tasks)) {
      const incomingIds = new Set(result.updated_tasks.map(t => String(t.id)));
      const hasPreservedExisting = state.currentTasks.some(t => incomingIds.has(String(t.id)) && String(t.id) !== idStr);

      if (!hasPreservedExisting && state.currentTasks.length > 1 && result.updated_tasks.length <= 1) {
        const updatedSingle = syncAiRecurringTemplates(result.updated_tasks)[0];
        if (updatedSingle) {
          state.currentTasks = state.currentTasks.map(t => String(t.id) === idStr ? { ...updatedSingle, id: idStr } : t);
        }
      } else {
        state.currentTasks = syncAiRecurringTemplates(result.updated_tasks);
      }

      const fixed = getFixedClassesForDate(state.selectedDate);
      fixed.forEach(f => {
        if (!state.currentTasks.some(t => t.id === f.id || (t.id && String(t.id).startsWith('fija_clase')))) {
          state.currentTasks.push(f);
        }
      });

      render();
      await syncToFirestore();
      playCheckSound();
    }

    state.editingTaskId = null;
    document.getElementById('edit-event-modal')?.classList.add('hidden');
  } catch (err) {
    console.error('Error modificando evento con IA:', err);
    if (statusEl) {
      statusEl.classList.remove('hidden');
      statusEl.className = 'p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300';
      statusEl.innerText = `Error: ${err.message}`;
    }
  } finally {
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.innerHTML = '<span class="ia-badge px-1.5 py-0.5 rounded text-[10px]">IA</span><span>Aplicar con IA</span>';
    }
  }
}
