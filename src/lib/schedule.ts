import { items, maxLevel, type Cat, type Item, type Queue } from './game'
import { levelsOf, upgradeInfo, visibleItems, workers, type Village } from './village'

export type Strategy = 'rapido' | 'ofensiva' | 'defensa' | 'barato'
export interface Task { item: Item; idx: number; to: number; start: number; end: number; worker: number; running?: boolean; cost: number; res: string }

const PRIO: Record<'ofensiva' | 'defensa', Cat[]> = {
  ofensiva: ['ejercito', 'heroes', 'recursos', 'defensas', 'guardianes', 'trampas', 'supercargas'],
  defensa: ['defensas', 'guardianes', 'trampas', 'ejercito', 'heroes', 'recursos', 'supercargas'],
}
interface Chain { item: Item; idx: number; steps: { to: number; time: number; cost: number; res: string }[]; left: number; free: number }

/** Reparte las mejoras pendientes entre constructores (o investigadores). Tiempos en segundos desde ahora. */
export function schedule(v: Village, q: Queue, strategy: Strategy, now: number): { tasks: Task[]; end: number } {
  const n = Math.max(1, workers(v, q))
  const free: number[] = Array(n).fill(0)
  const tasks: Task[] = []
  const chains: Chain[] = []
  for (const it of visibleItems(v)) {
    if (it.q !== q || it.cat === 'muros') continue
    const max = maxLevel(it, v.th)
    levelsOf(v, it).forEach((cur, idx) => {
      const act = v.active.find((a) => a.item === it.id && a.idx === idx)
      let at = 0
      if (act) {
        const w = free.indexOf(Math.min(...free))
        const end = free[w] + Math.max(0, (act.endsAt - now) / 1000)
        tasks.push({ item: it, idx, to: act.to, start: free[w], end, worker: w, running: true, cost: 0, res: '' })
        free[w] = end
        at = end
      }
      const steps: Chain['steps'] = []
      for (let k = (act?.to ?? cur) + 1; k <= max; k++) {
        const u = upgradeInfo(v, it, k)
        if (u.time > 0) steps.push({ to: k, time: u.time, cost: u.cost, res: u.res })
      }
      if (steps.length) chains.push({ item: it, idx, steps, left: steps.reduce((a, s) => a + s.time, 0), free: at })
    })
  }
  const order = new Map(items.map((it, i) => [it.id, i]))
  const better = (a: Chain, b: Chain) => {
    if (strategy === 'barato') { const d = a.steps[0].time - b.steps[0].time; if (d) return d }
    else if (strategy !== 'rapido') { const p = PRIO[strategy]; const d = p.indexOf(a.item.cat) - p.indexOf(b.item.cat); if (d) return d }
    return b.left - a.left || order.get(a.item.id)! - order.get(b.item.id)! || a.idx - b.idx
  }
  while (chains.length) {
    const w = free.indexOf(Math.min(...free))
    let t = free[w]
    let ready = chains.filter((c) => c.free <= t)
    if (!ready.length) { t = Math.min(...chains.map((c) => c.free)); ready = chains.filter((c) => c.free <= t) }
    const c = ready.reduce((a, b) => (better(a, b) <= 0 ? a : b))
    const s = c.steps.shift()!
    tasks.push({ item: c.item, idx: c.idx, to: s.to, start: t, end: t + s.time, worker: w, cost: s.cost, res: s.res })
    free[w] = c.free = t + s.time
    c.left -= s.time
    if (!c.steps.length) chains.splice(chains.indexOf(c), 1)
  }
  // Los ayudantes trabajan 1 h al día a velocidad ×nivel: equivale a repartir esas horas extra entre todos.
  const bonus = q === 'builder' ? v.settings.apprentice : q === 'lab' ? v.settings.assistant : 0
  const k = (24 * n) / (24 * n + bonus)
  for (const t of tasks) { t.start *= k; t.end *= k }
  return { tasks, end: Math.max(0, ...tasks.map((t) => t.end)) }
}
