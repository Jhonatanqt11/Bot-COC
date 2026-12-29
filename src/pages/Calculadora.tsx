import { Check, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { bestCombo, combos, simulate, type Attack } from '../lib/damage'
import { byId, game, items, itemImg, maxLevel, type Item } from '../lib/game'
import type { Village } from '../lib/village'
import { Pic, Stepper } from '../ui/bits'

const HEROES = ['archer-queen', 'barbarian-king', 'grand-warden', 'royal-champion', 'minion-prince', 'dragon-duke']
const gear = items.filter((i) => i.cat === 'equipamiento' && i.levels.some((l) => l.dmg))
  .sort((a, b) => HEROES.indexOf(a.hero!) - HEROES.indexOf(b.hero!) || b.levels.at(-1)!.dmg! - a.levels.at(-1)!.dmg!)
const boots = byId.get('earthquake-boots')!, zap = byId.get('lightning-spell')!, eq = byId.get('earthquake-spell')!
const HITS: Record<string, { max: number; note: string }> = {
  'giant-arrow': { max: 1, note: 'atraviesa todo en línea recta' }, fireball: { max: 1, note: 'en área' }, 'seeking-shield': { max: 4, note: 'por rebote' }, 'spiky-ball': { max: 8, note: 'por rebote' },
  'flame-blower': { max: 1, note: 'en área' }, 'rocket-backpack': { max: 1, note: 'en área' }, 'stun-blaster': { max: 1, note: 'en área' }, 'fire-heart': { max: 1, note: 'al caer' },
  'frost-flake': { max: 7, note: 'por rebote' }, 'dark-orb': { max: 3, note: 'por orbe' }, 'meteor-staff': { max: 10, note: 'por meteorito' }, 'rocket-spear': { max: 10, note: 'extra por lanza' },
  'noble-iron': { max: 10, note: 'extra por disparo' }, 'electro-fangs': { max: 10, note: 'por mordisco' },
}
interface Target { it: Item; opts: { label: string; hp: number; lvl: number }[] }

export function Calculadora({ v }: { v: Village | null }) {
  const maxTh = game.meta.buildingsTh
  const [th, setTh] = useState(Math.min(v?.th ?? maxTh, maxTh))
  const [n, setN] = useState<Record<string, number>>({ 'lightning-spell': 0, 'earthquake-spell': 0 })
  const [lv, setLv] = useState<Record<string, number>>({})
  const [bootsFirst, setBF] = useState(false)
  const [defLv, setDefLv] = useState<Record<string, number>>({})
  const [sel, setSel] = useState<string | null>('air-defense')
  const [custom, setCustom] = useState('')
  const [allGear, setAllGear] = useState(false)
  const levelOf = (it: Item) => {
    const own = v?.levels[it.id]?.[0]
    return Math.min(it.levels.length, Math.max(1, lv[it.id] ?? (own || maxLevel(it, v?.th ?? th) || 1)))
  }

  const targets: Target[] = useMemo(() => items.filter((it) => (it.cat === 'defensas' && !it.weapon || it.id === 'clan-castle') && it.counts[th - 1][0] > 0 && it.levels[0].hp).map((it) => {
    const m = maxLevel(it, th)
    const opts = it.levels.slice(0, m).map((l, i) => ({ label: `Nivel ${i + 1}`, hp: l.hp!, lvl: i + 1 }))
    if (th === 18) byId.get(`${it.id}:sc`)?.levels.forEach((l, i) => opts.push({ label: `Supercarga ${i + 1}`, hp: l.hp!, lvl: m }))
    return { it, opts }
  }), [th])
  const def = (t: Target) => { const m = t.opts.findLastIndex((o) => o.label.startsWith('Nivel')); return Math.min(defLv[t.it.id] ?? m, t.opts.length - 1) }

  const a: Attack = {
    zaps: n['lightning-spell'] ?? 0, zapDmg: zap.levels[levelOf(zap) - 1].dmg!,
    quakes: n['earthquake-spell'] ?? 0, quakePct: eq.levels[levelOf(eq) - 1].pct!,
    boots: n['earthquake-boots'] ?? 0, bootsPct: boots.levels[levelOf(boots) - 1].pct!, bootsFirst,
    flats: gear.filter((g) => n[g.id]).map((g) => ({ id: g.id, dmg: g.levels[levelOf(g) - 1].dmg!, hits: n[g.id] })),
  }
  const res = targets.map((t) => { const o = t.opts[def(t)]; return { t, o, r: simulate(o.hp, a) } })
  const any = Object.values(n).some(Boolean)
  const dead = res.filter((x) => x.r.left === 0).length
  const cur = res.find((x) => x.t.it.id === sel)
  const customHp = Math.min(1e6, Math.max(0, Number(custom) || 0))
  const target = customHp ? { name: `Edificio de ${customHp.toLocaleString('es-ES')} de vida`, hp: customHp, r: simulate(customHp, a), img: undefined } : cur ? { name: cur.t.it.name, hp: cur.o.hp, r: cur.r, img: itemImg(cur.t.it, cur.o.lvl) } : null
  const cs = target ? combos(target.hp, a) : [], best = cs.length ? bestCombo(cs) : null
  const names = (id: string) => byId.get(id)!.name

  const row = (it: Item, max: number, note: string) => {
    const l = levelOf(it), x = it.levels[l - 1]
    return (
      <li key={it.id} className={n[it.id] ? 'on' : ''}>
        <Pic name={itemImg(it)} size={40} />
        <div><b>{it.name}</b><small>{x.pct ? `${x.pct.toLocaleString('es-ES')} % de la vida` : `${x.dmg!.toLocaleString('es-ES')} de daño`}{note && `, ${note}`}</small></div>
        <select aria-label={`Nivel de ${it.name}`} value={l} onChange={(e) => setLv({ ...lv, [it.id]: Number(e.target.value) })}>{it.levels.map((_, i) => <option key={i} value={i + 1}>Nv. {i + 1}</option>)}</select>
        <Stepper label={it.name} value={n[it.id] ?? 0} max={max} onChange={(k) => setN({ ...n, [it.id]: k })} />
      </li>
    )
  }
  const main = ['giant-arrow', 'fireball', 'spiky-ball', 'seeking-shield']
  return (
    <>
      <section className="plan-head">
        <h1>Calculadora de daño</h1>
        <p>Suma hechizos y habilidades: las defensas que caen se marcan al momento.</p>
      </section>
      <div className="calc">
        <section className="card arsenal">
          <header><h2>Tu ataque</h2><button disabled={!any} onClick={() => setN({})}><RotateCcw size={16} />Vaciar</button></header>
          <ul>
            {row(zap, 20, '')}{row(eq, 11, '')}{row(boots, 1, '')}
            {gear.filter((g) => allGear || main.includes(g.id) || n[g.id]).map((g) => row(g, HITS[g.id]?.max ?? 10, HITS[g.id]?.note ?? ''))}
          </ul>
          <button onClick={() => setAllGear(!allGear)}>{allGear ? 'Ver menos habilidades' : 'Ver todas las habilidades'}</button>
          {!!n['earthquake-boots'] && !!n['earthquake-spell'] && <label className="check"><input type="checkbox" checked={bootsFirst} onChange={(e) => setBF(e.target.checked)} />Las botas actúan antes que los hechizos</label>}
          <p className="muted">Cada terremoto repetido pierde fuerza (1, 1/3, 1/5…) y las botas cuentan como uno más. Cuatro hechizos de terremoto rompen cualquier muro.</p>
        </section>

        <div>
          {target && (
            <section className="card detail" aria-live="polite">
              <header><Pic name={target.img} size={64} /><div><h2>{target.name}</h2><p>{target.r.left === 0 ? <span className="ok"><Check size={16} />Destruido</span> : <>Le quedan <b>{Math.ceil(target.r.left).toLocaleString('es-ES')}</b> de {target.hp.toLocaleString('es-ES')}</>}</p></div>
                <label className="field"><span>Otra vida</span><input type="number" min={1} inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Ej. 5000" /></label></header>
              <h3>Para destruirlo{a.flats.length || a.boots ? ' con las habilidades elegidas' : ''}</h3>
              <div className="combos">{cs.map((c) => (
                <button key={c.quakes} className={c === best ? 'best' : ''} onClick={() => setN({ ...n, 'lightning-spell': c.zaps, 'earthquake-spell': c.quakes })}>
                  <span><Pic name={itemImg(eq)} size={24} />{c.quakes}<Pic name={itemImg(zap)} size={24} />{c.zaps}</span><small>{c.total === 0 ? 'Sin hechizos' : `${c.total} de espacio`}</small>
                </button>))}</div>
              {target.r.hits.length > 0 && <details><summary>Ver golpe a golpe</summary><ol className="hits">{target.r.hits.map((h, i) => <li key={i}><span>{names(h.id)}</span><span>−{Math.round(h.dmg).toLocaleString('es-ES')}</span><span>{Math.ceil(h.left).toLocaleString('es-ES')}</span></li>)}</ol></details>}
            </section>
          )}
          <div className="toolbar">
            <label className="field inline"><span>Aldea enemiga</span><select value={th} onChange={(e) => { setTh(Number(e.target.value)); setDefLv({}) }}>{Array.from({ length: maxTh }, (_, i) => <option key={i} value={i + 1}>TH{i + 1}</option>)}</select></label>
            {any && <b>{dead ? `Caen ${dead} de ${res.length} tipos de defensa` : 'Aún no cae ninguna defensa'}</b>}
          </div>
          <div className="targets">
            {res.map(({ t, o, r }) => (
              <article key={t.it.id} className={`target ${r.left === 0 ? 'dead' : ''} ${!customHp && sel === t.it.id ? 'sel' : ''}`}>
                <button onClick={() => { setSel(t.it.id); setCustom('') }} aria-pressed={!customHp && sel === t.it.id}>
                  <Pic name={itemImg(t.it, o.lvl)} size={52} /><b>{t.it.name}</b>
                  <span className="hp"><i style={{ width: `${(r.left / o.hp) * 100}%` }} /></span>
                  <small>{r.left === 0 ? 'Destruido' : `${Math.ceil(r.left).toLocaleString('es-ES')} de vida`}</small>
                </button>
                <select aria-label={`Nivel de ${t.it.name} enemigo`} value={def(t)} onChange={(e) => setDefLv({ ...defLv, [t.it.id]: Number(e.target.value) })}>{t.opts.map((x, i) => <option key={i} value={i}>{x.label}</option>)}</select>
              </article>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
