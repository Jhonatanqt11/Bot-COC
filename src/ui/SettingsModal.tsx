import { Download, RefreshCw, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { game } from '../lib/game'
import { applyExport, applyPlayer, fetchPlayer } from '../lib/importers'
import { backup, removeVillage, restore, updateVillage } from '../lib/store'
import type { Settings, Village } from '../lib/village'
import { download, Modal, NumInput, toast } from './bits'

export function SettingsModal({ v, onClose }: { v: Village; onClose: () => void }) {
  const s = v.settings
  const [tag, setTag] = useState(v.tag ?? '')
  const [json, setJson] = useState('')
  const [err, setErr] = useState('')
  const [load, setLoad] = useState(false)
  const [sure, setSure] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const up = (f: (v: Village) => Village) => updateVillage(v.id, f)
  const set = (p: Partial<Settings>) => up((v) => ({ ...v, settings: { ...v.settings, ...p } }))
  const N = (label: string, k: 'builders' | 'labs' | 'builderCost' | 'builderTime' | 'labCost' | 'labTime' | 'apprentice' | 'assistant', max: number, min = 0, unit = '') => (
    <label className="field"><span>{label}{unit && ` (${unit})`}</span><NumInput value={s[k]} min={min} max={max} onChange={(n) => set({ [k]: n })} /></label>
  )
  async function sync() {
    setErr(''); setLoad(true)
    try { const p = await fetchPlayer(tag); let n = 0; up((v) => { const r = applyPlayer(v, p); n = r.count; return r.v }); toast(`Actualizados ${n} elementos desde la API`) }
    catch (e) { setErr((e as Error).message) } finally { setLoad(false) }
  }
  function paste() {
    setErr('')
    try { const r = applyExport(v, json, Date.now()); up(() => r.v); setJson(''); toast(`Actualizados ${r.count} elementos`) } catch (e) { setErr((e as Error).message) }
  }
  return (
    <Modal title="Ajustes de la aldea" onClose={onClose} wide>
      <div className="settings">
        <section>
          <h3>Actualizar niveles</h3>
          <div className="row"><label className="field grow"><span>Tag de jugador</span><input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="#2PP0Y8LQ" /></label>
            <button onClick={sync} disabled={load || !tag.trim()}><RefreshCw size={16} />{load ? 'Actualizando…' : 'Actualizar'}</button></div>
          <div className="row"><label className="field grow"><span>Datos exportados del juego</span><textarea rows={2} value={json} onChange={(e) => setJson(e.target.value)} placeholder="Pega aquí el JSON" spellCheck={false} /></label>
            <button onClick={paste} disabled={!json.trim()}><Upload size={16} />Aplicar</button></div>
          {err && <p className="error" role="alert">{err}</p>}
        </section>
        <section>
          <h3>Aldea</h3>
          <div className="grid2">
            <label className="field"><span>Nombre</span><input value={v.name} maxLength={30} onChange={(e) => up((v) => ({ ...v, name: e.target.value }))} /></label>
            <label className="field"><span>Ayuntamiento</span><select value={v.th} onChange={(e) => up((v) => ({ ...v, th: Number(e.target.value) }))}>{game.townHalls.map((_, i) => <option key={i} value={i + 1}>TH{i + 1}</option>)}</select></label>
            {N('Constructores', 'builders', 7, 1)}{N('Investigaciones a la vez', 'labs', 2, 1)}
            {N('Nivel del aprendiz de constructor', 'apprentice', 8)}{N('Nivel del ayudante de laboratorio', 'assistant', 12)}
          </div>
          <label className="check"><input type="checkbox" checked={s.supercharges} onChange={(e) => set({ supercharges: e.target.checked })} />Contar las supercargas (TH18)</label>
        </section>
        <section>
          <h3>Descuentos activos</h3>
          <p className="muted">Pase de oro, eventos o ventajas de clan.</p>
          <div className="grid2">{N('Coste de construcción', 'builderCost', 90, 0, '%')}{N('Tiempo de construcción', 'builderTime', 90, 0, '%')}{N('Coste de laboratorio', 'labCost', 90, 0, '%')}{N('Tiempo de laboratorio', 'labTime', 90, 0, '%')}</div>
        </section>
        <section>
          <h3>Botín que consigues al día</h3>
          <div className="grid3">{([['gold', 'Oro'], ['elixir', 'Elixir'], ['dark', 'Elixir oscuro']] as const).map(([k, n]) => (
            <label key={k} className="field"><span>{n}</span><NumInput value={s.income[k]} max={1e9} onChange={(x) => set({ income: { ...s.income, [k]: x } })} /></label>))}</div>
        </section>
        <section>
          <h3>Copia de seguridad</h3>
          <p className="muted">Tus aldeas se guardan solo en este navegador.</p>
          <div className="row">
            <button onClick={() => download('maxea-copia.json', new Blob([backup()], { type: 'application/json' }))}><Download size={16} />Descargar copia</button>
            <button onClick={() => file.current!.click()}><Upload size={16} />Restaurar copia</button>
            <input ref={file} type="file" accept=".json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { restore(await f.text()); toast('Copia restaurada'); onClose() } catch { setErr('Ese archivo no es una copia de Maxea.') } e.target.value = '' }} />
            <button className="danger" onClick={() => { if (sure) { removeVillage(v.id); onClose() } else setSure(true) }}><Trash2 size={16} />{sure ? 'Pulsa otra vez para borrar' : 'Borrar aldea'}</button>
          </div>
        </section>
      </div>
    </Modal>
  )
}
