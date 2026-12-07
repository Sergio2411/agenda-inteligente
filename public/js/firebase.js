// Firebase App, Authentication & Multi-User Firestore Sync

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getFirestore,
  doc,
  onSnapshot,
  setDoc,
  getDoc,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  deleteDoc,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

import {
  state,
  getFormattedDate,
  getPreviousDateStr,
  getFixedClassesForDate,
  getRecurringTasksForDate
} from "./state.js";
import { showToast } from "./ui-helpers.js";

const firebaseConfig = {
  projectId: "sample-firebase-ai-app-efacd",
  appId: "1:317897340974:web:f4efb331ae941ebfd607bf",
  storageBucket: "sample-firebase-ai-app-efacd.firebasestorage.app",
  apiKey: "AIzaSyBm7BW5rNpuBjibLBnvYellwC-ZNcrOicw",
  authDomain: "sample-firebase-ai-app-efacd.firebaseapp.com",
  messagingSenderId: "317897340974"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
let unsubscribeFirestore = null;
let unsubscribeAiLogs = null;
let weekUnsubscribes = [];

// Callback hooks registered by timeline.js and ai.js to avoid circular dependencies
let onScheduleUpdated = () => {};
let onWeekUpdated = () => {};
let onRolloverDetected = () => {};
let onRolloverHidden = () => {};
let onAiLogsUpdated = () => {};

export function registerFirebaseHooks(hooks) {
  if (hooks.onScheduleUpdated) onScheduleUpdated = hooks.onScheduleUpdated;
  if (hooks.onWeekUpdated) onWeekUpdated = hooks.onWeekUpdated;
  if (hooks.onRolloverDetected) onRolloverDetected = hooks.onRolloverDetected;
  if (hooks.onRolloverHidden) onRolloverHidden = hooks.onRolloverHidden;
  if (hooks.onAiLogsUpdated) onAiLogsUpdated = hooks.onAiLogsUpdated;
}

export function updateCloudStatus(status) {
  const badge = document.getElementById('cloud-badge');
  if (!badge) return;
  const cloudSvg = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"/></svg>`;
  if (status === 'sincronizado') {
    badge.className = "p-2 rounded-xl surface-card flex items-center justify-center gap-1 text-emerald-500 flex-shrink-0";
    badge.title = "Nube sincronizada";
    badge.innerHTML = `${cloudSvg}<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>`;
  } else if (status === 'guardando' || status === 'conectando') {
    badge.className = "p-2 rounded-xl surface-card flex items-center justify-center gap-1 text-sky-500 flex-shrink-0";
    badge.title = "Sincronizando con la nube...";
    badge.innerHTML = `${cloudSvg}<span class="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"></span>`;
  } else if (status === 'offline') {
    badge.className = "p-2 rounded-xl surface-card flex items-center justify-center gap-1 text-amber-500 flex-shrink-0";
    badge.title = "Sin conexión (Offline)";
    badge.innerHTML = `${cloudSvg}<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>`;
  } else if (status === 'error') {
    badge.className = "p-2 rounded-xl surface-card flex items-center justify-center gap-1 text-rose-500 flex-shrink-0";
    badge.title = "Error de sincronización";
    badge.innerHTML = `${cloudSvg}<span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>`;
  }
}

function getCacheKey(dateStr) {
  const uid = state.currentUser?.uid || 'anon';
  return `agenda_tasks_${uid}_${dateStr}`;
}

function sanitizeTasksForFirestore(tasks) {
  if (!Array.isArray(tasks)) return [];
  return JSON.parse(JSON.stringify(tasks));
}

export function saveDateLocalCache(dateStr) {
  if (!state.currentUser) return;
  localStorage.setItem(getCacheKey(dateStr), JSON.stringify({
    tasks: state.currentTasks,
    completed: Array.from(state.completedSet)
  }));
}

export async function syncToFirestore(targetDateStr = null) {
  if (!state.currentUser) return;
  const dateStr = targetDateStr || getFormattedDate(state.selectedDate);
  const uid = state.currentUser.uid;
  const docRef = doc(db, 'users', uid, 'agenda', dateStr);

  updateCloudStatus('guardando');
  saveDateLocalCache(dateStr);
  try {
    const cleanTasks = sanitizeTasksForFirestore(state.currentTasks);
    const payload = {
      tasks: cleanTasks,
      completed: Array.from(state.completedSet),
      updatedAt: new Date().toISOString()
    };
    await setDoc(docRef, payload, { merge: true });

    if (dateStr === getFormattedDate(new Date())) {
      const hoyDocRef = doc(db, 'users', uid, 'agenda', 'hoy');
      await setDoc(hoyDocRef, payload, { merge: true });
    }

    updateCloudStatus('sincronizado');
  } catch (err) {
    console.error('Error sincronizando en Firestore:', err);
    updateCloudStatus('error');
  }
}

export function loadDateSchedule(dateStr) {
  if (!state.currentUser) return;
  const uid = state.currentUser.uid;

  updateCloudStatus('conectando');
  onRolloverHidden();

  if (unsubscribeFirestore) {
    unsubscribeFirestore();
    unsubscribeFirestore = null;
  }

  const fixedClasses = getFixedClassesForDate(state.selectedDate);
  const routineBadge = document.getElementById('day-routine-badge');
  if (routineBadge) {
    if (fixedClasses.length > 0) {
      routineBadge.classList.remove('hidden');
      routineBadge.innerText = state.selectedDate.getDay() % 2 !== 0 ? '🔒 Clase (18:30-20:30)' : '🔒 Clase (18:30-19:30)';
    } else {
      routineBadge.classList.add('hidden');
    }
  }

  const agendaDocRef = doc(db, 'users', uid, 'agenda', dateStr);

  // Instant local cache fallback
  const cached = localStorage.getItem(getCacheKey(dateStr));
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      state.currentTasks = parsed.tasks || [];
      state.completedSet = new Set((parsed.completed || []).map(String));
      onScheduleUpdated();
    } catch (e) {}
  } else {
    state.currentTasks = [...fixedClasses];
    state.completedSet = new Set();
    onScheduleUpdated();
  }

  // Realtime listener per authenticated user & date
  unsubscribeFirestore = onSnapshot(agendaDocRef, async (docSnap) => {
    if (docSnap.exists()) {
      const data = docSnap.data();
      let fetched = [];
      if (Array.isArray(data.tasks)) {
        fetched = data.tasks;
      } else if (data.tasks_json) {
        try { fetched = JSON.parse(data.tasks_json); } catch (e) {}
      }

      const fixed = getFixedClassesForDate(state.selectedDate);
      fixed.forEach(f => {
        if (!fetched.some(t => t.id === f.id || (t.id && String(t.id).startsWith('fija_clase')))) {
          fetched.push(f);
        }
      });

      const recurring = getRecurringTasksForDate(state.selectedDate);
      recurring.forEach(r => {
        if (!fetched.some(t => (t.recurrenceId && t.recurrenceId === r.recurrenceId) || String(t.id) === String(r.id))) {
          fetched.push(r);
        }
      });

      if (fetched.length === 0) {
        state.currentTasks = [...fixedClasses, ...recurring];
        state.completedSet = new Set();
        onScheduleUpdated();
        await checkPendingTasksFromPreviousDay(dateStr);
      } else {
        state.currentTasks = fetched;
        state.completedSet = new Set((data.completed || []).map(String));
        onRolloverHidden();
        onScheduleUpdated();
      }

      saveDateLocalCache(dateStr);
      updateCloudStatus('sincronizado');
    } else {
      const recurring = getRecurringTasksForDate(state.selectedDate);
      if (recurring.length > 0) {
        state.currentTasks = [...fixedClasses, ...recurring];
        state.completedSet = new Set();
        onScheduleUpdated();
        syncToFirestore(dateStr);
      } else {
        await checkPendingTasksFromPreviousDay(dateStr);
        syncToFirestore(dateStr);
      }
    }
  }, (err) => {
    console.warn('Firestore sync error:', err);
    updateCloudStatus('offline');
  });
}

export function unsubscribeWeekSchedules() {
  weekUnsubscribes.forEach(unsub => {
    try { unsub(); } catch (e) {}
  });
  weekUnsubscribes = [];
}

export function loadWeekSchedules(weekStartDate) {
  if (!state.currentUser || !weekStartDate) return;
  const uid = state.currentUser.uid;
  unsubscribeWeekSchedules();

  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStartDate);
    d.setDate(weekStartDate.getDate() + i);
    const dateStr = getFormattedDate(d);
    const fixed = getFixedClassesForDate(d);
    const recurring = getRecurringTasksForDate(d);
    const mergeDefaults = (list) => {
      const result = [...list];
      fixed.forEach(f => {
        if (!result.some(t => t.id === f.id || (t.id && String(t.id).startsWith('fija_clase')))) {
          result.push(f);
        }
      });
      recurring.forEach(r => {
        if (!result.some(t => (t.recurrenceId && t.recurrenceId === r.recurrenceId) || String(t.id) === String(r.id))) {
          result.push(r);
        }
      });
      return result;
    };

    // Load cache first
    const cached = localStorage.getItem(getCacheKey(dateStr));
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        state.weekSchedules[dateStr] = {
          tasks: mergeDefaults(parsed.tasks || []),
          completedSet: new Set((parsed.completed || []).map(String))
        };
      } catch (e) {
        state.weekSchedules[dateStr] = { tasks: mergeDefaults([]), completedSet: new Set() };
      }
    } else {
      state.weekSchedules[dateStr] = { tasks: mergeDefaults([]), completedSet: new Set() };
    }

    const docRef = doc(db, 'users', uid, 'agenda', dateStr);
    const unsub = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        let fetched = [];
        if (Array.isArray(data.tasks)) {
          fetched = data.tasks;
        } else if (data.tasks_json) {
          try { fetched = JSON.parse(data.tasks_json); } catch (e) {}
        }
        state.weekSchedules[dateStr] = {
          tasks: mergeDefaults(fetched),
          completedSet: new Set((data.completed || []).map(String))
        };
      } else {
        state.weekSchedules[dateStr] = { tasks: mergeDefaults([]), completedSet: new Set() };
      }
      onWeekUpdated();
    });
    weekUnsubscribes.push(unsub);
  }
  onWeekUpdated();
}

export async function toggleTaskInDate(dateStr, taskId) {
  if (!state.currentUser) return;
  const uid = state.currentUser.uid;
  const entry = state.weekSchedules[dateStr];
  if (!entry) return;
  const idStr = String(taskId);
  if (entry.completedSet.has(idStr)) {
    entry.completedSet.delete(idStr);
  } else {
    entry.completedSet.add(idStr);
  }
  const payload = {
    tasks: sanitizeTasksForFirestore(entry.tasks),
    completed: Array.from(entry.completedSet),
    updatedAt: new Date().toISOString()
  };
  localStorage.setItem(getCacheKey(dateStr), JSON.stringify({
    tasks: entry.tasks,
    completed: payload.completed
  }));
  if (dateStr === getFormattedDate(state.selectedDate)) {
    state.currentTasks = entry.tasks;
    state.completedSet = new Set(entry.completedSet);
    onScheduleUpdated();
  }
  onWeekUpdated();
  try {
    await setDoc(doc(db, 'users', uid, 'agenda', dateStr), payload, { merge: true });
    if (dateStr === getFormattedDate(new Date())) {
      await setDoc(doc(db, 'users', uid, 'agenda', 'hoy'), payload, { merge: true });
    }
  } catch (err) {
    console.warn('Error actualizando tarea semanal:', err);
  }
}

async function checkPendingTasksFromPreviousDay(dateStr) {
  if (!state.currentUser) return;
  const nonFixed = state.currentTasks.filter(t => !t.es_fija && !String(t.id).startsWith('fija_clase'));
  if (nonFixed.length > 0) {
    onRolloverHidden();
    return;
  }

  const prevDateStr = getPreviousDateStr(dateStr);
  let prevTasks = [];
  let prevCompleted = new Set();

  const cachedPrev = localStorage.getItem(getCacheKey(prevDateStr));
  if (cachedPrev) {
    try {
      const parsed = JSON.parse(cachedPrev);
      prevTasks = parsed.tasks || [];
      prevCompleted = new Set((parsed.completed || []).map(String));
    } catch (e) {}
  }

  if (prevTasks.length === 0) {
    try {
      const prevSnap = await getDoc(doc(db, 'users', state.currentUser.uid, 'agenda', prevDateStr));
      if (prevSnap.exists()) {
        const d = prevSnap.data();
        if (Array.isArray(d.tasks)) prevTasks = d.tasks;
        else if (d.tasks_json) prevTasks = JSON.parse(d.tasks_json);
        if (d.completed) prevCompleted = new Set(d.completed.map(String));
      }
    } catch (e) {}
  }

  const uncompleted = prevTasks.filter(t =>
    !prevCompleted.has(String(t.id)) &&
    t.estado !== 'completada' &&
    !t.es_fija &&
    !String(t.id).startsWith('fija_clase')
  );

  state.pendingRolloverTasks = uncompleted;
  if (uncompleted.length > 0) {
    onRolloverDetected(uncompleted, prevDateStr, dateStr);
  } else {
    onRolloverHidden();
  }
}

// AI Logs per user
export async function logAiOperation(logData) {
  if (!state.currentUser) return;
  try {
    const logsCol = collection(db, 'users', state.currentUser.uid, 'ai_logs');
    await addDoc(logsCol, {
      ...logData,
      timestamp: new Date().toISOString()
    });
  } catch (e) {
    console.warn('Error guardando log de IA en Firestore:', e);
  }
}

export function listenToAiLogs() {
  if (!state.currentUser) return;
  if (unsubscribeAiLogs) {
    unsubscribeAiLogs();
    unsubscribeAiLogs = null;
  }
  try {
    const logsCol = collection(db, 'users', state.currentUser.uid, 'ai_logs');
    const q = query(logsCol, orderBy('timestamp', 'desc'), limit(40));
    unsubscribeAiLogs = onSnapshot(q, (snapshot) => {
      state.aiLogs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      onAiLogsUpdated();
    }, (err) => {
      console.warn('Error escuchando logs de IA:', err);
    });
  } catch (e) {
    console.warn('No se pudo inicializar listener de logs:', e);
  }
}

export async function deleteAllUserAiLogs() {
  if (!state.currentUser) return;
  const logsCol = collection(db, 'users', state.currentUser.uid, 'ai_logs');
  const snapshot = await getDocs(logsCol);
  const deletes = snapshot.docs.map(docSnap => deleteDoc(doc(db, 'users', state.currentUser.uid, 'ai_logs', docSnap.id)));
  await Promise.all(deletes);
}

// Authentication Actions
function formatAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Correo o contraseña incorrectos.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Ese correo ya está registrado. Inicia sesión en su lugar.';
  }
  if (code === 'auth/weak-password') {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (code === 'auth/invalid-email') {
    return 'Ingresa un correo electrónico válido.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Se cerró la ventana de Google antes de completar el acceso.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Este método de acceso no está habilitado en Firebase Authentication.';
  }
  return err?.message || 'Error de autenticación.';
}

export async function loginWithGoogle() {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    throw new Error(formatAuthError(err));
  }
}

export async function loginWithEmail(email, password) {
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function registerWithEmail(name, email, password) {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (name && cred.user) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function resetPassword(email) {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function logoutUser() {
  if (unsubscribeFirestore) {
    unsubscribeFirestore();
    unsubscribeFirestore = null;
  }
  if (unsubscribeAiLogs) {
    unsubscribeAiLogs();
    unsubscribeAiLogs = null;
  }
  unsubscribeWeekSchedules();
  await signOut(auth);
}

export function initNetworkListeners() {
  if (!navigator.onLine) {
    updateCloudStatus('offline');
  }
  window.addEventListener('offline', () => {
    updateCloudStatus('offline');
    showToast('Sin conexión. Los cambios se guardan localmente.', 'warning');
  });
  window.addEventListener('online', () => {
    updateCloudStatus('sincronizado');
    showToast('Conexión restaurada. Sincronizando agenda...', 'success');
    if (state.currentUser) {
      syncToFirestore();
    }
  });
}

export async function duplicateTasksToDate(targetDateStr, tasksToCopy) {
  if (!state.currentUser || !targetDateStr || !Array.isArray(tasksToCopy) || tasksToCopy.length === 0) return 0;
  const uid = state.currentUser.uid;
  const targetRef = doc(db, 'users', uid, 'agenda', targetDateStr);
  const snap = await getDoc(targetRef);
  const existingData = snap.exists() ? snap.data() : {};
  const existingTasks = Array.isArray(existingData.tasks) ? existingData.tasks : [];

  const baseTs = Date.now();
  const cloned = tasksToCopy.map((t, idx) => ({
    ...t,
    id: `${baseTs}_${idx}`,
    estado: 'pendiente'
  }));

  const merged = sanitizeTasksForFirestore([...existingTasks, ...cloned]);
  await setDoc(targetRef, {
    tasks: merged,
    completed: Array.isArray(existingData.completed) ? existingData.completed : [],
    updatedAt: new Date().toISOString()
  }, { merge: true });

  return cloned.length;
}

export async function appendTasksToDate(targetDateStr, tasksToAppend) {
  if (!state.currentUser || !targetDateStr || !Array.isArray(tasksToAppend) || tasksToAppend.length === 0) return 0;
  const uid = state.currentUser.uid;
  const targetRef = doc(db, 'users', uid, 'agenda', targetDateStr);
  const snap = await getDoc(targetRef);
  const existingData = snap.exists() ? snap.data() : {};
  const existingTasks = Array.isArray(existingData.tasks) ? existingData.tasks : [];

  const baseTs = Date.now();
  const normalized = tasksToAppend.map((t, idx) => ({
    ...t,
    id: t.id || `csv_${baseTs}_${idx}`,
    estado: t.estado || 'pendiente'
  }));

  const merged = sanitizeTasksForFirestore([...existingTasks, ...normalized]);
  const payload = {
    tasks: merged,
    completed: Array.isArray(existingData.completed) ? existingData.completed : [],
    updatedAt: new Date().toISOString()
  };

  localStorage.setItem(getCacheKey(targetDateStr), JSON.stringify({
    tasks: merged,
    completed: payload.completed
  }));

  await setDoc(targetRef, payload, { merge: true });
  if (targetDateStr === getFormattedDate(new Date())) {
    await setDoc(doc(db, 'users', uid, 'agenda', 'hoy'), payload, { merge: true });
  }
  return normalized.length;
}

export function initAuth(onSignedIn, onSignedOut) {
  getRedirectResult(auth).catch(() => {});
  onAuthStateChanged(auth, (user) => {
    state.currentUser = user;
    if (user) {
      onSignedIn(user);
    } else {
      state.currentTasks = [];
      state.completedSet = new Set();
      state.aiLogs = [];
      state.pendingRolloverTasks = [];
      onSignedOut();
    }
  });
}
