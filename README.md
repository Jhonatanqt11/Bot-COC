# Maxea

Web para Clash of Clans: cuánto te falta para maxear, calculadora de zapquakes y editor de ataques.

- **Aldea**: nivel de cada defensa, trampa, muro, héroe, tropa, hechizo, máquina de asedio, mascota y equipamiento; recursos y tiempo que faltan; mejoras en curso con cuenta atrás.
- **Plan**: reparte las mejoras pendientes entre tus constructores y dice cuándo terminas y si te alcanza el botín.
- **Calculadora**: rayos, terremotos, botas y habilidades de héroe contra cada defensa, con la combinación mínima.
- **Ataques**: sube una captura, coloca tropas, dibuja, organiza por fases y exporta a PNG.

## Ponerla en marcha

Necesita Node 22.12 o superior (`node -v` para verlo).

```bash
npm install
```

```bash
npm run build && npm start
```

Queda en http://localhost:8787. Para desarrollar: `npm run dev`. Pruebas: `npm test`.

## Publicarla en Render

`render.yaml` lo deja configurado con contraseña de acceso.

1. En https://developer.clashofclans.com crea un token para la IP del proxy de RoyaleAPI, `45.79.218.79` (confírmala en https://docs.royaleapi.com). Hace falta porque Render no da IP fija y el token va ligado a una.
2. En https://dashboard.render.com: **New → Blueprint**, conecta GitHub y elige este repositorio.
3. Cuando pida `COC_API_TOKEN`, pega el token. Se puede dejar vacío: solo se desactiva importar por tag.
4. Al terminar, la contraseña está en el servicio, en **Environment → BETA_PASSWORD**. El usuario puede ser cualquiera.

Cada push a la rama vuelve a publicar si pasan las pruebas. Para abrirla a todo el mundo, borra `BETA_PASSWORD`.

El proxy de RoyaleAPI es de terceros y ve el token en cada consulta. Si prefieres evitarlo, usa un servidor con IP fija y `COC_API_BASE=https://api.clashofclans.com/v1`.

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
