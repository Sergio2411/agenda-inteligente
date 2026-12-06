// Shared UI Helpers: HTML escaping, in-app toasts, confirmation modal, and modal dismiss handlers

import { playTapSound } from "./audio-theme.js";

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

/**
 * Escapes HTML special characters to safely interpolate user/AI strings into innerHTML.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, ch => HTML_ESCAPE_MAP[ch]);
}

const TOAST_STYLES = {
  info: 'bg-slate-900/95 border-sky-500/50 text-sky-100',
  success: 'bg-emerald-950/95 border-emerald-500/60 text-emerald-100',
  warning: 'bg-amber-950/95 border-amber-500/60 text-amber-100',
  error: 'bg-rose-950/95 border-rose-500/60 text-rose-100'
};

const TOAST_ICONS = {
  info: 'ℹ️',
  success: '✅',
  warning: '⚠️',
  error: '❌'
};

/**
 * Displays a non-blocking floating toast notification.
 */
export function showToast(message, type = 'info', durationMs = 3400) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  const styleCls = TOAST_STYLES[type] || TOAST_STYLES.info;
  const icon = TOAST_ICONS[type] || TOAST_ICONS.info;

  toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl border shadow-xl backdrop-blur-md text-xs sm:text-sm font-semibold transition-all duration-200 opacity-0 translate-y-2 ${styleCls}`;
  toast.innerHTML = `
    <span class="flex-shrink-0">${icon}</span>
    <span class="flex-1 leading-snug">${escapeHtml(message)}</span>
  `;

  container.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.remove('opacity-0', 'translate-y-2');
  });

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 220);
  }, durationMs);
}

let activeConfirmResolve = null;

/**
 * Opens an in-app confirmation modal and resolves with true (confirmed) or false (cancelled).
 */
export function showConfirmModal({
  title = 'Confirmar acción',
  message = '¿Deseas continuar?',
  confirmText = 'Confirmar',
  danger = false
} = {}) {
  const modal = document.getElementById('confirm-modal');
  const titleEl = document.getElementById('confirm-modal-title');
  const msgEl = document.getElementById('confirm-modal-message');
  const acceptBtn = document.getElementById('confirm-modal-accept');
  const cancelBtn = document.getElementById('confirm-modal-cancel');

  if (!modal || !acceptBtn || !cancelBtn) {
    return Promise.resolve(window.confirm(message));
  }

  if (activeConfirmResolve) {
    activeConfirmResolve(false);
    activeConfirmResolve = null;
  }

  playTapSound();
  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  acceptBtn.textContent = confirmText;
  acceptBtn.className = danger
    ? 'flex-1 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-rose-600/30 active:scale-95 cursor-pointer'
    : 'flex-1 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs sm:text-sm shadow-lg shadow-sky-500/30 active:scale-95 cursor-pointer';

  modal.classList.remove('hidden');

  return new Promise(resolve => {
    activeConfirmResolve = resolve;

    const cleanup = (result) => {
      modal.classList.add('hidden');
      acceptBtn.onclick = null;
      cancelBtn.onclick = null;
      activeConfirmResolve = null;
      resolve(result);
    };

    acceptBtn.onclick = () => {
      playTapSound();
      cleanup(true);
    };
    cancelBtn.onclick = () => {
      playTapSound();
      cleanup(false);
    };
  });
}

/**
 * Closes any open modal on Escape key press or backdrop click.
 */
export function initModalDismissHandlers(modalIds) {
  modalIds.forEach(id => {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        if (id === 'confirm-modal' && activeConfirmResolve) {
          activeConfirmResolve(false);
          activeConfirmResolve = null;
        }
        modal.classList.add('hidden');
        playTapSound();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Close topmost visible modal (reverse order so confirm-modal closes first)
    for (let i = modalIds.length - 1; i >= 0; i--) {
      const modal = document.getElementById(modalIds[i]);
      if (modal && !modal.classList.contains('hidden')) {
        if (modalIds[i] === 'confirm-modal' && activeConfirmResolve) {
          activeConfirmResolve(false);
          activeConfirmResolve = null;
        }
        modal.classList.add('hidden');
        playTapSound();
        break;
      }
    }
  });
}
