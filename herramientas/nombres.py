"""Prepara las listas de nombres del escáner a partir de los datos de MTGJSON.

Uso: python3 herramientas/nombres.py CARPETA_DE_SALIDA
- nombres.json: todas las cartas, como [nombre_en_inglés, nombre_en_español, ...]. De las de dos caras, solo la delantera.
- fichas.json: lo mismo para las fichas. No hay datos de fichas en español, pero casi todas se llaman como su tipo
  de criatura o artefacto, así que su nombre se traduce comparando las líneas de tipo de las cartas normales.
"""
import collections, csv, gzip, itertools, json, os, re, sys, urllib.request

BASE = "https://mtgjson.com/api/v5/csv/"
csv.field_size_limit(10**9)
# Tipos que solo salen en fichas, o demasiado poco en cartas normales para deducirlos
EXTRA = {
    "Army": ["ejército"], "Blood": ["sangre"], "Germ": ["germen"], "Gold": ["oro"], "Hero": ["héroe"], "Incubator": ["incubadora"],
    "Junk": ["chatarra"], "Map": ["mapa"], "Naga": ["naga"], "Powerstone": ["piedra de poder"], "Role": ["rol"], "Scion": ["vástago"],
    "Servo": ["servo"], "Shard": ["esquirla"], "Snake": ["serpiente"], "Spawn": ["engendro"], "Tentacle": ["tentáculo"],
    "Treefolk": ["pueblo arbóreo"], "Villain": ["villano"],
}


def filas(nombre):
    pet = urllib.request.Request(BASE + nombre, headers={"User-Agent": "cartas-magic-nombres/1.0"})
    with urllib.request.urlopen(pet, timeout=180) as r, gzip.open(r, "rt", encoding="utf-8", newline="") as fh:
        yield from csv.DictReader(fh)


def subtipos(tipo):
    cara = tipo.split("//")[0]
    return re.findall(r"[\w'-]+", cara.split("—")[1]) if "—" in cara else []


def diccionario(pares):
    """Empareja cada subtipo inglés con las palabras españolas que aparecen casi siempre con él."""
    en, es, juntos = collections.Counter(), collections.Counter(), collections.defaultdict(collections.Counter)
    for a, b in pares:
        en.update(set(a))
        es.update(set(b))
        for x in set(a):
            juntos[x].update(set(b))
    dic = {}
    for x, cuenta in juntos.items():
        orden = sorted(((2 * n / (en[x] + es[w]), n / es[w], n, w) for w, n in cuenta.items()), reverse=True)
        dic[x] = [w for i, (d, r, n, w) in enumerate(orden) if (i == 0 and (d > 0.4 or r > 0.9)) or (n >= 2 and r >= 0.6 and d > 0.12)][:3]
    for x, ws in EXTRA.items():
        dic[x] = [*dict.fromkeys(dic.get(x, []) + ws)]
    return dic


def traducir(nombre, dic):
    """En español el orden de los tipos cambia ("Human Cleric" es "clérigo humano"), así que se guardan todos."""
    partes = nombre.split()
    if len(partes) > 3 or not all(dic.get(p) for p in partes):
        return []
    out = {" ".join(orden) for combi in itertools.product(*(dic[p] for p in partes)) for orden in itertools.permutations(combi)}
    return sorted(o for o in out if o.lower() != nombre.lower())


def guardar(ruta, nombres):
    with open(ruta, "w", encoding="utf-8") as fh:
        json.dump([[en, *es] for en, es in sorted(nombres.items())], fh, ensure_ascii=False, separators=(",", ":"))


def main(carpeta):
    ingles, tipos, nombres, pares = {}, {}, {}, set()
    for c in filas("cards.csv.gz"):
        if "paper" not in c["availability"] or c["side"] not in ("", "a"):
            continue
        en = c["name"].split(" // ")[0]
        ingles[c["uuid"]], tipos[c["uuid"]] = en, c["type"]
        nombres.setdefault(en, set())
    for f in filas("cardForeignData.csv.gz"):
        if f["language"] != "Spanish" or f["uuid"] not in ingles:
            continue
        es, en = f["name"].split(" // ")[0].strip(), ingles[f["uuid"]]
        if es and es != en:
            nombres[en].add(es)
        a, b = subtipos(tipos[f["uuid"]]), subtipos(f["type"].lower())
        if a and b:
            pares.add((tuple(a), tuple(b)))
    dic = diccionario(pares)
    fichas = {}
    for t in filas("tokens.csv.gz"):
        if t["type"].startswith(("Token", "Creature", "Emblem")):
            for cara in t["name"].split(" // "):
                # Algunas fichas son copias de una carta normal, que sí tiene nombre en español
                fichas[cara] = traducir(cara, dic) or sorted(nombres.get(cara, ()))
    con = sum(1 for v in nombres.values() if v)
    if len(nombres) < 20000 or con < 10000 or len(fichas) < 300:
        sys.exit("MTGJSON ha devuelto muy pocos nombres: no se cambia nada.")
    guardar(os.path.join(carpeta, "nombres.json"), {en: sorted(es) for en, es in nombres.items()})
    guardar(os.path.join(carpeta, "fichas.json"), fichas)
    print(f"{len(nombres)} cartas, {con} con nombre en español; {len(fichas)} fichas, {sum(1 for v in fichas.values() if v)} en español")


if __name__ == "__main__":
    main(sys.argv[1])
