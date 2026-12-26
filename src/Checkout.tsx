import { useQty } from './controls'
import { useState } from 'react'
import { Trash2, MapPin, Check, ArrowRight } from 'lucide-react'
import {
  available,
  getProduct,
  money,
  quantity,
  plan,
  sum,
  checkout,
  day,
  dateText,
  put,
  transact,
  status,
  completed,
  log,
  type Order,
  type CartLine,
} from './commerce'
import { useStore, go, linkTo, update } from './store'
import { Crumbs, Empty, Photo, Quantity, Modal, DepotSelect } from './ui'

function Line({ line, onError }: { line: CartLine; onError: (error: boolean) => void }) {
  const db = useStore(),
    p = getProduct(db, line.sku)
  const { raw, set, error } = useQty(p, line.qty)
  const [message, warn] = useState('')
  function change(v: string) {
    set(v)
    const clean = v.replace(',', '.')
    const qty = Math.round(Number(clean) * 10)
    const valid =
      /^\d+([.]\d0*)?$/.test(clean) && qty % p.step === 0 && qty >= p.step && qty <= available(db, p, -1)
    const ok = valid && update((s) => put(s, p.sku, qty, true))
    onError(!ok)
    warn(
      ok
        ? ''
        : 'На всех складах доступно ' + quantity(available(db, p, -1)) + ' ' + p.unit + '. Проверьте ввод.',
    )
  }
  return (
    <div className="cartline">
      <a href={'#' + linkTo(p.sku)}>
        <Photo p={p} />
      </a>
      <div>
        <a href={'#' + linkTo(p.sku)}>
          <b>{p.name}</b>
        </a>
        <small>
          {money(p.price)} / {p.unit} · шаг {quantity(p.step)}
        </small>
        {p.price !== line.price && <small className="warn">Было {money(line.price)}</small>}
      </div>
      <Quantity p={p} value={raw} change={change} />
      <b>{message || error ? '—' : money(sum([line]))}</b>
      <button
        aria-label={'Удалить ' + p.name}
        className="icon"
        onClick={() => {
          update((s) => {
            s.cart = s.cart.filter((l) => l.sku !== line.sku)
            s.request = undefined
          })
          onError(false)
        }}
      >
        <Trash2 />
      </button>
      {(message || error) && <p className="warn">{error || message}</p>}
    </div>
  )
}
const methods = ['Карта онлайн', 'СБП', 'Карта при получении', 'Наличные при получении']
export function Basket({ confirm }: { confirm: boolean }) {
  const db = useStore()
  const [date, setDate] = useState(day(1))
  const [pay, setPay] = useState(location.hash.endsWith('?org=1') ? 'По счёту' : methods[0])
  const [company, business] = useState(location.hash.endsWith('?org=1'))
  const [consent, setConsent] = useState('')
  const [select, show] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [id] = useState(() => Date.now().toString().slice(-9) + Math.floor(Math.random() * 10))
  const title = confirm ? 'Оформление заказа' : 'Корзина'
  if (!db.cart.length)
    return (
      <>
        <Crumbs title={title} />
        <Empty
          title="Корзина пуста"
          hint="Добавьте товары из каталога, чтобы выбрать дату и место самовывоза."
        />
      </>
    )
  const prices = db.cart.some((l) => getProduct(db, l.sku).price !== l.price)
  let groups: ReturnType<typeof plan> = []
  let conflict = ''
  try {
    groups = plan(db)
  } catch (e) {
    conflict = (e as Error).message
  }
  const preview = JSON.stringify(groups)
  const total = sum(db.cart)
  const notice = groups.length > 1 || (db.at >= 0 && groups[0] && groups[0].at !== db.at)
  const requires = company && total > db.org.limit
  const request = db.request?.company === db.org.name && db.request.plan === preview ? db.request.status : ''
  const invalid = !!(conflict || errors.length)
  const needsApproval = requires && request !== 'Согласовано'
  function submit() {
    if (!confirm) return go('/checkout')
    if (needsApproval) {
      if (!request)
        update((s) => {
          s.request = { company: s.org.name, rows: s.cart, status: 'На согласовании', plan: preview }
          log(s, 'Закупка отправлена на согласование')
        })
      go('/business')
      return
    }
    const ok = update((s) => {
      checkout(s, {
        id,
        pay,
        date,
        company: company ? s.org.name : '',
        preview,
        consent: consent === preview,
      })
    })
    if (ok) go('/order/' + id)
  }
  return (
    <>
      <Crumbs title={title} parent={confirm ? ['/cart', 'Корзина'] : undefined} />
      <h1>{title}</h1>
      <div className="flow">
        <div className="stack">
          {confirm ? (
            <section className="panel stack">
              <h3>Получатель</h3>
              <div className="row">
                {['Частное лицо', 'Организация'].map((l, i) => (
                  <button
                    className={'option ' + (company === !!i ? 'chosen' : '')}
                    onClick={() => {
                      business(!!i)
                      setPay(i ? 'По счёту' : methods[0])
                    }}
                    key={i}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <div className="spread">
                <div>
                  <b>{company ? db.org.name : db.customer.name}</b>
                  <small>{company ? 'ИНН ' + db.org.inn : db.customer.email}</small>
                </div>
                <a className="textlink" href={company ? '#/business' : '#/account/profile'}>
                  Изменить
                </a>
              </div>
              {company && (
                <p>
                  Лимит закупки без согласования — {money(db.org.limit)}.{' '}
                  {requires && (request || 'Потребуется согласование.')}
                </p>
              )}
            </section>
          ) : (
            <div className="panel lines">
              {db.cart.map((l) => (
                <Line
                  line={l}
                  key={l.sku}
                  onError={(bad) =>
                    setErrors((prev) => (bad ? [...prev, l.sku] : prev.filter((x) => x !== l.sku)))
                  }
                />
              ))}
            </div>
          )}
          <section className="panel stack">
            <div className="spread">
              <h3>Самовывоз</h3>
              <button className="textlink" onClick={() => show(true)}>
                <MapPin />
                {db.points[db.at]?.name ?? 'Все склады'}
              </button>
            </div>
            {invalid ? (
              <p className="warn">{conflict || 'Проверьте количество в корзине.'}</p>
            ) : (
              <>
                {notice && (
                  <p className="callout">
                    {groups.length > 1
                      ? 'Чтобы забрать весь заказ, нужно посетить ' +
                        groups.length +
                        (groups.length < 5 ? ' склада.' : ' складов.')
                      : 'Выбранной позиции нет на вашем складе. Проверьте новый адрес.'}{' '}
                    Перемещения между точками нет.
                  </p>
                )}
                {groups.map((g) => (
                  <div key={g.at} className="group stack">
                    <div>
                      <b>
                        {db.points[g.at].name} · {db.points[g.at].address}
                      </b>
                      <small>Москва · {db.points[g.at].hours}</small>
                    </div>
                    {g.lines.map((l) => (
                      <div className="spread" key={l.sku}>
                        <span>{l.name}</span>
                        <b>
                          {quantity(l.qty)} {l.unit}
                        </b>
                      </div>
                    ))}
                  </div>
                ))}
                {confirm && (
                  <label>
                    Дата получения для всех точек
                    <input
                      type="date"
                      min={day()}
                      max={db.days ? day(db.days) : undefined}
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </label>
                )}
                {confirm && notice && (
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={consent === preview}
                      onChange={(e) => setConsent(e.target.checked ? preview : '')}
                    />
                    Подтверждаю адреса самовывоза и количество поездок
                  </label>
                )}
              </>
            )}
            {prices && !confirm && (
              <button
                className="soft"
                onClick={() =>
                  update((s) => {
                    for (const l of s.cart) l.price = getProduct(s, l.sku).price
                    s.request = undefined
                  })
                }
              >
                Принять новые цены
              </button>
            )}
          </section>
          {confirm && (
            <section className="panel stack">
              <h3>Способ оплаты</h3>
              {(company ? ['По счёту', ...methods] : methods).map((m) => (
                <label key={m} className={'inline option ' + (m === pay ? 'chosen' : '')}>
                  <input name="payment" type="radio" checked={m === pay} onChange={() => setPay(m)} />
                  {m}
                </label>
              ))}
            </section>
          )}
        </div>
        <aside className="panel stack summary">
          <h3>Ваш заказ</h3>
          {db.cart.map((l) => (
            <div className="spread" key={l.sku}>
              <span>
                {quantity(l.qty)} {getProduct(db, l.sku).unit} × {money(l.price)}
              </span>
              <b>{money(sum([l]))}</b>
            </div>
          ))}
          <div className="spread">
            <span>Поездок на склад</span>
            <b>{invalid ? '—' : groups.length}</b>
          </div>
          {confirm && date && <b>{dateText(date)}</b>}
          <div className="spread price">
            <span>Итого</span>
            {invalid ? '—' : money(total)}
          </div>
          <button
            className="primary"
            disabled={invalid || !!(confirm && (!date || date < day() || (notice && consent !== preview)))}
            onClick={submit}
          >
            {!confirm
              ? 'К оформлению'
              : needsApproval
                ? request
                  ? 'Проверить согласование'
                  : 'На согласование'
                : 'Подтвердить заказ'}
            <ArrowRight />
          </button>
          <small>Деморежим. Заказы хранятся в этом браузере. Деньги не списываются.</small>
          <a className="textlink" href={confirm ? '#/cart' : '#/catalog'}>
            {confirm ? 'Изменить корзину' : 'Продолжить покупки'}
          </a>
        </aside>
      </div>
      {select && (
        <Modal
          title="Склад самовывоза"
          close={() => {
            show(false)
          }}
        >
          <DepotSelect
            done={() => {
              setConsent('')
              show(false)
            }}
          />
        </Modal>
      )}
    </>
  )
}
export function Orders({ orders }: { orders: Order[] }) {
  return orders.length ? (
    <div className="stack">
      {orders.map((o) => (
        <a href={'#/order/' + o.id} key={o.id} className="panel spread">
          <span>
            <b>№ {o.id}</b>
            <small>
              {dateText(o.created)} · {status(o)} · {o.paid ? 'Оплачен' : 'Не оплачен'}
            </small>
          </span>
          <b>{money(o.total)}</b>
        </a>
      ))}
    </div>
  ) : (
    <Empty title="Здесь пока нет заказов" />
  )
}
export function OrderPage({ order: o }: { order: Order }) {
  const db = useStore()
  const [modal, open] = useState('')
  const [reason, setReason] = useState('')
  const online = methods.slice(0, 2).includes(o.pay)
  function repeat() {
    if (
      update((s) => {
        for (const g of o.groups) for (const l of g.lines) put(s, l.sku, l.qty)
      })
    )
      go('/cart')
  }
  return (
    <>
      <Crumbs title="Заказ" parent={['/account', 'Мои заказы']} />
      <h1>Заказ № {o.id}</h1>
      <div className="flow">
        <div className="stack">
          <div className="callout">
            <b>
              {status(o)} · {o.company || o.buyer}
            </b>
            <p>
              {o.cancelled
                ? 'Резерв снят.'
                : completed(o)
                  ? 'Заказ получен. Спасибо за покупку!'
                  : o.groups.every((g) => g.ready)
                    ? 'Покажите номер заказа сотруднику склада.'
                    : 'Дождитесь готовности перед поездкой. Статус каждой точки указан ниже.'}
            </p>
          </div>
          {o.groups.map((g) => (
            <div className="panel stack" key={g.at}>
              <div>
                <h3>
                  {db.points[g.at].name} · {db.points[g.at].address}
                </h3>
                <small>
                  {dateText(o.date)} · {db.points[g.at].hours} ·{' '}
                  {o.cancelled ? 'Отмена' : g.issued ? 'Выдано' : g.ready ? 'Готово' : 'Собирается'}
                </small>
              </div>
              {g.lines.map((l) => (
                <div className="orderRow" key={l.sku}>
                  <Photo p={l} />
                  <a href={'#' + linkTo(l.sku)}>
                    {l.name}
                    <small>
                      {quantity(l.qty)} {l.unit} × {money(l.price)}
                    </small>
                  </a>
                  <b>{money(sum([l]))}</b>
                </div>
              ))}
            </div>
          ))}
          {!completed(o) && !o.cancelled && (
            <p>
              {o.deadline
                ? 'Тестовый резерв до ' + dateText(o.deadline)
                : 'Срок резерва на этом стенде не задан.'}
            </p>
          )}
        </div>
        <aside className="panel stack summary">
          <h3>
            {o.paid ? 'Оплачено' : 'Сумма заказа'} · {money(o.total)}
          </h3>
          <p>{o.pay}</p>
          {o.paid && (
            <button className="soft" onClick={() => open('Тестовый чек')}>
              Чек K-{o.id}
            </button>
          )}
          {o.company && (
            <button className="soft" onClick={() => open('Счёт на оплату')}>
              Счёт № {o.id}
            </button>
          )}
          {!o.cancelled && !o.paid && (
            <>
              {online && (
                <button className="primary" onClick={() => open('Тестовая оплата')}>
                  Оплатить · {money(o.total)}
                </button>
              )}
              <button className="danger" onClick={() => open('Отменить заказ?')}>
                Отменить заказ
              </button>
            </>
          )}
          <button className="soft" onClick={repeat}>
            Повторить заказ
          </button>
          {completed(o) &&
            (o.claim ? (
              <p>Возврат · {o.claim}</p>
            ) : (
              <button className="soft" onClick={() => open('Заявка на возврат')}>
                Оформить возврат
              </button>
            ))}
          <a className="textlink" href="#/account">
            Мои заказы
          </a>
          <small>Демонстрационный заказ. Оплату, сборку и выдачу можно провести в панели сотрудника.</small>
        </aside>
      </div>
      {modal && (
        <Modal title={modal} close={() => open('')}>
          <div className="stack">
            <p>
              Заказ № {o.id} · {o.pay}
            </p>
            <h3>{money(o.total)}</h3>
            {modal === 'Тестовая оплата' || modal === 'Отменить заказ?' ? (
              <>
                <p>
                  {modal === 'Тестовая оплата'
                    ? 'Тестовое подтверждение без списания денег.'
                    : 'Товары вернутся в доступный остаток.'}
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    if (update((s) => transact(s, o.id, modal === 'Тестовая оплата' ? 'pay' : 'cancel')))
                      open('')
                  }}
                >
                  <Check />
                  Подтвердить
                </button>
              </>
            ) : modal === 'Заявка на возврат' ? (
              <>
                <label>
                  Позиции, количество и причина
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
                <button
                  className="primary"
                  disabled={!reason.trim()}
                  onClick={() => {
                    update((s) => {
                      s.orders.find((x) => x.id === o.id)!.claim = 'На проверке · ' + reason
                      log(s, 'Возврат № ' + o.id)
                    })
                    open('')
                  }}
                >
                  Отправить
                </button>
              </>
            ) : (
              <>
                <p>{o.company || o.buyer}</p>
                {o.groups.flatMap((g) =>
                  g.lines.map((l) => (
                    <p key={g.at + l.sku}>
                      {l.name} · {quantity(l.qty)} {l.unit} · {money(sum([l]))}
                    </p>
                  )),
                )}
                <small>Образец. Не является платёжным документом.</small>
                <button className="secondary" onClick={() => window.print()}>
                  Печать
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
