"""Tablero de tareas de Astra Dev en Trello.

Uso:
  python trello.py ver                         tarjetas por lista
  python trello.py tarjeta "<texto>"           detalle de una tarjeta
  python trello.py listas | etiquetas          nombres válidos
  python trello.py mover "<texto>" "<lista>"
  python trello.py crear "<lista>" "<nombre>" "<descripción>" "<etiqueta,etiqueta>"
  python trello.py editar "<texto>" "<nombre nuevo>" "<descripción nueva>"
  python trello.py comentar "<texto>" "<comentario>"

Credenciales de cada persona (nunca en el repo): variables TRELLO_KEY y TRELLO_TOKEN, o el archivo
~/.trello.env con esas dos líneas. Se sacan en https://trello.com/power-ups/admin (ver SKILL.md).
"""
import json
import os
import sys
import urllib.parse
import urllib.request

BOARD = "xwlonIid"  # tablero de Astra Dev: https://trello.com/b/xwlonIid

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # tildes en la consola de Windows


def credentials() -> dict:
    env = {k: os.environ[k] for k in ("TRELLO_KEY", "TRELLO_TOKEN") if os.environ.get(k)}
    path = os.path.expanduser("~/.trello.env")
    if len(env) < 2 and os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                if "=" in line and not line.lstrip().startswith("#"):
                    key, value = line.strip().split("=", 1)
                    env.setdefault(key.strip(), value.strip())
    if not env.get("TRELLO_KEY") or not env.get("TRELLO_TOKEN"):
        sys.exit("Faltan TRELLO_KEY y TRELLO_TOKEN (en ~/.trello.env o como variables). Ver SKILL.md.")
    return {"key": env["TRELLO_KEY"], "token": env["TRELLO_TOKEN"]}


AUTH = credentials()


def api(method: str, path: str, **params):
    query = urllib.parse.urlencode({**AUTH, **params})
    url = f"https://api.trello.com/1{path}" + (f"?{query}" if method == "GET" else "")
    request = urllib.request.Request(url, data=None if method == "GET" else query.encode(), method=method)
    with urllib.request.urlopen(request) as response:
        return json.load(response)


def lists() -> dict:
    return {item["name"]: item["id"] for item in api("GET", f"/boards/{BOARD}/lists", fields="name")}


def find_card(text: str) -> dict:
    cards = [c for c in api("GET", f"/boards/{BOARD}/cards", fields="name,desc,idList")
             if text.lower() in c["name"].lower()]
    if not cards:
        sys.exit(f"No hay ninguna tarjeta que contenga «{text}».")
    if len(cards) > 1:
        sys.exit("Hay varias tarjetas con ese texto, sé más específico:\n" + "\n".join(f"  {c['name']}" for c in cards))
    return cards[0]


def list_id(name: str) -> str:
    known = lists()
    if name not in known:
        sys.exit(f"Lista desconocida «{name}». Listas: {', '.join(known)}")
    return known[name]


def main(args: list[str]) -> None:
    cmd = args[0] if args else "ver"
    if cmd == "ver":
        names = {v: k for k, v in lists().items()}
        for card in api("GET", f"/boards/{BOARD}/cards", fields="name,idList"):
            print(f"[{names.get(card['idList'], '?')}] {card['name']}")
    elif cmd == "tarjeta":
        card = find_card(args[1])
        names = {v: k for k, v in lists().items()}
        print(f"{card['name']}  [{names.get(card['idList'], '?')}]\n\n{card['desc'] or '(sin descripción)'}")
    elif cmd == "listas":
        print("\n".join(lists()))
    elif cmd == "etiquetas":
        print("\n".join(l["name"] for l in api("GET", f"/boards/{BOARD}/labels", fields="name") if l["name"]))
    elif cmd == "mover":
        card = find_card(args[1])
        api("PUT", f"/cards/{card['id']}", idList=list_id(args[2]), pos="top")
        print("movida:", card["name"], "->", args[2])
    elif cmd == "crear":
        labels = {l["name"]: l["id"] for l in api("GET", f"/boards/{BOARD}/labels", fields="name")}
        wanted = [x.strip() for x in (args[4] if len(args) > 4 else "").split(",") if x.strip()]
        unknown = [x for x in wanted if x not in labels]
        if unknown:
            sys.exit(f"Etiquetas desconocidas: {', '.join(unknown)}. Etiquetas: {', '.join(n for n in labels if n)}")
        api("POST", "/cards", idList=list_id(args[1]), name=args[2], desc=args[3] if len(args) > 3 else "",
            idLabels=",".join(labels[x] for x in wanted))
        print("creada:", args[2])
    elif cmd == "editar":
        card = find_card(args[1])
        api("PUT", f"/cards/{card['id']}", name=args[2], desc=args[3])
        print("editada:", args[2])
    elif cmd == "comentar":
        card = find_card(args[1])
        api("POST", f"/cards/{card['id']}/actions/comments", text=args[2])
        print("comentada:", card["name"])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
