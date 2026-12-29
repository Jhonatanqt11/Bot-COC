import { Minus, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { num } from '../lib/format'
import { imgUrl } from '../lib/game'
import type { Totals } from '../lib/village'

export function Pic({ name, alt = '', size = 48 }: { name?: string; alt?: string; size?: number }) {
  const url = imgUrl(name)
  return url
    ? <img className="pic" src={url} alt={alt} width={size} height={size} loading="lazy" draggable={false} />
    : <span className="pic pic-none" style={{ width: size, height: size }} aria-hidden>?</span>
}

const RES: Record<string, [string, string]> = {
  gold: ['res-gold', 'Oro'], elixir: ['res-elixir', 'Elixir'], dark: ['res-dark', 'Elixir oscuro'], wall: ['res-gold', 'Oro o elixir'],
  o0: ['ore-shiny-ore', 'Mineral brillante'], o1: ['ore-glowy-ore', 'Mineral resplandeciente'], o2: ['ore-starry-ore', 'Mineral estelar'],
}
export function Cost({ r, n }: { r: string; n: number }) {
  const [img, name] = RES[r] ?? RES.gold
  return (
    <span className="cost" title={`${name}: ${Math.round(n).toLocaleString('es-ES')}`}>
      <img src={imgUrl(img)} alt={name} width={18} height={18} />
      {r === 'wall' && <img src={imgUrl('res-elixir')} alt="" width={18} height={18} style={{ marginLeft: -9 }} />}
      {num(n)}
    </span>
  )
}
export function Costs({ t }: { t: Pick<Totals, 'gold' | 'elixir' | 'dark' | 'wall' | 'ore'> }) {
  const l: [string, number][] = [['gold', t.gold], ['elixir', t.elixir], ['dark', t.dark], ['wall', t.wall], ['o0', t.ore[0]], ['o1', t.ore[1]], ['o2', t.ore[2]]]
  return <span className="costs">{l.filter((x) => x[1] > 0).map(([r, n]) => <Cost key={r} r={r} n={n} />)}</span>
}

export function Bar({ v, label }: { v: number; label?: string }) {
  return <div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.floor(v * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${v * 100}%` }} /></div>
}
export const pctText = (v: number) => `${v >= 1 ? 100 : Math.min(99, Math.floor(v * 100))} %`

export function Stepper({ value, min = 0, max, onChange, label }: { value: number; min?: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="stepper" role="group" aria-label={label}>
      <button type="button" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Menos: ${label}`}><Minus size={16} /></button>
      <b>{value}</b>
      <button type="button" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`Más: ${label}`}><Plus size={16} /></button>
    </span>
  )
}

/** Campo numérico que se deja vaciar mientras se escribe. */
export function NumInput({ value, min = 0, max, onChange, ...p }: { value: number; min?: number; max: number; onChange: (n: number) => void; id?: string; 'aria-label'?: string; className?: string }) {
  const [txt, setTxt] = useState<string | null>(null)
  return (
    <input {...p} type="number" inputMode="numeric" min={min} max={max} value={txt ?? value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => { setTxt(e.target.value); if (e.target.value !== '') onChange(Math.max(min, Math.min(max, Math.round(Number(e.target.value)) || 0))) }}
      onBlur={() => setTxt(null)} />
  )
}

export function Modal({ title, onClose, children, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} onCancel={(e) => { e.preventDefault(); onClose() }} onPointerDown={(e) => { if (e.target === ref.current) onClose() }}>
      <div className="modal">
        <header><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={20} /></button></header>
        {children}
      </div>
    </dialog>
  )
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}

let push: ((m: string) => void) | null = null
export const toast = (m: string) => push?.(m)
export function Toasts() {
  const [list, setList] = useState<{ id: number; m: string }[]>([])
  useEffect(() => {
    let n = 0
    push = (m) => { const id = ++n; setList((l) => [...l.slice(-2), { id, m }]); setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4500) }
    return () => { push = null }
  }, [])
  return <div className="toasts" role="status">{list.map((t) => <div key={t.id}>{t.m}</div>)}</div>
}
export function download(name: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
