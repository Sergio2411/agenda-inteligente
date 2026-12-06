// Web Audio API Synthesizer & Theme Manager

let audioCtx = null;
let soundEnabled = localStorage.getItem('agenda_sound_enabled') !== 'false';
let lastTickTime = 0;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioCtx = new AudioContextClass();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

['click', 'touchstart', 'scroll'].forEach(evt => {
  window.addEventListener(evt, () => getAudioContext(), { once: true, passive: true });
});

export function playGearTick() {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (now - lastTickTime < 0.04) return;
  lastTickTime = now;

  const freq = 1100 + (Math.random() - 0.5) * 350;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.012);

  gain.gain.setValueAtTime(0.045, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.018);
}

export function playCheckSound() {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const notes = [659.25, 830.61, 987.77, 1318.51];
  notes.forEach((freq, idx) => {
    const noteTime = now + idx * 0.045;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, noteTime);
    gain.gain.setValueAtTime(0.001, noteTime);
    gain.gain.linearRampToValueAtTime(0.12, noteTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(noteTime);
    osc.stop(noteTime + 0.38);
  });

  try {
    if (navigator.vibrate && typeof navigator.vibrate === 'function') {
      navigator.vibrate([15, 35, 20]);
    }
  } catch (e) {}
}

export function playUncheckSound() {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(420, now);
  osc.frequency.exponentialRampToValueAtTime(160, now + 0.05);

  gain.gain.setValueAtTime(0.07, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.07);

  try {
    if (navigator.vibrate && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
  } catch (e) {}
}

export function playTapSound() {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(540, now);
  osc.frequency.exponentialRampToValueAtTime(260, now + 0.025);

  gain.gain.setValueAtTime(0.05, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.035);

  try {
    if (navigator.vibrate && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
  } catch (e) {}
}

let lastScrollY = window.scrollY;
let scrollDeltaAccumulator = 0;
window.addEventListener('scroll', () => {
  const currentY = window.scrollY;
  const delta = Math.abs(currentY - lastScrollY);
  lastScrollY = currentY;
  scrollDeltaAccumulator += delta;
  if (scrollDeltaAccumulator >= 32) {
    playGearTick();
    scrollDeltaAccumulator %= 32;
  }
}, { passive: true });

export function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem('agenda_sound_enabled', soundEnabled);
  const icon = document.getElementById('sound-icon');
  if (icon) icon.innerText = soundEnabled ? '🔊' : '🔇';
  if (soundEnabled) playTapSound();
}

export function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  const icon = document.getElementById('theme-icon');
  if (icon) icon.innerText = isDark ? '☀️' : '🌙';
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0B1120' : '#F3F8FC');
}

export function toggleTheme() {
  const isCurrentlyDark = document.documentElement.classList.contains('dark');
  const nextTheme = isCurrentlyDark ? 'light' : 'dark';
  localStorage.setItem('agenda_theme_mode', nextTheme);
  applyTheme(nextTheme);
  if (soundEnabled) playTapSound();
}

export function initThemeAndSound() {
  applyTheme(localStorage.getItem('agenda_theme_mode') || 'dark');
  const soundIcon = document.getElementById('sound-icon');
  if (soundIcon) soundIcon.innerText = soundEnabled ? '🔊' : '🔇';
}
