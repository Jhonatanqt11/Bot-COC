import { ArrowRight, Check, ChevronsUp, Hammer, Minus, Plus, Search } from 'lucide-react'
import { memo, useMemo, useState } from 'react'
import { dateTime, dur, norm } from '../lib/format'
import { CATS, game, itemImg, maxLevel, type Cat, type Item } from '../lib/game'
import { schedule } from '../lib/schedule'
import { updateVillage } from '../lib/store'
import { busy, itemTotals, levelsOf, moveWalls, overallPct, pct, setLevel, totals, upgradeInfo, visibleItems, wallCounts, wallTotal, workers, type Active, type Village } from '../lib/village'
import { Bar, Cost, Costs, Modal, NumInput, pctText, Pic, useNow } from '../ui/bits'

export function Aldea({ v }: { v: Village }) {
  const now = useNow()
  const minute = Math.floor(now / 60000) * 60000
  const [cat, setCat] = useState<Cat>('defensas')
  const [hide, setHide] = useState(false)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<{ it: Item; idx: number } | null>(null)
  const { all, cats } = useMemo(() => totals(v, minute), [v, minute])
  const ends = useMemo(() => ({ builder: schedule(v, 'builder', 'rapido', minute).end, lab: schedule(v, 'lab', 'rapido', minute).end, pet: schedule(v, 'pet', 'rapido', minute).end }), [v, minute])
  const overall = overallPct(cats)
  const next = game.townHalls[v.th]
  const curCat = cats.has(cat) ? cat : 'defensas'
  const list = useMemo(() => {
    const s = norm(q.trim())
    return visibleItems(v).filter((it) => (s ? norm(it.name).includes(s) || norm(it.en).includes(s) : it.cat === curCat) && it.cat !== 'muros')
      .filter((it) => { if (!hide) return true; const m = maxLevel(it, v.th); return levelsOf(v, it).some((l) => l < m) })
  }, [v, q, curCat, hide])
  const time = (label: string, s: number) => <div><dt>{label}</dt><dd>{s > 0 ? dur(s) : 'Completo'}</dd></div>

  return (
    <>
      <section className="hero">
        <Pic name={game.townHalls[v.th - 1].img} size={112} alt={`Ayuntamiento ${v.th}`} />
        <div className="hero-main">
          <h1>{v.name} <small>TH{v.th}</small></h1>
          <div className="overall"><strong>{pctText(overall)}</strong><Bar v={overall} label="Progreso de la aldea" /></div>
          {all.pending ? <Costs t={all} /> : <p>¡Aldea al máximo para TH{v.th}!</p>}
        </div>
        <dl className="times">{time('Constructores', ends.builder)}{time('Laboratorio', ends.lab)}{v.th >= 14 && time('Mascotas', ends.pet)}
          {next && <div><dt>Subir a TH{v.th + 1}</dt><dd><Cost r="gold" n={next.c * (1 - v.settings.builderCost / 100)} /> · {dur(next.t * (1 - v.settings.builderTime / 100))}</dd></div>}</dl>
      </section>
      {v.th > game.meta.buildingsTh && <p className="note">Defensas, trampas, muros y recursos usan los niveles de TH{game.meta.buildingsTh}: aún no hay datos completos de esos edificios para TH{v.th}. Héroes, tropas, hechizos, mascotas y equipamiento sí llegan a TH{v.th}.</p>}

      <Running v={v} now={now} onOpen={(it, idx) => setOpen({ it, idx })} />

      <div className="tabs" role="tablist" aria-label="Categorías">
        {CATS.filter((c) => cats.has(c.id)).map((c) => {
          const p = pct(cats.get(c.id)!)
          return <button key={c.id} role="tab" aria-selected={!q && curCat === c.id} onClick={() => { setCat(c.id); setQ('') }}><span>{c.name}</span><small>{p >= 1 ? <Check size={14} aria-label="Completo" /> : pctText(p)}</small><i style={{ width: `${p * 100}%` }} /></button>
        })}
      </div>
      <div className="toolbar">
        <label className="search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en toda la aldea" aria-label="Buscar" /></label>
        <label className="check"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />Ocultar lo completado</label>
        {!q && cats.get(curCat)!.pending > 0 && <span className="cat-sum">Falta en {CATS.find((c) => c.id === curCat)!.name.toLowerCase()}: <Costs t={cats.get(curCat)!} /></span>}
      </div>

      {curCat === 'muros' && !q ? <Walls v={v} /> : (
        <div className="cards">
          {list.map((it) => <Card key={it.id} v={v} it={it} minute={minute} onOpen={setOpen} />)}
          {!list.length && <p className="empty">{q ? `Nada coincide con «${q}».` : 'Todo completado en esta categoría.'}</p>}
        </div>
      )}
      {open && <Upgrade key={`${open.it.id}-${open.idx}`} v={v} {...open} now={now} onClose={() => setOpen(null)} />}
    </>
  )
}

function Running({ v, now, onOpen }: { v: Village; now: number; onOpen: (it: Item, idx: number) => void }) {
  const list = visibleItems(v).flatMap((it) => v.active.filter((a) => a.item === it.id).map((a) => ({ it, a }))).sort((a, b) => a.a.endsAt - b.a.endsAt)
  const free = workers(v, 'builder') - busy(v, 'builder').length
  return (
    <section className="running" aria-label="Mejoras en curso">
      {list.map(({ it, a }) => (
        <button key={`${it.id}${a.idx}`} onClick={() => onOpen(it, a.idx)}>
          <Pic name={itemImg(it, a.to)} size={36} /><span><b>{it.name} → {a.to}</b><small>{dur((a.endsAt - now) / 1000)}</small></span>
        </button>
      ))}
      <p><Hammer size={16} />{free > 0 ? `${free} de ${workers(v, 'builder')} constructores libres` : 'Todos los constructores ocupados'}</p>
    </section>
  )
}

const Card = memo(function Card({ v, it, minute, onOpen }: { v: Village; it: Item; minute: number; onOpen: (o: { it: Item; idx: number }) => void }) {
  const max = maxLevel(it, v.th)
  const lv = levelsOf(v, it)
  const t = itemTotals(v, it, minute)
  const top = Math.max(...lv)
  const set = (idx: number, l: number) => updateVillage(v.id, (v) => setLevel(v, it, idx, l))
  const missing = it.cat === 'equipamiento' && it.rarity !== 'common' && lv[0] === 0
  return (
    <article className={`card item ${t.pending === 0 && !missing ? 'done' : ''}`}>
      <header>
        <Pic name={itemImg(it, top)} size={52} />
        <div><h3>{it.name}</h3>
          {missing ? <small>No obtenido</small> : t.pending ? <span className="sum"><Costs t={t} />{it.q && t.time[it.q] > 0 && <small>{dur(t.time[it.q])}</small>}</span> : <small className="ok"><Check size={14} />Al máximo</small>}
        </div>
        {t.pending > 0 && lv.length > 1 && <button className="icon-btn" title="Poner todas al máximo" aria-label={`Poner todas al máximo: ${it.name}`} onClick={() => updateVillage(v.id, (v) => lv.reduce((a, l, i) => (l < max ? setLevel(a, it, i, max) : a), v))}><ChevronsUp size={18} /></button>}
      </header>
      <div className="lvs">
        {lv.map((l, i) => {
          const act = v.active.find((a) => a.item === it.id && a.idx === i)
          return (
            <span key={i} className={`lv ${l >= max ? 'max' : ''} ${act ? 'act' : ''}`}>
              <button onClick={() => set(i, l - 1)} disabled={l <= 0} aria-label={`Bajar nivel de ${it.name}`}><Minus size={14} /></button>
              <button className="n" onClick={() => onOpen({ it, idx: i })} aria-label={`${it.name}, nivel ${l} de ${max}. Abrir detalles`}><i style={{ height: `${Math.min(1, l / max) * 100}%` }} /><b>{l}</b><small>/{max}</small></button>
              <button onClick={() => set(i, l + 1)} disabled={l >= max} aria-label={`Subir nivel de ${it.name}`}><Plus size={14} /></button>
            </span>
          )
        })}
      </div>
    </article>
  )
})

function Walls({ v }: { v: Village }) {
  const it = visibleItems(v).find((i) => i.cat === 'muros')
  const [n, setN] = useState(10)
  if (!it) return null
  const max = maxLevel(it, v.th), counts = wallCounts(v)
  const move = (from: number, to: number, k: number) => updateVillage(v.id, (v) => moveWalls(v, from, to, k))
  const rows = counts.map((c, l) => [l, c]).filter(([, c]) => c > 0).reverse()
  return (
    <div className="card walls">
      <p>{wallTotal(v)} muros en total. Mueve de <NumInput value={n} min={1} max={500} onChange={setN} aria-label="Muros por pulsación" /> en <span>{n}</span>, o todos a la vez.</p>
      <table>
        <thead><tr><th>Nivel</th><th>Muros</th><th>Coste de subirlos al {max}</th><th><span className="sr">Acciones</span></th></tr></thead>
        <tbody>{rows.map(([l, c]) => {
          let g = 0, w = 0
          for (let k = l + 1; k <= max; k++) { const u = upgradeInfo(v, it, k); if (u.res === 'gold') g += u.cost * c; else w += u.cost * c }
          return (
            <tr key={l}>
              <td><Pic name={l ? itemImg(it, l) : undefined} size={36} /> <b>{l || 'Sin construir'}</b></td><td className="big-n">{c}</td>
              <td>{l < max ? <Costs t={{ gold: g, elixir: 0, dark: 0, wall: w, ore: [0, 0, 0] }} /> : <span className="ok"><Check size={14} />Al máximo</span>}</td>
              <td className="acts">
                {l > 0 && <button onClick={() => move(l, l - 1, n)}>−{Math.min(n, c)}</button>}
                {l < max && <><button onClick={() => move(l, l + 1, n)}>+{Math.min(n, c)} al {l + 1}</button><button onClick={() => move(l, l + 1, c)}>Todos al {l + 1}</button></>}
              </td>
            </tr>
          )
        })}</tbody>
      </table>
    </div>
  )
}

function Upgrade({ v, it, idx, now, onClose }: { v: Village; it: Item; idx: number; now: number; onClose: () => void }) {
  const lv = levelsOf(v, it), l = lv[idx] ?? 0, max = maxLevel(it, v.th)
  const act: Active | undefined = v.active.find((a) => a.item === it.id && a.idx === idx)
  const next = l < max ? upgradeInfo(v, it, l + 1) : null
  const [t, setT] = useState<[number, number, number] | null>(null)
  const base = next?.time ?? 0
  const d = t ?? [Math.floor(base / 86400), Math.floor((base % 86400) / 3600), Math.floor((base % 3600) / 60)]
  const up = (f: (v: Village) => Village) => updateVillage(v.id, f)
  const rest = useMemo(() => { const r = { gold: 0, elixir: 0, dark: 0, wall: 0, ore: [0, 0, 0] as [number, number, number], time: 0 }; for (let k = l + 1; k <= max; k++) { const u = upgradeInfo(v, it, k); if (u.res === 'ore') u.ore!.forEach((x, i) => (r.ore[i] += x)); else r[u.res] += u.cost; r.time += u.time } return r }, [v, it, l, max])
  const full = !!it.q && busy(v, it.q).length >= workers(v, it.q)
  const hp = [it.levels[l - 1]?.hp, it.levels[l]?.hp]
  const start = () => { const s = d[0] * 86400 + d[1] * 3600 + d[2] * 60; up((v) => ({ ...v, active: [...v.active, { item: it.id, idx, to: l + 1, endsAt: Date.now() + s * 1000 }] })); onClose() }
  return (
    <Modal title={<>{it.name}{lv.length > 1 && <small> · {idx + 1} de {lv.length}</small>}</>} onClose={onClose}>
      <div className="upg">
        <div className="upg-pics"><Pic name={itemImg(it, l)} size={88} />{l < max && <><ArrowRight /><Pic name={itemImg(it, l + 1)} size={88} /></>}</div>
        <label className="field"><span>Nivel actual (máximo en TH{v.th}: {max})</span>
          <span className="row"><input type="range" min={0} max={Math.max(max, l)} value={l} onChange={(e) => { setT(null); up((v) => setLevel(v, it, idx, Number(e.target.value))) }} aria-label="Nivel" />
            <NumInput value={l} max={Math.max(max, l)} onChange={(n) => { setT(null); up((v) => setLevel(v, it, idx, n)) }} aria-label="Nivel en número" /></span></label>
        {act ? (
          <div className="box"><b>Mejorando al nivel {act.to}</b><p>Quedan {dur((act.endsAt - now) / 1000)} · termina el {dateTime(act.endsAt)}</p>
            <div className="row"><button className="primary" onClick={() => up((v) => setLevel(v, it, idx, act.to))}><Check size={16} />Ya ha terminado</button>
              <button onClick={() => up((v) => ({ ...v, active: v.active.filter((a) => a !== act) }))}>Cancelar mejora</button></div></div>
        ) : next ? (
          <div className="box"><b>Siguiente: nivel {l + 1}</b>
            <p className="row">{next.res === 'ore' ? <Costs t={{ gold: 0, elixir: 0, dark: 0, wall: 0, ore: next.ore! }} /> : <Cost r={next.res} n={next.cost} />}{it.q && <span>{dur(next.time)}</span>}{hp[0] && hp[1] && <span className="muted">Vida {hp[0].toLocaleString('es-ES')} → {hp[1].toLocaleString('es-ES')}</span>}</p>
            {it.q && next.time > 0 && (
              <><div className="dhm" role="group" aria-label="Tiempo restante">{(['d', 'h', 'min'] as const).map((u, i) => <label key={u}><NumInput value={d[i]} max={[60, 23, 59][i]} onChange={(n) => { const x: [number, number, number] = [d[0], d[1], d[2]]; x[i] = n; setT(x) }} aria-label={['Días', 'Horas', 'Minutos'][i]} />{u}</label>)}</div>
                {full && <p className="muted">{it.q === 'builder' ? 'Todos los constructores están ocupados.' : it.q === 'lab' ? 'El laboratorio está ocupado.' : 'La caseta de animales está ocupada.'}</p>}</>
            )}
            <div className="row">
              {it.q && next.time > 0 && <button className="primary" disabled={full} onClick={start}><Hammer size={16} />Empezar mejora</button>}
              <button onClick={() => { setT(null); up((v) => setLevel(v, it, idx, l + 1)) }}>Marcar como hecha</button>
              <button onClick={() => up((v) => setLevel(v, it, idx, max))}>Al máximo</button>
            </div></div>
        ) : <p className="ok"><Check size={16} />Al máximo para TH{v.th}</p>}
        {max - l > 1 && <p className="muted row">Hasta el {max}: <Costs t={rest} />{rest.time > 0 && dur(rest.time)}</p>}
      </div>
    </Modal>
  )
}
