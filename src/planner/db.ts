export type El = {
  id: string; phase: number; x: number; y: number; rot: number; scale: number; color: string
} & (
  | { t: 'icon'; img?: string; name: string; count: number; radius?: number }
  | { t: 'free' | 'mark' | 'line' | 'arrow'; pts: number[]; w: number }
  | { t: 'rect' | 'ellipse'; wd: number; hd: number; w: number }
  | { t: 'text'; text: string }
  | { t: 'num'; n: number }
)
export interface Phase { name: string; note: string }
export interface AttackPlan { id: string; name: string; image: string | null; w: number; h: number; els: El[]; phases: Phase[]; tile: number; updated: number }

export const WORLD = 1600
export const newPlan = (): AttackPlan => ({ id: crypto.randomUUID(), name: 'Ataque nuevo', image: null, w: WORLD, h: 1200, els: [], phases: [{ name: 'Fase 1', note: '' }], tile: 34, updated: Date.now() })

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('maxea', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('plans', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
  })
}
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise<T>((ok, no) => { const tx = db.transaction('plans', mode); const r = f(tx.objectStore('plans')); tx.oncomplete = () => { ok(r.result); db.close() }; tx.onerror = tx.onabort = () => { no(tx.error); db.close() } })
}
export const listPlans = () => run<AttackPlan[]>('readonly', (s) => s.getAll())
export const savePlan = (p: AttackPlan) => run('readwrite', (s) => s.put(p))
export const deletePlan = (id: string) => run('readwrite', (s) => s.delete(id))

/** Reduce la captura a un tamaño manejable y la devuelve como data URL. */
export async function readImage(file: Blob): Promise<{ image: string; w: number; h: number }> {
  if (!file.type.startsWith('image/')) throw new Error('Ese archivo no es una imagen.')
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('No se pudo abrir esa imagen.') })
  const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return { image: c.toDataURL('image/jpeg', 0.88), w: WORLD, h: Math.round((WORLD * c.height) / c.width) }
}
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
export function parsePlan(text: string): AttackPlan {
  const p = JSON.parse(text)
  if (!p || !Array.isArray(p.els) || !Array.isArray(p.phases) || !p.phases.length || !isNum(p.w) || !isNum(p.h) || p.w <= 0 || p.h <= 0) throw new Error()
  if (p.image && !/^data:image\//.test(p.image)) throw new Error()
  const T = ['icon', 'free', 'mark', 'line', 'arrow', 'rect', 'ellipse', 'text', 'num']
  const els = p.els.filter((e: El) => e && T.includes(e.t) && isNum(e.x) && isNum(e.y) && isNum(e.phase) && (!('pts' in e) || (Array.isArray(e.pts) && e.pts.every(isNum))))
  return { ...newPlan(), name: String(p.name ?? 'Ataque importado').slice(0, 60), image: p.image ?? null, w: p.w, h: p.h, els, tile: isNum(p.tile) ? p.tile : 34, phases: p.phases.map((f: Phase) => ({ name: String(f?.name ?? 'Fase'), note: String(f?.note ?? '') })) }
}
