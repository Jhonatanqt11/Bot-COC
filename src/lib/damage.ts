export interface Attack {
  zaps: number; zapDmg: number
  quakes: number; quakePct: number
  boots: number; bootsPct: number; bootsFirst: boolean
  flats: { id: string; dmg: number; hits: number }[]
}
export interface Hit { id: string; dmg: number; left: number }

/** El terremoto nº n sobre un edificio hace el 1/(2n−1) de su daño: 1, 1/3, 1/5… Las botas cuentan como uno más. */
export const quakeDamage = (hp: number, pct: number, n: number) => (hp * pct) / 100 / (2 * n - 1)

export function simulate(hp: number, a: Attack): { left: number; hits: Hit[] } {
  let left = hp, n = 0
  const hits: Hit[] = []
  const hit = (id: string, dmg: number) => { left = Math.max(0, left - dmg); if (left < 1e-6) left = 0; hits.push({ id, dmg, left }) }
  const boots = () => { for (let i = 0; i < a.boots; i++) hit('earthquake-boots', quakeDamage(hp, a.bootsPct, ++n)) }
  if (a.bootsFirst) boots()
  for (let i = 0; i < a.quakes; i++) hit('earthquake-spell', quakeDamage(hp, a.quakePct, ++n))
  if (!a.bootsFirst) boots()
  for (const f of a.flats) for (let i = 0; i < f.hits; i++) hit(f.id, f.dmg)
  for (let i = 0; i < a.zaps; i++) hit('lightning-spell', a.zapDmg)
  return { left, hits }
}

/** Rayos mínimos para cada nº de terremotos, contando con las habilidades de héroe activas. */
export function combos(hp: number, a: Attack, maxQuakes = 6) {
  const out: { quakes: number; zaps: number; total: number }[] = []
  for (let q = 0; q <= maxQuakes; q++) {
    const { left } = simulate(hp, { ...a, quakes: q, zaps: 0 })
    const zaps = Math.ceil(left / a.zapDmg - 1e-9)
    out.push({ quakes: q, zaps, total: q + zaps })
    if (zaps === 0) break
  }
  return out
}
export const bestCombo = (c: ReturnType<typeof combos>) => c.reduce((a, b) => (b.total < a.total ? b : a))
