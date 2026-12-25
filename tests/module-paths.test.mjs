import { readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'

test('Пути модулей без расширения однозначны и без учёта регистра', () => {
  const paths = new Map()
  for (const file of readdirSync(new URL('../src/', import.meta.url), { recursive: true })) {
    if (!/\.[jt]sx?$/.test(file)) continue
    const key = file.replace(/\.[jt]sx?$/, '').toLowerCase()
    assert.ok(!paths.has(key), 'Конфликт имён модулей: ' + paths.get(key) + ' и ' + file)
    paths.set(key, file)
  }
})
