import { Castle, Calculator, ListChecks, Settings as Cog, Swords } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { game } from './lib/game'
import { selectVillage, tick, useStore, useVillage } from './lib/store'
import { Aldea } from './pages/Aldea'
import { Calculadora } from './pages/Calculadora'
import { Plan } from './pages/Plan'
import { AddVillage } from './ui/AddVillage'
import { Toasts, toast } from './ui/bits'
import { SettingsModal } from './ui/SettingsModal'

const Ataques = lazy(() => import('./planner/Ataques'))
const ROUTES = [
  { id: 'aldea', name: 'Aldea', Icon: Castle }, { id: 'plan', name: 'Plan', Icon: ListChecks },
  { id: 'calculadora', name: 'Calculadora', Icon: Calculator }, { id: 'ataques', name: 'Ataques', Icon: Swords },
]
const read = () => { const h = location.hash.slice(1); return ROUTES.some((r) => r.id === h) ? h : 'aldea' }

export function App() {
  const [route, setRoute] = useState(read)
  const [modal, setModal] = useState<'add' | 'settings' | null>(null)
  const { villages } = useStore()
  const v = useVillage()

  useEffect(() => { const f = () => { setRoute(read()); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => {
    const f = () => tick(Date.now()).forEach((n) => toast(`Mejora terminada: ${n}`))
    f(); const t = setInterval(f, 1000); return () => clearInterval(t)
  }, [])

  const needsVillage = route === 'aldea' || route === 'plan'
  return (
    <>
      <header className="top">
        <a className="brand" href="#aldea">Maxea</a>
        <nav aria-label="Secciones">
          {ROUTES.map(({ id, name, Icon }) => <a key={id} href={`#${id}`} aria-current={route === id ? 'page' : undefined}><Icon size={20} /><span>{name}</span></a>)}
        </nav>
        {v && (
          <div className="acct">
            <select aria-label="Aldea activa" value={v.id} onChange={(e) => (e.target.value === '+' ? setModal('add') : selectVillage(e.target.value))}>
              {villages.map((x) => <option key={x.id} value={x.id}>{x.name} · TH{x.th}</option>)}
              <option value="+">Añadir aldea…</option>
            </select>
            <button className="icon-btn" onClick={() => setModal('settings')} aria-label="Ajustes de la aldea"><Cog size={20} /></button>
          </div>
        )}
      </header>
      <main className={route === 'ataques' ? 'full' : ''}>
        {needsVillage && !v && <AddVillage first />}
        {needsVillage && v && (route === 'aldea' ? <Aldea key={v.id} v={v} /> : <Plan key={v.id} v={v} />)}
        {route === 'calculadora' && <Calculadora key={v?.id} v={v} />}
        {route === 'ataques' && <Suspense fallback={<p className="muted pad">Cargando el editor…</p>}><Ataques /></Suspense>}
      </main>
      {route !== 'ataques' && (
        <footer className="foot">
          Datos: clashofclans.js {game.meta.sources['clashofclans.js']} y clash-of-clans-data {game.meta.sources['clash-of-clans-data']}.
          {' '}Este contenido no es oficial y no está aprobado por Supercell. Más información en la{' '}
          <a href="https://www.supercell.com/fan-content-policy" target="_blank" rel="noreferrer">política de contenido de fans de Supercell</a>.
        </footer>
      )}
      {modal === 'add' && <AddVillage onClose={() => setModal(null)} />}
      {modal === 'settings' && v && <SettingsModal v={v} onClose={() => setModal(null)} />}
      <Toasts />
    </>
  )
}
