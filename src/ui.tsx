import { toggle } from './controls'
import { useRef, useEffect, type ReactNode } from 'react'
import {
  X,
  ArrowRight,
  Plus,
  Minus,
  ChartNoAxesColumn,
  Heart,
  Check,
  ShoppingCart,
  PackageOpen,
  Bell,
} from 'lucide-react'
import { available, getProduct, money, parseQty, put, quantity } from './commerce'
import type { Product } from './catalog'
import { go, linkTo, update, useStore, useNotice } from './store'

export function Logo() {
  return (
    <a className="logo" href="#/">
      <img src="./favicon.svg" alt="" width="42" height="42" />
      Технова
    </a>
  )
}
export function Notice() {
  const { message, error } = useNotice()
  return (
    <div role="status" className={'toast ' + (error ? 'error ' : '') + (message ? 'shown' : '')}>
      {error ? <X /> : <Check />}
      {message}
    </div>
  )
}
export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="spread">
          <h2>{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </div>
        {children}
        <Notice />
      </div>
    </dialog>
  )
}
export function Crumbs({ title, parent }: { title: string; parent?: [string, string] }) {
  return (
    <nav className="crumbs">
      <a href="#/">Главная</a>
      {parent && (
        <>
          <span>/</span>
          <a href={'#' + parent[0]}>{parent[1]}</a>
        </>
      )}
      <span>/</span>
      {title}
    </nav>
  )
}
export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="empty panel">
      <PackageOpen size={52} strokeWidth={1.3} />
      <h2>{title}</h2>
      {hint && <p>{hint}</p>}
      {action ?? (
        <a className="primary" href="#/catalog">
          В каталог <ArrowRight />
        </a>
      )}
    </div>
  )
}
export function Photo({ p }: { p: { photo: number; name: string } }) {
  return (
    <img
      className="photo"
      width="310"
      height="310"
      src={'./media/' + p.photo + '.webp'}
      alt={p.name}
      loading="lazy"
    />
  )
}
export function DepotSelect({ done }: { done?: () => void }) {
  const db = useStore()
  return (
    <div className="stack">
      <p className="muted">Москва · Самовывоз без перемещений между точками</p>
      {[-1, ...db.points.map((_, i) => i)].map((i) => (
        <button
          key={i}
          className={'option spread ' + (db.at === i ? 'chosen' : '')}
          onClick={() => {
            update((s) => {
              s.at = i
            })
            done?.()
          }}
        >
          <span>
            <b>{db.points[i]?.name ?? 'Все склады'}</b>
            <small>
              {i < 0 ? 'Показать суммарное наличие' : db.points[i].address + ' · ' + db.points[i].hours}
            </small>
          </span>
          {i === db.at && <Check />}
        </button>
      ))}
    </div>
  )
}
export function Actions({ sku }: { sku: string }) {
  const db = useStore()
  return (
    <div className="actions">
      {(['compare', 'favorites'] as const).map((k) => {
        const on = db[k].includes(sku)
        const label = k === 'compare' ? 'сравнения' : 'избранного'
        return (
          <button
            key={k}
            className={'icon ' + k}
            title={on ? 'Убрать из ' + label : k === 'compare' ? 'Сравнить' : 'В избранное'}
            aria-pressed={on}
            onClick={() =>
              update(
                (s) => toggle(s, k, sku),
                on
                  ? 'Убрано из ' + label
                  : k === 'compare'
                    ? 'Добавлено к сравнению'
                    : 'Добавлено в избранное',
              )
            }
          >
            {k === 'compare' ? <ChartNoAxesColumn /> : <Heart fill={on ? 'currentColor' : 'none'} />}
          </button>
        )
      })}
    </div>
  )
}
export function Stock({ p }: { p: Product }) {
  const db = useStore()
  const n = available(db, p)
  return (
    <small className={'stock ' + (n ? '' : 'off')}>
      {n
        ? 'В наличии · ' + quantity(n) + ' ' + p.unit
        : available(db, p, -1)
          ? 'На другом складе'
          : 'Нет в наличии'}
    </small>
  )
}
export function Quantity({ p, value, change }: { p: Product; value: string; change: (n: string) => void }) {
  function step(d: number) {
    const n = Number(value.replace(',', '.')) || 0
    change(quantity(Math.max(p.step, (Math.round((n * 10) / p.step) + d) * p.step)))
  }
  return (
    <div className="quantity">
      <button aria-label="Уменьшить" onClick={() => step(-1)}>
        <Minus />
      </button>
      <input
        aria-label={'Количество · ' + p.name}
        inputMode="decimal"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      <button aria-label="Увеличить" onClick={() => step(1)}>
        <Plus />
      </button>
    </div>
  )
}
export function Buy({ p, raw, extras = [] }: { p: Product; raw?: string; extras?: string[] }) {
  const db = useStore()
  const count = db.cart.find((l) => l.sku === p.sku)?.qty
  const subscribed = db.alerts.includes(p.sku)
  if (!available(db, p, -1))
    return (
      <button
        className="secondary"
        onClick={() =>
          update(
            (s) => toggle(s, 'alerts', p.sku),
            subscribed ? 'Подписка снята' : 'Подписка сохранена в профиле',
          )
        }
      >
        <Bell />
        {subscribed ? 'Отписаться' : 'Сообщить'}
      </button>
    )
  if (count && !raw)
    return (
      <button className="secondary" onClick={() => go('/cart')}>
        <Check />В корзине · {quantity(count)}
      </button>
    )
  return (
    <button
      className="primary"
      onClick={() =>
        update((s) => {
          put(s, p.sku, raw ? parseQty(raw, p) : p.step)
          for (const id of extras) put(s, id, getProduct(s, id).step)
        }, 'Добавлено в корзину')
      }
    >
      <ShoppingCart />
      {count ? 'Добавить ещё' : 'В корзину'}
    </button>
  )
}
export function Card({ p }: { p: Product }) {
  const url = '#' + linkTo(p.sku)
  return (
    <article className="product">
      <div className="picture">
        <a href={url}>
          <Photo p={p} />
        </a>
        {p.badge && <span className={'badge ' + (p.badge === 'Новинка' ? 'new' : '')}>{p.badge}</span>}
        <Actions sku={p.sku} />
      </div>
      <div className="cardbody">
        <div className="price">
          {money(p.price)} <small>/ {p.unit}</small>
        </div>
        <a className="productname" href={url}>
          {p.name}
        </a>
        <div className="spec">{Object.values(p.specs).slice(0, 3).join(' · ')}</div>
        <Stock p={p} />
        <Buy p={p} />
      </div>
    </article>
  )
}
export function Cards({ list, compact = false }: { list: Product[]; compact?: boolean }) {
  return (
    <div className={'cards ' + (compact ? 'compact' : '')}>
      {list.map((p) => (
        <Card p={p} key={p.sku} />
      ))}
    </div>
  )
}
