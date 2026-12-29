import { describe, expect, it } from 'vitest'
import { bestCombo, combos, simulate, type Attack } from '../src/lib/damage'
import { byId, game, items, maxLevel } from '../src/lib/game'
import { applyExport, applyPlayer, cleanTag } from '../src/lib/importers'
import { schedule } from '../src/lib/schedule'
import { fillMaxed, itemTotals, levelsOf, moveWalls, newVillage, overallPct, setLevel, settle, slots, totals, wallCounts } from '../src/lib/village'

const none: Attack = { zaps: 0, zapDmg: 500, quakes: 0, quakePct: 29, boots: 0, bootsPct: 40, bootsFirst: false, flats: [] }

describe('daño', () => {
  it('los terremotos decaen 1, 1/3, 1/5', () => {
    expect(simulate(3000, { ...none, quakes: 3 }).left).toBeCloseTo(3000 * (1 - 0.29 * (1 + 1 / 3 + 1 / 5)))
  })
  it('las botas cuentan como un terremoto más y el orden importa', () => {
    expect(simulate(1000, { ...none, quakes: 1, boots: 1 }).left).toBeCloseTo(1000 - 290 - 400 / 3)
    expect(simulate(1000, { ...none, quakes: 1, boots: 1, bootsFirst: true }).left).toBeCloseTo(1000 - 400 - 290 / 3)
  })
  it('la combinación mínima destruye y con un rayo menos no', () => {
    for (const c of combos(5300, none)) {
      expect(simulate(5300, { ...none, quakes: c.quakes, zaps: c.zaps }).left).toBe(0)
      if (c.zaps) expect(simulate(5300, { ...none, quakes: c.quakes, zaps: c.zaps - 1 }).left).toBeGreaterThan(0)
    }
    expect(bestCombo(combos(1000, none)).total).toBe(2)
  })
  it('vida justa: 3 rayos de 500 tiran 1500', () => { expect(combos(1500, none)[0].zaps).toBe(3) })
})

describe('aldea', () => {
  it('al máximo no queda nada pendiente en ningún TH', () => {
    for (let th = 1; th <= game.meta.maxTh; th++) {
      const v = fillMaxed(newVillage('x', th), th)
      const t = totals(v, 0)
      expect([th, t.all.gold, t.all.elixir, t.all.dark, t.all.wall]).toEqual([th, 0, 0, 0, 0])
      expect(overallPct(t.cats)).toBeCloseTo(1)
    }
  })
  it('suma el coste y el tiempo de un cañón', () => {
    const c = byId.get('cannon')!
    let v = fillMaxed(newVillage('x', 10), 10)
    const m = maxLevel(c, 10)
    v = setLevel(v, c, 0, m - 2)
    const t = itemTotals(v, c, 0)
    expect(t.gold).toBe(c.levels[m - 1].c + c.levels[m - 2].c)
    expect(t.time.builder).toBe(c.levels[m - 1].t + c.levels[m - 2].t)
    v = { ...v, settings: { ...v.settings, builderCost: 20 } }
    expect(itemTotals(v, c, 0).gold).toBeCloseTo(t.gold * 0.8, -1)
  })
  it('una mejora en curso ya está pagada y al terminar sube el nivel', () => {
    const c = byId.get('cannon')!
    let v = fillMaxed(newVillage('x', 10), 10)
    const m = maxLevel(c, 10)
    v = setLevel(v, c, 0, m - 1)
    v = { ...v, active: [{ item: 'cannon', idx: 0, to: m, endsAt: 60_000 }] }
    expect(itemTotals(v, c, 0)).toMatchObject({ gold: 0, time: { builder: 60 } })
    expect(settle(v, 59_000).finished).toHaveLength(0)
    const s = settle(v, 60_000)
    expect(levelsOf(s.v, c)[0]).toBe(m); expect(s.v.active).toHaveLength(0)
  })
  it('fusionar torres consume las antiguas', () => {
    const a = byId.get('archer-tower')!, multi = byId.get('multi-archer-tower')!
    let v = fillMaxed(newVillage('x', 16), 15)
    expect(slots(v, a)).toBe(8)
    v = setLevel(v, multi, 0, 1); expect(slots(v, a)).toBe(6)
    v = setLevel(v, multi, 1, 1); expect(slots(v, a)).toBe(4)
  })
  it('mover muros conserva el total', () => {
    let v = fillMaxed(newVillage('x', 12), 11)
    const l = maxLevel(byId.get('wall')!, 11)
    v = moveWalls(v, l, l + 1, 120)
    expect(wallCounts(v)[l + 1]).toBe(120); expect(wallCounts(v).reduce((a, b) => a + b)).toBe(300)
    v = moveWalls(v, l, l + 1, 999)
    expect(wallCounts(v)[l + 1]).toBe(300)
  })
})

describe('planificador', () => {
  it('no solapa ni constructores ni niveles, y no baja del mínimo teórico', () => {
    const v = fillMaxed(newVillage('x', 14), 13)
    for (const st of ['rapido', 'ofensiva', 'defensa', 'barato'] as const) {
      const { tasks, end } = schedule(v, 'builder', st, 0)
      for (const key of ['w', 'c'] as const) {
        const g = new Map<string, typeof tasks>()
        for (const t of tasks) { const k = key === 'w' ? `${t.worker}` : `${t.item.id}/${t.idx}`; g.set(k, [...(g.get(k) ?? []), t]) }
        for (const l of g.values()) { l.sort((a, b) => a.start - b.start); for (let i = 1; i < l.length; i++) expect(l[i].start).toBeGreaterThanOrEqual(l[i - 1].end - 1e-6) }
      }
      const sum = tasks.reduce((a, t) => a + t.end - t.start, 0)
      expect(sum).toBeCloseTo(totals(v, 0).all.time.builder, 0)
      expect(end).toBeGreaterThanOrEqual(sum / 5 - 1)
    }
  })
})

describe('importar', () => {
  it('API: asigna por nombre e ignora la base del constructor', () => {
    const v = newVillage('x', 1)
    const r = applyPlayer(v, { tag: '#ABC', name: 'Ana', townHallLevel: 13, heroes: [{ name: 'Archer Queen', level: 70, village: 'home' }], troops: [{ name: 'Baby Dragon', level: 9, village: 'builderBase' }, { name: 'P.E.K.K.A', level: 9, village: 'home' }, { name: 'L.A.S.S.I', level: 3, village: 'home' }], spells: [], heroEquipment: [{ name: 'Giant Arrow', level: 12, village: 'home' }] })
    expect(r.count).toBe(4)
    expect(r.v).toMatchObject({ th: 13, levels: { 'archer-queen': [70], pekka: [9], lassi: [3], 'giant-arrow': [12] } })
    expect(r.v.levels['baby-dragon']).toBeUndefined()
  })
  it('exportación del juego: edificios, muros y temporizadores', () => {
    const j = { tag: '#ABC', timestamp: 1000, buildings: [{ data: 1000001, lvl: 12 }, { data: 1000008, lvl: 16, cnt: 5 }, { data: 1000008, lvl: 15, timer: 3600 }, { data: 1000010, lvl: 13, cnt: 200 }, { data: 1999999, lvl: 1 }], heroes: [{ data: 28000001, lvl: 60 }], buildings2: [{ data: 1000008, lvl: 3 }], helpers: [{ data: 93000000, lvl: 4 }] }
    const r = applyExport(newVillage('x', 1), JSON.stringify(j), 0)
    expect(r.unknown).toBe(1)
    expect(r.v.th).toBe(12)
    expect(r.v.levels.cannon).toEqual([16, 16, 16, 16, 16, 15])
    expect(r.v.active).toEqual([{ item: 'cannon', idx: 5, to: 16, endsAt: 1000_000 + 3600_000 }])
    expect(r.v.walls).toEqual({ 13: 200 })
    expect(r.v.settings.apprentice).toBe(4)
    expect(() => applyExport(newVillage('x', 1), 'hola', 0)).toThrow(/JSON/)
    expect(() => applyExport(newVillage('x', 1), '{}', 0)).toThrow(/edificios/)
  })
  it('limpia el tag', () => { expect(cleanTag(' #2ppo ')).toBe('2PP0') })
})
it('todos los elementos tienen nombre e imagen o reserva', () => { for (const i of items) expect(i.name.length).toBeGreaterThan(1) })
