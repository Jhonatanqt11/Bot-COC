import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { game } from '../src/lib/game'
import { applyExport } from '../src/lib/importers'
import { fix } from '../src/lib/store'
import { newVillage, wallCounts } from '../src/lib/village'

let calls = 0, url = '', server: http.Server
const api = http.createServer((q, r) => {
  calls++
  if (q.url!.includes('PPP')) return r.end('<html>')
  r.writeHead(q.url!.includes('YYY') ? 404 : 200, { 'content-type': 'application/json' }); r.end('{"tag":"#X"}')
})
beforeAll(async () => {
  await new Promise<void>((ok) => api.listen(0, ok))
  Object.assign(process.env, { COC_API_TOKEN: 'secreto', COC_API_BASE: `http://localhost:${(api.address() as AddressInfo).port}`, PORT: '0', IP_HEADER: 'x-test-ip', BETA_PASSWORD: 'clavé:1' })
  // @ts-expect-error módulo JS sin tipos
  server = (await import('../server/index.mjs')).server
  if (!server.listening) await new Promise((ok) => server.once('listening', ok))
  url = `http://localhost:${(server.address() as AddressInfo).port}`
})
afterAll(() => { server.close(); api.close() })
const basic = (p: string) => `Basic ${Buffer.from(`clan:${p}`).toString('base64')}`
const get = (tag: string, from: string, pass = 'clavé:1') => fetch(`${url}/api/player/${tag}`, { headers: { 'x-test-ip': from, 'x-forwarded-for': `${Math.random()}`, authorization: basic(pass) } })

it('una respuesta corrupta de la API no tumba el servidor', async () => {
  expect((await get('PPP', 'a')).status).toBe(502)
  expect((await get('2PP', 'a')).status).toBe(200)
})
it('repetir un tag, exista o no, no gasta más consultas', async () => {
  const before = calls
  await Promise.all(Array.from({ length: 10 }, () => get('YYY', 'b')))
  expect(calls - before).toBe(1)
})
it('limita las consultas por visitante sin afectar a otros', async () => {
  const codes = await Promise.all(Array.from({ length: 30 }, () => get('2PP', 'c').then((r) => r.status)))
  expect(codes.filter((c) => c === 429)).toHaveLength(10)
  expect((await get('2PP', 'd')).status).toBe(200)
})
it('pone cabeceras de seguridad', async () => {
  const r = await get('nope', 'e')
  expect(r.headers.get('content-security-policy')).toContain("script-src 'self'")
  expect(r.headers.get('x-content-type-options')).toBe('nosniff')
})
it('importaciones y copias manipuladas quedan acotadas', () => {
  const v = applyExport(newVillage('x', 5), JSON.stringify({ buildings: [{ data: 1000001, lvl: 9999 }, { data: 1000010, lvl: 1e12, cnt: 1e9 }] }), 0).v
  expect(v.th).toBe(game.meta.maxTh); expect(wallCounts(v).length).toBeLessThan(300)
  const f = fix({ id: 'a', name: 'b', th: 99, levels: { cannon: 'x', mortar: [1e9, 'z'], nada: [1] }, walls: { 1e9: 5 }, active: [null, { item: 'cannon', idx: 0, to: 999, endsAt: 1 }], settings: { builders: -4, income: { gold: 'x' } } } as never)
  expect(f).toMatchObject({ th: game.meta.maxTh, levels: { mortar: [200, 0] }, active: [], settings: { builders: 5 } })
  expect(f.levels.cannon).toBeUndefined()
  const good = newVillage('ok', 10); expect(fix(good)).toEqual(good)
})
it('la beta pide contraseña, frena la fuerza bruta y deja libre el control de salud', async () => {
  const r = await fetch(`${url}/`)
  expect(r.status).toBe(401); expect(r.headers.get('www-authenticate')).toContain('Basic')
  expect((await fetch(`${url}/healthz`)).status).toBe(200)
  for (let i = 0; i < 10; i++) expect((await get('2PP', 'f', 'mala')).status).toBe(401)
  expect((await get('2PP', 'f')).status).toBe(429)
  expect((await get('2PP', 'g')).status).toBe(200)
})
