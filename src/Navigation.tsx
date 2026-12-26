import { useState } from 'react'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { options, kind } from './facets'
import { catalog, linkTo, useStore, useRoute } from './store'
import './navigation.css'

export function Tiles({ values, href }: { values: ReturnType<typeof options>; href: (v: string) => string }) {
  return (
    <nav className="choices" aria-label="Быстрый выбор">
      {values.map(({ value, photo, count }) => (
        <a key={value} href={href(value)}>
          <span>{value}</span>
          <small>{count}</small>
          <img alt="" src={'./media/' + photo + '.webp'} />
        </a>
      ))}
    </nav>
  )
}

export function Directory({ close }: { close: () => void }) {
  const all = useStore().products.filter((p) => p.published)
  const cats = options(all, 'cat')
  const [selected, set] = useState(new URLSearchParams(useRoute().split('?')[1]).get('cat'))
  const active = cats.find((c) => c.value === selected)?.value || cats[0]?.value
  const list = all.filter((p) => p.categories.includes(active))
  return (
    <div className="directory">
      <nav>
        <a className="textlink" href="#/catalog" onClick={close}>
          Все товары <ArrowRight />
        </a>
        {cats.map((c) => (
          <button
            key={c.value}
            aria-pressed={active === c.value}
            onMouseEnter={() => set(c.value)}
            onClick={() => set(c.value)}
          >
            <img alt="" src={'./media/' + c.photo + '.webp'} />
            {c.value}
            <ChevronRight size={16} />
          </button>
        ))}
      </nav>
      {active && (
        <section>
          <h2>
            <a href={'#' + catalog(active)} onClick={close}>
              {active} <ArrowRight />
            </a>
          </h2>
          <div>
            {options(list, 'type').map((t) => (
              <div key={t.value}>
                <a
                  className="textlink"
                  href={'#' + catalog(active) + '&type=' + encodeURIComponent(t.value)}
                  onClick={close}
                >
                  {t.value} <small>{t.count}</small>
                </a>
                {list
                  .filter((p) => kind(p) === t.value)
                  .slice(0, 5)
                  .map((p) => (
                    <a key={p.sku} href={'#' + linkTo(p.sku)} onClick={close}>
                      {p.name}
                    </a>
                  ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
