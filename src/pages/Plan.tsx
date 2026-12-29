import { Hammer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { date, dateTime, dur, num } from '../lib/format'
import { itemImg, type Queue } from '../lib/game'
import { schedule, type Strategy, type Task } from '../lib/schedule'
import { updateVillage } from '../lib/store'
import { levelsOf, totals, upgradeInfo, type Village } from '../lib/village'
import { Cost, Pic, toast, useNow } from '../ui/bits'

const STRAT: { id: Strategy; name: string }[] = [
  { id: 'rapido', name: 'Terminar lo antes posible' }, { id: 'ofensiva', name: 'Ataque primero' },
  { id: 'defensa', name: 'Defensas primero' }, { id: 'barato', name: 'Mejoras cortas primero' },
]
export function Plan({ v }: { v: Village }) {
  const now = Math.floor(useNow(10_000) / 60000) * 60000
  const [q, setQ] = useState<Queue>('builder')
  const [st, setSt] = useState<Strategy>('rapido')
  const [more, setMore] = useState(6)
  const { tasks, end } = useMemo(() => schedule(v, q, st, now), [v, q, st, now])
  const all = useMemo(() => totals(v, now).all, [v, now])
  const lanes = useMemo(() => { const m = new Map<number, Task[]>(); for (const t of tasks) { if (!m.has(t.worker)) m.set(t.worker, []); m.get(t.worker)!.push(t) } return [...m.entries()].sort((a, b) => a[0] - b[0]) }, [tasks])
  const inc = v.settings.income
  // Los muros se pagan con el recurso que antes sobre: se reparten para igualar ambos.
  const loot = useMemo(() => {
    const G = inc.gold, E = inc.elixir, sum = G + E
    let g = all.gold, e = all.elixir
    if (all.wall && sum) { const d = (all.gold + all.elixir + all.wall) / sum; const wg = Math.max(0, Math.min(all.wall, G * d - all.gold)); g += wg; e += all.wall - wg }
    return [['gold', 'oro', g, G], ['elixir', 'elixir', e, E], ['dark', 'elixir oscuro', all.dark, inc.dark]] as const
  }, [all, inc])
  const worst = Math.max(...loot.map(([, , n, i]) => (n ? (i ? n / i : Infinity) : 0)))

  const begin = (t: Task) => {
    if ((levelsOf(v, t.item)[t.idx] ?? 0) + 1 !== t.to) return
    updateVillage(v.id, (v) => ({ ...v, active: [...v.active, { item: t.item.id, idx: t.idx, to: t.to, endsAt: Date.now() + upgradeInfo(v, t.item, t.to).time * 1000 }] }))
    toast(`${t.item.name} al nivel ${t.to} en marcha`)
  }
  return (
    <>
      <section className="plan-head">
        <h1>{end > 0 ? <>Terminas el {date(now + end * 1000)}</> : 'No queda nada pendiente aquí'}</h1>
        {end > 0 && <p>Quedan {dur(end)} y {tasks.length} mejoras si nunca paras {q === 'builder' ? `con ${v.settings.builders} constructores` : 'la cola'}.</p>}
        <div className="toolbar">
          <div className="seg" role="tablist">{([['builder', 'Constructores'], ['lab', 'Laboratorio'], ...(v.th >= 14 ? [['pet', 'Mascotas']] : [])] as [Queue, string][]).map(([id, n]) => <button key={id} role="tab" aria-selected={q === id} onClick={() => { setQ(id); setMore(6) }}>{n}</button>)}</div>
          <label className="field inline"><span>Orden</span><select value={st} onChange={(e) => setSt(e.target.value as Strategy)}>{STRAT.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        </div>
      </section>

      {(worst > 0) && (
        <section className="card loot">
          <h2>¿Te alcanza el botín?</h2>
          <ul>{loot.filter((l) => l[2] > 0).map(([r, n, need, i]) => <li key={r}><Cost r={r} n={need} /><span>{i ? <><b>{num(need / i)} días</b> consiguiendo {num(i)} de {n} al día</> : `Indica cuánto ${n} consigues al día`}</span></li>)}</ul>
          <p className="muted">{worst * 86400 > end ? 'Con tu ritmo actual te frenarán los recursos, no los constructores.' : 'Con tu ritmo actual te sobran recursos: el límite es el tiempo.'} Incluye toda la aldea y los muros. Cambia el botín diario en Ajustes.</p>
        </section>
      )}

      <div className="lanes">
        {lanes.map(([w, list]) => (
          <section key={w} className="lane">
            <h2>{q === 'builder' ? `Constructor ${w + 1}` : q === 'lab' ? (lanes.length > 1 ? `Investigación ${w + 1}` : 'Laboratorio') : 'Caseta de animales'}</h2>
            <ol>{list.slice(0, more).map((t, i) => (
              <li key={i} className={t.running ? 'on' : ''}>
                <Pic name={itemImg(t.item, t.to)} size={40} />
                <div><b>{t.item.name} → {t.to}</b><small>{t.running ? `Termina el ${dateTime(now + t.end * 1000)}` : <>{t.start > 60 && `${date(now + t.start * 1000)} · `}{dur(t.end - t.start)}</>}</small>{!t.running && <Cost r={t.res} n={t.cost} />}</div>
                {!t.running && t.start < 60 && i === 0 && <button className="primary" onClick={() => begin(t)}><Hammer size={14} />Empezar</button>}
              </li>
            ))}</ol>
            {list.length > more && <p className="muted">y {list.length - more} más</p>}
          </section>
        ))}
      </div>
      {lanes.some(([, l]) => l.length > more) && <button className="center" onClick={() => setMore((m) => m + 20)}>Ver más mejoras</button>}
    </>
  )
}
