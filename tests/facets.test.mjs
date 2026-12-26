import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh } from '../src/commerce.ts'
import { changed, facets } from '../src/facets.ts'

test('Плитки уточняют выдачу и сохраняют ограничения склада и цены', () => {
  const db = fresh()
  const params = new URLSearchParams({ cat: '3D-печать', stock: '1', max: '2000', page: '2' })
  const colors = facets(db, params).quick
  assert.equal(colors.key, 'attrЦвет')
  assert.deepEqual(
    colors.values.map((v) => v.count),
    [1, 1],
  )
  const selected = changed(params, colors.key, 'Чёрный', true)
  assert.equal(selected.has('page'), false)
  assert.equal(facets(db, selected).filtered.length, 1)
  db.at = 1
  assert.equal(facets(db, selected).filtered.length, 0)
  const next = changed(selected, 'cat', 'Крепёж')
  assert.equal(next.has(colors.key), false)
  assert.equal(next.get('max'), '2000')
  assert.equal(facets(db, next).quick.label, 'Резьба')
})
test('Новые подкатегории попадают в меню без скрытых товаров', () => {
  const db = fresh()
  db.products[0].group = 'Микрокомпьютеры'
  const params = new URLSearchParams({ cat: 'Электроника' })
  assert.ok(facets(db, params).types.some((t) => t.value === 'Микрокомпьютеры'))
  db.products[0].published = false
  assert.ok(!facets(db, params).types.some((t) => t.value === 'Микрокомпьютеры'))
})
