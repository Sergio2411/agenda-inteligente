---
name: gestor-agenda
description: Gestiona, reajusta y optimiza dinámicamente la agenda diaria de Sergio en el proyecto Agenda. Permite añadir nuevas tareas sobre la marcha, registrar tareas completadas, recalcular horarios en tiempo real y sincronizar la agenda en markdown y JSON.
---

# Skill: Gestor de Agenda Diaria Dinámica

Esta skill permite gestionar el tiempo y las actividades de Sergio de forma realista, modular y adaptativa a lo largo del día.

## Principios de Planificación de Sergio

1. **Paralelismo Inteligente:**
   - Aprovechar tareas pasivas de computación (descargas, instalación de sistemas operativos, renders) o de máquinas (lavadora) para ejecutar tareas físicas domésticas (lavar platos, ordenar).
   - Nunca planificar desarrollo o trabajo digital activo en una PC mientras el sistema operativo está siendo instalado o formateado en esa misma máquina.

2. **Horarios de Vida y Descanso Protegidos:**
   - El tiempo de calidad personal y de pareja (ej. paseo con su esposa de 4h) debe ubicarse en horarios de alto disfrute (tarde/noche, ej. 18:00 a 22:00 para atardecer y cena), nunca en trasnocho de madrugada.
   - Respetar siempre al menos 45m a 1h de pausa para almorzar.
   - Hora límite nocturna para descansar bien.

3. **Distribución Multidiaria para Proyectos Gigantes:**
   - Tareas masivas como "Videos del profesor (20h)" o solucionarios largos no deben intentar forzarse en un solo día; se asignan bloques manejables diarios (50m a 2h hoy) y el resto pasa a backlog multidiario.

---

## Procedimientos Operativos (Scripts)

El script principal se encuentra en:
[agenda_manager.py](./scripts/agenda_manager.py)

### 1. Consultar estado de la agenda
```bash
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py status
```

### 2. Marcar una tarea completada
Cuando el usuario indique que terminó una tarea (por número o nombre):
```bash
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py done <id>
```

### 3. Iniciar una tarea
```bash
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py start <id>
```

### 4. Añadir una nueva tarea durante el día
Permite definir hora de inicio explícita para que calcule el intervalo `hora_inicio - hora_fin` automáticamente, o calcularla de forma secuencial:
```bash
# Con hora de inicio explícita:
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py add "<Nombre>" <duracion_min> [HH:MM] "[Categoria]" "[Notas]"

# Ejemplo con hora:
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py add "Revisar código" 30 16:30 Dev "Control de cambios"

# Ejemplo secuencial (asigna tras la última tarea):
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py add "Llamada" 15 Personal "Coordinación"
```

### 5. Recalcular horarios desde la hora actual (o una hora dada)
Si hubo demoras o adelantos, recalcular las tareas pendientes:
```bash
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py recalculate [HH:MM]
```

### 6. Sincronizar archivo de visualización Markdown
```bash
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py render
```

### 7. Rollover inteligente de pendientes del día anterior
Traslada únicamente las tareas no realizadas del día anterior y recalcula el nuevo horario:
```bash
python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py rollover [YYYY-MM-DD_ayer]
```

### 8. Sincronización en la Nube (Firestore Database)
- Descargar últimos cambios marcados desde el celular / web:
  ```bash
  python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py pull [YYYY-MM-DD]
  ```
- Subir cambios locales a Firestore en la nube:
  ```bash
  python3 .agents/skills/gestor-agenda/scripts/agenda_manager.py push [YYYY-MM-DD]
  ```

### 9. Desplegar actualización a la Web App en Firebase Hosting
```bash
npx --yes firebase-tools deploy --only hosting
```
URL de producción: https://agenda-sergio-2026.web.app


Los datos persisten en `agenda.json` y la vista legible para el usuario en `AGENDA_HOY.md`.
