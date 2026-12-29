import { useSyncExternalStore } from 'react'
import { byId, game } from './game'
import { defaultSettings, settle, type Settings, type Village } from './village'

interface State { villages: Village[]; current: string | null }
const KEY = 'maxea:v1'

const int = (n: unknown, max: number, min = 0) => Math.max(min, Math.min(max, Math.trunc(Number(n)) || 0))
const nums = <T extends object>(base: T, x: unknown, max: number) => Object.fromEntries(Object.entries(base).map(([k, d]) => { const n = (x as Record<string, unknown>)?.[k]; return [k, typeof n === 'number' && n >= 0 && n <= max ? n : d] })) as T
/** Una copia dañada o manipulada no debe dejar la web inservible: se descarta lo que no encaje. */
export function fix(v: Village): Village {
  const s = (v.settings ?? {}) as Partial<Settings>
  const { income, supercharges, ...rest } = defaultSettings
  return {
    id: String(v.id), name: String(v.name ?? 'Mi aldea').slice(0, 30), ...(typeof v.tag === 'string' && { tag: v.tag.slice(0, 15) }), th: int(v.th, game.meta.maxTh, 1),
    levels: Object.fromEntries(Object.entries(v.levels ?? {}).filter(([k, l]) => byId.has(k) && Array.isArray(l)).map(([k, l]) => [k, l.slice(0, 50).map((n) => int(n, 200))])),
    walls: Object.fromEntries(Object.entries(v.walls ?? {}).filter(([k]) => int(k, 200) > 0).map(([k, n]) => [int(k, 200), int(n, 500)])),
    active: (Array.isArray(v.active) ? v.active : []).filter((a) => byId.has(a?.item) && a.to >= 1 && a.to <= byId.get(a.item)!.levels.length && a.idx >= 0 && a.idx < 50 && Number.isFinite(a.endsAt)),
    settings: { ...nums(rest, { ...s, builders: s.builders || undefined, labs: s.labs || undefined }, 90), income: nums(income, s.income, 1e9), supercharges: s.supercharges === true || (s.supercharges === undefined && supercharges) },
  }
}
function parse(text: string): State {
  const j = JSON.parse(text)
  if (!Array.isArray(j?.villages) || j.villages.some((v: Village) => !v?.id || !(v.th >= 1))) throw new Error('Copia no válida')
  return { villages: j.villages.map(fix), current: j.current ?? j.villages[0]?.id ?? null }
}
function load(): State {
  try { const t = localStorage.getItem(KEY); if (t) return parse(t) } catch { /* almacenamiento bloqueado o dañado */ }
  return { villages: [], current: null }
}

let state = load()
const subs = new Set<() => void>()
export let storageOk = true
function set(s: State) {
  state = s
  try { localStorage.setItem(KEY, JSON.stringify(s)); storageOk = true } catch { storageOk = false }
  subs.forEach((f) => f())
}
globalThis.window?.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { state = load(); subs.forEach((f) => f()) } })

const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useStore = () => useSyncExternalStore(sub, () => state)
export const useVillage = () => { const s = useStore(); return s.villages.find((v) => v.id === s.current) ?? s.villages[0] ?? null }

export const addVillage = (v: Village) => set({ villages: [...state.villages, v], current: v.id })
export const selectVillage = (id: string) => set({ ...state, current: id })
export const removeVillage = (id: string) => { const villages = state.villages.filter((v) => v.id !== id); set({ villages, current: villages[0]?.id ?? null }) }
export const updateVillage = (id: string, f: (v: Village) => Village) => set({ ...state, villages: state.villages.map((v) => (v.id === id ? f(v) : v)) })
export const backup = () => JSON.stringify(state)
export const restore = (t: string) => set(parse(t))

/** Pasa a completadas las mejoras vencidas de todas las aldeas y devuelve sus nombres. */
export function tick(now: number): string[] {
  const names: string[] = []
  let changed = false
  const villages = state.villages.map((v) => {
    const r = settle(v, now)
    if (r.finished.length) { changed = true; for (const a of r.finished) names.push(`${byId.get(a.item)?.name} al nivel ${a.to}`) }
    return r.v
  })
  if (changed) set({ ...state, villages })
  return names
}
