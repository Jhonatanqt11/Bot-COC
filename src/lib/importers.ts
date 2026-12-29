import { byDataId, byId, game, items, type Item } from './game'
import { type Active, type Village } from './village'

interface ApiUnit { name: string; level: number; village: string }
export interface ApiPlayer {
  tag: string; name: string; townHallLevel: number; townHallWeaponLevel?: number
  troops?: ApiUnit[]; heroes?: ApiUnit[]; spells?: ApiUnit[]; heroEquipment?: ApiUnit[]
}
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const UNIT = ['tropas', 'asedio', 'mascotas', 'heroes', 'hechizos', 'equipamiento', 'guardianes']
const byEn = new Map(items.filter((i) => UNIT.includes(i.cat)).map((i) => [key(i.en), i]))
const int = (n: unknown, max: number) => Math.max(0, Math.min(max, Math.trunc(Number(n)) || 0))
const clampTh = (n: number) => Math.max(1, Math.min(game.meta.maxTh, n))
const pruneActive = (v: Village) => v.active.filter((a) => (v.levels[a.item]?.[a.idx] ?? 0) < a.to)

export const cleanTag = (s: string) => s.trim().toUpperCase().replace(/^#/, '').replace(/O/g, '0')

/** La API oficial no publica edificios, trampas ni muros: esos niveles se conservan. */
export function applyPlayer(v: Village, p: ApiPlayer): { v: Village; count: number } {
  const levels = { ...v.levels }
  let count = 0
  for (const u of [...(p.troops ?? []), ...(p.heroes ?? []), ...(p.spells ?? []), ...(p.heroEquipment ?? [])]) {
    if (u.village !== 'home') continue
    const it = byEn.get(key(u.name))
    if (it) { levels[it.id] = [u.level]; count++ }
  }
  const th = clampTh(p.townHallLevel)
  if (p.townHallWeaponLevel && byId.has(`th-weapon-${th}`)) levels[`th-weapon-${th}`] = [p.townHallWeaponLevel]
  const out = { ...v, name: p.name, tag: p.tag, th, levels }
  return { v: { ...out, active: pruneActive(out) }, count }
}

export async function fetchPlayer(tag: string): Promise<ApiPlayer> {
  let r: Response
  try { r = await fetch(`./api/player/${encodeURIComponent(cleanTag(tag))}`) } catch { throw new Error('No hay conexión con el servidor de la web.') }
  const isJson = r.headers.get('content-type')?.includes('json')
  const body = isJson ? await r.json() : null
  if (!r.ok || !body?.tag) throw new Error(body?.message ?? 'La importación por tag necesita el servidor de la web en marcha.')
  return body
}

interface Entry { data: number; lvl?: number; cnt?: number; timer?: number; weapon?: number; supercharge?: number }
const SKIP = /2$|^(decos|obstacles|skins|sceneries|house_parts)$/

/** JSON que copia el propio juego (Ajustes → Más ajustes → Exportar datos). */
export function applyExport(v: Village, text: string, now: number): { v: Village; count: number; unknown: number } {
  let j: Record<string, unknown>
  try { j = JSON.parse(text) } catch { throw new Error('Eso no es un JSON válido. Copia el texto completo que genera el juego.') }
  if (!j || typeof j !== 'object' || !Array.isArray(j.buildings)) throw new Error('No parece una exportación de aldea: falta la lista de edificios.')
  const base = typeof j.timestamp === 'number' ? j.timestamp * 1000 : now
  const out: Village = { ...v, levels: { ...v.levels }, walls: { ...v.walls }, settings: { ...v.settings } }
  if (typeof j.tag === 'string') out.tag = j.tag
  const got = new Map<Item, { lvl: number; timer: number; sc: number }[]>()
  const walls: Record<number, number> = {}
  let unknown = 0, count = 0, weapon = 0, th = v.th
  for (const [k, list] of Object.entries(j)) {
    if (!Array.isArray(list) || SKIP.test(k)) continue
    for (const e of list as Entry[]) {
      if (!e || typeof e.data !== 'number') continue
      const lvl = int(e.lvl, 200), cnt = Math.max(1, int(e.cnt ?? 1, 500))
      if (k === 'helpers') {
        if (e.data === 93000000) out.settings.apprentice = Math.min(8, lvl)
        else if (e.data === byHelper.assistant) out.settings.assistant = Math.min(12, lvl)
        continue
      }
      if (e.data === 1000001) { th = clampTh(lvl); weapon = int(e.weapon, 10); continue }
      const it = byDataId.get(e.data)
      if (!it) { unknown++; continue }
      count += cnt
      if (it.cat === 'muros') { walls[lvl] = (walls[lvl] ?? 0) + cnt; continue }
      if (!got.has(it)) got.set(it, [])
      for (let i = 0; i < cnt; i++) got.get(it)!.push({ lvl, timer: int(e.timer, 60 * 86400), sc: int(e.supercharge, 10) })
    }
  }
  if (!count) throw new Error('El JSON no contiene ningún edificio ni unidad reconocible.')
  out.th = th
  const active: Active[] = []
  for (const [it, list] of got) {
    list.sort((a, b) => b.lvl - a.lvl)
    out.levels[it.id] = list.map((x) => x.lvl)
    if (byId.has(`${it.id}:sc`)) out.levels[`${it.id}:sc`] = list.map((x) => x.sc)
    list.forEach((x, idx) => { if (x.timer > 0) active.push({ item: it.id, idx, to: x.lvl + 1, endsAt: base + x.timer * 1000 }) })
  }
  // Un edificio que no aparece en la exportación no está construido.
  for (const it of items) if (['defensas', 'trampas', 'recursos', 'ejercito'].includes(it.cat) && !got.has(it)) delete out.levels[it.id]
  if (weapon && byId.has(`th-weapon-${th}`)) out.levels[`th-weapon-${th}`] = [weapon]
  if (Object.keys(walls).length) out.walls = walls
  out.active = active
  return { v: out, count, unknown }
}
const byHelper = { assistant: 93000001 }

