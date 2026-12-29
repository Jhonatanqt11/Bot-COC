import raw from '../data/game.json'

export type Res = 'gold' | 'elixir' | 'dark' | 'wall' | 'ore'
export type Queue = 'builder' | 'lab' | 'pet'
export interface Level { th: number; c: number; r: Res; t: number; hp?: number; img?: string; ore?: [number, number, number]; dmg?: number; pct?: number }
export type Cat = 'defensas' | 'trampas' | 'muros' | 'recursos' | 'ejercito' | 'heroes' | 'tropas' | 'hechizos' | 'asedio' | 'mascotas' | 'equipamiento' | 'guardianes' | 'supercargas'
export interface Item {
  id: string; dataId: number; name: string; en: string; cat: Cat; q: Queue | null
  counts: [number, number][]; levels: Level[]
  img?: string; hero?: string; rarity?: 'common' | 'epic' | 'legendary'; radius?: number; squad?: boolean; dark?: boolean; base?: string; weapon?: number; space?: number
}
interface Game {
  meta: { maxTh: number; buildingsTh: number; sources: Record<string, string> }
  townHalls: { c: number; t: number; hp?: number; img: string }[]
  items: Item[]
  supers: { id: string; name: string; en: string; img: string }[]
}

export const game = raw as unknown as Game
export const items = game.items
export const byId = new Map(items.map((i) => [i.id, i]))
export const byDataId = new Map(items.filter((i) => i.dataId).map((i) => [i.dataId, i]))

export const CATS: { id: Cat; name: string }[] = [
  { id: 'defensas', name: 'Defensas' }, { id: 'trampas', name: 'Trampas' }, { id: 'muros', name: 'Muros' },
  { id: 'heroes', name: 'Héroes' }, { id: 'tropas', name: 'Tropas' }, { id: 'hechizos', name: 'Hechizos' },
  { id: 'asedio', name: 'Asedio' }, { id: 'mascotas', name: 'Mascotas' }, { id: 'equipamiento', name: 'Equipamiento' },
  { id: 'ejercito', name: 'Ejército' }, { id: 'recursos', name: 'Recursos' }, { id: 'guardianes', name: 'Guardianes' },
  { id: 'supercargas', name: 'Supercargas' },
]

export const maxLevel = (it: Item, th: number) => {
  let n = 0
  while (n < it.levels.length && it.levels[n].th <= th) n++
  return n
}
export const itemImg = (it: Item, level = 0) => {
  if (it.img) return it.img
  const l = it.levels[Math.max(0, Math.min(level, it.levels.length) - 1)]
  return l?.img ?? it.levels[0].img
}
export const imgUrl = (name?: string) => (name ? `./img/${name}.webp` : undefined)
