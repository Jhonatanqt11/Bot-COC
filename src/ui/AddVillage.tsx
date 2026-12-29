import { ClipboardPaste, Hash, MousePointerClick } from 'lucide-react'
import { useState } from 'react'
import { game, imgUrl } from '../lib/game'
import { applyExport, applyPlayer, fetchPlayer } from '../lib/importers'
import { addVillage } from '../lib/store'
import { fillMaxed, newVillage } from '../lib/village'
import { Modal, toast } from './bits'

type Mode = 'manual' | 'json' | 'tag'
const MODES: { id: Mode; name: string; sub: string; Icon: typeof Hash }[] = [
  { id: 'json', name: 'Pegar datos del juego', sub: 'Lo más completo: edificios, muros y temporizadores', Icon: ClipboardPaste },
  { id: 'tag', name: 'Tag de jugador', sub: 'Héroes, tropas, hechizos y equipamiento', Icon: Hash },
  { id: 'manual', name: 'A mano', sub: 'Elige tu ayuntamiento y ajusta', Icon: MousePointerClick },
]

export function AddVillage({ first, onClose }: { first?: boolean; onClose?: () => void }) {
  const [mode, setMode] = useState<Mode>('manual')
  const [th, setTh] = useState(13)
  const [name, setName] = useState('')
  const [start, setStart] = useState<'prev' | 'zero' | 'max'>('prev')
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [load, setLoad] = useState(false)
  const base = () => newVillage(name.trim() || 'Mi aldea', th)

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    try {
      if (mode === 'manual') addVillage(start === 'zero' ? base() : fillMaxed(base(), start === 'prev' ? th - 1 : th))
      else if (mode === 'json') {
        const r = applyExport(base(), text, Date.now())
        addVillage(r.v)
        toast(`Importados ${r.count} elementos${r.unknown ? `; ${r.unknown} aún no están en los datos` : ''}`)
      } else {
        setLoad(true)
        const p = await fetchPlayer(text)
        // La API no da edificios: se parte del ayuntamiento anterior al máximo.
        addVillage(applyPlayer(fillMaxed(newVillage(p.name, p.townHallLevel), p.townHallLevel - 1), p).v)
        toast('Importado. Revisa defensas y muros: la API no los incluye.')
      }
      onClose?.()
    } catch (x) { setErr((x as Error).message) } finally { setLoad(false) }
  }

  const body = (
    <form className="add" onSubmit={submit}>
      <div className="modes" role="radiogroup" aria-label="Cómo añadir la aldea">
        {MODES.map(({ id, name, sub, Icon }) => (
          <label key={id} className={mode === id ? 'on' : ''}>
            <input type="radio" name="mode" checked={mode === id} onChange={() => { setMode(id); setErr(''); setText('') }} />
            <Icon size={22} /><span><b>{name}</b><small>{sub}</small></span>
          </label>
        ))}
      </div>
      {mode !== 'tag' && <label className="field"><span>Nombre</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Mi aldea" maxLength={30} /></label>}
      {mode === 'manual' && (
        <>
          <fieldset className="ths"><legend>Ayuntamiento</legend>
            {game.townHalls.map((t, i) => (
              <label key={i} className={th === i + 1 ? 'on' : ''}>
                <input type="radio" name="th" checked={th === i + 1} onChange={() => setTh(i + 1)} />
                <img src={imgUrl(t.img)} alt="" width={44} height={44} loading="lazy" /><b>{i + 1}</b>
              </label>
            ))}
          </fieldset>
          <label className="field"><span>Empezar con</span>
            <select value={start} onChange={(e) => setStart(e.target.value as typeof start)}>
              {th > 1 && <option value="prev">Todo al máximo de TH{th - 1} (recién subido)</option>}
              <option value="max">Todo al máximo de TH{th}</option>
              <option value="zero">Todo a cero</option>
            </select>
          </label>
        </>
      )}
      {mode === 'json' && (
        <label className="field"><span>Datos de la aldea</span>
          <textarea rows={6} required value={text} onChange={(e) => setText(e.target.value)} placeholder='{"tag":"#…","buildings":[…' spellCheck={false} />
          <small>En el juego: Ajustes → Más ajustes → Exportar datos → Copiar.</small>
        </label>
      )}
      {mode === 'tag' && (
        <label className="field"><span>Tag</span>
          <input required value={text} onChange={(e) => setText(e.target.value)} placeholder="#2PP0Y8LQ" autoCapitalize="characters" spellCheck={false} />
          <small>Aparece debajo de tu nombre en el perfil del juego. La API oficial no publica defensas, trampas ni muros.</small>
        </label>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <button className="primary big" disabled={load}>{load ? 'Importando…' : mode === 'manual' ? 'Crear aldea' : 'Importar aldea'}</button>
    </form>
  )
  if (!first) return <Modal title="Añadir aldea" onClose={onClose!}>{body}</Modal>
  return (
    <section className="welcome">
      <h1>¿Cuánto te falta para maxear?</h1>
      <p>Añade tu aldea y verás los recursos y el tiempo que quedan, mejora a mejora.</p>
      <div className="card">{body}</div>
    </section>
  )
}
