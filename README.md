# Mis cartas Magic

App web instalable (PWA) para llevar la biblioteca de cartas de Magic: The Gathering, organizar mazos, ver precios de varias webs y escanear cartas con la cámara.

- **Escáner**: encuentra la carta en la imagen, la endereza, lee el nombre y el número de colección en el propio dispositivo (tesseract.js) y busca la carta en Scryfall. Con el móvil en un soporte captura sola cada vez que cambia la carta.
- **Precios**: Cardmarket (€) y TCGplayer ($) llegan de Scryfall; Card Kingdom ($), de MTGJSON.
- **Datos**: se guardan en el dispositivo (IndexedDB) y, si se quiere, en un repositorio **privado** de GitHub, en `cartas-magic/cartas.json`. Este repositorio solo contiene el código.

## Publicar

En Settings → Pages → Source hay que elegir **GitHub Actions**. La tarea `publicar.yml` publica la app en cada cambio y una vez al día con los precios nuevos de Card Kingdom.

## Archivos

- `datos.js`: guardado, Scryfall, precios e importación de listas. `sync.js`: GitHub y códigos QR. `vision.js`: encontrar la carta y comparar nombres. `escaner.js`: cámara y lectura. `app.js`: pantallas.
- `sw.js`: uso sin conexión. Al publicar cambios, sube `VERSION`.
- `herramientas/nombres.py`: prepara `nombres.json` y `fichas.json`, los nombres en inglés y español de todas las cartas y fichas.
- `herramientas/precios.py`: prepara los precios de Card Kingdom.
- `vendor/ocr/`: tesseract.js y sus idiomas (Apache 2.0). `vendor/jsQR.js` (Apache 2.0) y `vendor/qrcode.js` (MIT).

App de aficionado no oficial, no aprobada ni respaldada por Wizards of the Coast.
