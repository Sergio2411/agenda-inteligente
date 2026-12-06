---
name: agenda-ui-dev
description: Guía rápida y estándares de desarrollo UI y modular para el proyecto Agenda. Úsala siempre que se modifique la interfaz, autenticación multiusuario, Firestore, el timeline de 24 horas o la lógica en public/.
---

# Skill: Desarrollo Modular de Agenda (`public/`)

El proyecto usa **módulos ES nativos sin compilación** (`<script type="module" src="/js/app.js">`) sobre Firebase Hosting + Firebase Auth + Cloud Firestore.

## 1. Mapa de Archivos

- [public/index.html](file:///home/sergio/Documentos/Proyectos/Agenda/public/index.html): Shell HTML (`#auth-screen`, `#app-shell`, bloque fijo superior `sticky top-0`, `#daily-timeline-container` y modales).
- [public/styles.css](file:///home/sergio/Documentos/Proyectos/Agenda/public/styles.css): Variables CSS claro/oscuro y utilidades visuales (`.surface-card`, `.hero-ocean-card`, `.task-card`).
- [public/js/state.js](file:///home/sergio/Documentos/Proyectos/Agenda/public/js/state.js): Estado reactivo compartido (`state`), utilidades de fechas/horas y bloques fijos opcionales (`getFixedClassesForDate`).
- [public/js/audio-theme.js](file:///home/sergio/Documentos/Proyectos/Agenda/public/js/audio-theme.js): Sintetizador Web Audio API y gestor de tema claro/oscuro.
- [public/js/firebase.js](file:///home/sergio/Documentos/Proyectos/Agenda/public/js/firebase.js): Firebase App, **Firebase Auth** (Google + Email/Password), sincronización en tiempo real en `users/{uid}/agenda/{dateStr}` y logs en `users/{uid}/ai_logs`.
- [public/js/timeline.js](file:///home/sergio/Documentos/Proyectos/Agenda/public/js/timeline.js): Línea de tiempo de 24 horas (`00:00`–`23:00`), tarjetas, barra del día fijo, estadísticas y CRUD manual.
- [public/js/ai.js](file:///home/sergio/Documentos/Proyectos/Agenda/public/js/ai.js): Integración con Google Gemini (fallback en cascada), reprogramación inteligente y modal de logs.
- [public/js/app.js](file:///home/sergio/Documentos/Proyectos/Agenda/public/js/app.js): Punto de entrada, listeners de autenticación y exposición de handlers en `window`.
- [firestore.rules](file:///home/sergio/Documentos/Proyectos/Agenda/firestore.rules): Reglas de seguridad con aislamiento estricto por usuario (`users/{userId}/...`). (Usar el subagente `firestore-rules-author` si se requiere modificarlas).

---

## 2. Reglas de Diseño y Prevención de Errores

1. **Aislamiento multiusuario**:
   - Todo dato en Firestore y `localStorage` debe ir bajo el `uid` del usuario autenticado (`users/{uid}/...`).
2. **Bloque superior fijo (`sticky top-0 z-40`)**:
   - Mantiene `<header>` (título + `#cloud-badge` solo ícono + avatar/logout), `<nav>` (controles + `🧠` IA + `+ Nueva`), `#hero-focus-card` (siguiente actividad) y `#sticky-day-bar` (día de la semana). Mantén paddings compactos en móvil.
3. **Línea de tiempo 24h**:
   - En `timeline.js`, `continuingHere` y `startingHere` se evalúan independientemente para no ocultar eventos largos cuando coinciden con otros.

---

## 3. Verificación Obligatoria tras Editar

1. **Sintaxis JS de todos los módulos**:
   ```bash
   for f in public/js/*.js; do node --check "$f" && echo "$f OK"; done
   ```
2. **Reglas de Firestore** (si cambiaron):
   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules --dry-run --non-interactive
   ```
3. **Vista previa y despliegue**:
   - Verificar visualmente en móvil y escritorio sirviendo `public/`.
   - No ejecutar `firebase deploy` sin confirmación del usuario.
