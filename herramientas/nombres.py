"""Prepara nombres.json: los nombres de todas las cartas en inglés y en español, para el escáner.

Uso: python3 herramientas/nombres.py ARCHIVO_DE_SALIDA
Cada fila es [nombre_en_inglés, nombre_en_español, ...]. De las cartas de dos caras solo se usa la delantera.
"""
import csv, gzip, json, sys, urllib.request

BASE = "https://mtgjson.com/api/v5/csv/"
csv.field_size_limit(10**9)


def filas(nombre):
    pet = urllib.request.Request(BASE + nombre, headers={"User-Agent": "cartas-magic-nombres/1.0"})
    with urllib.request.urlopen(pet, timeout=180) as r, gzip.open(r, "rt", encoding="utf-8", newline="") as fh:
        yield from csv.DictReader(fh)


def main(salida):
    ingles, nombres = {}, {}
    for c in filas("cards.csv.gz"):
        if "paper" not in c["availability"] or c["side"] not in ("", "a"):
            continue
        en = c["name"].split(" // ")[0]
        ingles[c["uuid"]] = en
        nombres.setdefault(en, set())
    for f in filas("cardForeignData.csv.gz"):
        if f["language"] == "Spanish" and f["uuid"] in ingles and f["name"]:
            es, en = f["name"].split(" // ")[0].strip(), ingles[f["uuid"]]
            if es != en:
                nombres[en].add(es)
    con = sum(1 for v in nombres.values() if v)
    if len(nombres) < 20000 or con < 10000:
        sys.exit("MTGJSON ha devuelto muy pocos nombres: no se cambia nada.")
    with open(salida, "w", encoding="utf-8") as fh:
        json.dump([[en, *sorted(es)] for en, es in sorted(nombres.items())], fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(nombres)} cartas, {con} con nombre en español")


if __name__ == "__main__":
    main(sys.argv[1])
