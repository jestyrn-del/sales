import test from 'node:test'
import assert from 'node:assert/strict'
import {
  fresh,
  available,
  reserved,
  getProduct,
  parseQty,
  put,
  plan,
  checkout,
  transact,
  sum,
  day,
  applyPrices,
  completed,
} from '../src/commerce.ts'
import { search } from '../src/catalog.ts'
import fixture from './fixture.json' with { type: 'json' }
const input = (db, override = {}) => ({
  id: '100',
  date: day(1),
  pay: 'Карта онлайн',
  consent: true,
  company: '',
  preview: JSON.stringify(plan(db)),
  ...override,
})
const sku = fixture.sku
test('A01–04. Один остаток, повтор заказа, платежа, чека и выдачи', () => {
  const db = fresh(),
    p = getProduct(db, sku)
  assert.equal(p.categories.length, 2)
  assert.equal(available(db, p), fixture.stock * 10)
  put(db, sku, fixture.quantity * 10)
  const req = input(db)
  const order = checkout(db, req)
  assert.equal(checkout(db, req), order)
  assert.throws(() => checkout(db, { ...req, date: day(2) }), /другими условиями/)
  assert.equal(order.total, fixture.totalKopecks)
  assert.equal(order.deadline, undefined)
  assert.equal(db.orders.length, 1)
  assert.equal(p.stock[0], 100)
  assert.equal(available(db, p), 80)
  assert.equal(reserved(db, sku, 0), 20)
  for (let i = 0; i < 2; i++) transact(db, req.id, 'pay')
  assert.equal(db.log.filter((l) => l.action.includes('чек')).length, 1)
  assert.equal(p.stock[0], 100)
  assert.throws(() => transact(db, req.id, 'issue', 0), /готовность/)
  transact(db, req.id, 'ready', 0)
  assert.throws(() => transact(db, req.id, 'issue', 1), /другого склада/)
  for (let i = 0; i < 2; i++) transact(db, req.id, 'issue', 0)
  assert.equal(p.stock[0], fixture.remaining * 10)
  assert.equal(available(db, p), 80)
  assert.equal(reserved(db, sku, 0), 0)
  assert.equal(db.orders.filter(completed).length, 1)
  assert.throws(() => transact(db, req.id, 'cancel'))
})
test('Конфликт последней единицы и повтор отмены', () => {
  const db = fresh(),
    p = getProduct(db, sku)
  p.stock[0] = 10
  put(db, sku, 10)
  const stale = structuredClone(db.cart)
  const req = input(db)
  checkout(db, req)
  db.cart = stale
  assert.throws(() => checkout(db, { ...req, id: '101' }), /доступно/)
  assert.equal(available(db, p), 0)
  for (let i = 0; i < 2; i++) transact(db, '100', 'cancel')
  assert.equal(available(db, p), 10)
  assert.throws(() => transact(db, '100', 'pay'))
})
test('A07. Десятые без скрытого округления', () => {
  const db = fresh(),
    p = getProduct(db, 'WIRE')
  for (const q of ['2,55', '0', '-1', '1e2', '', 'NaN', '0.001']) assert.throws(() => parseQty(q, p))
  assert.throws(() => parseQty('1.5', getProduct(db, sku)))
  put(db, p.sku, parseQty('2,5', p))
  assert.equal(sum(db.cart), 30000)
})
test('A08. Нужны три явных адреса, затем один заказ', () => {
  const db = fresh()
  put(db, 'M6', 40000)
  assert.deepEqual(
    plan(db).map((g) => g.lines[0].qty / 10),
    Object.values(fixture.bulk),
  )
  assert.throws(() => checkout(db, input(db, { consent: false })), /адреса/)
  assert.equal(db.orders.length, 0)
  const order = checkout(db, input(db))
  assert.equal(order.groups.length, 3)
  assert.equal(available(db, getProduct(db, 'M6')), 0)
  transact(db, '100', 'ready', 0)
  assert.throws(() => transact(db, '100', 'issue', 0), /оплата/)
  transact(db, '100', 'pay')
  for (const i of [0, 1, 2]) {
    assert.equal(completed(order), false)
    transact(db, '100', 'ready', i)
    transact(db, '100', 'issue', i)
  }
  assert.equal(completed(order), true)
})
test('A10. Плановое изменение цены применяется один раз, старая корзина блокируется', () => {
  const db = fresh(),
    p = getProduct(db, 'MOTOR-17')
  put(db, p.sku, 10)
  const req = input(db)
  db.changes.push({ sku: p.sku, price: 105000, time: 10 })
  applyPrices(db, 9)
  assert.equal(p.price, 100000)
  applyPrices(db, 10)
  applyPrices(db, 11)
  assert.equal(p.price, 105000)
  assert.equal(db.log.length, 1)
  assert.throws(() => checkout(db, req), /Цена/)
})
test('Закупка выше лимита требует актуального согласования', () => {
  const db = fresh()
  put(db, 'FPV-5', 20)
  const req = input(db, { company: db.org.name })
  assert.throws(() => checkout(db, req), /согласование/)
  db.request = { status: 'Согласовано', plan: req.preview, company: req.company, rows: db.cart }
  assert.equal(checkout(db, req).company, db.org.name)
})
test('Срок настраивается для новых заказов, просроченную дату выбрать нельзя', () => {
  const db = fresh()
  db.days = 5
  put(db, sku, 10)
  for (const date of [day(-1), day(6), '2027-02-31']) assert.throws(() => checkout(db, input(db, { date })))
  assert.equal(checkout(db, input(db)).deadline, day(5))
})
test('Поиск по артикулу и характеристике, приоритет выбранной точки', () => {
  const db = fresh()
  assert.equal(search(db.products, sku.toLowerCase())[0].sku, sku)
  assert.ok(search(db.products, 'карбон').some((p) => p.sku === 'FPV-5'))
  db.at = 1
  put(db, 'M6', 100)
  const req = input(db)
  assert.equal(plan(db)[0].at, 1)
  db.at = 2
  assert.throws(() => checkout(db, req), /распределение/)
})
test('Производственная бронь исключает повторную продажу, выпуск только после контроля', async () => {
  const { schedule, progressJob } = await import('../src/commerce.ts')
  const db = fresh(),
    p = getProduct(db, 'MOTOR-17'),
    finished = getProduct(db, 'ROBOT-4')
  const start = finished.stock[0]
  schedule(db, {
    id: 'j',
    at: 0,
    sku: finished.sku,
    qty: 10,
    state: 'План',
    parts: [{ sku: p.sku, qty: 60 }],
  })
  assert.equal(available(db, p, 0), 40)
  assert.equal(p.stock[0], 100)
  progressJob(db, 'j', 'План')
  assert.equal(p.stock[0], 40)
  assert.equal(available(db, p, 0), 40)
  assert.throws(() => progressJob(db, 'j', 'План'))
  progressJob(db, 'j', 'Сборка')
  assert.equal(finished.stock[0], start)
  progressJob(db, 'j', 'Проверка', false, 'lot1', 12000)
  assert.equal(finished.stock[0], start + 10)
  assert.throws(() => progressJob(db, 'j', 'Проверка', false, 'lot1', 12000))
})
test('Поиск по четырём контрольным запросам покупателя', () => {
  const db = fresh()
  for (const [text, sku] of [
    ['гайки', 'M6'],
    ['пластик для 3d принтера', 'PLA-BLACK-1KG'],
    ['мини ЧПУ', 'CNC-3018'],
    ['дрон в сборе', 'FPV-5'],
  ]) {
    assert.ok(
      search(db.products, text).some((p) => p.sku === sku),
      text,
    )
  }
})
