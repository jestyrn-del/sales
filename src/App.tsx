import { lazy, Suspense, useLayoutEffect, useRef } from 'react'
import { Header, Home, Footer } from './Shop'
import { Empty, Notice } from './ui'
import { Saved, Catalog, ProductPage } from './CatalogPages.tsx'
import { Basket, OrderPage } from './Checkout'
import { Account, Business, Help } from './Account'
import { getProduct } from './commerce'
import { useRoute, useStore } from './store'
import './App.css'
import './pages.css'
const Operations = lazy(() => import('./Operations'))

function Page({ path, search }: { path: string; search: string }) {
  const db = useStore()
  const [, name, part = ''] = path.split('/')
  switch (name) {
    case '':
      return <Home />
    case 'catalog':
      return <Catalog params={new URLSearchParams(search)} />
    case 'favorites':
    case 'compare':
      return <Saved compare={name === 'compare'} />
    case 'item': {
      const product = getProduct(db, part)
      if (product?.published) return <ProductPage p={product} />
      break
    }
    case 'cart':
    case 'checkout':
      return <Basket confirm={name === 'checkout'} />
    case 'order': {
      const order = db.orders.find((o) => o.id === part)
      if (order) return <OrderPage order={order} />
      break
    }
    case 'business':
      return <Business />
    case 'account':
      return <Account tab={part} />
    case 'help':
    case 'pickup':
      return <Help pickup={name === 'pickup'} />
    case 'ops':
      return <Operations tab={part || 'orders'} />
  }
  return (
    <div className="shelf">
      <Empty title="Страница не найдена" hint="Проверьте ссылку или вернитесь к товарам." />
    </div>
  )
}

const positions = new Map<string, number>()
export default function App() {
  const route = useRoute(),
    [path, search] = route.split('?')
  const previous = useRef(path)
  useLayoutEffect(() => {
    document.title = (document.querySelector('main h1')?.textContent || 'Магазин техники') + ' · Технова'
    const returning = previous.current.startsWith('/item/') && (path === '/catalog' || path === '/')
    if (previous.current !== path && (!path.startsWith('/ops/') || !previous.current.startsWith('/ops')))
      window.scrollTo(0, returning ? (positions.get(route) ?? 0) : 0)
    previous.current = path
  }, [path, route])
  useLayoutEffect(() => {
    const remember = () => {
      if (path === '/catalog' || path === '/') positions.set(route, scrollY)
    }
    window.addEventListener('scroll', remember)
    return () => window.removeEventListener('scroll', remember)
  }, [path, route])
  return (
    <>
      <Header key={path} />
      <main className="wrap">
        <Suspense fallback={<p role="status">Загружаем раздел…</p>}>
          <Page key={path.startsWith('/ops') ? 'ops' : path} path={path} search={search} />
        </Suspense>
      </main>
      <Footer />
      <Notice />
    </>
  )
}
