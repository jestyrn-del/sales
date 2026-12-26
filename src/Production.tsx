import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { available, getProduct, parseQty, quantity, money, schedule, progressJob } from './commerce'
import { useStore, update } from './store'
import { Modal } from './ui'

function JobForm({ at, done }: { at: number; done: () => void }) {
  const db = useStore()
  const [parts, set] = useState([{ sku: 'UNO', amount: '1' }])
  function row(sku: string, amount: string, i: number) {
    const item = getProduct(db, sku)
    return (
      <div key={i + sku} className="stack">
        <label>
          {i < 0 ? 'Готовое изделие' : 'Компонент ' + (i + 1)}
          <select
            name="sku"
            defaultValue={sku}
            onChange={(e) => {
              if (i >= 0) set(parts.map((l, n) => (n === i ? { sku: e.target.value, amount: '' } : l)))
            }}
          >
            {db.products.map((p) => (
              <option key={p.sku} value={p.sku}>
                {p.sku} · {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="inline">
          <input
            aria-label="Количество на задание"
            inputMode="decimal"
            name="qty"
            key={sku}
            required
            defaultValue={amount}
            onChange={(e) => {
              if (i >= 0) set(parts.map((l, n) => (n === i ? { ...l, amount: e.target.value } : l)))
            }}
          />
          {i >= 0 && (
            <>
              <small>
                Доступно {quantity(available(db, item, at))} {item.unit}
              </small>
              <button
                type="button"
                className="icon"
                title="Удалить компонент"
                disabled={parts.length === 1}
                onClick={() => set(parts.filter((_, n) => n !== i))}
              >
                <Trash2 />
              </button>
            </>
          )}
        </div>
      </div>
    )
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const qty = form.getAll('qty')
        if (
          update((s) => {
            const [output, ...materials] = form
              .getAll('sku')
              .map((v, i) => ({ sku: String(v), qty: parseQty(String(qty[i]), getProduct(s, String(v))) }))
            schedule(s, { id: String(Date.now()).slice(-8), state: 'План', at, ...output, parts: materials })
          }, 'Компоненты зарезервированы')
        )
          done()
      }}
    >
      {row('ROBOT-4', '1', -1)}
      <small>Укажите общий расход на всё задание. Материалы списываются в начале сборки.</small>
      {parts.map((p, i) => row(p.sku, p.amount, i))}
      <button
        type="button"
        className="soft"
        onClick={() => set([...parts, { sku: 'MOTOR-17', amount: '1' }])}
      >
        Добавить компонент
      </button>
      <button className="primary">Зарезервировать материалы</button>
    </form>
  )
}
export function Production({ at }: { at: number }) {
  const db = useStore()
  const [open, show] = useState(false)
  const jobs = db.jobs.filter((j) => j.at === at)
  return (
    <>
      <p className="callout">
        Сборка выполняется отдельно от склада. В деморежиме материалы списываются с выбранной точки, туда же
        поступает проверенное изделие.
      </p>
      <div>
        <button className="primary" onClick={() => show(true)}>
          <Plus />
          Новое задание
        </button>
      </div>
      {open && (
        <Modal title="Новое задание" close={() => show(false)}>
          <JobForm at={at} done={() => show(false)} />
        </Modal>
      )}
      {!jobs.length && <p>Пока нет заданий для этой точки.</p>}
      {jobs.map((j) => (
        <div key={j.id} className="panel stack">
          <div className="spread">
            <b>
              № {j.id} · {j.state}
            </b>
            <b>
              {quantity(j.qty)} × {j.sku}
            </b>
          </div>
          <h3>{getProduct(db, j.sku).name}</h3>
          {j.parts.map((l) => (
            <div className="spread" key={l.sku}>
              <span>{getProduct(db, l.sku).name}</span>
              <b>
                {quantity(l.qty)} {getProduct(db, l.sku).unit}
              </b>
            </div>
          ))}
          {j.state === 'План' && (
            <div className="row">
              <button className="primary" onClick={() => update((s) => progressJob(s, j.id, j.state))}>
                Списать и начать сборку
              </button>
              <button className="soft" onClick={() => update((s) => progressJob(s, j.id, j.state, true))}>
                Снять резерв
              </button>
            </div>
          )}
          {j.state === 'Сборка' && (
            <button className="soft" onClick={() => update((s) => progressJob(s, j.id, j.state))}>
              Передать на проверку
            </button>
          )}
          {j.state === 'Проверка' && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                update(
                  (s) =>
                    progressJob(
                      s,
                      j.id,
                      j.state,
                      false,
                      String(f.get('batch')),
                      Math.round(Number(f.get('cost')) * 100),
                    ),
                  'Выпуск принят на склад',
                )
              }}
            >
              <div className="pair">
                <label>
                  Партия
                  <input name="batch" required />
                </label>
                <label>
                  Себестоимость, ₽<input type="number" step=".01" min="0" name="cost" required />
                </label>
              </div>
              <div className="row">
                <button className="primary">Принять выпуск</button>
                <button
                  type="button"
                  className="soft"
                  onClick={() => update((s) => progressJob(s, j.id, j.state, true))}
                >
                  На доработку
                </button>
              </div>
            </form>
          )}
          {j.batch && (
            <small>
              Партия {j.batch} · {money(j.cost ?? 0)}
            </small>
          )}
        </div>
      ))}
    </>
  )
}
