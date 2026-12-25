import { useSyncExternalStore } from 'react'
import { fresh, applyPrices, type Store } from './commerce.ts'

const key = 'technova:demo:v2'
const listeners = new Set<() => void>()
function listen(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function publish() {
  listeners.forEach((f) => f())
}
let toast = { message: '', error: false }
let timer = 0
export function notify(message: string, error = false) {
  clearTimeout(timer)
  toast = { message, error }
  publish()
  timer = window.setTimeout(
    () => {
      toast = { message: '', error: false }
      publish()
    },
    error ? 5000 : 2700,
  )
}
export const useNotice = () => useSyncExternalStore(listen, () => toast)
function read(): Store {
  const saved = localStorage.getItem(key)
  return saved ? JSON.parse(saved) : fresh()
}
let db: Store
try {
  db = read()
} catch {
  db = fresh()
  notify('Нет доступа к локальным данным. Изменения недоступны.', true)
}
export const useStore = () => useSyncExternalStore(listen, () => db)
// Only the demo adapter knows about browser storage. Never collect passwords or payment details.
export function update(fn: (draft: Store) => void, message?: string) {
  try {
    const latest = read()
    if (latest.rev !== db.rev) {
      db = latest
      throw Error('Данные обновились в другой вкладке. Проверьте изменения и повторите.')
    }
    const next = structuredClone(db)
    applyPrices(next, Date.now())
    fn(next)
    next.rev++
    localStorage.setItem(key, JSON.stringify(next))
    db = next
    if (message) notify(message)
    else publish()
    return true
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Не удалось сохранить данные', true)
    return false
  }
}
window.addEventListener('storage', (e) => {
  if (e.key === key) {
    db = read()
    publish()
  }
})
function processPrices() {
  if (db.changes.some((c) => c.time <= Date.now())) update(() => {}, 'Плановые цены обновлены')
}
setInterval(processPrices, 3000)
processPrices()

const routeListeners = new Set<() => void>()
function subscribe(fn: () => void) {
  routeListeners.add(fn)
  return () => {
    routeListeners.delete(fn)
  }
}
const route = () => location.hash.slice(1) || '/'
window.addEventListener('hashchange', () => {
  routeListeners.forEach((f) => f())
})
export const useRoute = () => useSyncExternalStore(subscribe, route)
export const go = (url: string) => {
  location.hash = url
}
export const catalog = (name = '', query = '') => '/catalog?' + new URLSearchParams({ cat: name, q: query })
export const linkTo = (id: string) => '/item/' + encodeURIComponent(id)
