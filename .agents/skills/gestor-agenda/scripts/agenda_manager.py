#!/usr/bin/env python3
"""
Agenda Manager - Gestor Dinámico de Agenda Diaria
Permite listar, actualizar, añadir tareas y recalcular la agenda en tiempo real.
"""

import sys
import os
import json
import re
from datetime import datetime, timedelta

# Subir niveles: scripts/ -> gestor-agenda/ -> skills/ -> .agents/ -> Proyecto
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
AGENDA_JSON = os.path.join(PROJECT_ROOT, "agenda.json")
AGENDA_MD = os.path.join(PROJECT_ROOT, "AGENDA_HOY.md")

DEFAULT_TASKS = [
    {
        "id": "1",
        "name": "Juntar la ropa sucia",
        "duracion_min": 5,
        "categoria": "Doméstico",
        "estado": "pendiente",
        "hora_inicio": "09:45",
        "hora_fin": "09:50",
        "notas": "Recolección rápida de ropa."
    },
    {
        "id": "2",
        "name": "Cargar e iniciar lavadora",
        "duracion_min": 5,
        "categoria": "Doméstico",
        "estado": "pendiente",
        "hora_inicio": "09:50",
        "hora_fin": "09:55",
        "notas": "Poner ciclo de lavado (~40 min en segundo plano)."
    },
    {
        "id": "3",
        "name": "Descargar ISO de Windows",
        "duracion_min": 10,
        "categoria": "Sistema / PC",
        "estado": "pendiente",
        "hora_inicio": "09:55",
        "hora_fin": "10:05",
        "notas": "Descarga de imagen de instalación mientras lava la máquina."
    },
    {
        "id": "4",
        "name": "Particionar el SSD",
        "duracion_min": 30,
        "categoria": "Sistema / PC",
        "estado": "pendiente",
        "hora_inicio": "10:05",
        "hora_fin": "10:35",
        "notas": "Redimensionar volumen y preparar partición limpia."
    },
    {
        "id": "5",
        "name": "Sacar la ropa de la lavadora",
        "duracion_min": 5,
        "categoria": "Doméstico",
        "estado": "pendiente",
        "hora_inicio": "10:35",
        "hora_fin": "10:40",
        "notas": "Coincide con el fin del ciclo de lavado."
    },
    {
        "id": "6",
        "name": "Tender la ropa",
        "duracion_min": 20,
        "categoria": "Doméstico",
        "estado": "pendiente",
        "hora_inicio": "10:40",
        "hora_fin": "11:00",
        "notas": "Secado al aire libre."
    },
    {
        "id": "7",
        "name": "Instalar Windows en SSD",
        "duracion_min": 120,
        "categoria": "Sistema / PC",
        "estado": "pendiente",
        "hora_inicio": "11:00",
        "hora_fin": "13:00",
        "notas": "Instalación en la PC (restarts automáticos).",
        "es_contenedor_paralelo": True
    },
    {
        "id": "8",
        "name": "Lavar los platos",
        "duracion_min": 60,
        "categoria": "Doméstico",
        "estado": "pendiente",
        "hora_inicio": "11:05",
        "hora_fin": "12:05",
        "notas": "⚡ En paralelo mientras Windows se instala.",
        "en_paralelo_con": "Instalar Windows"
    },
    {
        "id": "9",
        "name": "Ordenar la casa",
        "duracion_min": 55,
        "categoria": "Doméstico",
        "estado": "pendiente",
        "hora_inicio": "12:05",
        "hora_fin": "13:00",
        "notas": "⚡ En paralelo mientras Windows finaliza.",
        "en_paralelo_con": "Instalar Windows"
    },
    {
        "id": "10",
        "name": "Barrer y trapear",
        "duracion_min": 45,
        "categoria": "Doméstico",
        "estado": "pendiente",
        "hora_inicio": "13:00",
        "hora_fin": "13:45",
        "notas": "Casa ya despejada; limpieza rápida de pisos."
    },
    {
        "id": "11",
        "name": "Encender / calentar la terma",
        "duracion_min": 1,
        "categoria": "Hogar",
        "estado": "pendiente",
        "hora_inicio": "13:45",
        "hora_fin": "13:46",
        "notas": "🔥 Dejar calentando agua para ducharse."
    },
    {
        "id": "12",
        "name": "Alistar ropa limpia y buffer",
        "duracion_min": 4,
        "categoria": "Personal",
        "estado": "pendiente",
        "hora_inicio": "13:46",
        "hora_fin": "13:50",
        "notas": "Dejar guardado el aseo y ropa lista."
    },
    {
        "id": "13",
        "name": "Bañarme y cambiarme",
        "duracion_min": 40,
        "categoria": "Personal",
        "estado": "pendiente",
        "hora_inicio": "13:50",
        "hora_fin": "14:30",
        "notas": "🚿 Ducha y cambio de ropa con tranquilidad."
    },
    {
        "id": "14",
        "name": "Salida y traslado a casa de mi esposa",
        "duracion_min": 30,
        "categoria": "Traslado",
        "estado": "pendiente",
        "hora_inicio": "14:30",
        "hora_fin": "15:00",
        "notas": "🚶 Salir puntual a las 2:30 PM."
    },
    {
        "id": "15",
        "name": "Almorzar en casa de mi esposa",
        "duracion_min": 60,
        "categoria": "Personal / Familiar",
        "estado": "pendiente",
        "hora_inicio": "15:00",
        "hora_fin": "16:00",
        "notas": "🍲 Almuerzo familiar a las 3:00 PM."
    },
    {
        "id": "16",
        "name": "Paseo con mi esposa ❤️",
        "duracion_min": 240,
        "categoria": "Personal / Pareja",
        "estado": "pendiente",
        "hora_inicio": "16:00",
        "hora_fin": "20:00",
        "notas": "❤️ 4 horas completas de paseo (4:00 PM a 8:00 PM)."
    },
    {
        "id": "17",
        "name": "Regreso a casa",
        "duracion_min": 30,
        "categoria": "Traslado",
        "estado": "pendiente",
        "hora_inicio": "20:00",
        "hora_fin": "20:30",
        "notas": "Vuelta a casa relajado."
    },
    {
        "id": "18",
        "name": "Dividir las clases",
        "duracion_min": 20,
        "categoria": "Académico",
        "estado": "pendiente",
        "hora_inicio": "20:30",
        "hora_fin": "20:50",
        "notas": "Estructurar temarios y contenidos de clases."
    },
    {
        "id": "19",
        "name": "Crear exámenes de Mathkart",
        "duracion_min": 15,
        "categoria": "Académico",
        "estado": "pendiente",
        "hora_inicio": "20:50",
        "hora_fin": "21:05",
        "notas": "Generación de evaluaciones de Mathkart."
    },
    {
        "id": "20",
        "name": "Crear exámenes de 3 clases",
        "duracion_min": 10,
        "categoria": "Académico",
        "estado": "pendiente",
        "hora_inicio": "21:05",
        "hora_fin": "21:15",
        "notas": "Redacción de evaluaciones para las 3 clases."
    },
    {
        "id": "21",
        "name": "Revisar exámenes",
        "duracion_min": 10,
        "categoria": "Académico",
        "estado": "pendiente",
        "hora_inicio": "21:15",
        "hora_fin": "21:25",
        "notas": "Control de calidad y revisión de preguntas."
    },
    {
        "id": "22",
        "name": "Mejorar Mathkart",
        "duracion_min": 60,
        "categoria": "Desarrollo",
        "estado": "pendiente",
        "hora_inicio": "21:25",
        "hora_fin": "22:25",
        "notas": "Desarrollo de features y mejoras de código."
    },
    {
        "id": "23",
        "name": "Marcar pizarras para video",
        "duracion_min": 20,
        "categoria": "Multimedia",
        "estado": "pendiente",
        "hora_inicio": "22:25",
        "hora_fin": "22:45",
        "notas": "Dejar listas las pizarras estructuradas."
    },
    {
        "id": "24",
        "name": "Solucionario de 3 clases (Bloque 1: Clase 1)",
        "duracion_min": 45,
        "categoria": "Académico",
        "estado": "pendiente",
        "hora_inicio": "22:45",
        "hora_fin": "23:30",
        "notas": "Cierre enfocado de clase 1. Clases 2 y 3 pasan al domingo."
    }
]

def load_agenda():
    if os.path.exists(AGENDA_JSON):
        try:
            with open(AGENDA_JSON, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list):
                    return data
                elif isinstance(data, dict):
                    return data.get("tasks", [])
        except Exception:
            pass
            
    today_str = datetime.now().strftime("%Y-%m-%d")
    today_file = os.path.join(PROJECT_ROOT, "agendas", f"{today_str}.json")
    if os.path.exists(today_file):
        try:
            with open(today_file, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list):
                    return data
                elif isinstance(data, dict):
                    return data.get("tasks", [])
        except Exception:
            pass
            
    return DEFAULT_TASKS

def save_agenda(tasks, target_date=None):
    if not target_date:
        target_date = datetime.now().strftime("%Y-%m-%d")
        
    with open(AGENDA_JSON, "w", encoding="utf-8") as f:
        json.dump(tasks, f, indent=2, ensure_ascii=False)
        
    agendas_dir = os.path.join(PROJECT_ROOT, "agendas")
    os.makedirs(agendas_dir, exist_ok=True)
    today_file = os.path.join(agendas_dir, f"{target_date}.json")
    try:
        with open(today_file, "w", encoding="utf-8") as f:
            json.dump(tasks, f, indent=2, ensure_ascii=False)
    except Exception as e:
        print(f"Nota: No se pudo respaldar en {today_file}: {e}")
        
    render_markdown(tasks, target_date=target_date)

def parse_time(t_str):
    h, m = map(int, t_str.split(":"))
    return timedelta(hours=h, minutes=m)

def format_td(td):
    total_seconds = int(td.total_seconds()) % (24 * 3600)
    hours = total_seconds // 3600
    minutes = (total_seconds % 3600) // 60
    return f"{hours:02d}:{minutes:02d}"

def render_markdown(tasks, target_date=None):
    if not target_date:
        now_dt = datetime.now()
    else:
        try:
            now_dt = datetime.strptime(target_date, "%Y-%m-%d")
        except Exception:
            now_dt = datetime.now()

    dias_es = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
    meses_es = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
    dia_nombre = dias_es[now_dt.weekday()]
    mes_nombre = meses_es[now_dt.month - 1]

    completed = [t for t in tasks if t.get("estado") == "completada"]
    pending = [t for t in tasks if t.get("estado") == "pendiente"]
    
    total_min = sum(t.get("duracion_min", 0) for t in tasks if not t.get("en_paralelo_con"))
    comp_min = sum(t.get("duracion_min", 0) for t in completed if not t.get("en_paralelo_con"))
    pct = int((comp_min / total_min * 100)) if total_min > 0 else 0
    
    lines = []
    lines.append(f"# 📅 Agenda de Hoy - {dia_nombre} {now_dt.day} de {mes_nombre}")
    lines.append("")
    lines.append(f"**Progreso del día:** `{comp_min}/{total_min} min` ({pct}%) | "
                 f"**Completadas:** {len(completed)} | **Pendientes:** {len(pending)}")
    lines.append("")
    
    # Progress bar
    bar_len = 25
    filled = int(bar_len * pct / 100) if total_min > 0 else 0
    bar = "█" * filled + "░" * (bar_len - filled)
    lines.append(f"`[{bar}] {pct}%`")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("## 🕒 Cronograma Secuencial y Paralelismos Inteligentes")
    lines.append("")
    lines.append("| Horario | Duración | Categoría | Tarea | Estado | Notas / Paralelismo |")
    lines.append("| :--- | :---: | :--- | :--- | :---: | :--- |")
    
    for t in tasks:
        status_icon = "⏳ Pendiente"
        if t.get("estado") == "completada":
            status_icon = "✅ Completada"
        elif t.get("estado") == "en_progreso":
            status_icon = "🔄 En progreso"
            
        horario = f"`{t.get('hora_inicio', '--')} - {t.get('hora_fin', '--')}`"
        dur_val = t.get('duracion_min', 0)
        dur = f"{dur_val}m" if dur_val < 60 else f"{dur_val//60}h {dur_val%60}m".replace(" 0m", "")
        paralelo = t.get("notas", "")
        categoria = t.get("categoria", t.get("cat", "General"))
        lines.append(f"| {horario} | {dur} | **{categoria}** | {t['name']} | {status_icon} | {paralelo} |")
        
    lines.append("")
    lines.append("---")
    lines.append("")

    # Preservar o añadir la sección de estrategia
    custom_strategy = None
    if os.path.exists(AGENDA_MD):
        try:
            with open(AGENDA_MD, "r", encoding="utf-8") as f:
                old_md = f.read()
            if "## 💡 Estrategia" in old_md:
                custom_strategy = old_md[old_md.index("## 💡 Estrategia"):].strip()
        except Exception:
            pass

    if custom_strategy:
        lines.append(custom_strategy)
    else:
        lines.append(f"## 💡 Estrategia para {dia_nombre}")
        lines.append("1. **Cumplimiento Prioritario:** Ejecutar las tareas matutinas para despejar la tarde.")
        lines.append("2. **Descanso y Alimentación:** Respetar los horarios de almuerzo y pausas familiares.")
        lines.append("3. **Bloque Intelectual:** Focalizar el desarrollo y contenidos en bloques definidos.")
        lines.append("")
        lines.append("*Nota: Puedes modificar, adelantar o retrasar tareas en cualquier momento avisándome en el chat.*")
    
    with open(AGENDA_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

def recalculate(start_time_str=None):
    tasks = load_agenda()
    now_dt = datetime.now()
    if not start_time_str:
        start_time_str = now_dt.strftime("%H:%M")
        
    current_td = parse_time(start_time_str)
    
    for t in tasks:
        if t.get("estado") == "completada":
            continue
        
        # Respetar tareas fijas (docencia, etc.)
        if t.get("es_fija") or "fija_clase" in str(t.get("id", "")):
            if t.get("hora_inicio") and t.get("hora_fin"):
                fija_inicio = parse_time(t["hora_inicio"])
                fija_fin = parse_time(t["hora_fin"])
                # Si el tiempo actual sobrepasa o se cruza con la tarea fija, saltar después de ella
                if current_td >= fija_inicio and current_td < fija_fin:
                    current_td = fija_fin
            continue

        if t.get("en_paralelo_con"):
            continue
            
        dur = timedelta(minutes=int(t.get("duracion_min", 30)))
        t["hora_inicio"] = format_td(current_td)
        end_td = current_td + dur
        t["hora_fin"] = format_td(end_td)
        
        if t.get("es_contenedor_paralelo"):
            sub_td = current_td + timedelta(minutes=5)
            for sub_t in tasks:
                if sub_t.get("en_paralelo_con") == t.get("name") or sub_t.get("en_paralelo_con") == t.get("id"):
                    sub_dur = timedelta(minutes=int(sub_t.get("duracion_min", 15)))
                    sub_t["hora_inicio"] = format_td(sub_td)
                    sub_end = sub_td + sub_dur
                    sub_t["hora_fin"] = format_td(sub_end)
                    sub_td = sub_end
                    
        current_td = end_td
        
    save_agenda(tasks)
    print(f"Agenda recalculada a partir de las {start_time_str}")

def status():
    tasks = load_agenda()
    print("\n--- AGENDA DEL DÍA ---")
    for t in tasks:
        icon = "[ ]"
        if t.get("estado") == "completada":
            icon = "[x]"
        elif t.get("estado") == "en_progreso":
            icon = "[>]"
        fija_tag = " [🔒 FIJA]" if t.get("es_fija") else ""
        print(f"{icon} {t['id']}. {t.get('hora_inicio','')} - {t.get('hora_fin','')} ({t.get('duracion_min',0)}m) {t['name']} [{t.get('categoria','General')}]{fija_tag}")
    print("----------------------\n")

def firestore_pull(target_date=None):
    import urllib.request
    if not target_date:
        target_date = datetime.now().strftime("%Y-%m-%d")
        
    url_date = f"https://firestore.googleapis.com/v1/projects/sample-firebase-ai-app-efacd/databases/(default)/documents/agenda/{target_date}"
    url_hoy = "https://firestore.googleapis.com/v1/projects/sample-firebase-ai-app-efacd/databases/(default)/documents/agenda/hoy"
    
    url = url_date
    try:
        try:
            req = urllib.request.Request(url)
            resp = urllib.request.urlopen(req)
        except urllib.error.HTTPError as he:
            if he.code == 404:
                url = url_hoy
                resp = urllib.request.urlopen(url)
            else:
                raise he
                
        with resp:
            data = json.load(resp)
            fields = data.get("fields", {})
            if "tasks_json" not in fields:
                # Documento sin tasks_json; intentar fallback a 'hoy'
                if url != url_hoy:
                    req_hoy = urllib.request.Request(url_hoy)
                    with urllib.request.urlopen(req_hoy) as resp_hoy:
                        data = json.load(resp_hoy)
                        fields = data.get("fields", {})
            
            if "tasks_json" in fields:
                tasks = json.loads(fields["tasks_json"]["stringValue"])
                done_ids = set([v["stringValue"] for v in fields.get("completed", {}).get("arrayValue", {}).get("values", [])])
                for t in tasks:
                    if str(t["id"]) in done_ids:
                        t["estado"] = "completada"
                    elif t.get("estado") == "completada" and str(t["id"]) not in done_ids:
                        t["estado"] = "pendiente"
                save_agenda(tasks, target_date=target_date)
                print(f"Sincronizado desde Firestore ({target_date}): {len(tasks)} tareas, {len(done_ids)} completadas.")
            else:
                print(f"El documento {target_date} en Firestore no contiene tareas registradas.")
    except Exception as e:
        print("Error en pull desde Firestore:", e)

def firestore_push(target_date=None):
    import urllib.request
    if not target_date:
        target_date = datetime.now().strftime("%Y-%m-%d")
        
    tasks = load_agenda()
    completed = [str(t["id"]) for t in tasks if t.get("estado") == "completada"]
    
    config_path = os.path.expanduser("~/.config/configstore/firebase-tools.json")
    token = None
    if os.path.exists(config_path):
        try:
            with open(config_path) as f:
                cfg = json.load(f)
                tokens = cfg.get("tokens", {})
                expires_at = tokens.get("expires_at", 0)
                # Validar expiración (con 60s de margen)
                if expires_at and (datetime.now().timestamp() * 1000) < (expires_at - 60000):
                    token = tokens.get("access_token")
        except Exception:
            token = None
    
    body = {
        "fields": {
            "date": {"stringValue": target_date},
            "tasks_json": {"stringValue": json.dumps(tasks, ensure_ascii=False)},
            "completed": {"arrayValue": {"values": [{"stringValue": cid} for cid in completed]}},
            "updated_at": {"stringValue": datetime.now().isoformat()}
        }
    }
    
    data_bytes = json.dumps(body).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
        
    success = True
    for doc_name in [target_date, "hoy"]:
        url = f"https://firestore.googleapis.com/v1/projects/sample-firebase-ai-app-efacd/databases/(default)/documents/agenda/{doc_name}"
        req = urllib.request.Request(url, data=data_bytes, headers=headers, method="PATCH")
        try:
            with urllib.request.urlopen(req) as resp:
                pass
        except urllib.error.HTTPError as he:
            # Si responde 401 por token expirado, reintentar sin header Authorization (reglas públicas abiertas)
            if he.code == 401 and "Authorization" in headers:
                try:
                    retry_headers = {"Content-Type": "application/json"}
                    req_retry = urllib.request.Request(url, data=data_bytes, headers=retry_headers, method="PATCH")
                    with urllib.request.urlopen(req_retry) as resp_retry:
                        pass
                except Exception as retry_err:
                    success = False
                    print(f"Error en push a Firestore ({doc_name}): {retry_err}")
            else:
                success = False
                print(f"Error en push a Firestore ({doc_name}): {he}")
        except Exception as e:
            success = False
            print(f"Error en push a Firestore ({doc_name}): {e}")
            
    if success:
        print(f"Subido a Firestore con éxito para {target_date} y réplica en 'hoy'.")
    else:
        print("Advertencia: Falló la sincronización con Firestore.")

def rollover_unfinished(prev_date=None):
    import urllib.request
    today_str = datetime.now().strftime("%Y-%m-%d")
    if not prev_date:
        yesterday_dt = datetime.now() - timedelta(days=1)
        prev_date = yesterday_dt.strftime("%Y-%m-%d")
        
    print(f"Importando tareas no realizadas del día anterior ({prev_date}) hacia hoy ({today_str})...")
    
    prev_file = os.path.join(PROJECT_ROOT, "agendas", f"{prev_date}.json")
    tasks_prev = []
    completed_prev = set()
    
    if os.path.exists(prev_file):
        with open(prev_file, "r", encoding="utf-8") as f:
            d = json.load(f)
            if isinstance(d, list):
                tasks_prev = d
            else:
                tasks_prev = d.get("tasks", [])
                completed_prev = set([str(x) for x in d.get("completed", [])])
    else:
        url = f"https://firestore.googleapis.com/v1/projects/sample-firebase-ai-app-efacd/databases/(default)/documents/agenda/{prev_date}"
        try:
            with urllib.request.urlopen(url) as resp:
                data = json.load(resp)
                tasks_prev = json.loads(data["fields"]["tasks_json"]["stringValue"])
                completed_prev = set([v["stringValue"] for v in data["fields"].get("completed", {}).get("arrayValue", {}).get("values", [])])
        except Exception as e:
            print(f"No se pudo cargar {prev_date} desde Firestore: {e}")
            return
            
    uncompleted = [t for t in tasks_prev if str(t.get("id")) not in completed_prev and t.get("estado") != "completada" and not t.get("es_fija")]
    
    if not uncompleted:
        print("No se encontraron tareas pendientes del día anterior.")
        return
        
    print(f"Detectadas {len(uncompleted)} tareas no realizadas de ayer. Reorganizando...")
    for t in uncompleted:
        t["estado"] = "pendiente"
        
    save_agenda(uncompleted, target_date=today_str)
    recalculate("10:00")
    firestore_push(today_str)
    print(f"✅ Rollover completado: {len(uncompleted)} tareas pendientes reprogramadas para hoy.")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        tasks = load_agenda()
        save_agenda(tasks)
        status()
        sys.exit(0)
        
    cmd = sys.argv[1]
    if cmd == "pull":
        date_arg = sys.argv[2] if len(sys.argv) > 2 else None
        firestore_pull(date_arg)
    elif cmd == "push":
        date_arg = sys.argv[2] if len(sys.argv) > 2 else None
        firestore_push(date_arg)
    elif cmd == "rollover":
        prev_arg = sys.argv[2] if len(sys.argv) > 2 else None
        rollover_unfinished(prev_arg)
    elif cmd == "init":
        save_agenda(DEFAULT_TASKS)
        firestore_push()
        print("Agenda inicializada con éxito.")
    elif cmd in ("status", "list"):
        status()
    elif cmd == "render":
        tasks = load_agenda()
        render_markdown(tasks)
        print("AGENDA_HOY.md actualizado.")
    elif cmd == "done":
        if len(sys.argv) < 3:
            print("Uso: agenda_manager.py done <id>")
            sys.exit(1)
        task_id = sys.argv[2]
        tasks = load_agenda()
        found = False
        for t in tasks:
            if str(t["id"]).lower() == task_id.lower() or t["name"].lower() == task_id.lower():
                t["estado"] = "completada"
                found = True
                break
        if found:
            save_agenda(tasks)
            firestore_push()
            print(f"Tarea {task_id} marcada como completada y sincronizada.")
        else:
            print(f"Tarea {task_id} no encontrada.")
    elif cmd == "start":
        if len(sys.argv) < 3:
            print("Uso: agenda_manager.py start <id>")
            sys.exit(1)
        task_id = sys.argv[2]
        tasks = load_agenda()
        found = False
        for t in tasks:
            if str(t["id"]).lower() == task_id.lower() or t["name"].lower() == task_id.lower():
                t["estado"] = "en_progreso"
                found = True
                break
        if found:
            save_agenda(tasks)
            firestore_push()
            print(f"Tarea {task_id} en progreso.")
        else:
            print(f"Tarea {task_id} no encontrada.")
    elif cmd == "recalculate":
        start_time = sys.argv[2] if len(sys.argv) > 2 else None
        recalculate(start_time)
        firestore_push()
    elif cmd == "add":
        if len(sys.argv) < 4:
            print("Uso: agenda_manager.py add <nombre> <duracion_min> [hora_inicio: HH:MM] [categoria] [notas]")
            print("Ejemplo: agenda_manager.py add \"Revisar código\" 30 16:30 Dev \"Control de cambios\"")
            sys.exit(1)
        name = sys.argv[2]
        try:
            dur = int(sys.argv[3])
        except ValueError:
            print("Error: la duración debe ser un número entero en minutos.")
            sys.exit(1)
            
        extra_args = sys.argv[4:]
        user_hora_inicio = None
        cat = "General"
        notas = ""
        
        # Detectar si algún argumento tiene formato de hora HH:MM (ej. 16:30 o 9:15)
        non_time_args = []
        for arg in extra_args:
            if re.match(r"^\d{1,2}:\d{2}$", arg):
                user_hora_inicio = arg
            else:
                non_time_args.append(arg)
                
        if len(non_time_args) > 0:
            cat = non_time_args[0]
        if len(non_time_args) > 1:
            notas = " ".join(non_time_args[1:])
            
        tasks = load_agenda()
        
        max_id = 0
        for t in tasks:
            tid = str(t.get("id", ""))
            if tid.isdigit():
                max_id = max(max_id, int(tid))
        new_id = str(max_id + 1)
        
        if user_hora_inicio:
            # Calcular intervalo a partir de la hora de inicio indicada por el usuario
            td_inicio = parse_time(user_hora_inicio)
            hora_inicio = format_td(td_inicio)
            end_td = td_inicio + timedelta(minutes=dur)
            hora_fin = format_td(end_td)
        else:
            # Calcular horario secuencial automático basado en la última tarea existente
            hora_inicio = None
            hora_fin = None
            if tasks:
                last_end = tasks[-1].get("hora_fin")
                if last_end and ":" in last_end:
                    hora_inicio = last_end
                    end_td = parse_time(last_end) + timedelta(minutes=dur)
                    hora_fin = format_td(end_td)
                    
            if not hora_inicio:
                now_td = parse_time(datetime.now().strftime("%H:%M"))
                hora_inicio = format_td(now_td)
                hora_fin = format_td(now_td + timedelta(minutes=dur))
            
        tasks.append({
            "id": new_id,
            "name": name,
            "duracion_min": dur,
            "categoria": cat,
            "estado": "pendiente",
            "hora_inicio": hora_inicio,
            "hora_fin": hora_fin,
            "notas": notas
        })
        save_agenda(tasks)
        firestore_push()
        print(f"✅ Tarea '{name}' agregada con éxito.")
        print(f"⏱️ Intervalo calculado: {hora_inicio} - {hora_fin} ({dur} min) | Categoría: {cat}")
