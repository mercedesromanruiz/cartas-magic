"""Prepara los precios de Card Kingdom por edición a partir de los datos diarios de MTGJSON.

Uso: python3 herramientas/precios.py CARPETA_DE_SALIDA
Cada archivo contiene {"dia": "...", "precios": {id_de_scryfall: [normal, foil, foil_grabado]}}.
"""
import csv, gzip, io, json, os, sys, urllib.request
from collections import defaultdict

BASE = "https://mtgjson.com/api/v5/"


def bajar(ruta):
    pet = urllib.request.Request(BASE + ruta, headers={"User-Agent": "cartas-magic-precios/1.0"})
    with urllib.request.urlopen(pet, timeout=180) as r:
        return gzip.decompress(r.read())


def ultimo(serie):
    return serie[max(serie)] if serie else None


def filas(ruta):
    return csv.DictReader(io.StringIO(bajar(ruta).decode("utf-8")))


def main(salida):
    datos = json.loads(bajar("AllPricesToday.json.gz"))
    ck = {}
    for uuid, p in datos["data"].items():
        venta = p.get("paper", {}).get("cardkingdom", {}).get("retail")
        if venta:
            ck[uuid] = [ultimo(venta.get(k)) for k in ("normal", "foil", "etched")]
    edicion = {f["uuid"]: f["setCode"].lower() for f in filas("csv/cards.csv.gz") if f["uuid"] in ck}
    por_set = defaultdict(dict)
    for f in filas("csv/cardIdentifiers.csv.gz"):
        u = f["uuid"]
        if u not in edicion or not f["scryfallId"]:
            continue
        # Las cartas de dos caras tienen una fila por cara con el mismo id de Scryfall
        previo = por_set[edicion[u]].get(f["scryfallId"], [None] * 3)
        por_set[edicion[u]][f["scryfallId"]] = [a if a is not None else b for a, b in zip(ck[u], previo)]
    if sum(map(len, por_set.values())) < 10000:
        sys.exit("MTGJSON ha devuelto muy pocos precios: no se publica nada.")
    os.makedirs(salida, exist_ok=True)
    for s, precios in por_set.items():
        with open(os.path.join(salida, s + ".json"), "w") as fh:
            json.dump({"dia": datos["meta"]["date"], "precios": precios}, fh, separators=(",", ":"))
    print(f"{sum(map(len, por_set.values()))} cartas en {len(por_set)} ediciones")


if __name__ == "__main__":
    main(sys.argv[1])
