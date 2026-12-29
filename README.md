# Maxea

Web para Clash of Clans: cuánto te falta para maxear, calculadora de zapquakes y editor de ataques.

- **Aldea**: nivel de cada defensa, trampa, muro, héroe, tropa, hechizo, máquina de asedio, mascota y equipamiento; recursos y tiempo que faltan; mejoras en curso con cuenta atrás.
- **Plan**: reparte las mejoras pendientes entre tus constructores y dice cuándo terminas y si te alcanza el botín.
- **Calculadora**: rayos, terremotos, botas y habilidades de héroe contra cada defensa, con la combinación mínima.
- **Ataques**: sube una captura, coloca tropas, dibuja, organiza por fases y exporta a PNG.

## Ponerla en marcha

Necesita Node 22 o superior.

```bash
npm install
```

```bash
npm run build && npm start
```

Queda en http://localhost:8787. Para desarrollar: `npm run dev`. Pruebas: `npm test`.

## Importar la aldea

| Vía | Qué trae |
| --- | --- |
| JSON que exporta el juego | Edificios, muros, unidades y temporizadores |
| Tag de jugador (API oficial) | Ayuntamiento, héroes, tropas, hechizos, mascotas, asedio y equipamiento |
| A mano | Todo |

La API oficial no publica defensas, trampas ni muros. Para activar la importación por tag, copia `.env.example` a `.env` y pon un token de https://developer.clashofclans.com. El token se queda en el servidor; va ligado a una IP, y en `.env.example` está la alternativa si la tuya cambia.

Las aldeas (localStorage) y los ataques (IndexedDB) se guardan solo en el navegador. En Ajustes hay copia de seguridad de las aldeas.

## Datos del juego

`npm run data` descarga la última versión de dos paquetes MIT y regenera `src/data/game.json` y `public/img`:

- `clashofclans.js`: tropas, hechizos, héroes, mascotas, equipamiento y edificios de ejército.
- `clash-of-clans-data`: defensas, trampas, muros, recursos, laboratorio, daños e imágenes.

La segunda llega por ahora a TH18, así que en TH19 los edificios de ese grupo se quedan en su nivel de TH18 y la web lo avisa. Cuando se publique una versión con TH19, basta con repetir `npm run data`.

No incluidos: base del constructor, capital del clan y defensas artesanales de temporada.

## Fórmulas

- El terremoto nº *n* sobre un edificio hace `vida × % / (2n − 1)`. Las botas de terremoto comparten esa cuenta.
- El fin del plan supone que ningún constructor para nunca.

---

Este contenido no es oficial y no está aprobado por Supercell. Las imágenes son de Supercell: https://www.supercell.com/fan-content-policy
