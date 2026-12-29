// Servidor mínimo: sirve la web compilada y hace de puente con la API oficial,
// para que el token nunca llegue al navegador.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

try { process.loadEnvFile() } catch { /* sin .env: se usan las variables del entorno */ }

const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const TOKEN = process.env.COC_API_TOKEN
const BASE = (process.env.COC_API_BASE || 'https://api.clashofclans.com/v1').replace(/\/$/, '')
const PORT = Number(process.env.PORT || 8787)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json' }

const cache = new Map()
const CACHE_MS = 60_000

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function player(tag, res) {
  if (!/^[0289PYLQGRJCUV]{3,12}$/.test(tag)) return send(res, 400, { error: 'tag', message: 'Ese tag no es válido.' })
  if (!TOKEN) return send(res, 503, { error: 'token', message: 'El servidor no tiene configurado COC_API_TOKEN.' })
  const hit = cache.get(tag)
  if (hit && Date.now() - hit.at < CACHE_MS) return send(res, 200, hit.data)
  let r
  try {
    r = await fetch(`${BASE}/players/%23${tag}`, { headers: { authorization: `Bearer ${TOKEN}` }, signal: AbortSignal.timeout(10_000) })
  } catch {
    return send(res, 502, { error: 'network', message: 'No se pudo contactar con la API de Clash of Clans.' })
  }
  if (r.status === 404) return send(res, 404, { error: 'notfound', message: 'No existe ningún jugador con ese tag.' })
  if (r.status === 403) return send(res, 502, { error: 'forbidden', message: 'La API rechazó el token: revisa que esté creado para la IP de este servidor.' })
  if (r.status === 503) return send(res, 503, { error: 'maintenance', message: 'Clash of Clans está en mantenimiento.' })
  if (!r.ok) return send(res, 502, { error: 'api', message: `La API respondió con un error (${r.status}).` })
  const data = await r.json()
  if (cache.size > 500) cache.delete(cache.keys().next().value)
  cache.set(tag, { at: Date.now(), data })
  send(res, 200, data)
}

export const server = createServer((req, res) => {
  let path
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { return send(res, 400, { error: 'url' }) }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method' })
  const m = path.match(/^\/api\/player\/([^/]+)$/)
  if (m) return void player(m[1].replace(/^#/, '').toUpperCase().replace(/O/g, '0'), res)
  if (path.startsWith('/api/')) return send(res, 404, { error: 'notfound' })

  let file = normalize(join(DIST, path))
  if (file !== DIST && !file.startsWith(DIST + sep)) return send(res, 403, { error: 'path' })
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html')
  if (!existsSync(file)) return send(res, 404, { error: 'build', message: 'Falta compilar la web: npm run build' })
  res.writeHead(200, {
    'content-type': MIME[extname(file)] || 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (req.method === 'HEAD') return res.end()
  createReadStream(file).pipe(res)
})

server.listen(PORT, () => console.log(`Servidor en http://localhost:${PORT}${TOKEN ? '' : ' (sin COC_API_TOKEN: importar por tag desactivado)'}`))
