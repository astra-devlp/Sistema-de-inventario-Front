---
name: trello-astra
description: Tareas del equipo de Astra Dev en Trello (tablero xwlonIid). Úsala para ver qué hay pendiente, al empezar o terminar una tarea (mover la tarjeta), cuando aparece trabajo nuevo (crear tarjeta) o cuando el usuario pregunte por el tablero, las tareas, Trello o en qué va el equipo.
---

# Tareas de Astra Dev en Trello

El tablero del equipo es https://trello.com/b/xwlonIid (listas: Pendiente, En proceso, En revisión, Hecho).
Se maneja con el script de esta carpeta, que usa la API de Trello con la clave **de cada persona**.

## Comandos

Ruta del script: `.claude/skills/trello-astra/trello.py` (desde la raíz del repo).

```bash
python .claude/skills/trello-astra/trello.py ver                      # todas las tarjetas por lista
python .claude/skills/trello-astra/trello.py tarjeta "texto"          # detalle de una
python .claude/skills/trello-astra/trello.py listas                   # listas válidas
python .claude/skills/trello-astra/trello.py etiquetas                # etiquetas válidas
python .claude/skills/trello-astra/trello.py mover "texto" "En proceso"
python .claude/skills/trello-astra/trello.py crear "Pendiente" "Front: título" "descripción" "Inventario Front"
python .claude/skills/trello-astra/trello.py editar "texto" "nombre nuevo" "descripción nueva"
python .claude/skills/trello-astra/trello.py comentar "texto" "avance o nota"
```

"texto" es parte del nombre de la tarjeta (sin distinguir mayúsculas); si coincide con varias, el script pide
ser más específico.

## Cómo trabajar con el tablero

- Antes de empezar una tarea, busca su tarjeta y muévela a **En proceso**.
- Al terminar: **En revisión** si falta que alguien la revise o fusione, **Hecho** si ya quedó.
- Si aparece trabajo nuevo (un pendiente, un error encontrado), crea la tarjeta en **Pendiente** con una
  descripción que alguien más pueda entender sin contexto, y la etiqueta del proyecto (`Inventario Back`, `Inventario Front`, `Landing`, `DIAN`, `Bot`; `Urgente` si corre prisa).
- Nombres con prefijo del proyecto: `Back:`, `Front:`, `Landing:`, `DIAN:`, `Bot:`.
- No borres tarjetas de otros; si algo ya no aplica, coméntalo o muévelo y avisa al usuario.

## Configuración (una vez por persona)

Si el script dice que faltan credenciales, guía al usuario:

1. Entrar a https://trello.com/power-ups/admin con **su** cuenta, **New**, nombre `Claude Code`, cualquier espacio de
   trabajo, su correo e Iframe URL `https://trello.com`.
2. Abrirlo, pestaña **API key**, **Generate a new API key** y copiar la API key (el Secret no se usa).
3. Abrir `https://trello.com/1/authorize?expiration=never&scope=read,write&response_type=token&key=<SU_KEY>`,
   **Permitir** y copiar el token (`ATTA...`).
4. Crear el archivo `.trello.env` en su carpeta personal (`C:\Users\<usuario>\.trello.env` en Windows,
   `~/.trello.env` en Linux/Mac):
   ```
   TRELLO_KEY=su_key
   TRELLO_TOKEN=su_token
   ```
5. Probar con `python .claude/skills/trello-astra/trello.py ver`.

La persona debe ser miembro del tablero. **Nunca** escribas la clave o el token en el repositorio ni los compartas
entre personas: cada uno usa los suyos.
