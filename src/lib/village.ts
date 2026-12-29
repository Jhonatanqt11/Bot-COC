import { byId, items, maxLevel, type Cat, type Item, type Queue, type Res } from './game'

export interface Active { item: string; idx: number; to: number; endsAt: number }
export interface Settings {
  builders: number; labs: number
  builderCost: number; builderTime: number; labCost: number; labTime: number
  apprentice: number; assistant: number
  income: { gold: number; elixir: number; dark: number }
  supercharges: boolean
}
export interface Village {
  id: string; name: string; tag?: string; th: number
  levels: Record<string, number[]>
  walls: Record<number, number>
  active: Active[]
  settings: Settings
}

export const defaultSettings: Settings = {
  builders: 5, labs: 1, builderCost: 0, builderTime: 0, labCost: 0, labTime: 0, apprentice: 0, assistant: 0,
  income: { gold: 10_000_000, elixir: 10_000_000, dark: 100_000 }, supercharges: false,
}

/** Construir el edificio fusionado consume estas torres. */
export const MERGES: Record<string, Record<string, number>> = {
  'multi-archer-tower': { 'archer-tower': 2 },
  'ricochet-cannon': { cannon: 2 },
  'multi-gear-tower': { 'archer-tower': 1, cannon: 1 },
  'super-wizard-tower': { 'wizard-tower': 2 },
}

/** Huecos de un elemento: los definitivos, más las torres aún sin fusionar que el jugador conserve. */
export function slots(v: Village, it: Item): number {
  const [base, raw] = it.counts[v.th - 1]
  const owned = (v.levels[it.id] ?? []).filter((l) => l > 0).length
  return Math.max(base, Math.min(raw, owned))
}
export function levelsOf(v: Village, it: Item): number[] {
  const cur = v.levels[it.id] ?? []
  return Array.from({ length: slots(v, it) }, (_, i) => cur[i] ?? 0)
}
export const wallTotal = (v: Village) => byId.get('wall')!.counts[v.th - 1][0]

/** Muros por nivel; los que falten por contar se consideran sin construir (nivel 0). */
export function wallCounts(v: Village): number[] {
  const it = byId.get('wall')!
  const out = Array(Math.max(it.levels.length, ...Object.keys(v.walls).map(Number)) + 1).fill(0)
  let left = wallTotal(v)
  for (let l = out.length - 1; l >= 1; l--) { out[l] = Math.min(left, v.walls[l] ?? 0); left -= out[l] }
  out[0] = left
  return out
}
export function moveWalls(v: Village, from: number, to: number, n: number): Village {
  const c = wallCounts(v)
  const k = Math.max(0, Math.min(n, c[from]))
  c[from] -= k
  c[to] = (c[to] ?? 0) + k
  return { ...v, walls: Object.fromEntries(c.map((x, i) => [i, x]).slice(1).filter(([, x]) => x > 0)) }
}

export function setLevel(v: Village, it: Item, idx: number, level: number): Village {
  const cur = levelsOf(v, it)
  const before = cur[idx] ?? 0
  cur[idx] = Math.max(0, Math.min(Math.max(it.levels.length, before), Math.round(level) || 0))
  const levels = { ...v.levels, [it.id]: cur }
  let active = v.active.filter((a) => !(a.item === it.id && a.idx === idx && cur[idx] >= a.to))
  if (before === 0 && cur[idx] > 0 && MERGES[it.id]) {
    for (const [src, n] of Object.entries(MERGES[it.id])) {
      const have = levels[src] ?? []
      const extra = have.filter((l) => l > 0).length - byId.get(src)!.counts[v.th - 1][0]
      if (extra <= 0) continue
      // Se fusionan las de mayor nivel; el resto conserva su orden y sus temporizadores.
      const gone = have.map((l, i) => [l, i]).sort((a, b) => b[0] - a[0]).slice(0, Math.min(n, extra)).map((x) => x[1])
      levels[src] = have.filter((_, i) => !gone.includes(i))
      active = active.filter((a) => a.item !== src || !gone.includes(a.idx))
        .map((a) => (a.item === src ? { ...a, idx: a.idx - gone.filter((g) => g < a.idx).length } : a))
    }
  }
  return { ...v, levels, active }
}

const discount = (s: Settings, q: Queue | null) =>
  q === 'builder' ? [1 - s.builderCost / 100, 1 - s.builderTime / 100] : q === null ? [1, 1] : [1 - s.labCost / 100, 1 - s.labTime / 100]

export function upgradeInfo(v: Village, it: Item, to: number) {
  const l = it.levels[to - 1]
  const [dc, dt] = discount(v.settings, it.q)
  return { cost: Math.round(l.c * dc), time: Math.round(l.t * dt), res: l.r, ore: l.ore }
}

export interface Totals { gold: number; elixir: number; dark: number; wall: number; ore: [number, number, number]; time: Record<Queue, number>; done: number; total: number; pending: number }
export const emptyTotals = (): Totals => ({ gold: 0, elixir: 0, dark: 0, wall: 0, ore: [0, 0, 0], time: { builder: 0, lab: 0, pet: 0 }, done: 0, total: 0, pending: 0 })

/** El equipamiento épico o legendario no obtenido no se puede mejorar: no cuenta. */
const counted = (it: Item, level: number) => !(it.cat === 'equipamiento' && it.rarity !== 'common' && level === 0)

function addCost(t: Totals, r: Res, c: number, ore?: [number, number, number]) {
  if (r === 'ore') ore?.forEach((x, i) => (t.ore[i] += x))
  else t[r] += c
}
const weight = (it: Item, l: number) => { const x = it.levels[l - 1]; return x.ore ? x.ore[0] * 60 : Math.max(x.t, 60) }

export function itemTotals(v: Village, it: Item, now: number, t = emptyTotals()): Totals {
  const max = maxLevel(it, v.th)
  if (it.cat === 'muros') {
    const dc = discount(v.settings, 'builder')[0]
    wallCounts(v).forEach((n, l) => {
      t.done += Math.min(l, max) * n; t.total += max * n
      for (let k = l + 1; k <= max && n; k++) { addCost(t, it.levels[k - 1].r, it.levels[k - 1].c * dc * n); t.pending += n }
    })
    return t
  }
  levelsOf(v, it).forEach((cur, idx) => {
    if (!counted(it, cur)) return
    const act = v.active.find((a) => a.item === it.id && a.idx === idx)
    for (let k = 1; k <= max; k++) {
      const w = weight(it, k)
      t.total += w
      if (k <= cur) { t.done += w; continue }
      t.pending++
      const u = upgradeInfo(v, it, k)
      if (act?.to === k) { if (it.q) t.time[it.q] += Math.max(0, (act.endsAt - now) / 1000); continue }
      addCost(t, u.res, u.cost, u.ore)
      if (it.q) t.time[it.q] += u.time
    }
  })
  return t
}

export const visibleItems = (v: Village) => items.filter((it) =>
  it.counts[v.th - 1][1] > 0 && maxLevel(it, v.th) > 0 && (it.cat !== 'supercargas' || v.settings.supercharges))

export function totals(v: Village, now: number) {
  const all = emptyTotals()
  const cats = new Map<Cat, Totals>()
  for (const it of visibleItems(v)) {
    if (!cats.has(it.cat)) cats.set(it.cat, emptyTotals())
    itemTotals(v, it, now, all)
    itemTotals(v, it, now, cats.get(it.cat)!)
  }
  return { all, cats }
}
// Los muros se cuentan por piezas y lo demás por tiempo: el porcentaje global promedia categorías.
export const pct = (t: Totals) => (t.total ? t.done / t.total : 1)
export function overallPct(cats: Map<Cat, Totals>) {
  const l = [...cats.values()].filter((t) => t.total)
  return l.length ? l.reduce((a, t) => a + pct(t), 0) / l.length : 1
}

/** Rellena la aldea como si estuviera al máximo de un ayuntamiento dado. */
export function fillMaxed(v: Village, th: number): Village {
  const levels: Village['levels'] = {}
  if (th < 1) return { ...v, levels, walls: {}, active: [] }
  for (const it of items) {
    if (it.cat === 'muros' || it.cat === 'supercargas') continue
    if (it.cat === 'equipamiento' && it.rarity !== 'common') continue
    const m = maxLevel(it, th)
    if (m) levels[it.id] = Array(it.counts[th - 1][0]).fill(m)
  }
  const w = byId.get('wall')!
  return { ...v, levels, active: [], walls: { [maxLevel(w, th)]: w.counts[th - 1][0] } }
}

export function newVillage(name: string, th: number): Village {
  return { id: crypto.randomUUID(), name, th, levels: {}, walls: {}, active: [], settings: structuredClone(defaultSettings) }
}

export const workers = (v: Village, q: Queue) => (q === 'builder' ? v.settings.builders : q === 'lab' ? v.settings.labs : 1)
export const busy = (v: Village, q: Queue) => v.active.filter((a) => byId.get(a.item)?.q === q)

/** Aplica las mejoras cuyo temporizador ya terminó. */
export function settle(v: Village, now: number): { v: Village; finished: Active[] } {
  const finished = v.active.filter((a) => a.endsAt <= now)
  if (!finished.length) return { v, finished }
  let out = v
  for (const a of finished) { const it = byId.get(a.item); if (it) out = setLevel(out, it, a.idx, Math.max(a.to, levelsOf(out, it)[a.idx] ?? 0)) }
  return { v: { ...out, active: out.active.filter((a) => !finished.includes(a)) }, finished }
}
