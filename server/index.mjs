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

// Detrás de un proxy (Render, Fly, Nginx…) la IP real llega en X-Forwarded-For. Solo se cree
// si se activa, porque sin proxy cualquiera podría falsificarla y saltarse el límite.
const TRUST_PROXY = process.env.TRUST_PROXY === '1'
const PER_IP = 20 // consultas por minuto y visitante
const GLOBAL = 300 // consultas por minuto a la API entre todos

const HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
}

const cache = new Map()
const pending = new Map()
const CACHE_MS = 60_000
let hits = new Map()
let upstream = 0
setInterval(() => { hits = new Map(); upstream = 0 }, 60_000).unref()

function send(res, status, body) {
  res.writeHead(status, { ...HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(status === 429 && { 'retry-after': '60' }) })
  res.end(JSON.stringify(body))
}
const ip = (req) => (TRUST_PROXY && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress

async function ask(tag) {
  let r
  try {
    r = await fetch(`${BASE}/players/%23${tag}`, { headers: { authorization: `Bearer ${TOKEN}` }, signal: AbortSignal.timeout(10_000) })
    if (r.ok) return [200, await r.json()]
  } catch {
    return [502, { error: 'network', message: 'No se pudo contactar con la API de Clash of Clans.' }]
  }
  if (r.status === 404) return [404, { error: 'notfound', message: 'No existe ningún jugador con ese tag.' }]
  if (r.status === 403) return [502, { error: 'forbidden', message: 'La API rechazó el token: revisa que esté creado para la IP de este servidor.' }]
  if (r.status === 503) return [503, { error: 'maintenance', message: 'Clash of Clans está en mantenimiento.' }]
  return [502, { error: 'api', message: `La API respondió con un error (${r.status}).` }]
}

async function player(tag, req, res) {
  if (!/^[0289PYLQGRJCUV]{3,12}$/.test(tag)) return send(res, 400, { error: 'tag', message: 'Ese tag no es válido.' })
  if (!TOKEN) return send(res, 503, { error: 'token', message: 'El servidor no tiene configurado COC_API_TOKEN.' })
  const who = ip(req), n = (hits.get(who) ?? 0) + 1
  hits.set(who, n)
  if (n > PER_IP) return send(res, 429, { error: 'rate', message: 'Demasiadas consultas seguidas. Espera un minuto.' })
  const hit = cache.get(tag)
  if (hit && Date.now() - hit.at < CACHE_MS) return send(res, ...hit.out)
  if (!pending.has(tag)) {
    if (upstream >= GLOBAL) return send(res, 429, { error: 'rate', message: 'Hay mucha gente consultando ahora. Prueba en un minuto.' })
    upstream++
    pending.set(tag, ask(tag).finally(() => pending.delete(tag)))
  }
  const out = await pending.get(tag)
  if (out[0] === 200 || out[0] === 404) {
    if (cache.size > 500) cache.delete(cache.keys().next().value)
    cache.set(tag, { at: Date.now(), out })
  }
  send(res, ...out)
}

export const server = createServer((req, res) => {
  let path
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { return send(res, 400, { error: 'url' }) }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method' })
  const m = path.match(/^\/api\/player\/([^/]+)$/)
  if (m) return void player(m[1].replace(/^#/, '').toUpperCase().replace(/O/g, '0'), req, res).catch((e) => { console.error(e); if (!res.headersSent) send(res, 500, { error: 'server', message: 'Error inesperado del servidor.' }) })
  if (path.startsWith('/api/')) return send(res, 404, { error: 'notfound' })

  let file = normalize(join(DIST, path))
  if (file !== DIST && !file.startsWith(DIST + sep)) return send(res, 403, { error: 'path' })
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html')
  if (!existsSync(file)) return send(res, 404, { error: 'build', message: 'Falta compilar la web: npm run build' })
  res.writeHead(200, {
    ...HEADERS,
    'content-type': MIME[extname(file)] || 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (req.method === 'HEAD') return res.end()
  createReadStream(file).on('error', () => res.destroy()).pipe(res)
})

server.listen(PORT, () => console.log(`Servidor en http://localhost:${PORT}${TOKEN ? '' : ' (sin COC_API_TOKEN: importar por tag desactivado)'}`))
