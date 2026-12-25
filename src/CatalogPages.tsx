import { toggle, useQty } from './controls'
import { useEffect, useState } from 'react'
import { Grid2X2, List, SlidersHorizontal, Star, Maximize2, Check, Trash2 } from 'lucide-react'
import { search, type Product } from './catalog'
import { available, getProduct, money, quantity, sum } from './commerce'
import { useStore, linkTo, catalog, update, go } from './store'
import { Actions, Cards, Photo, Crumbs, Empty, Modal, Quantity, Buy, Stock } from './ui'

export function Catalog({ params }: { params: URLSearchParams }) {
  const db = useStore()
  const [filters, show] = useState(false)
  const all = db.products.filter((p) => p.published)
  const categories = [...new Set(all.flatMap((p) => p.categories))]
  const val = (k: string) => params.get(k) || ''
  const cat = val('cat'),
    q = val('q'),
    brand = val('brand')
  function change(k: string, v: string, replace = false) {
    const next = new URLSearchParams(params)
    if (k !== 'page') next.delete('page')
    if (k === 'cat')
      for (const s of Array.from(next.keys())) if (s.startsWith('attr') || s === 'brand') next.delete(s)
    if (v) next.set(k, v)
    else next.delete(k)
    const url = '/catalog?' + next
    if (replace) {
      history.replaceState(null, '', '#' + url)
      window.dispatchEvent(new Event('hashchange'))
    } else go(url)
  }
  const results = search(all, q).filter((p) => !cat || p.categories.includes(cat))
  const attrs = cat
    ? [...new Set(results.flatMap((p) => Object.keys(p.specs)))]
        .filter((s) => new Set(results.map((p) => p.specs[s])).size > 1)
        .slice(0, 4)
    : []
  const filtered = results.filter(
    (p) =>
      (!brand || p.brand === brand) &&
      (!val('stock') || available(db, p) > 0) &&
      (!val('min') || p.price >= Number(val('min')) * 100) &&
      (!val('max') || p.price <= Number(val('max')) * 100) &&
      attrs.every((key) => !val('attr' + key) || p.specs[key] === val('attr' + key)),
  )
  const sort = val('sort')
  if (sort)
    filtered.sort((a, b) =>
      sort === 'asc' ? a.price - b.price : sort === 'desc' ? b.price - a.price : b.rating - a.rating,
    )
  const pages = Math.ceil(filtered.length / 12)
  const page = Math.min(pages, Math.max(1, Math.floor(+val('page')) || 1))
  const reset = () => {
    go(catalog(cat, q))
    show(false)
  }
  function choices(key: string, title: string, values: string[]) {
    return (
      <label>
        {title}
        <select value={val(key)} onChange={(e) => change(key, e.target.value)}>
          <option value="">Все</option>
          {[...new Set(values.filter(Boolean))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
    )
  }
  const panel = (
    <div className="stack filters">
      {choices('cat', 'Категория', categories)}
      <label>
        Склад
        <select
          value={db.at}
          onChange={(e) =>
            update((s) => {
              s.at = Number(e.target.value)
            })
          }
        >
          <option value={-1}>Все склады</option>
          {db.points.map((d, i) => (
            <option value={i} key={i}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label className="inline">
        <input
          type="checkbox"
          checked={!!val('stock')}
          onChange={(e) => change('stock', e.target.checked ? '1' : '')}
        />
        Только в наличии
      </label>
      <label>Цена, ₽</label>
      <div className="pair">
        {['min', 'max'].map((key, i) => (
          <input
            type="number"
            aria-label={i ? 'Цена до' : 'Цена от'}
            key={key}
            min={0}
            placeholder={i ? 'До' : 'От'}
            value={val(key)}
            onChange={(e) => change(key, e.target.value, true)}
          />
        ))}
      </div>
      {choices(
        'brand',
        'Производитель',
        results.map((p) => p.brand),
      )}
      {attrs.map((k) => (
        <div key={k}>
          {choices(
            'attr' + k,
            k,
            results.map((p) => p.specs[k]),
          )}
        </div>
      ))}
      <button className="soft" onClick={reset}>
        Сбросить фильтры
      </button>
    </div>
  )
  return (
    <>
      <Crumbs
        title={q ? 'Результаты поиска' : cat || 'Все товары'}
        parent={cat ? ['/catalog', 'Каталог'] : undefined}
      />
      <div className="row">
        <h1>{q ? 'Поиск «' + q + '»' : cat || 'Каталог товаров'}</h1>
        <h3 className="muted">{filtered.length}</h3>
      </div>
      <div className="listing">
        <aside>{panel}</aside>
        <section className="stack">
          <div className="tools row">
            <button className="mobileFilters soft" onClick={() => show(true)}>
              <SlidersHorizontal />
              Фильтры
            </button>
            <select aria-label="Сортировка" value={sort} onChange={(e) => change('sort', e.target.value)}>
              <option value="">По популярности</option>
              <option value="asc">Сначала дешевле</option>
              <option value="desc">Сначала дороже</option>
              <option value="rating">По рейтингу</option>
            </select>
            <div>
              {['grid', 'list'].map((v, i) => (
                <button
                  className="icon"
                  key={v}
                  title={i ? 'Список' : 'Плитка'}
                  aria-pressed={(val('view') || 'grid') === v}
                  onClick={() => change('view', v)}
                >
                  {i ? <List /> : <Grid2X2 />}
                </button>
              ))}
            </div>
          </div>
          <div className="row applied">
            {[...params].map(([k, v]) =>
              v && !['sort', 'view', 'page', 'q'].includes(k) ? (
                <button key={k} className="chip" onClick={() => change(k, '')}>
                  {k === 'stock' ? 'В наличии' : (k === 'min' ? 'От ' : k === 'max' ? 'До ' : '') + v} ×
                </button>
              ) : null,
            )}
          </div>
          {filtered.length ? (
            <Cards list={filtered.slice(12 * (page - 1), 12 * page)} compact={val('view') === 'list'} />
          ) : (
            <Empty
              title="Ничего не найдено"
              hint="Попробуйте изменить запрос или сбросить фильтры."
              action={
                <button className="primary" onClick={() => go('/catalog')}>
                  Показать все товары
                </button>
              }
            />
          )}
          {pages > 1 && (
            <div className="row">
              {Array.from({ length: pages }, (_, i) => (
                <button
                  key={i}
                  className={page === i + 1 ? 'primary' : 'soft'}
                  onClick={() => {
                    change('page', String(i + 1))
                    window.scrollTo(0, 0)
                  }}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
      {filters && (
        <Modal title="Фильтры" close={() => show(false)}>
          {panel}
          <button className="primary full" onClick={() => show(false)}>
            Показать товары ({filtered.length})
          </button>
        </Modal>
      )}
    </>
  )
}
function Discussion({ p, mode }: { p: Product; mode: string }) {
  const db = useStore()
  const [text, set] = useState('')
  const [stars, rate] = useState(5)
  const notes = db.notes.filter((n) => n.sku === p.sku && n.type === mode)
  return (
    <div className="stack">
      {notes.map((n, i) => (
        <div className="panel" key={i}>
          <b>
            {db.customer.name} {n.stars ? '· ' + n.stars + ' ★' : ''}
          </b>
          <p>{n.text}</p>
          {n.answer && <p>Ответ магазина · {n.answer}</p>}
        </div>
      ))}
      {!notes.length && <p className="muted">Здесь пока нет публикаций.</p>}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          if (
            update(
              (s) =>
                s.notes.unshift({
                  type: mode,
                  text: text.trim(),
                  sku: p.sku,
                  stars: mode === 'Отзывы' ? stars : 0,
                }),
              'Сохранено в демопрофиле',
            )
          )
            set('')
        }}
      >
        {mode === 'Отзывы' && (
          <div className="row">
            {[1, 2, 3, 4, 5].map((i) => (
              <button type="button" aria-label={i + ' из 5'} onClick={() => rate(i)} key={i}>
                <Star color="orange" fill={i <= stars ? 'orange' : 'none'} />
              </button>
            ))}
          </div>
        )}
        <textarea
          placeholder={mode === 'Отзывы' ? 'Поделитесь впечатлениями' : 'Задайте вопрос о товаре'}
          maxLength={1500}
          value={text}
          onChange={(e) => set(e.target.value)}
          required
        />
        <div>
          <button className="primary">Сохранить</button>
        </div>
      </form>
    </div>
  )
}
export function ProductPage({ p }: { p: Product }) {
  const db = useStore()
  const [tab, setTab] = useState('Описание')
  const [zoom, open] = useState(false)
  const [alt, setAlt] = useState(false)
  const detailId = [1, 6, 5, 3].indexOf(p.photo)
  const picture = alt ? (
    <img className="photo" src={'./media/detail-' + detailId + '.webp'} alt={p.name} />
  ) : (
    <Photo p={p} />
  )
  const [extras, setExtras] = useState<string[]>([])
  const { raw, q, error, set } = useQty(p)
  const variants = p.family ? db.products.filter((x) => x.published && x.family === p.family) : []
  const related = p.related.map((id) => getProduct(db, id)).filter((x) => x?.published)
  const total =
    q && Number.isSafeInteger(q * p.price)
      ? sum([{ sku: p.sku, qty: q, price: p.price }]) +
        extras.reduce((v, id) => v + getProduct(db, id).price, 0)
      : 0
  useEffect(() => {
    update((s) => {
      s.recent = [p.sku, ...s.recent.filter((x) => x !== p.sku)].slice(0, 10)
    })
  }, [p.sku])
  return (
    <>
      <Crumbs title={p.brand} parent={[catalog(p.categories[0]), p.categories[0]]} />
      <h1 className="productTitle">{p.name}</h1>
      <div className="row meta">
        <b>★ {p.rating || '—'}</b>
        <span>Артикул {p.sku}</span>
        <Actions sku={p.sku} />
      </div>
      <section className="detail">
        <div className="album">
          <button
            className={'gallery ' + (alt ? 'zoomed' : '')}
            aria-label="Увеличить фотографию"
            onClick={() => open(true)}
          >
            {picture}
            <Maximize2 />
          </button>
          {detailId >= 0 && (
            <div className="row thumbs">
              <button aria-pressed={!alt} onClick={() => setAlt(false)}>
                <Photo p={p} />
              </button>
              <button aria-pressed={alt} onClick={() => setAlt(true)}>
                <img className="photo" alt="В обстановке" src={'./media/detail-' + detailId + '.webp'} />
              </button>
            </div>
          )}
        </div>
        <div className="stack">
          {variants.length > 0 && (
            <>
              <b>Цвет</b>
              <div className="row">
                {variants.map((v) => (
                  <a
                    key={v.sku}
                    className={'option ' + (p.sku === v.sku ? 'chosen' : '')}
                    href={'#' + linkTo(v.sku)}
                  >
                    {v.option}
                  </a>
                ))}
              </div>
            </>
          )}
          <h3>Характеристики</h3>
          <dl>
            {Object.entries({ Производитель: p.brand, ...p.specs }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {['FPV-5', 'FDM-220'].includes(p.sku) && (
            <>
              <h3>Добавить к комплекту</h3>
              {related.map((extra) => (
                <label className="inline" key={extra.sku}>
                  <input
                    type="checkbox"
                    checked={extras.includes(extra.sku)}
                    disabled={!available(db, extra, -1) && !extras.includes(extra.sku)}
                    onChange={(e) =>
                      setExtras(
                        e.target.checked ? [...extras, extra.sku] : extras.filter((s) => s !== extra.sku),
                      )
                    }
                  />
                  <span>
                    {extra.name}
                    <small>
                      + {money(extra.price)} · {available(db, extra, -1) ? 'Совместимо' : 'Нет в наличии'}
                    </small>
                  </span>
                </label>
              ))}
            </>
          )}
        </div>
        <aside className="panel stack">
          <div className="price">
            {money(p.price)} <small>за 1 {p.unit}</small>
          </div>
          <Stock p={p} />
          {available(db, p, -1) > 0 && (
            <>
              <div className="spread">
                <Quantity p={p} value={raw} change={set} />
                <small>
                  Шаг {quantity(p.step)} {p.unit}
                </small>
              </div>
              {error || q > available(db, p, -1) ? (
                <p className="warn">
                  {error || 'На всех складах доступно ' + quantity(available(db, p, -1)) + ' ' + p.unit}
                </p>
              ) : (
                <div className="spread">
                  <b>Итого</b>
                  <b>{money(total)}</b>
                </div>
              )}
            </>
          )}
          <Buy p={p} raw={raw || ' '} extras={extras} />
          {db.cart.some((l) => l.sku === p.sku) && (
            <a href="#/cart" className="soft">
              Перейти в корзину
            </a>
          )}
          <b>Самовывоз · Москва</b>
          {db.points.map((point, i) => (
            <button
              key={i}
              className="spread stockpoint"
              onClick={() =>
                update(
                  (s) => {
                    s.at = i
                  },
                  'Выбран склад «' + point.name + '»',
                )
              }
            >
              <span>
                {point.name} {db.at === i && <Check size={14} />}
                <small>{point.address}</small>
              </span>
              <b>
                {quantity(available(db, p, i))} {p.unit}
              </b>
            </button>
          ))}
        </aside>
      </section>
      <div className="stack panel">
        <div className="tabs">
          {['Описание', 'Отзывы', 'Вопросы'].map((v) => (
            <button key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>
              {v}
            </button>
          ))}
        </div>
        {tab === 'Описание' ? <p>{p.description}</p> : <Discussion key={tab} mode={tab} p={p} />}
      </div>
      {!!related.length && (
        <section className="shelf">
          <h2>Смотрите также</h2>
          <Cards list={related} />
        </section>
      )}
      {zoom && (
        <Modal title={p.name} close={() => open(false)}>
          {picture}
        </Modal>
      )}
    </>
  )
}
export function Saved({ compare }: { compare: boolean }) {
  const db = useStore()
  const [different, set] = useState(false)
  const list = (compare ? db.compare : db.favorites)
    .map((id) => getProduct(db, id))
    .filter((p) => p.published)
  const title = compare ? 'Сравнение' : 'Избранное'
  const attrs = [...new Set(list.flatMap((p) => Object.keys(p.specs)))]
  return (
    <>
      <Crumbs title={title} />
      <section className="stack">
        <h1>{title}</h1>
        {!list.length ? (
          <Empty
            title={compare ? 'Пока нечего сравнивать' : 'Здесь пока пусто'}
            hint={
              compare
                ? 'Добавьте товары кнопкой с диаграммой в каталоге.'
                : 'Нажмите на сердце в карточке, чтобы сохранить товар.'
            }
          />
        ) : !compare ? (
          <Cards list={list} />
        ) : (
          <>
            <label className="inline">
              <input type="checkbox" checked={different} onChange={(e) => set(e.target.checked)} />
              Только различия
            </label>
            <div className="scroll">
              <table className="compare">
                <thead>
                  <tr>
                    <th>Товар</th>
                    {list.map((p) => (
                      <th key={p.sku}>
                        <button
                          className="icon"
                          title="Убрать"
                          onClick={() => update((s) => toggle(s, 'compare', p.sku))}
                        >
                          <Trash2 />
                        </button>
                        <a href={'#' + linkTo(p.sku)}>
                          <Photo p={p} />
                          {p.name}
                        </a>
                        <p>{money(p.price)}</p>
                        <Buy p={p} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {attrs
                    .filter((k) => !different || new Set(list.map((p) => p.specs[k])).size > 1)
                    .map((k) => (
                      <tr key={k}>
                        <td>{k}</td>
                        {list.map((p) => (
                          <td key={p.sku}>{p.specs[k] ?? 'Нет данных'}</td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  )
}
