// Main Application Entrypoint & Auth UI Orchestration

import { state, getFormattedDate } from "./state.js";
import {
  escapeHtml,
  showToast,
  showConfirmModal,
  initModalDismissHandlers
} from "./ui-helpers.js";
import {
  initThemeAndSound,
  playTapSound,
  toggleSound,
  toggleTheme
} from "./audio-theme.js";
import {
  registerFirebaseHooks,
  initAuth,
  initNetworkListeners,
  loadDateSchedule,
  listenToAiLogs,
  loginWithGoogle,
  loginWithEmail,
  registerWithEmail,
  resetPassword,
  logoutUser
} from "./firebase.js";
import {
  renderDateStrip,
  selectDate,
  prevWeek,
  nextWeek,
  goToToday,
  scrollToNowInTimeline,
  setTimelineFilter,
  clearTimelineFilter,
  setViewMode,
  refreshWeekView,
  render,
  toggleTask,
  deleteTask,
  completeCurrentTask,
  showRolloverBanner,
  hideRolloverBanner,
  openTodayTasksModal,
  closeTodayTasksModal,
  openProgressModal,
  closeProgressModal,
  openOtherDaysModal,
  closeOtherDaysModal,
  openAddTaskModal,
  closeAddTaskModal,
  saveNewTask,
  updateAddTaskIntervalPreview,
  deleteOverlappingTasksInAddModal,
  deleteOlderOverlappingTasksInTimeline,
  toggleCustomDays,
  openEditEventModal,
  closeEditEventModal,
  selectEditMode,
  updateEditTaskIntervalPreview,
  saveManualTaskEdit,
  openDuplicateDayModal,
  closeDuplicateDayModal,
  confirmDuplicateDay,
  startClock
} from "./timeline.js";
import {
  checkApiKeyBanner,
  saveApiKey,
  toggleKeyVisibility,
  savePreferredModel,
  saveTeachingRoutineSetting,
  renderLogsModal,
  openLogsModal,
  closeLogsModal,
  clearAiLogs,
  reschedulePendingTasksWithAi,
  applySmartAutomaticReschedule,
  sendAiInstruction,
  useAiSuggestion,
  useEditAiSuggestion,
  submitAiTaskEdit,
  openAiModal,
  closeAiModal,
  openSettingsModal,
  closeSettingsModal
} from "./ai.js";
import {
  openCsvImportModal,
  closeCsvImportModal,
  copyDemoCsv,
  useDemoCsvInInput,
  downloadDemoCsv,
  handleCsvFileUpload,
  previewCsvImport,
  executeCsvImport
} from "./csv-import.js";

// Wire Firebase hooks
registerFirebaseHooks({
  onScheduleUpdated: render,
  onWeekUpdated: refreshWeekView,
  onRolloverDetected: showRolloverBanner,
  onRolloverHidden: hideRolloverBanner,
  onAiLogsUpdated: renderLogsModal
});

// Auth UI state
let authMode = 'login'; // 'login' | 'register'

function setAuthError(msg) {
  const errBox = document.getElementById('auth-error');
  if (!errBox) return;
  if (msg) {
    errBox.innerText = msg;
    errBox.classList.remove('hidden');
  } else {
    errBox.classList.add('hidden');
    errBox.innerText = '';
  }
}

function setAuthLoading(isLoading) {
  const submitBtn = document.getElementById('auth-submit-btn');
  const googleBtn = document.getElementById('auth-google-btn');
  if (submitBtn) submitBtn.disabled = isLoading;
  if (googleBtn) googleBtn.disabled = isLoading;
}

export function switchAuthMode(mode) {
  playTapSound();
  authMode = mode;
  setAuthError('');
  const nameField = document.getElementById('auth-name-wrapper');
  const submitBtn = document.getElementById('auth-submit-btn');
  const tabLogin = document.getElementById('auth-tab-login');
  const tabRegister = document.getElementById('auth-tab-register');
  const forgotBtn = document.getElementById('auth-forgot-btn');

  if (mode === 'register') {
    nameField?.classList.remove('hidden');
    forgotBtn?.classList.add('hidden');
    if (submitBtn) submitBtn.innerText = 'Crear cuenta';
    tabRegister?.classList.add('bg-sky-500', 'text-white');
    tabLogin?.classList.remove('bg-sky-500', 'text-white');
  } else {
    nameField?.classList.add('hidden');
    forgotBtn?.classList.remove('hidden');
    if (submitBtn) submitBtn.innerText = 'Iniciar sesión';
    tabLogin?.classList.add('bg-sky-500', 'text-white');
    tabRegister?.classList.remove('bg-sky-500', 'text-white');
  }
}

export async function handleAuthSubmit(event) {
  event.preventDefault();
  setAuthError('');
  const email = document.getElementById('auth-email')?.value.trim() || '';
  const password = document.getElementById('auth-password')?.value || '';
  const name = document.getElementById('auth-name')?.value.trim() || '';

  if (!email || !password) {
    setAuthError('Completa tu correo y contraseña.');
    return;
  }

  setAuthLoading(true);
  try {
    if (authMode === 'register') {
      await registerWithEmail(name, email, password);
    } else {
      await loginWithEmail(email, password);
    }
  } catch (err) {
    setAuthError(err.message);
  } finally {
    setAuthLoading(false);
  }
}

export async function handleGoogleLogin() {
  playTapSound();
  setAuthError('');
  setAuthLoading(true);
  try {
    await loginWithGoogle();
  } catch (err) {
    setAuthError(err.message);
  } finally {
    setAuthLoading(false);
  }
}

export async function handleForgotPassword() {
  const email = document.getElementById('auth-email')?.value.trim() || '';
  if (!email) {
    setAuthError('Escribe tu correo electrónico arriba para enviarte el enlace de recuperación.');
    return;
  }
  setAuthError('');
  try {
    await resetPassword(email);
    showToast('Te enviamos un correo para restablecer tu contraseña.', 'success');
  } catch (err) {
    setAuthError(err.message);
  }
}

export async function handleLogout() {
  playTapSound();
  const confirmed = await showConfirmModal({
    title: 'Cerrar sesión',
    message: '¿Deseas cerrar tu sesión actual?',
    confirmText: 'Cerrar sesión',
    danger: true
  });
  if (confirmed) {
    await logoutUser();
  }
}

function updateUserHeader(user) {
  const firstName = (user.displayName || user.email?.split('@')[0] || 'Usuario').split(' ')[0];
  const titleName = document.getElementById('header-user-name');
  if (titleName) titleName.innerText = firstName;

  const userEmailEl = document.getElementById('settings-user-email');
  if (userEmailEl) userEmailEl.innerText = user.email || user.displayName || '';

  const avatarEl = document.getElementById('user-avatar-btn');
  if (avatarEl) {
    if (user.photoURL) {
      avatarEl.innerHTML = `<img src="${escapeHtml(user.photoURL)}" alt="${escapeHtml(firstName)}" class="w-6 h-6 rounded-full object-cover">`;
    } else {
      avatarEl.innerHTML = `<span class="w-6 h-6 rounded-full bg-sky-500/20 text-sky-500 font-bold text-xs flex items-center justify-center">${escapeHtml(firstName.charAt(0).toUpperCase())}</span>`;
    }
    avatarEl.title = `Cuenta: ${user.email || firstName} (Clic para cerrar sesión)`;
  }
}

// Expose global handlers for inline HTML attributes
Object.assign(window, {
  toggleSound,
  toggleTheme,
  selectDate,
  prevWeek,
  nextWeek,
  goToToday,
  setTimelineFilter,
  clearTimelineFilter,
  setViewMode,
  toggleTask,
  deleteTask,
  completeCurrentTask,
  openTodayTasksModal,
  closeTodayTasksModal,
  openProgressModal,
  closeProgressModal,
  openOtherDaysModal,
  closeOtherDaysModal,
  openAddTaskModal,
  closeAddTaskModal,
  saveNewTask,
  updateAddTaskIntervalPreview,
  deleteOverlappingTasksInAddModal,
  deleteOlderOverlappingTasksInTimeline,
  toggleCustomDays,
  openEditEventModal,
  closeEditEventModal,
  selectEditMode,
  updateEditTaskIntervalPreview,
  saveManualTaskEdit,
  openDuplicateDayModal,
  closeDuplicateDayModal,
  confirmDuplicateDay,
  openAiModal,
  closeAiModal,
  openSettingsModal,
  closeSettingsModal,
  sendAiInstruction,
  useAiSuggestion,
  useEditAiSuggestion,
  submitAiTaskEdit,
  saveApiKey,
  toggleKeyVisibility,
  savePreferredModel,
  saveTeachingRoutineSetting,
  reschedulePendingTasksWithAi,
  applySmartAutomaticReschedule,
  hideRolloverBanner,
  openLogsModal,
  closeLogsModal,
  clearAiLogs,
  switchAuthMode,
  handleAuthSubmit,
  handleGoogleLogin,
  handleForgotPassword,
  handleLogout,
  openCsvImportModal,
  closeCsvImportModal,
  copyDemoCsv,
  useDemoCsvInInput,
  downloadDemoCsv,
  handleCsvFileUpload,
  previewCsvImport,
  executeCsvImport
});

// Boot application
window.addEventListener('DOMContentLoaded', () => {
  initThemeAndSound();
  startClock();
  initNetworkListeners();
  initModalDismissHandlers([
    'today-tasks-modal',
    'progress-modal',
    'other-days-modal',
    'ai-modal',
    'settings-modal',
    'add-modal',
    'edit-event-modal',
    'duplicate-day-modal',
    'csv-import-modal',
    'logs-modal',
    'confirm-modal'
  ]);

  const authScreen = document.getElementById('auth-screen');
  const appShell = document.getElementById('app-shell');

  initAuth(
    (user) => {
      authScreen?.classList.add('hidden');
      appShell?.classList.remove('hidden');
      updateUserHeader(user);
      renderDateStrip();
      loadDateSchedule(getFormattedDate(state.selectedDate));
      setTimeout(scrollToNowInTimeline, 280);
      checkApiKeyBanner();
      listenToAiLogs();
    },
    () => {
      appShell?.classList.add('hidden');
      authScreen?.classList.remove('hidden');
      setAuthError('');
    }
  );
});
