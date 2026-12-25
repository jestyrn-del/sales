import { products, depots, type Product } from './catalog.ts'
export const money = (c: number) => (c / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₽'
export const quantity = (q: number) => String(q / 10).replace('.', ',')
export const getProduct = (db: Store, id: string) => db.products.find((p) => p.sku === id)!
export const dateText = (iso: string) =>
  new Date(iso + 'T12:00Z').toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
export function day(offset = 0) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' })
  return new Date(Date.parse(today) + offset * 86400000).toISOString().slice(0, 10)
}
export type CartLine = { sku: string; qty: number; price: number }
type PurchaseLine = CartLine & { name: string; unit: string; photo: number }
type Group = { at: number; lines: PurchaseLine[]; ready: boolean; issued: boolean }
export type Order = {
  id: string
  date: string
  created: string
  pay: string
  paid: boolean
  cancelled: boolean
  total: number
  groups: Group[]
  company: string
  buyer: string
  signature: string
  claim?: string
  deadline?: string
}
export type Note = { type: string; sku: string; text: string; stars: number; answer?: string }
type Change = { sku: string; price: number; time: number }
export type Assembly = {
  id: string
  at: number
  sku: string
  qty: number
  parts: { sku: string; qty: number }[]
  state: 'План' | 'Сборка' | 'Проверка' | 'Выпущено' | 'Отменено'
  batch?: string
  cost?: number
}
export type Store = {
  jobs: Assembly[]
  products: Product[]
  points: typeof depots
  at: number
  cart: CartLine[]
  favorites: string[]
  compare: string[]
  alerts: string[]
  recent: string[]
  orders: Order[]
  notes: Note[]
  customer: { name: string; email: string }
  org: { name: string; inn: string; limit: number }
  request?: { rows: CartLine[]; company: string; status: string; plan: string }
  log: { time: string; role: string; action: string }[]
  changes: Change[]
  days: number
  rev: number
}
export function fresh(): Store {
  return {
    jobs: [],
    products: structuredClone(products),
    points: structuredClone(depots),
    at: -1,
    cart: [],
    favorites: [],
    compare: [],
    alerts: [],
    recent: [],
    orders: [],
    notes: [],
    changes: [],
    log: [],
    days: 0,
    rev: 0,
    customer: { name: 'Алексей', email: 'demo@example.test' },
    org: { name: 'ООО «Мастерская»', inn: '0000000000', limit: 5000000 },
  }
}
export function log(db: Store, action: string, role = 'Покупатель') {
  db.log.unshift({ time: new Date().toLocaleString('ru-RU'), role, action })
}
export function parseQty(raw: string, p: Product) {
  const clean = raw.trim().replace(',', '.')
  if (!/^\d+([.]\d0*)?$/.test(clean))
    throw Error('Шаг — ' + quantity(p.step) + ' ' + p.unit + '. Проверьте количество.')
  const q = Math.round(Number(clean) * 10)
  if (!Number.isSafeInteger(q) || q < p.step || q % p.step)
    throw Error('Минимум и шаг — ' + quantity(p.step) + ' ' + p.unit)
  return q
}
export function reserved(db: Store, sku: string, i: number) {
  const production = db.jobs
    .filter((j) => j.at === i && j.state === 'План')
    .flatMap((j) => j.parts)
    .reduce((n, l) => n + (l.sku === sku ? l.qty : 0), 0)
  return (
    production +
    db.orders.reduce(
      (v, o) =>
        o.cancelled
          ? v
          : v +
            o.groups
              .filter((g) => g.at === i && !g.issued)
              .reduce((s, g) => s + g.lines.filter((l) => l.sku === sku).reduce((a, l) => a + l.qty, 0), 0),
      0,
    )
  )
}
export function available(db: Store, p: Product, i = db.at): number {
  if (i === -1) return db.points.reduce((n, _, j) => n + available(db, p, j), 0)
  return p.stock[i] - reserved(db, p.sku, i)
}
export function put(db: Store, sku: string, q: number, replace = false) {
  const p = getProduct(db, sku)
  const old = db.cart.find((l) => l.sku === sku)
  const qty = q + (replace ? 0 : (old?.qty ?? 0))
  if (!p?.published) throw Error('Товар больше не продаётся. Проверьте заказ.')
  if (qty > available(db, p, -1))
    throw Error('Недостаточно товара. Всего доступно ' + quantity(available(db, p, -1)) + ' ' + p.unit)
  parseQty(quantity(qty), p)
  if (
    !Number.isSafeInteger(qty * p.price) ||
    qty * p.price > Number.MAX_SAFE_INTEGER - sum(db.cart.filter((l) => l.sku !== sku)) * 10
  )
    throw Error('Слишком большая сумма заказа')
  if (old) old.qty = qty
  else db.cart.push({ sku, qty, price: p.price })
  db.request = undefined
}
export function sum(lines: CartLine[]) {
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0)
  if (!Number.isSafeInteger(total) || total % 10) throw Error('Сумму нельзя представить в копейках')
  return total / 10
}
// Allocate to the preferred point first. Otherwise prefer one point covering the whole basket.
export function plan(db: Store): Group[] {
  const groups: Group[] = []
  const points = db.points.map((_, i) => i)
  const fits = (i: number) => db.cart.every((l) => available(db, getProduct(db, l.sku), i) >= l.qty)
  const first = db.at < 0 ? points.find(fits) : db.at
  for (const l of db.cart) {
    const p = getProduct(db, l.sku)
    let left = l.qty
    if (!p.published) throw Error('Товар снят с продажи. Измените корзину.')
    if (p.price !== l.price) throw Error('Цена изменилась. Подтвердите её в корзине.')
    parseQty(quantity(l.qty), p)
    const sort = [...points].sort((a, b) =>
      a === first ? -1 : b === first ? 1 : available(db, p, b) - available(db, p, a),
    )
    for (const at of sort) {
      const qty = Math.min(left, available(db, p, at))
      if (qty <= 0) continue
      let group = groups.find((g) => g.at === at)
      if (!group) {
        group = { at, ready: false, issued: false, lines: [] }
        groups.push(group)
      }
      group.lines.push({ ...l, qty, name: p.name, photo: p.photo, unit: p.unit })
      left -= qty
    }
    if (left)
      throw Error(
        p.name + ' — доступно ' + quantity(available(db, p, -1)) + ' ' + p.unit + '. Уменьшите количество.',
      )
  }
  return groups
}
export function checkout(
  db: Store,
  input: { id: string; date: string; pay: string; company: string; consent: boolean; preview: string },
) {
  const signature = JSON.stringify(input)
  const old = db.orders.find((o) => o.id === input.id)
  if (old) {
    if (old.signature !== signature) throw Error('Повтор с другими условиями')
    return old
  }
  if (!db.cart.length) throw Error('Корзина пуста')
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ||
    input.date < day() ||
    !Number.isFinite(Date.parse(input.date)) ||
    new Date(input.date).toISOString().slice(0, 10) !== input.date
  )
    throw Error('Проверьте дату самовывоза')
  const groups = plan(db)
  const total = sum(db.cart)
  if (input.preview !== JSON.stringify(groups)) throw Error('Проверьте новое распределение по складам')
  if ((groups.length > 1 || (db.at >= 0 && groups[0].at !== db.at)) && !input.consent)
    throw Error('Подтвердите адреса самовывоза')
  if (
    input.company &&
    db.org.limit < total &&
    !(
      db.request?.status === 'Согласовано' &&
      db.request.company === input.company &&
      db.request.plan === input.preview
    )
  )
    throw Error('Требуется согласование закупки')
  const order: Order = {
    id: input.id,
    signature,
    date: input.date,
    created: day(),
    pay: input.pay,
    company: input.company,
    buyer: db.customer.name,
    total,
    paid: false,
    cancelled: false,
    groups,
    deadline: db.days ? day(db.days) : undefined,
  }
  if (order.deadline && order.date > order.deadline) throw Error('Выберите дату в пределах тестового резерва')
  db.orders.unshift(order)
  db.cart = []
  db.request = undefined
  log(
    db,
    'Заказ ' +
      order.id +
      ' · резерв ' +
      groups
        .map((g) => db.points[g.at].id + ' ' + g.lines.map((l) => l.sku + ' × ' + quantity(l.qty)).join(', '))
        .join(' / '),
  )
  return order
}
export function transact(db: Store, id: string, op: 'pay' | 'ready' | 'issue' | 'cancel', at = -1) {
  const order = db.orders.find((o) => o.id === id)
  if (!order) throw Error('Заказ не найден')
  const group = order.groups.find((g) => g.at === at)
  const actor = at < 0 ? 'Покупатель' : 'Кладовщик ' + db.points[at].id
  if (at >= 0 && !group) throw Error('Заказ другого склада')
  if (op === 'cancel' && order.cancelled) return
  if (order.cancelled) throw Error('Заказ отменён')
  if (op === 'pay') {
    if (order.paid) return
    order.paid = true
    log(db, 'Тестовые платёж P-' + id + ' и чек K-' + id + ' · ' + money(order.total), actor)
  } else if (op === 'cancel') {
    if (order.paid) throw Error('Оплаченный заказ требует возврата')
    order.cancelled = true
    log(db, 'Снят резерв № ' + id, actor)
  } else {
    if (!group) throw Error('Выберите склад заказа')
    if (op === 'ready') {
      if (group.ready) return
      group.ready = true
      log(db, 'Подготовлен заказ № ' + id, actor)
    } else {
      if (group.issued) return
      if (!group.ready || !order.paid) throw Error('Нужны готовность и оплата')
      for (const l of group.lines) getProduct(db, l.sku).stock[at] -= l.qty
      group.issued = true
      log(
        db,
        'Выдан № ' + id + ' · ' + group.lines.map((l) => l.sku + ' × ' + quantity(l.qty)).join(', '),
        actor,
      )
    }
  }
}
export const completed = (o: Order) => o.groups.every((g) => g.issued)
export const status = (o: Order) =>
  o.cancelled
    ? 'Отменён'
    : completed(o)
      ? 'Выдан'
      : o.groups.every((g) => g.ready)
        ? 'Готов к выдаче'
        : o.groups.some((g) => g.ready)
          ? 'Частично готов'
          : 'В сборке'
export function applyPrices(db: Store, now: number) {
  const due = db.changes.filter((c) => c.time <= now).sort((a, b) => a.time - b.time)
  for (const c of due) {
    const p = getProduct(db, c.sku)
    log(db, p.sku + ' · ' + money(p.price) + ' → ' + money(c.price), 'Менеджер каталога')
    p.price = c.price
  }
  db.changes = db.changes.filter((c) => c.time > now)
}

export function occupied(db: Store, at: number) {
  return db.products.reduce((n, p) => n + (p.volume * p.stock[at]) / 10, 0)
}

export function schedule(db: Store, job: Assembly) {
  if (job.state !== 'План' || !job.parts.length || db.jobs.some((j) => j.id === job.id))
    throw Error('Проверьте задание')
  parseQty(quantity(job.qty), getProduct(db, job.sku))
  const seen = new Set([job.sku])
  for (const part of job.parts) {
    const p = getProduct(db, part.sku)
    if (seen.has(p.sku)) throw Error('Изделие и компоненты должны быть разными')
    seen.add(p.sku)
    parseQty(quantity(part.qty), p)
    if (part.qty > available(db, p, job.at))
      throw Error('Не хватает ' + p.sku + ' · доступно ' + quantity(available(db, p, job.at)))
  }
  db.jobs.unshift(job)
  log(
    db,
    'План ' +
      job.id +
      ' · ' +
      job.sku +
      ' · резерв ' +
      job.parts.map((l) => l.sku + ' × ' + quantity(l.qty)).join(', '),
    'Производство ' + db.points[job.at].id,
  )
}
export function progressJob(
  db: Store,
  id: string,
  from: Assembly['state'],
  cancel = false,
  batch = '',
  cost = 0,
) {
  const j = db.jobs.find((x) => x.id === id)
  if (!j || j.state !== from) throw Error('Статус задания изменился')
  if (j.state === 'План') {
    if (cancel) j.state = 'Отменено'
    else {
      for (const l of j.parts) getProduct(db, l.sku).stock[j.at] -= l.qty
      j.state = 'Сборка'
    }
  } else if (j.state === 'Сборка') j.state = 'Проверка'
  else if (j.state === 'Проверка') {
    if (cancel) j.state = 'Сборка'
    else {
      if (!batch.trim() || !Number.isSafeInteger(cost) || cost < 0)
        throw Error('Проверьте партию и себестоимость')
      getProduct(db, j.sku).stock[j.at] += j.qty
      j.state = 'Выпущено'
      j.batch = batch
      j.cost = cost
    }
  } else throw Error('Задание уже закрыто')
  log(
    db,
    j.id + ' · ' + j.sku + ' × ' + quantity(j.qty) + ' · ' + j.state,
    'Производство ' + db.points[j.at].id,
  )
}
