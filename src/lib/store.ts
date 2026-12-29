import { useSyncExternalStore } from 'react'
import { byId } from './game'
import { defaultSettings, settle, type Village } from './village'

interface State { villages: Village[]; current: string | null }
const KEY = 'maxea:v1'

const fix = (v: Village): Village => ({ ...v, levels: v.levels ?? {}, walls: v.walls ?? {}, active: v.active ?? [], settings: { ...defaultSettings, ...v.settings, income: { ...defaultSettings.income, ...v.settings?.income } } })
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
window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { state = load(); subs.forEach((f) => f()) } })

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
