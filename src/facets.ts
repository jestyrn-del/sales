import { sections, search, type Product } from './catalog.ts'
import { available, type Store } from './commerce.ts'

const groups: Record<string, string> = {
  'PLA-BLACK-1KG': 'Пластик для печати',
  'PLA-ORANGE-1KG': 'Пластик для печати',
  'FDM-220': '3D-принтеры',
  'PI5-8': 'Одноплатные компьютеры',
  UNO: 'Платы разработки',
  ESP32: 'Платы разработки',
  'FPV-5': 'Готовые дроны',
  'AIR-MINI': 'Готовые дроны',
  'BAT-4S': 'Аккумуляторы',
  'CNC-3018': 'Фрезерные станки',
  'CNC-2418': 'Фрезерные станки',
  'MOTOR-17': 'Двигатели',
  'ROBOT-4': 'Конструкторы',
  'ST-60': 'Паяльные станции',
  'TEST-33': 'Мультиметры',
  M6: 'Шестигранные гайки',
  M8: 'Шестигранные гайки',
  WIRE: 'Медные кабели',
}
export const kind = (p: Product) => p.group || groups[p.sku] || 'Другие товары'
export function options(items: Product[], key: string) {
  const map = new Map<string, Product[]>()
  for (const p of items) {
    const values =
      key === 'cat'
        ? p.categories
        : [key === 'type' ? kind(p) : key === 'brand' ? p.brand : p.specs[key.slice(4)]]
    for (const value of values) {
      if (!value) continue
      if (!map.has(value)) map.set(value, [])
      map.get(value)!.push(p)
    }
  }
  const order = sections.map(([name]) => String(name))
  const rank = (s: string) => (order.includes(s) ? order.indexOf(s) : order.length)
  return [...map]
    .map(([value, rows]) => ({
      value,
      count: rows.length,
      photo: (key === 'cat' ? sections.find(([name]) => name === value)?.[1] : undefined) ?? rows[0].photo,
    }))
    .sort((a, b) => (key === 'cat' ? rank(a.value) - rank(b.value) : 0))
}
export function changed(params: URLSearchParams, key: string, value: string, drill = false) {
  const next = new URLSearchParams(params)
  if (key !== 'page') next.delete('page')
  if (!drill && (key === 'cat' || key === 'type')) {
    for (const k of [...next.keys()])
      if (k.startsWith('attr') || k === 'brand' || k === 'type') next.delete(k)
  }
  if (value) next.set(key, value)
  else next.delete(key)
  return next
}
export function facets(db: Store, params: URLSearchParams) {
  const get = (k: string) => params.get(k) || ''
  const all = search(
    db.products.filter((p) => p.published),
    get('q'),
  )
  const base = all.filter(
    (p) =>
      (!get('stock') || available(db, p) > 0) &&
      (!get('min') || p.price >= Number(get('min')) * 100) &&
      (!get('max') || p.price <= Number(get('max')) * 100),
  )
  const scoped = base.filter((p) => !get('cat') || p.categories.includes(get('cat')))
  const branch = scoped.filter((p) => !get('type') || kind(p) === get('type'))
  const keys = [
    ...new Set([
      ...branch.flatMap((p) => Object.keys(p.specs).map((s) => 'attr' + s)),
      ...[...params.keys()].filter((k) => k.startsWith('attr')),
    ]),
  ]
  function match(except = '') {
    return branch.filter(
      (p) =>
        (except === 'brand' || !get('brand') || p.brand === get('brand')) &&
        keys.every((k) => k === except || !get(k) || p.specs[k.slice(4)] === get(k)),
    )
  }
  const filtered = match()
  const fields = [...keys, 'brand']
    .map((key) => ({
      key,
      label: key === 'brand' ? 'Производитель' : key.slice(4),
      values: options(match(key), key),
    }))
    .filter((f) => get(f.key) || f.values.length > 1)
  const types = options(scoped, 'type')
  const candidates = options(filtered, 'type')
  const nextField = fields.find(
    (f) => !get(f.key) && f.values.reduce((n, v) => n + v.count, 0) === filtered.length,
  )
  const quick = !get('cat')
    ? { key: 'cat', label: 'Категории', values: options(filtered, 'cat') }
    : !get('type') && candidates.length > 1
      ? { key: 'type', label: 'Подкатегории', values: candidates }
      : nextField
  return { filtered, types, fields, quick, categories: options(all, 'cat') }
}
