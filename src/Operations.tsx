import { kind } from './facets'
import { Production } from './Production'
import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { sections, type Product, search } from './catalog'
import {
  applyPrices,
  occupied,
  available,
  completed,
  dateText,
  getProduct,
  log,
  money,
  parseQty,
  quantity,
  reserved,
  status,
  transact,
  type Store,
} from './commerce'
import { linkTo, update, useStore } from './store'
import { Crumbs, Empty, Modal, Photo } from './ui'

function Fulfil({ at, q }: { at: number; q: string }) {
  const db = useStore()
  const orders = db.orders.filter((o) => o.id.includes(q) && o.groups.some((g) => g.at === at))
  return orders.length ? (
    <>
      {orders.map((o) => {
        const group = o.groups.find((g) => g.at === at)!
        const act = (op: 'pay' | 'ready' | 'issue') =>
          update((s) => transact(s, o.id, op, at), 'Статус заказа обновлён')
        return (
          <article className="panel stack" key={o.id}>
            <div className="spread">
              <a className="textlink" href={'#/order/' + o.id}>
                № {o.id}
              </a>
              <b>{status(o)}</b>
            </div>
            <small>
              {dateText(o.date)} · {o.company || o.buyer} · {o.pay}
            </small>
            {group.lines.map((l) => (
              <div key={l.sku} className="spread">
                <span>
                  {l.name}
                  <small>{l.sku}</small>
                </span>
                <b>
                  {quantity(l.qty)} {l.unit}
                </b>
              </div>
            ))}
            <p>
              Весь заказ · {money(o.total)} · {o.paid ? 'Оплачен · чек K-' + o.id : 'Не оплачен'}
            </p>
            {!o.cancelled && !group.issued && (
              <div className="row">
                {!group.ready && (
                  <button className="soft" onClick={() => act('ready')}>
                    Отметить готовность
                  </button>
                )}
                {!o.paid && (
                  <button className="soft" onClick={() => act('pay')}>
                    Принять тестовую оплату
                  </button>
                )}
                <button className="primary" disabled={!group.ready || !o.paid} onClick={() => act('issue')}>
                  Выдать заказ
                </button>
              </div>
            )}
            {group.issued && <b>На этой точке выдано</b>}
            {o.claim && (
              <div className="callout">
                <p>Возврат · {o.claim}</p>
                {o.claim.startsWith('На проверке') && (
                  <button
                    className="textlink"
                    onClick={() =>
                      update((s) => {
                        s.orders.find((x) => x.id === o.id)!.claim =
                          'Принято на рассмотрение · ' + o.claim!.slice(14)
                        log(s, 'Проверка возврата ' + o.id, 'Кладовщик')
                      })
                    }
                  >
                    Принять на рассмотрение
                  </button>
                )}
              </div>
            )}
          </article>
        )
      })}
    </>
  ) : (
    <Empty title="На этой точке нет заказов" hint="Проверьте выбранный склад или оформите тестовый заказ." />
  )
}

function Movement({ p, at, done }: { p: Product; at: number; done: () => void }) {
  const db = useStore()
  const [op, set] = useState('Приёмка')
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        if (
          update(
            (s) => {
              const item = getProduct(s, p.sku)
              const qty =
                String(f.get('qty')) === '0' && op === 'Инвентаризация'
                  ? 0
                  : parseQty(String(f.get('qty')), item)
              const prev = item.stock[at]
              const next = op === 'Инвентаризация' ? qty : op === 'Приёмка' ? prev + qty : prev - qty
              if (next < reserved(s, p.sku, at)) throw Error('Нельзя списать больше доступного остатка')
              item.stock[at] = next
              log(
                s,
                [
                  op,
                  p.sku,
                  quantity(prev) + ' → ' + quantity(next),
                  f.get('reason'),
                  f.get('cell'),
                  op === 'Приёмка' ? 'Закупка ' + f.get('cost') + ' ₽' : '',
                ].join(' · '),
                'Кладовщик ' + s.points[at].id,
              )
            },
            db.alerts.includes(p.sku) && op === 'Приёмка'
              ? 'Поступил товар по подписке · ' + p.sku
              : 'Остаток обновлён',
          )
        )
          done()
      }}
    >
      <b>
        {p.name} · {db.points[at].name}
      </b>
      <label>
        Операция
        <select value={op} onChange={(e) => set(e.target.value)}>
          {['Приёмка', 'Списание', 'Инвентаризация'].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        {op === 'Инвентаризация' ? 'Фактический остаток' : 'Количество'}, {p.unit}
        <input required name="qty" inputMode="decimal" />
      </label>
      <label>
        {op === 'Приёмка' ? 'Партия' : 'Основание'}
        <input name="reason" required />
      </label>
      <label>
        Ячейка
        <input name="cell" required />
      </label>
      {op === 'Приёмка' && (
        <label>
          Закупочная цена за единицу, ₽<input type="number" step=".01" min="0" name="cost" required />
        </label>
      )}
      <button className="primary">Провести</button>
    </form>
  )
}
function Editor({ p, done }: { p?: Product; done: () => void }) {
  const [photo, choose] = useState(p?.photo ?? 0)
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget),
          v = (k: string) => String(f.get(k) || '').trim()
        if (
          update((s) => {
            const sku = p?.sku ?? v('sku')
            if (!p && getProduct(s, sku)) throw Error('Артикул уже используется')
            const categories = [
              ...new Set(
                v('categories')
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean),
              ),
            ]
            if (!categories.length || !v('name') || !v('brand'))
              throw Error('Заполните название, производителя и категории')
            const specs = Object.fromEntries(
              v('specs')
                .split('\n')
                .filter(Boolean)
                .map((line) => {
                  const [key, ...value] = line.split('=')
                  if (!key.trim() || !value.join('=').trim())
                    throw Error('Формат свойства — название = значение')
                  return [key.trim(), value.join('=').trim()]
                }),
            )
            const data = {
              volume: Number(v('volume')),
              sku,
              name: v('name'),
              brand: v('brand'),
              photo,
              price: Math.round(+v('price') * 100),
              categories,
              group: v('group'),
              description: v('description'),
              specs,
              published: f.has('published'),
              unit: v('unit'),
              step: v('unit') === 'шт.' ? 10 : 1,
            }
            if (data.price % 10 && data.step === 1)
              throw Error('Для дробных товаров укажите цену, кратную 10 копейкам')
            if (p) Object.assign(getProduct(s, sku), data)
            else s.products.push({ ...data, stock: s.points.map(() => 0), rating: 0, related: [] })
            log(
              s,
              sku +
                ' · ' +
                data.name +
                ' · ' +
                money(data.price) +
                (data.published ? ' · опубликован' : ' · скрыт'),
              'Менеджер каталога',
            )
          }, 'Карточка сохранена')
        )
          done()
      }}
    >
      <label>
        Название
        <input name="name" required maxLength={100} defaultValue={p?.name} />
      </label>
      <div className="pair">
        <label>
          Артикул
          <input
            name="sku"
            required
            pattern="[A-Za-z0-9_][A-Za-z0-9_\-]*"
            maxLength={40}
            readOnly={!!p}
            defaultValue={p?.sku}
          />
        </label>
        <label>
          Производитель
          <input name="brand" required defaultValue={p?.brand} />
        </label>
      </div>
      <label>
        Категории через запятую
        <input name="categories" required defaultValue={p?.categories.join(', ')} list="categories" />
      </label>
      <label>
        Подкатегория
        <input name="group" defaultValue={p ? kind(p) : ''} />
      </label>
      <datalist id="categories">
        {sections.map(([c]) => (
          <option key={c}>{c}</option>
        ))}
      </datalist>
      <div className="pair">
        <label>
          Цена, ₽
          <input
            name="price"
            type="number"
            step=".01"
            min=".01"
            max="10000000"
            required
            defaultValue={p && p.price / 100}
          />
        </label>
        <label>
          Единица
          <select name="unit" defaultValue={p?.unit}>
            {(p ? [p.unit] : ['шт.', 'м', 'кг']).map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Объём на единицу, л
        <input name="volume" type="number" min=".001" step=".001" defaultValue={p?.volume} required />
      </label>
      <label>
        Характеристики, по одной на строку
        <textarea
          name="specs"
          placeholder="Диаметр = 1,75 мм"
          defaultValue={Object.entries(p?.specs ?? {})
            .map(([k, v]) => k + ' = ' + v)
            .join('\n')}
        />
      </label>
      <label>
        Описание
        <textarea name="description" defaultValue={p?.description} />
      </label>
      <b>Фото из демокаталога</b>
      <div className="photos">
        {Array.from({ length: 16 }, (_, i) => (
          <button type="button" className={photo === i ? 'chosen' : ''} key={i} onClick={() => choose(i)}>
            <Photo p={{ photo: i, name: 'Фото ' + (i + 1) }} />
          </button>
        ))}
      </div>
      <label className="inline">
        <input name="published" type="checkbox" defaultChecked={p?.published ?? true} />
        Показывать на витрине
      </label>
      <button className="primary">Сохранить товар</button>
    </form>
  )
}
function PriceEdit({ list, done }: { list: Product[]; done: () => void }) {
  const [unit, set] = useState('%'),
    [amount, change] = useState('5')
  const next = (p: Product) =>
    Math.round(unit === '%' ? p.price * (1 + Number(amount) / 100) : Number(amount) * 100)
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const str = String(new FormData(e.currentTarget).get('date'))
        const time = str ? new Date(str).getTime() : Date.now()
        if (
          update((s) => {
            for (const p of list) {
              const price = next(p)
              if (!Number.isSafeInteger(price) || price < 1 || price > 1000000000 || (price * p.step) % 10)
                throw Error('Проверьте цену и шаг у ' + p.sku)
              s.changes.push({ sku: p.sku, price, time })
            }
            applyPrices(s, Date.now())
          }, 'Изменения сохранены')
        )
          done()
      }}
    >
      <div className="pair">
        <label>
          Изменение
          <select value={unit} onChange={(e) => set(e.target.value)}>
            <option value="%">На процент</option>
            <option value="₽">Новая цена, ₽</option>
          </select>
        </label>
        <label>
          Значение, {unit}
          <input type="number" step=".01" value={amount} onChange={(e) => change(e.target.value)} required />
        </label>
      </div>
      <label>
        Время на устройстве · пусто для применения сразу
        <input name="date" type="datetime-local" />
      </label>
      {list.map((p) => (
        <div className="spread" key={p.sku}>
          {p.sku}
          <b>
            {money(p.price)} → {money(next(p))}
          </b>
        </div>
      ))}
      <button className="primary">Подтвердить для {list.length} поз.</button>
    </form>
  )
}
function Inventory({ at, q, catalog }: { at: number; q: string; catalog: boolean }) {
  const db = useStore(),
    rows = search(db.products, q)
  const [edit, show] = useState<Product | 'new' | 'prices'>()
  const [chosen, set] = useState<string[]>([])
  const done = () => show(undefined)
  const priceList = rows.filter((p) => chosen.includes(p.sku))
  return (
    <>
      {!catalog && (
        <div className="panel stack">
          <div className="spread">
            <b>Загрузка склада</b>
            <span>
              {Number(occupied(db, at).toFixed(3))} из {db.points[at].capacity} л
            </span>
          </div>
          <progress value={occupied(db, at)} max={db.points[at].capacity} />
          {occupied(db, at) > db.points[at].capacity && (
            <p className="warn">Вместимость превышена. Проверьте ячейки и фактические объёмы.</p>
          )}
        </div>
      )}
      {catalog && (
        <div className="row">
          <button className="primary" onClick={() => show('new')}>
            <Plus />
            Добавить товар
          </button>
          <button className="soft" disabled={!priceList.length} onClick={() => show('prices')}>
            Цены · {priceList.length}
          </button>
          <button className="textlink" onClick={() => set(priceList.length ? [] : rows.map((p) => p.sku))}>
            {priceList.length ? 'Снять выбор' : 'Выбрать все'}
          </button>
        </div>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Товар</th>
              {catalog ? (
                <>
                  <th>Статус</th>
                  <th>Цена</th>
                </>
              ) : (
                <>
                  <th>Физически</th>
                  <th>Резерв</th>
                  <th>Доступно</th>
                </>
              )}
              <th>Действие</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.sku}>
                <td>
                  <div className="inline">
                    {catalog && (
                      <input
                        type="checkbox"
                        aria-label={p.sku}
                        checked={chosen.includes(p.sku)}
                        onChange={(e) =>
                          set(e.target.checked ? [...chosen, p.sku] : chosen.filter((x) => x !== p.sku))
                        }
                      />
                    )}
                    <a href={'#' + linkTo(p.sku)}>
                      {p.name}
                      <small>
                        {p.sku} · {p.unit}
                      </small>
                    </a>
                  </div>
                </td>
                {catalog ? (
                  <>
                    <td>{p.published ? 'На сайте' : 'Скрыт'}</td>
                    <td>{money(p.price)}</td>
                  </>
                ) : (
                  <>
                    <td>{quantity(p.stock[at])}</td>
                    <td>{quantity(reserved(db, p.sku, at))}</td>
                    <td>{quantity(available(db, p, at))}</td>
                  </>
                )}
                <td>
                  <button className="soft" onClick={() => show(p)}>
                    {catalog ? 'Изменить' : 'Движение'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>Нет совпадений</p>}
      {catalog &&
        db.changes.map((c, i) => (
          <div className="spread" key={i}>
            <span>
              {c.sku} · {money(c.price)} · {new Date(c.time).toLocaleString('ru-RU')}
            </span>
            <button
              className="textlink"
              onClick={() =>
                update((s) => {
                  s.changes = s.changes.filter((x) => x.time !== c.time || x.sku !== c.sku)
                })
              }
            >
              Снять
            </button>
          </div>
        ))}
      {edit && (
        <Modal
          title={edit === 'prices' ? 'Изменение цен' : catalog ? 'Карточка товара' : 'Складская операция'}
          close={done}
        >
          {edit === 'prices' ? (
            <PriceEdit list={priceList} done={done} />
          ) : catalog || edit === 'new' ? (
            <Editor p={edit === 'new' ? undefined : edit} done={done} />
          ) : (
            <Movement at={at} p={edit} done={done} />
          )}
        </Modal>
      )}
    </>
  )
}
function Settings({ at, select }: { at: number; select: (i: number) => void }) {
  const db = useStore(),
    d = db.points[at]
  return (
    <form
      className="panel stack"
      key={at}
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        update((s) => {
          const pt = s.points[at]
          pt.name = String(f.get('name'))
          pt.address = String(f.get('address'))
          pt.hours = String(f.get('hours'))
          pt.capacity = Number(f.get('capacity'))
          s.days = Number(f.get('days'))
          log(s, 'Изменены настройки ' + pt.id, 'Администратор')
        }, 'Настройки сохранены')
      }}
    >
      <label>
        Название
        <input name="name" required defaultValue={d.name} />
      </label>
      <label>
        Адрес
        <input name="address" required defaultValue={d.address} />
      </label>
      <label>
        Часы работы
        <input name="hours" required defaultValue={d.hours} />
      </label>
      <label>
        Вместимость, л<input type="number" name="capacity" min="1" defaultValue={d.capacity} required />
      </label>
      <label>
        Тестовый срок резерва в днях · только для новых заказов
        <input
          type="number"
          min="1"
          max="3650"
          name="days"
          placeholder="Не задан"
          defaultValue={db.days || ''}
        />
      </label>
      <small>Пустое поле оставляет срок открытым. Автоматическое снятие отключено до согласования D02.</small>
      <button className="primary">Сохранить настройки</button>
      <button
        type="button"
        className="soft"
        onClick={() => {
          const index = db.points.length
          if (
            update((s) => {
              const id = 'W' + (index + 1)
              s.points.push({
                id,
                name: 'Склад ' + id,
                address: 'Демоадрес ' + id,
                hours: '09:00 – 18:00',
                capacity: 1000,
              })
              for (const p of s.products) p.stock.push(0)
              log(s, 'Создан склад ' + id, 'Администратор')
            }, 'Укажите данные нового склада')
          )
            select(index)
        }}
      >
        Добавить тестовый склад
      </button>
    </form>
  )
}
function Report({ db }: { db: Store }) {
  const sales = db.orders.filter(completed)
  const total = sales.reduce((s, o) => s + o.total, 0)
  const paid = db.orders.filter((o) => o.paid).length
  const counts = [
    ['Заказы', db.orders.length],
    ['Оплата и чек', paid],
    ['Выдано', sales.length],
  ]
  return (
    <>
      <div className="metrics">
        {[
          ['Выручка', money(total)],
          ['Выкуплено', sales.length],
          ['Средний чек', money(Math.round(total / (sales.length || 1)))],
        ].map(([label, n]) => (
          <div key={label} className="panel">
            <small>{label}</small>
            <h2>{n}</h2>
          </div>
        ))}
      </div>
      <div className="panel stack">
        <h3>От оформления до выдачи</h3>
        {counts.map(([name, count]) => (
          <div key={name}>
            <div className="spread">
              {name}
              <b>{count}</b>
            </div>
            <progress value={+count} max={db.orders.length || 1} />
          </div>
        ))}
        <small>
          Только тестовые заказы этого браузера. Выручка учитывает полностью выданные заказы один раз.
        </small>
      </div>
      <h3>Продажи</h3>
      {sales.map((o) => (
        <div className="panel spread" key={o.id}>
          <span>
            № {o.id} · P-{o.id} · K-{o.id}
          </span>
          <b>{money(o.total)}</b>
        </div>
      ))}
      {!sales.length && <p>Нет завершённых продаж.</p>}
    </>
  )
}
function Support() {
  const db = useStore()
  return db.notes.length ? (
    <>
      {db.notes.map((n, i) => (
        <form
          key={i}
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            update((s) => {
              s.notes[i].answer = String(f.get('answer'))
              log(s, 'Ответ · ' + n.sku, 'Поддержка')
            }, 'Ответ сохранён')
          }}
        >
          <b>
            {n.sku} · {n.type}
          </b>
          <p>{n.text}</p>
          <label>
            Ответ
            <textarea required name="answer" defaultValue={n.answer} />
          </label>
          <button className="soft">Ответить</button>
        </form>
      ))}
    </>
  ) : (
    <p>Нет обращений.</p>
  )
}
const tabs = [
  ['orders', 'Заказы и выдача'],
  ['stock', 'Остатки'],
  ['catalog', 'Товары и цены'],
  ['production', 'Производство'],
  ['support', 'Обращения'],
  ['report', 'Аналитика'],
  ['journal', 'Журнал'],
  ['settings', 'Настройки'],
]
export default function Operations({ tab }: { tab: string }) {
  const db = useStore()
  const [at, select] = useState(0),
    [q, set] = useState('')
  const point = ['orders', 'stock', 'settings', 'production'].includes(tab)
  return (
    <>
      <Crumbs title="Сотрудникам" />
      <h1>Панель сотрудника</h1>
      <div className="listing">
        <nav className="side stack">
          {tabs.map(([id, name]) => (
            <a
              href={'#/ops/' + id}
              key={id}
              onClick={() => set('')}
              aria-current={tab === id ? 'page' : undefined}
            >
              {name}
            </a>
          ))}
        </nav>
        <section className="stack">
          <div className="spread">
            <h2>{tabs.find((a) => a[0] === tab)?.[1]}</h2>
          </div>
          <small>Деморежим · имитация операций без реальных платежей, документов и сообщений.</small>
          {point && (
            <label>
              Рабочий склад
              <select value={at} onChange={(e) => select(+e.target.value)}>
                {db.points.map((d, i) => (
                  <option key={d.id} value={i}>
                    {d.id} · {d.name} · {d.address}
                  </option>
                ))}
              </select>
            </label>
          )}
          {['stock', 'orders', 'catalog', 'journal'].includes(tab) && (
            <div className="inline">
              <Search />
              <input
                placeholder={
                  tab === 'orders'
                    ? 'Номер заказа'
                    : tab === 'journal'
                      ? 'Склад, операция или артикул'
                      : 'Поиск по товарам'
                }
                value={q}
                onChange={(e) => set(e.target.value)}
              />
            </div>
          )}
          {tab === 'production' ? (
            <Production at={at} />
          ) : tab === 'orders' ? (
            <Fulfil at={at} q={q} />
          ) : tab === 'catalog' || tab === 'stock' ? (
            <Inventory key={tab + at} at={at} q={q} catalog={tab === 'catalog'} />
          ) : tab === 'report' ? (
            <Report db={db} />
          ) : tab === 'settings' ? (
            <Settings at={at} select={select} />
          ) : tab === 'support' ? (
            <Support />
          ) : (
            <>
              {!db.log.length && <p>Операций пока нет.</p>}
              {db.log
                .filter((l) => (l.action + l.role).toLowerCase().includes(q.toLowerCase()))
                .map((l, i) => (
                  <div className="panel" key={i}>
                    <small>
                      {l.time} · {l.role}
                    </small>
                    {l.action}
                  </div>
                ))}
            </>
          )}
        </section>
      </div>
    </>
  )
}
