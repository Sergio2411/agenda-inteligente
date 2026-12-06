# 📅 Agenda Inteligente

![Firebase Hosting](https://img.shields.io/badge/Firebase-Hosting-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Cloud Firestore](https://img.shields.io/badge/Cloud-Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Gemini AI](https://img.shields.io/badge/Gemini-AI%20Assistant-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![PWA Ready](https://img.shields.io/badge/PWA-Ready-5A0FC8?style=for-the-badge)

Aplicación web progresiva (PWA) de planificación diaria y semanal con **timeline interactivo de 24 horas**, **sincronización multiusuario en la nube con Firebase**, y un **Asistente IA impulsado por Google Gemini** para organizar, editar y reprogramar tareas mediante lenguaje natural.

🌐 **Demo en vivo:** [https://miagendaia.web.app](https://miagendaia.web.app)

---

## 📸 Capturas de Pantalla

### 🕒 Timeline de 24 Horas (Modo Oscuro)
Vista principal con tarjeta de actividad en curso (`EN CURSO AHORA`), barra de progreso del día, filtros por categoría/búsqueda y bloques horarios continuos.

![Timeline 24h Modo Oscuro](docs/screenshots/timeline-dark.png)

### ☀️ Timeline de 24 Horas (Modo Claro)
Interfaz adaptable con tema claro/oscuro persistente y huecos libres colapsados con acceso directo `+ Agregar`.

![Timeline 24h Modo Claro](docs/screenshots/timeline-light.png)

### 📆 Vista Semanal (7 Días)
Grilla semanal completa de lunes a domingo con visualización de bloques horarios, estado de tareas completadas y edición rápida.

![Vista Semanal Modo Oscuro](docs/screenshots/week-view-dark.png)

### 🔐 Autenticación Multiusuario
Pantalla de inicio de sesión y registro con **Google Sign-In** o correo electrónico y contraseña, aislando los datos privados de cada usuario en Firestore.

![Pantalla de Autenticación](docs/screenshots/auth-dark.png)

---

## ✨ Características Principales

- **Timeline Inteligente de 24 Horas:** Visualización cronológica del día con indicador de hora actual (`AHORA`), tarjeta destacada de tarea en curso y colapso automático de espacios libres.
- **Vista Semanal (`Día` / `Semana`):** Navegación rápida entre días y semanas, con carga reactiva desde Cloud Firestore.
- **Asistente IA con Gemini:**
  - Fallback automático entre modelos (`gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`, `gemini-2.5-flash`).
  - Reprogramación automática de tareas pendientes y edición de eventos por instrucciones en lenguaje natural.
  - Historial y logs de operaciones de IA almacenados por usuario (`ai_logs`).
- **Gestión Avanzada de Tareas:**
  - Creación y edición manual de bloques horarios con vista previa de intervalos.
  - Categorías personalizadas, bloques fijos/inamovibles (`es_fija`), duplicación de días completos y detección de tareas pendientes del día anterior (*rollover*).
- **Multiusuario y Seguridad:** Reglas estrictas en `firestore.rules` para que cada usuario acceda únicamente a sus propios documentos (`users/{userId}/agenda`, `ai_logs`, `settings`).
- **Experiencia de Usuario (UX):** Modo oscuro/claro, retroalimentación sonora opcional con Web Audio API (`audio-theme.js`), atajos visuales de progreso y soporte PWA (`manifest.json`).

---

## 📄 Muestras de Datos (Samples)

### Ejemplo de esquema JSON (`agenda.json`)
Cada día se almacena y procesa con una estructura limpia de bloques horarios:

```json
[
  {
    "id": "9",
    "name": "Ordenar la casa",
    "duracion_min": 45,
    "categoria": "Doméstico",
    "estado": "pendiente",
    "hora_inicio": "10:00",
    "hora_fin": "10:45",
    "phase": "mañana",
    "notas": "Pendiente reprogramada de ayer con tranquilidad."
  },
  {
    "id": "22",
    "name": "Mejorar Mathkart",
    "duracion_min": 60,
    "categoria": "Dev",
    "estado": "pendiente",
    "hora_inicio": "14:00",
    "hora_fin": "15:00",
    "phase": "familiar",
    "notas": "Desarrollo de features y mejoras de código."
  }
]
```

### Ejemplo de resumen diario en Markdown (`AGENDA_HOY.md`)
El proyecto también soporta plantillas y resúmenes estructurados en Markdown:

```markdown
| Horario | Duración | Categoría | Tarea | Estado |
| :--- | :---: | :--- | :--- | :---: |
| `10:00 - 10:45` | 45m | **Doméstico** | Ordenar la casa | ⏳ Pendiente |
| `14:00 - 15:00` | 1h | **Dev** | Mejorar Mathkart | ⏳ Pendiente |
```

---

## 🗂️ Estructura del Proyecto

```text
Agenda/
├── public/
│   ├── index.html          # Shell principal, modales y vistas Auth / App
│   ├── styles.css          # Variables de tema (dark/light) y estilos personalizados
│   ├── manifest.json       # Configuración PWA
│   └── js/
│       ├── app.js          # Punto de entrada y orquestación de eventos
│       ├── state.js        # Estado compartido y utilidades de fecha/hora
│       ├── firebase.js     # Auth multiusuario y sincronización con Firestore
│       ├── timeline.js     # Renderizado del timeline de 24h y modales
│       ├── week-view.js    # Grilla semanal de 7 días
│       ├── ai.js           # Integración con Gemini API y reprogramación IA
│       ├── audio-theme.js  # Control de tema oscuro/claro y sonidos Web Audio
│       └── ui-helpers.js   # Toasts, confirmaciones y sanitización HTML
├── agendas/                # Ejemplos históricos de agendas en JSON
├── docs/screenshots/       # Capturas de pantalla para documentación
├── firestore.rules         # Reglas de seguridad de Cloud Firestore
├── firebase.json           # Configuración de Firebase Hosting y Firestore
├── agenda.json             # Muestra de tareas diarias en formato JSON
└── AGENDA_HOY.md           # Muestra de agenda diaria en formato Markdown
```

---

## 🚀 Uso Local y Despliegue

### 1. Clonar el repositorio
```bash
git clone https://github.com/Sergio2411/agenda-inteligente.git
cd agenda-inteligente
```

### 2. Ejecutar en local
Al ser una aplicación frontend modular sin paso de compilación (*zero-build* con ES Modules), puedes servir la carpeta `public/` con cualquier servidor estático:

```bash
python3 -m http.server 8080 -d public
# o con Firebase CLI:
npx firebase-tools emulators:start --only hosting
```

Luego abre `http://localhost:8080` en tu navegador. Para usar las funciones del asistente inteligente dentro de la app, ingresa tu propia API Key de **Google Gemini** en el panel de configuración (`⚙️`).

### 3. Desplegar en Firebase
```bash
npx firebase-tools deploy
```
