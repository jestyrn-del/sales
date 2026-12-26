import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { getProduct, log, money, sum } from './commerce'
import { go, linkTo, useStore, update } from './store'
import { Cards, Crumbs, Empty, DepotSelect } from './ui'
import { Orders } from './Checkout'

export function Account({ tab }: { tab: string }) {
  const db = useStore()
  const tabs = [
    ['', 'Заказы'],
    ['profile', 'Мои данные'],
    ['recent', 'Вы смотрели'],
    ['notes', 'Отзывы и вопросы'],
    ['alerts', 'Подписки'],
  ]
  const [user, set] = useState(db.customer)
  const selected = (tab === 'recent' ? db.recent : db.alerts)
    .map((id) => getProduct(db, id))
    .filter((p) => p.published)
  return (
    <>
      <Crumbs title="Профиль" />
      <h1>Личный кабинет</h1>
      <div className="listing">
        <nav className="stack side">
          <b>{db.customer.name}</b>
          {tabs.map(([id, label]) => (
            <a aria-current={tab === id ? 'page' : undefined} href={'#/account/' + id} key={id}>
              {label}
            </a>
          ))}
          <a href="#/business">
            Для бизнеса <ArrowRight size={16} />
          </a>
          <a href="#/help">Помощь</a>
        </nav>
        <section className="stack">
          <h2>{tabs.find((x) => x[0] === tab)?.[1]}</h2>
          {tab === 'profile' ? (
            <form
              className="panel stack"
              onSubmit={(e) => {
                e.preventDefault()
                update((s) => {
                  s.customer = user
                }, 'Профиль сохранён')
              }}
            >
              <p className="callout">
                Локальный демопрофиль без авторизации. Используйте вымышленные данные.
              </p>
              <label>
                Имя
                <input
                  value={user.name}
                  maxLength={70}
                  required
                  onChange={(e) => set({ ...user, name: e.target.value })}
                />
              </label>
              <label>
                Электронная почта
                <input
                  type="email"
                  required
                  value={user.email}
                  onChange={(e) => set({ ...user, email: e.target.value })}
                />
              </label>
              <div>
                <button className="primary">Сохранить</button>
              </div>
            </form>
          ) : tab === 'notes' ? (
            db.notes.length ? (
              db.notes.map((n, i) => (
                <div className="panel stack" key={i}>
                  {n.sku ? (
                    <a href={'#' + linkTo(n.sku)}>
                      <b>{getProduct(db, n.sku).name}</b>
                    </a>
                  ) : (
                    <b>Обращение в поддержку</b>
                  )}
                  <p>{n.text}</p>
                  {n.answer && <p>Ответ · {n.answer}</p>}
                </div>
              ))
            ) : (
              <Empty title="Нет отзывов и вопросов" />
            )
          ) : tab === 'recent' || tab === 'alerts' ? (
            selected.length ? (
              <Cards list={selected} />
            ) : (
              <Empty
                title={tab === 'alerts' ? 'Нет подписок на поступление' : 'Вы ещё не открывали товары'}
              />
            )
          ) : (
            <Orders orders={db.orders} />
          )}
          {tab === 'alerts' && <small>Тестовые уведомления о поступлении отображаются в браузере.</small>}
        </section>
      </div>
    </>
  )
}
export function Business() {
  const db = useStore()
  const [org, set] = useState(db.org)
  const req = db.request
  const [role, switchRole] = useState('Закупщик')
  return (
    <>
      <Crumbs title="Для бизнеса" />
      <h1>Закупки организации</h1>
      <div className="flow">
        <div className="stack">
          <p className="callout">
            Тестовый кабинет компании. При оформлении выберите «Организация». Заказ выше лимита сначала
            отправляется на согласование без резерва.
          </p>
          <div className="tabs">
            {['Закупщик', 'Руководитель'].map((r) => (
              <button key={r} aria-pressed={role === r} onClick={() => switchRole(r)}>
                {r}
              </button>
            ))}
          </div>
          <div className="panel stack">
            <h3>Заявка на согласование</h3>
            {req ? (
              <>
                <b>
                  {req.company} · {req.status}
                </b>
                {req.rows.map((l) => (
                  <div className="spread" key={l.sku}>
                    <span>
                      {getProduct(db, l.sku).name} × {l.qty / 10}
                    </span>
                    {money(sum([l]))}
                  </div>
                ))}
                <b>Итого {money(sum(req.rows))}</b>
                {role === 'Руководитель' && req.status === 'На согласовании' ? (
                  <div className="row">
                    {['Согласовано', 'Отклонено'].map((v, i) => (
                      <button
                        key={v}
                        className={i ? 'soft' : 'primary'}
                        onClick={() =>
                          update((s) => {
                            s.request!.status = v
                            log(s, v + ' · ' + req.company, role)
                          })
                        }
                      >
                        {i ? 'Отклонить' : 'Согласовать'}
                      </button>
                    ))}
                  </div>
                ) : req.status === 'Согласовано' ? (
                  <a className="primary" href="#/checkout?org=1">
                    Оформить от компании
                  </a>
                ) : (
                  <p>
                    {req.status === 'Отклонено'
                      ? 'Измените состав корзины и повторите заявку.'
                      : 'Для проверки переключитесь на роль руководителя.'}
                  </p>
                )}
              </>
            ) : (
              <p>
                Нет заявок.{' '}
                <a className="textlink" href="#/catalog">
                  К товарам <ArrowRight />
                </a>
              </p>
            )}
          </div>
          <h3>Заказы и счета</h3>
          <Orders orders={db.orders.filter((o) => o.company === db.org.name)} />
        </div>
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault()
            update((s) => {
              s.org = org
              s.request = undefined
            }, 'Настройки компании сохранены')
          }}
        >
          <h3>Компания</h3>
          <label>
            Название
            <input
              disabled={role === 'Закупщик'}
              required
              maxLength={60}
              value={org.name}
              onChange={(e) => set({ ...org, name: e.target.value })}
            />
          </label>
          <label>
            ИНН
            <input
              disabled={role === 'Закупщик'}
              pattern="[0-9]{10}([0-9]{2})?"
              required
              value={org.inn}
              onChange={(e) => set({ ...org, inn: e.target.value })}
            />
          </label>
          <label>
            Лимит одной закупки, ₽
            <input
              type="number"
              disabled={role === 'Закупщик'}
              required
              min={0}
              value={org.limit / 100}
              onChange={(e) => set({ ...org, limit: Number(e.target.value) * 100 })}
            />
          </label>
          {role === 'Руководитель' ? (
            <button className="primary">Сохранить и сбросить заявку</button>
          ) : (
            <small>Изменения доступны руководителю.</small>
          )}
        </form>
      </div>
    </>
  )
}
export function Help({ pickup }: { pickup: boolean }) {
  const title = pickup ? 'Самовывоз и оплата' : 'Помощь покупателю'
  return (
    <>
      <Crumbs title={title} />
      <h1>{title}</h1>
      <div className="flow">
        <div className="stack panel">
          <h3>Где получить заказ?</h3>
          <DepotSelect />
          <p>
            Выдаём товары только на складе, где они есть в наличии. Дождитесь готовности и покажите номер
            заказа. Если адресов несколько, проверьте каждый в личном кабинете.
          </p>
          <h3>Как оплатить?</h3>
          <p>
            Онлайн картой или через СБП. При самовывозе принимаются наличные и карты. Для организаций доступен
            счёт. Оплата на стенде имитируется.
          </p>
          <h3>Как отменить или вернуть?</h3>
          <p>
            Неоплаченный заказ можно отменить в кабинете. После получения откройте заказ и укажите позиции и
            причину возврата. Сотрудник проверит заявку.
          </p>
          <button className="soft" onClick={() => go('/account')}>
            К моим заказам
          </button>
        </div>
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault()
            const f = e.currentTarget
            const text = String(new FormData(f).get('message'))
            if (
              update(
                (s) => s.notes.unshift({ type: 'Обращение', sku: '', text, stars: 0 }),
                'Обращение сохранено на стенде',
              )
            )
              f.reset()
          }}
        >
          <h3>Задать вопрос</h3>
          <label>
            Сообщение
            <textarea name="message" maxLength={1500} required placeholder="Чем мы можем помочь?" />
          </label>
          <small>Без личных данных. Ответ появится в профиле в разделе «Отзывы и вопросы».</small>
          <button className="primary">Отправить</button>
        </form>
      </div>
    </>
  )
}
