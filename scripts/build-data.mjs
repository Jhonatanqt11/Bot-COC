// Genera src/data/game.json y public/img a partir de dos paquetes npm (MIT):
//  - clash-of-clans-data: defensas, trampas, muros, recursos, daño de equipamiento e imágenes.
//  - clashofclans.js: tropas, hechizos, héroes, mascotas, equipamiento y edificios de ejército,
//    extraídos de los ficheros del juego (suele ir más al día).
// Uso: npm run data
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const tmp = mkdtempSync(join(tmpdir(), 'coc-data-'))
const json = (p) => JSON.parse(readFileSync(p, 'utf8'))

function fetchPkg(name) {
  const dir = join(tmp, name)
  mkdirSync(dir)
  const out = execFileSync('npm', ['pack', `${name}@latest`, '--json', '--pack-destination', dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const info = JSON.parse(out)[0]
  execFileSync('tar', ['xzf', join(dir, info.filename), '-C', dir])
  return { dir: join(dir, 'package'), version: info.version }
}

const A = fetchPkg('clash-of-clans-data')
const B = fetchPkg('clashofclans.js')
const units = json(join(B.dir, 'dist/util/units.json'))
const bBuildings = new Map(json(join(B.dir, 'dist/util/buildings.json')).buildings.filter((b) => b.village_type === 'home').map((b) => [b.id, b]))
const es = json(join(root, 'scripts/es-names.json'))

const RES = { Gold: 'gold', Elixir: 'elixir', 'Dark Elixir': 'dark', 'Gold or Elixir': 'wall' }
const secs = (t) => (t ? t.days * 86400 + t.hours * 3600 + t.minutes * 60 + t.seconds : 0)
const slug = (s) => s.toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const MAX_TH = bBuildings.get(1000001).levels.length

const readDir = (d) => readdirSync(join(A.dir, 'data/home', d)).filter((f) => f.endsWith('.json')).map((f) => json(join(A.dir, 'data/home', d, f)))
const byId = new Map()
for (const d of ['troops', 'spells', 'siege-machines', 'heroes', 'pets', 'hero-equipment', 'army-buildings']) for (const x of readDir(d)) byId.set(x.dataId, x)

// ---------- imágenes ----------
const imgRoot = join(root, 'public/img')
rmSync(imgRoot, { recursive: true, force: true })
mkdirSync(imgRoot, { recursive: true })
const jobs = new Map()
function img(src, name, size = 112) {
  if (!src || !existsSync(join(A.dir, src))) return null
  if (!jobs.has(src)) jobs.set(src, { name, size })
  return jobs.get(src).name
}

const items = []
const nameOf = (x) => es[x.dataId ?? x.id] ?? x.name

function countsOf(av) {
  // [huecos definitivos, huecos antes de fusionar] por nivel de ayuntamiento
  const out = []
  let last = [0, 0]
  for (let th = 1; th <= MAX_TH; th++) {
    const e = av.find((a) => a.townHallLevel === th)
    if (e) last = [e.countAfterMerges ?? e.count, e.count]
    out.push(last)
  }
  return out
}

function building(x, cat, extra = {}) {
  const live = bBuildings.get(x.dataId)
  const src = x.levels.filter((l) => !l.supercharge)
  const imgs = src.map((l) => img(l.images?.normal, `${x.id}-${l.level}`))
  let levels = src.map((l, i) => ({
    th: l.townHallRequired ?? 1, c: l.buildCost, r: RES[l.buildCostResource], t: secs(l.buildTime),
    ...(l.hitpoints && { hp: l.hitpoints }), ...(imgs[i] && { img: imgs[i] }),
  }))
  if (live && cat === 'ejercito') {
    levels = live.levels.map((l, i) => ({
      th: Math.max(1, l.required_townhall), c: l.build_cost, r: RES[live.upgrade_resource], t: l.build_time,
      ...(imgs[Math.min(i, imgs.length - 1)] && { img: imgs[Math.min(i, imgs.length - 1)] }),
    }))
  }
  const counts = countsOf(x.availablePerTownHall)
  items.push({ id: x.id, dataId: x.dataId, name: nameOf(x), en: x.name, cat, q: 'builder', counts, levels, ...extra })
  const sc = x.levels.filter((l) => l.supercharge)
  if (sc.length) {
    items.push({
      id: `${x.id}:sc`, dataId: 0, name: nameOf(x), en: `${x.name} supercharge`, cat: 'supercargas', q: 'builder', zero: true, base: x.id,
      // El TH19 retiró supercargas de varios edificios: solo se ofrecen en TH18, donde los datos son firmes.
      counts: counts.map((c, i) => (i + 1 === 18 ? c : [0, 0])),
      levels: sc.map((l) => ({ th: l.townHallRequired, c: l.buildCost, r: RES[l.buildCostResource], t: secs(l.buildTime), ...(l.hitpoints && { hp: l.hitpoints }), img: imgs.at(-1) })),
    })
  }
}

const skipDef = new Set(['crafting-station'])
for (const x of readDir('defenses')) if (!skipDef.has(x.id)) building(x, 'defensas')
for (const x of readDir('traps')) building(x, 'trampas')
for (const x of readDir('resource-buildings')) building(x, 'recursos')
for (const x of readDir('army-buildings')) if (x.levels?.length) building(x, 'ejercito')
for (const x of readDir('guardians')) building(x, 'guardianes')
for (const x of readDir('walls')) building(x, 'muros')
{
  const sq = bBuildings.get(1000106)
  if (sq) items.push({
    id: 'squad-barracks', dataId: sq.id, name: nameOf(sq), en: sq.name, cat: 'ejercito', q: 'builder',
    counts: Array.from({ length: MAX_TH }, (_, i) => (i + 1 >= sq.levels[0].required_townhall ? [1, 1] : [0, 0])),
    levels: sq.levels.map((l) => ({ th: l.required_townhall, c: l.build_cost, r: 'elixir', t: l.build_time })),
  })
}

// Ayuntamiento y su arma
const th = readDir('town-hall')[0]
const thLive = bBuildings.get(1000001).levels
const townHalls = thLive.map((l, i) => ({
  c: l.build_cost, t: l.build_time, hp: th.levels[i]?.hitpoints, img: img(th.levels[i]?.images.normal, `town-hall-${i + 1}`, 200) ?? `town-hall-${th.levels.length}`,
}))
for (const l of th.levels) if (l.weapon?.levels.length > 1) {
  items.push({
    id: `th-weapon-${l.level}`, dataId: 0, name: 'Arma del ayuntamiento', en: l.weapon.name, cat: 'defensas', q: 'builder', weapon: l.level,
    counts: Array.from({ length: MAX_TH }, (_, i) => (i + 1 === l.level ? [1, 1] : [0, 0])),
    levels: l.weapon.levels.map((w) => ({ th: l.level, c: w.buildCost, r: 'gold', t: secs(w.buildTime), img: img(w.images.normal, `th-weapon-${w.level}`) })),
  })
}

// Unidades
const heroSlug = (n) => slug(n)
function unit(x, cat, q, opts = {}) {
  const a = byId.get(x.id)
  const first = x.levels[0].required_townhall ?? 1
  const icon = img(a?.images?.icon, a?.id, 112)
  items.push({
    id: a?.id ?? slug(x.name), dataId: x.id, name: nameOf(x), en: x.name, cat, q, ...(icon && { img: icon }), ...opts.item,
    ...(x.housing_space > 0 && { space: x.housing_space }),
    counts: Array.from({ length: MAX_TH }, (_, i) => (i + 1 >= first ? [1, 1] : [0, 0])),
    levels: x.levels.map((l, i) => ({
      th: l.required_townhall, t: l.upgrade_time ?? 0, r: RES[x.upgrade_resource],
      ...(opts.level ? opts.level(l, i, a) : { c: l.upgrade_cost }),
    })),
  })
}
const home = (x) => x.village_type !== 'builder_base' && !x.is_seasonal
for (const x of units.troops.filter((x) => home(x) && !x.super_troop)) {
  const memberImg = x.squad && byId.get(x.squad.members[0].id)?.images.icon
  unit(x, x.production_building === 'Workshop' ? 'asedio' : 'tropas', 'lab', {
    item: { ...(x.production_building === 'Dark Barracks' && { dark: true }), ...(x.squad && { squad: true, img: img(memberImg, null) }) },
  })
}
for (const x of units.spells.filter((x) => home(x) && x.levels.length > 1 && x.levels.at(-1).required_lab_level)) {
  unit(x, 'hechizos', 'lab', {
    item: { radius: x.levels.at(-1).radius, ...(x.production_building.startsWith('Dark') && { dark: true }) },
    level: (l) => ({
      c: l.upgrade_cost,
      ...(x.name === 'Lightning Spell' && { dmg: l.damage }),
      ...(x.name === 'Earthquake Spell' && { pct: (l.building_damage_permil * l.number_of_hits) / 10 }),
    }),
  })
}
for (const x of units.heroes.filter(home)) unit(x, 'heroes', 'builder')
for (const x of units.pets) unit(x, 'mascotas', 'pet')

// Daño de la habilidad de cada equipamiento contra una defensa
const DMG = {
  'giant-arrow': ['projectileDamage', 1], fireball: ['projectileDamage', 1], 'seeking-shield': ['projectileDamage', 1],
  'spiky-ball': ['projectileDamagePerTarget', 1], 'flame-blower': ['abilityDamage', 1], 'rocket-backpack': ['abilityDamage', 1],
  'stun-blaster': ['abilityTotalDamage', 1], 'fire-heart': ['damageOnDefeat', 1], 'frost-flake': ['projectileDamage', 1],
  'dark-orb': ['projectileDamage', 1], 'meteor-staff': ['damagePerHit', 1], 'rocket-spear': ['damagePerShotIncrease', 1],
  'noble-iron': ['damagePerShotIncrease', 1], 'electro-fangs': ['damagePerHit', 1],
}
for (const x of units.equipment) {
  unit(x, 'equipamiento', null, {
    item: { hero: heroSlug(x.hero), rarity: x.rarity.toLowerCase() },
    level: (l, i, a) => {
      const st = a?.levels[i]?.stats, k = a && DMG[a.id]?.[0]
      return {
        c: 0, r: 'ore', ore: [l.upgrade_cost.shiny_ore, l.upgrade_cost.glowy_ore, l.upgrade_cost.starry_ore],
        ...(k && st?.[k] != null && { dmg: Number(st[k]) }),
        ...(a?.id === 'earthquake-boots' && { pct: parseFloat(st.buildingDamagePercent) }),
      }
    },
  })
}

// Supertropas: solo para el planificador de ataques
const supers = units.troops.filter((x) => x.super_troop && home(x)).map((x) => {
  const a = byId.get(x.super_troop.original_id)?.superTroop
  return { id: slug(x.name), name: nameOf(x), en: x.name, img: img(a?.images?.icon, slug(x.name)) }
}).filter((x) => x.img)

for (const [r, f] of [['gold', 'gold.png'], ['elixir', 'elixir.png'], ['dark', 'dark-elixir.png']]) img(`images/other/${f}`, `res-${r}`, 48)
const oreDir = join(A.dir, 'images/other/ore')
for (const f of existsSync(oreDir) ? readdirSync(oreDir) : []) img(`images/other/ore/${f}`, `ore-${slug(f.replace(/\.\w+$/, ''))}`, 48)

// ---------- comprobaciones ----------
const seen = new Set()
for (const it of items) {
  if (seen.has(it.id)) throw new Error(`id repetido: ${it.id}`)
  seen.add(it.id)
  it.levels.forEach((l, i) => {
    if (typeof l.c !== 'number' || typeof l.t !== 'number' || !l.th || (!l.r && l.c)) throw new Error(`nivel incompleto: ${it.id} ${i + 1} ${JSON.stringify(l)}`)
    if (i && l.th < it.levels[i - 1].th) throw new Error(`TH no monótono: ${it.id} ${i + 1}`)
  })
}

await Promise.all([...jobs].map(([src, j]) => sharp(join(A.dir, src)).resize(j.size, j.size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(join(imgRoot, `${j.name}.webp`))))

const defMaxTh = Math.max(...items.filter((i) => i.cat === 'defensas').flatMap((i) => i.levels.map((l) => l.th)))
writeFileSync(join(root, 'src/data/game.json'), JSON.stringify({
  meta: { maxTh: MAX_TH, buildingsTh: defMaxTh, sources: { 'clash-of-clans-data': A.version, 'clashofclans.js': B.version } },
  townHalls, items, supers,
}))
rmSync(tmp, { recursive: true, force: true })
console.log(`TH máx ${MAX_TH} (defensas hasta TH${defMaxTh}) · ${items.length} elementos · ${jobs.size} imágenes`)
