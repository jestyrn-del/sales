import { useRef, useState } from 'react'
import {
  ArrowRight,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutDashboard,
  MapPin,
  Menu,
  Search,
  ShoppingCart,
  UserRound,
  X,
  House,
  Boxes,
  PackageCheck,
  CalendarDays,
} from 'lucide-react'
import { sections, search } from './catalog'
import { available, money } from './commerce'
import { catalog, go, linkTo, useRoute, useStore } from './store'
import { Cards, DepotSelect, Logo, Modal, Photo } from './ui'

function Finder() {
  const db = useStore()
  const route = useRoute()
  const [value, setValue] = useState(new URLSearchParams(route.split('?')[1]).get('q') ?? '')
  const [open, setOpen] = useState(false)
  const [index, select] = useState(-1)
  const results = search(
    db.products.filter((p) => p.published),
    value,
  ).slice(0, 5)
  function submit(url: string) {
    setOpen(false)
    go(url)
    ;(document.activeElement as HTMLElement)?.blur()
  }
  return (
    <form
      role="search"
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onSubmit={(e) => {
        e.preventDefault()
        submit(open && results[index] ? linkTo(results[index].sku) : catalog('', value.trim()))
      }}
    >
      <input
        aria-label="Поиск товаров"
        role="combobox"
        aria-controls="matches"
        aria-expanded={open}
        aria-activedescendant={index >= 0 ? 'match-' + index : undefined}
        autoComplete="off"
        placeholder="Поиск по названию или артикулу"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setOpen(true)
          setValue(e.target.value)
          select(-1)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
            select(Math.min(results.length - 1, Math.max(-1, index + (e.key === 'ArrowDown' ? 1 : -1))))
          }
        }}
      />
      {value && (
        <button
          type="button"
          className="icon"
          aria-label="Очистить"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setValue('')
            select(-1)
          }}
        >
          <X size={18} />
        </button>
      )}
      <button aria-label="Найти" className="icon">
        <Search />
      </button>
      {open && (
        <div className="suggest popup" id="matches" role="listbox">
          <b>{value ? 'Результаты поиска' : 'Популярные товары'}</b>
          {results.map((p, i) => (
            <a
              id={'match-' + i}
              key={p.sku}
              href={'#' + linkTo(p.sku)}
              role="option"
              aria-selected={index === i}
              onClick={() => setOpen(false)}
            >
              <Photo p={p} />
              <span>{p.name}</span>
              <b>{money(p.price)}</b>
            </a>
          ))}
          {!results.length && <p>Ничего не найдено. Проверьте название или артикул.</p>}
          <button className="textlink">
            {value ? 'Все результаты' : 'Весь каталог'} <ArrowRight />
          </button>
        </div>
      )}
    </form>
  )
}

export function Header() {
  const db = useStore(),
    route = useRoute()
  const [menu, setMenu] = useState('')
  const close = () => setMenu('')
  const categories = [
    ...new Set([
      ...sections.map((x) => x[0]),
      ...db.products.filter((p) => p.published).flatMap((p) => p.categories),
    ]),
  ]

  const actions = [
    { path: '/', Icon: House, label: 'Главная', n: 0 },
    { path: '/catalog', Icon: Boxes, label: 'Каталог', n: 0 },
    { path: '/compare', Icon: ChartNoAxesColumn, label: 'Сравнение', n: db.compare.length },
    { path: '/favorites', Icon: Heart, label: 'Избранное', n: db.favorites.length },
    { path: '/account', Icon: UserRound, label: 'Профиль', n: 0 },
    { path: '/cart', Icon: ShoppingCart, label: 'Корзина', n: db.cart.length },
  ]
  return (
    <header>
      <div className="utility">
        <div className="wrap">
          <button className="location" onClick={() => setMenu('Склад самовывоза')}>
            <MapPin size={16} /> Москва <span>·</span> {db.points[db.at]?.name ?? 'Все склады'}{' '}
            <ChevronDown size={14} />
          </button>
          <nav>
            <a href="#/pickup">Самовывоз и оплата</a>
            <a href="#/business">Для бизнеса</a>
            <a href="#/help">Помощь</a>
            <a href="#/ops">
              <LayoutDashboard size={15} /> Сотрудникам
            </a>
          </nav>
        </div>
      </div>
      <div className="wrap mainbar">
        <Logo />
        <button className="primary catbutton" onClick={() => setMenu('Каталог товаров')}>
          <Menu />
          Каталог
        </button>
        <Finder key={route} />
        <a className="mobileCompare" href="#/compare" aria-label="Сравнение">
          <ChartNoAxesColumn />
          {db.compare.length || ''}
        </a>
        <nav className="quick">
          {actions.map(({ path, Icon, label, n }, i) => (
            <a
              key={path}
              className={'nav' + i}
              aria-current={route.split('?')[0] === path ? 'page' : undefined}
              href={'#' + path}
            >
              <span>
                <Icon />
                {n > 0 && <i>{n}</i>}
              </span>
              {label}
            </a>
          ))}
        </nav>
      </div>
      {menu && (
        <Modal title={menu} close={close}>
          {menu === 'Каталог товаров' ? (
            <div className="menu" onClick={close}>
              <a href="#/catalog">
                Все товары
                <ArrowRight />
              </a>
              {categories.map((c) => (
                <a key={c} href={'#' + catalog(c)}>
                  {c}
                  <ChevronRight />
                </a>
              ))}
            </div>
          ) : (
            <DepotSelect done={close} />
          )}
        </Modal>
      )}
    </header>
  )
}
const slides = [
  {
    img: 'flight',
    tag: 'Готовые сборки',
    title: 'FPV-дроны',
    sub: 'Собраны и настроены для полёта',
    cta: 'Выбрать дрон',
    cat: 'Дроны',
  },
  {
    img: 'filament',
    tag: 'Для мастерской',
    title: '3D-печать',
    sub: 'Принтеры и пластик для ваших проектов',
    cta: 'К товарам',
    cat: '3D-печать',
  },
  {
    img: 'board',
    tag: 'Электроника',
    title: 'Платы и модули',
    sub: 'От прототипа до готового устройства',
    cta: 'Подобрать плату',
    cat: 'Электроника',
  },
]
function Banner() {
  const [active, set] = useState(0),
    start = useRef(0)
  const slide = slides[active]
  const move = (d: number) => set((active + slides.length + d) % slides.length)
  return (
    <section
      className="banner"
      aria-label="Предложения"
      onTouchStart={(e) => (start.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const d = start.current - e.changedTouches[0].clientX
        if (Math.abs(d) > 65) move(Math.sign(d))
      }}
    >
      <img
        className="backdrop"
        key={slide.img}
        src={'./media/' + slide.img + '.webp'}
        fetchPriority="high"
        alt=""
      />
      <div className="caption" aria-live="polite">
        <div className="eyebrow">{slide.tag}</div>
        <h1>{slide.title}</h1>
        <p>{slide.sub}</p>
        <a className="primary" href={'#' + catalog(slide.cat)}>
          {slide.cta}
          <ArrowRight />
        </a>
      </div>
      <div className="dots">
        {slides.map((s, i) => (
          <button key={i} aria-label={s.title} aria-pressed={i === active} onClick={() => set(i)} />
        ))}
      </div>
      <div className="arrows">
        <button aria-label="Предыдущий баннер" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <button aria-label="Следующий баннер" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
    </section>
  )
}
export function Home() {
  const db = useStore()
  const all = db.products.filter((p) => p.published && available(db, p) > 0)
  const brands = [...new Set(all.map((p) => p.brand))]
  const [group, select] = useState(0)
  const rows = [
    all,
    all.filter((p) => p.badge === 'Новинка'),
    all.filter((p) => ['FPV-5', 'ROBOT-4', 'AIR-MINI', 'FDM-220'].includes(p.sku)),
  ]
  const active = rows[group].length ? group : 0
  return (
    <div className="home">
      <Banner />
      <nav className="tiles" aria-label="Категории">
        {sections.map(([name, photo]) => (
          <a href={'#' + catalog(name)} key={name}>
            <img src={'./media/' + photo + '.webp'} alt="" />
            {name}
          </a>
        ))}
      </nav>
      <section className="shelf">
        <div className="spread">
          <h2>Популярные товары</h2>
          <a href="#/catalog" className="textlink">
            Весь каталог <ArrowRight />
          </a>
        </div>
        {all.length ? (
          <Cards list={all.slice(0, 5)} />
        ) : (
          <p>На этом складе пока нет товаров. Выберите другой склад в шапке.</p>
        )}
      </section>
      {all.length > 5 && (
        <section className="shelf">
          <div className="tabs">
            {['Рекомендуем', 'Новинки', 'Готовые комплекты'].map(
              (name, i) =>
                rows[i].length > 0 && (
                  <button key={i} aria-pressed={active === i} onClick={() => select(i)}>
                    {name}
                  </button>
                ),
            )}
          </div>
          <Cards list={active ? rows[active] : all.slice(5, 10)} />
        </section>
      )}
      {!!brands.length && (
        <section className="shelf">
          <h2>Бренды</h2>
          <div className="brands">
            {brands.map((b) => (
              <a key={b} href={'#' + catalog() + '&brand=' + encodeURIComponent(b)}>
                {b}
              </a>
            ))}
          </div>
        </section>
      )}
      <section className="panel how">
        <div>
          <MapPin />
          <b>Выберите склад</b>
          <p>Проверьте наличие в удобной точке Москвы.</p>
        </div>
        <div>
          <CalendarDays />
          <b>Назначьте дату</b>
          <p>Перед заказом проверьте все адреса и количество поездок.</p>
        </div>
        <div>
          <PackageCheck />
          <b>Заберите покупку</b>
          <p>Дождитесь готовности и назовите номер заказа на складе.</p>
        </div>
      </section>
    </div>
  )
}
export function Footer() {
  return (
    <footer>
      <div className="wrap">
        <div>
          <Logo />
          <small>Демонстрационная витрина · Москва</small>
        </div>
        <nav>
          <a href="#/pickup">Самовывоз и оплата</a>
          <a href="#/business">Для бизнеса</a>
          <a href="#/help">Поддержка и возвраты</a>
          <a href="#/ops">Панель сотрудника</a>
        </nav>
      </div>
    </footer>
  )
}
