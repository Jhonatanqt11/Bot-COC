import type Konva from 'konva'
import { ArrowUpRight, BringToFront, ChevronDown, Circle, Copy, Download, Eraser, FolderOpen, Hand, Hash, Highlighter, ImagePlus, Maximize, Minus, MousePointer2, Pause, Pencil, Play, Plus, Redo2, Square, Trash2, Type, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { game, imgUrl, items, itemImg } from '../lib/game'
import { norm } from '../lib/format'
import { download, Modal, Stepper, toast } from '../ui/bits'
import { Board } from './Board'
import { deletePlan, listPlans, newPlan, parsePlan, readImage, savePlan, type AttackPlan, type El, type Phase } from './db'

export type Tool = 'select' | 'hand' | 'free' | 'mark' | 'arrow' | 'line' | 'rect' | 'ellipse' | 'text' | 'num' | 'erase' | 'icon'
export interface Stamp { img?: string; name: string; radius?: number; color?: string }
const TOOLS: { id: Tool; name: string; key: string; Icon: typeof Hand }[] = [
  { id: 'select', name: 'Seleccionar y mover', key: 'v', Icon: MousePointer2 }, { id: 'hand', name: 'Desplazar el mapa', key: 'h', Icon: Hand },
  { id: 'free', name: 'Lápiz', key: 'p', Icon: Pencil }, { id: 'mark', name: 'Marcador', key: 'm', Icon: Highlighter }, { id: 'arrow', name: 'Flecha', key: 'a', Icon: ArrowUpRight },
  { id: 'line', name: 'Línea', key: 'l', Icon: Minus }, { id: 'rect', name: 'Rectángulo', key: 'r', Icon: Square }, { id: 'ellipse', name: 'Elipse', key: 'o', Icon: Circle },
  { id: 'text', name: 'Texto', key: 't', Icon: Type }, { id: 'num', name: 'Número de orden', key: 'n', Icon: Hash }, { id: 'erase', name: 'Goma', key: 'e', Icon: Eraser },
]
const COLORS = ['#ffffff', '#ffd23f', '#ff5a4f', '#ff8ad8', '#5ab8ff', '#5fe08a', '#1b1b1b']
const SPELL: Record<string, string> = { 'rage-spell': '#b04cff', 'healing-spell': '#ffe45c', 'freeze-spell': '#7fe3ff', 'jump-spell': '#8dff5c', 'poison-spell': '#ff7a1a', 'earthquake-spell': '#b5835a', 'haste-spell': '#ff6fae', 'lightning-spell': '#5ab8ff', 'invisibility-spell': '#c9d4ff', 'overgrowth-spell': '#4cc26a', 'recall-spell': '#5cc8ff' }
const by = (c: string) => items.filter((i) => i.cat === c)
const mk = (l: ReturnType<typeof by>): (Stamp & { en: string })[] => l.map((i) => ({ img: itemImg(i), name: i.name, en: i.en, ...(i.radius && { radius: i.radius, color: SPELL[i.id] ?? '#ffffff' }) }))
const PALETTE = [
  { id: 'Tropas', list: mk(by('tropas').filter((i) => !i.squad)) }, { id: 'Súper', list: game.supers as (Stamp & { en: string })[] },
  { id: 'Hechizos', list: mk(by('hechizos')) }, { id: 'Héroes', list: mk(by('heroes')) }, { id: 'Asedio', list: mk(by('asedio')) },
  { id: 'Mascotas', list: mk(by('mascotas')) }, { id: 'Equipo', list: mk(by('equipamiento')) },
]
type Snap = Pick<AttackPlan, 'els' | 'phases'>

export default function Ataques() {
  const [plan, setPlan] = useState<AttackPlan | null>(null)
  const [past, setPast] = useState<Snap[]>([])
  const [future, setFuture] = useState<Snap[]>([])
  const [tool, setTool] = useState<Tool>('select')
  const [stamp, setStamp] = useState<Stamp | null>(null)
  const [color, setColor] = useState(COLORS[1])
  const [width, setWidth] = useState(6)
  const [count, setCount] = useState(1)
  const [sel, setSel] = useState<string | null>(null)
  const [phase, setPhase] = useState(0) // -1 = todas
  const [play, setPlay] = useState(false)
  const [tab, setTab] = useState(PALETTE[0].id)
  const [q, setQ] = useState('')
  const [lib, setLib] = useState<AttackPlan[] | null>(null)
  const [over, setOver] = useState(false)
  const [fit, setFit] = useState(0)
  const stage = useRef<Konva.Stage>(null)
  const file = useRef<HTMLInputElement>(null), imp = useRef<HTMLInputElement>(null), text = useRef<HTMLInputElement>(null)
  const failed = useRef(false)

  useEffect(() => { listPlans().then((l) => setPlan(l.sort((a, b) => b.updated - a.updated)[0] ?? newPlan()), () => setPlan(newPlan())) }, [])
  useEffect(() => {
    if (!plan || (!plan.image && !plan.els.length)) return
    const t = setTimeout(() => savePlan(plan).catch(() => { if (!failed.current) toast('No se puede guardar en este navegador: exporta el ataque para no perderlo.'); failed.current = true }), 400)
    return () => clearTimeout(t)
  }, [plan])

  // Escribir seguido en el mismo campo cuenta como un solo paso de deshacer.
  const last = useRef({ key: '', at: 0 })
  const edit = useCallback((f: (s: Snap) => Snap, key = '') => {
    const now = Date.now(), record = !key || key !== last.current.key || now - last.current.at > 1500
    last.current = { key, at: now }
    setPlan((p) => {
      if (!p) return p
      if (record) { const s = { els: p.els, phases: p.phases }; queueMicrotask(() => { setPast((h) => (h.at(-1)?.els === s.els && h.at(-1)?.phases === s.phases ? h : [...h.slice(-80), s])); setFuture([]) }) }
      return { ...p, ...f({ els: p.els, phases: p.phases }), updated: Date.now() }
    })
  }, [])
  const setEls = useCallback((f: (e: El[]) => El[], key?: string) => edit((s) => ({ ...s, els: f(s.els) }), key), [edit])
  const patch = useCallback((id: string, p: Partial<El>) => setEls((l) => l.map((e) => (e.id === id ? ({ ...e, ...p } as El) : e)), 'text' in p ? `text${id}` : undefined), [setEls])
  const remove = useCallback((id: string) => { setEls((l) => l.filter((e) => e.id !== id)); setSel((s) => (s === id ? null : s)) }, [setEls])
  const travel = (from: Snap[], setFrom: typeof setPast, setTo: typeof setPast) => {
    const s = from.at(-1); if (!s || !plan) return
    last.current.key = ''
    setTo((h) => [...h, { els: plan.els, phases: plan.phases }]); setFrom((h) => h.slice(0, -1)); setPlan({ ...plan, ...s, updated: Date.now() }); setSel(null); setPhase((p) => Math.min(p, s.phases.length - 1))
  }
  const undo = () => travel(past, setPast, setFuture), redo = () => travel(future, setFuture, setPast)
  const drawPhase = plan ? (phase < 0 ? plan.phases.length - 1 : phase) : 0
  const add = useCallback((e: El) => {
    setEls((l) => [...l, e])
    if (e.t === 'text') { setSel(e.id); setTool('select'); setTimeout(() => { text.current?.focus(); text.current?.select() }, 50) }
  }, [setEls])
  const dup = (e: El) => { const n = { ...e, id: crypto.randomUUID(), x: e.x + 40, y: e.y + 40 } as El; setEls((l) => [...l, n]); setSel(n.id) }

  const load = (p: AttackPlan) => { setPlan(p); setPast([]); setFuture([]); setSel(null); setPhase(0); setPlay(false); setFit((n) => n + 1) }
  const upload = useCallback(async (f?: Blob | null) => {
    if (!f) return
    try {
      const r = await readImage(f)
      setPlan((p) => { const b = p ?? newPlan(); const k = r.h / b.h; return { ...b, ...r, els: b.image ? b.els : b.els.map((e) => ({ ...e, y: e.y * k })), updated: Date.now() } })
      setFit((n) => n + 1)
    } catch (e) { toast((e as Error).message) }
  }, [])

  const choose = (t: Tool) => { setTool(t); if (t !== 'select') setSel(null); if (t !== 'icon') setStamp(null) }
  const ref = useRef({ undo, redo, choose, dup, remove, sel, plan }); ref.current = { undo, redo, choose, dup, remove, sel, plan }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const r = ref.current
      if ((e.target as HTMLElement).closest('input,textarea,select,dialog')) return
      const k = e.key.toLowerCase(), el = r.plan?.els.find((x) => x.id === r.sel)
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z') { e.preventDefault(); e.shiftKey ? r.redo() : r.undo() } else if (k === 'y') { e.preventDefault(); r.redo() } else if (k === 'd' && el) { e.preventDefault(); r.dup(el) }
        return
      }
      if (e.altKey) return
      if ((k === 'delete' || k === 'backspace') && el) { e.preventDefault(); r.remove(el.id) }
      else if (k === 'escape') { setSel(null); r.choose('select') }
      else { const t = TOOLS.find((t) => t.key === k); if (t) r.choose(t.id) }
    }
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/')); if (f) { e.preventDefault(); upload(f) } }
    addEventListener('keydown', key); addEventListener('paste', paste)
    return () => { removeEventListener('keydown', key); removeEventListener('paste', paste) }
  }, [upload])

  const nPhases = plan?.phases.length ?? 1
  useEffect(() => { if (!play) return; const t = setInterval(() => setPhase((p) => (p + 1) % nPhases), 2200); return () => clearInterval(t) }, [play, nPhases])

  const icons = useMemo(() => { const s = norm(q.trim()); return s ? PALETTE.flatMap((p) => p.list).filter((i) => norm(i.name).includes(s) || norm(i.en).includes(s)) : PALETTE.find((p) => p.id === tab)!.list }, [q, tab])
  if (!plan) return <p className="muted pad">Cargando…</p>
  const cur = plan.els.find((e) => e.id === sel)
  const setPhases = (f: (p: Phase[]) => Phase[], key?: string) => edit((s) => ({ ...s, phases: f(s.phases) }), key)

  async function png() {
    const s = stage.current; if (!s || !plan) return
    setSel(null)
    await new Promise((r) => setTimeout(r, 60))
    const old = { scale: s.scaleX(), pos: s.position(), w: s.width(), h: s.height() }
    s.setAttrs({ scaleX: 1, scaleY: 1, x: 0, y: 0, width: plan.w, height: plan.h })
    try { const b = await s.toBlob({ pixelRatio: 1.5, mimeType: 'image/png' }); if (b) download(`${plan.name}${phase >= 0 && nPhases > 1 ? ` - ${plan.phases[phase].name}` : ''}.png`, b as Blob) } finally { s.setAttrs({ scaleX: old.scale, scaleY: old.scale, x: old.pos.x, y: old.pos.y, width: old.w, height: old.h }) }
  }
  const delPhase = (i: number) => { edit((s) => ({ phases: s.phases.filter((_, k) => k !== i), els: s.els.filter((e) => e.phase !== i).map((e) => (e.phase > i ? { ...e, phase: e.phase - 1 } : e)) })); setPhase(Math.max(0, i - 1)); setSel(null) }

  return (
    <div className="planner" onDragOver={(e) => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) setOver(true) }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false) }}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) upload(f) }}>
      <div className="p-top">
        <input className="p-name" value={plan.name} maxLength={60} aria-label="Nombre del ataque" onChange={(e) => setPlan({ ...plan, name: e.target.value, updated: Date.now() })} />
        <button className={plan.image ? '' : 'primary'} onClick={() => file.current!.click()}><ImagePlus size={18} /><span>{plan.image ? 'Cambiar imagen' : 'Subir imagen de la aldea'}</span></button>
        <button className="icon-btn" onClick={undo} disabled={!past.length} aria-label="Deshacer" title="Deshacer (Ctrl+Z)"><Undo2 size={18} /></button>
        <button className="icon-btn" onClick={redo} disabled={!future.length} aria-label="Rehacer" title="Rehacer (Ctrl+Y)"><Redo2 size={18} /></button>
        <button className="icon-btn" onClick={() => setFit(fit + 1)} aria-label="Ajustar a la pantalla" title="Ajustar a la pantalla"><Maximize size={18} /></button>
        <button onClick={() => listPlans().then((l) => setLib(l.sort((a, b) => b.updated - a.updated)), () => setLib([]))}><FolderOpen size={18} /><span>Mis ataques</span></button>
        <button onClick={png}><Download size={18} /><span>Guardar PNG</span></button>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        <input ref={imp} type="file" accept=".json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { load(parsePlan(await f.text())); setLib(null) } catch { toast('Ese archivo no es un ataque de Maxea.') } }} />
      </div>

      <div className="p-tools" role="toolbar" aria-label="Herramientas">
        {TOOLS.map(({ id, name, key, Icon }) => <button key={id} className="icon-btn" aria-pressed={tool === id} aria-label={name} title={`${name} (${key.toUpperCase()})`} onClick={() => choose(id)}><Icon size={20} /></button>)}
      </div>

      <div className="p-board">
        <Board stageRef={stage} plan={plan} tool={tool} stamp={stamp} count={count} color={color} width={width} phase={phase} drawPhase={drawPhase} sel={sel} onSel={setSel} onAdd={add} onPatch={patch} onRemove={remove} fit={fit} />
        {over && <div className="p-drop">Suelta la imagen aquí</div>}
        {!plan.image && !plan.els.length && tool === 'select' && <div className="p-hint"><b>Sube, arrastra o pega una captura de la aldea</b><span>También puedes ensayar sobre la cuadrícula vacía.</span></div>}
        <div className="p-props">
          {cur ? (
            <>
              {cur.t === 'text' && <input ref={text} value={cur.text} maxLength={120} aria-label="Texto" onChange={(e) => patch(cur.id, { text: e.target.value } as Partial<El>)} />}
              {cur.t === 'icon' && <><b>{cur.name}</b><Stepper label="Cantidad" value={cur.count} min={1} max={99} onChange={(n) => patch(cur.id, { count: n } as Partial<El>)} /></>}
              <Swatches value={cur.color} onChange={(c) => patch(cur.id, { color: c })} />
              {nPhases > 1 && <select aria-label="Fase del elemento" value={cur.phase} onChange={(e) => { patch(cur.id, { phase: Number(e.target.value) }); if (phase >= 0) setPhase(Number(e.target.value)) }}>{plan.phases.map((p, i) => <option key={i} value={i}>{p.name}</option>)}</select>}
              <button className="icon-btn" onClick={() => setEls((l) => [...l.filter((e) => e.id !== cur.id), cur])} aria-label="Traer al frente" title="Traer al frente"><BringToFront size={18} /></button>
              <button className="icon-btn" onClick={() => dup(cur)} aria-label="Duplicar" title="Duplicar (Ctrl+D)"><Copy size={18} /></button>
              <button className="icon-btn danger" onClick={() => remove(cur.id)} aria-label="Borrar" title="Borrar (Supr)"><Trash2 size={18} /></button>
            </>
          ) : tool === 'icon' && stamp ? (
            <><b>{stamp.name}</b><Stepper label="Cantidad por clic" value={count} min={1} max={99} onChange={setCount} /><Swatches value={color} onChange={setColor} />
              {stamp.radius && <label className="p-range">Radio<input type="range" min={16} max={60} value={plan.tile} onChange={(e) => setPlan({ ...plan, tile: Number(e.target.value), updated: Date.now() })} aria-label="Escala de los radios de hechizo" /></label>}</>
          ) : tool !== 'select' && tool !== 'hand' && tool !== 'erase' ? (
            <><Swatches value={color} onChange={setColor} />{tool !== 'text' && tool !== 'num' && <label className="p-range">Grosor<input type="range" min={2} max={20} value={width} onChange={(e) => setWidth(Number(e.target.value))} aria-label="Grosor" /></label>}</>
          ) : null}
        </div>
      </div>

      <aside className="p-side">
        <div className="p-pal">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar tropa o hechizo" aria-label="Buscar tropa o hechizo" />
          {!q && <div className="p-tabs" role="tablist">{PALETTE.map((p) => <button key={p.id} role="tab" aria-selected={tab === p.id} onClick={() => setTab(p.id)}>{p.id}</button>)}</div>}
          <div className="p-icons">{icons.map((i) => (
            <button key={i.en} title={i.name} aria-label={i.name} aria-pressed={stamp?.name === i.name} onClick={() => { if (stamp?.name === i.name) { choose('select'); return } setSel(null); setStamp(i); setCount(1); setTool('icon') }}>
              {i.img ? <img src={imgUrl(i.img)} alt="" width={44} height={44} loading="lazy" draggable={false} /> : <span>{i.name.replace(/^(Hechizo|Hacha) /, '').slice(0, 7)}</span>}
            </button>))}{!icons.length && <p className="muted">Sin resultados.</p>}</div>
        </div>
        <div className="p-phases">
          <header><h2>Fases</h2><button className="icon-btn" onClick={() => { if (!play) setPhase(0); setPlay(!play) }} disabled={nPhases < 2} aria-label={play ? 'Parar' : 'Reproducir fases'}>{play ? <Pause size={18} /> : <Play size={18} />}</button>
            <button className="icon-btn" onClick={() => { setPhases((p) => [...p, { name: `Fase ${p.length + 1}`, note: '' }]); setPhase(nPhases); setPlay(false) }} aria-label="Añadir fase"><Plus size={18} /></button></header>
          <div className="p-chips"><button aria-pressed={phase === -1} onClick={() => { setPhase(-1); setPlay(false) }}>Todas</button>{plan.phases.map((p, i) => <button key={i} aria-pressed={phase === i} onClick={() => { setPhase(i); setPlay(false); setSel(null) }}>{p.name}</button>)}</div>
          {phase >= 0 && plan.phases[phase] && (
            <div className="p-phase"><span className="row"><input value={plan.phases[phase].name} maxLength={30} aria-label="Nombre de la fase" onChange={(e) => setPhases((l) => l.map((p, k) => (k === phase ? { ...p, name: e.target.value } : p)), `name${phase}`)} />
              {nPhases > 1 && <button className="icon-btn danger" onClick={() => delPhase(phase)} aria-label="Borrar fase"><Trash2 size={18} /></button>}</span>
              <textarea rows={3} value={plan.phases[phase].note} placeholder="Notas: orden, tiempos, qué vigilar…" aria-label="Notas de la fase" onChange={(e) => setPhases((l) => l.map((p, k) => (k === phase ? { ...p, note: e.target.value } : p)), `note${phase}`)} /></div>
          )}
        </div>
      </aside>

      {lib && (
        <Modal title="Mis ataques" onClose={() => setLib(null)}>
          <div className="row"><button className="primary" onClick={() => { load(newPlan()); setLib(null) }}><Plus size={16} />Ataque nuevo</button>
            <button onClick={() => imp.current!.click()}><ChevronDown size={16} />Abrir archivo</button>
            <button onClick={() => download(`${plan.name}.json`, new Blob([JSON.stringify(plan)], { type: 'application/json' }))}><Download size={16} />Exportar el actual</button></div>
          <ul className="lib">{lib.map((p) => (
            <li key={p.id}><button onClick={() => { load(p); setLib(null) }}>{p.image ? <img src={p.image} alt="" /> : <span className="lib-none" />}<span><b>{p.name}</b><small>{p.els.length} elementos · {new Date(p.updated).toLocaleDateString('es-ES')}</small></span></button>
              <button className="icon-btn danger" aria-label={`Borrar ${p.name}`} onClick={() => { deletePlan(p.id).then(() => { setLib(lib.filter((x) => x.id !== p.id)); if (p.id === plan.id) load(newPlan()) }) }}><Trash2 size={18} /></button></li>))}
            {!lib.length && <p className="muted">Todavía no hay ataques guardados. Se guardan solos en cuanto añades una imagen o dibujas algo.</p>}</ul>
        </Modal>
      )}
    </div>
  )
}
function Swatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return <span className="swatches" role="group" aria-label="Color">{COLORS.map((c) => <button key={c} style={{ background: c }} aria-pressed={value === c} aria-label={`Color ${c}`} onClick={() => onChange(c)} />)}</span>
}
