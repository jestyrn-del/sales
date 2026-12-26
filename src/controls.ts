import { useState } from 'react'
import type { Product } from './catalog'
import { parseQty, quantity, type Store } from './commerce'
export function toggle(db: Store, list: 'favorites' | 'compare' | 'alerts', sku: string) {
  db[list] = db[list].includes(sku) ? db[list].filter((x) => x !== sku) : [...db[list], sku]
}
export function useQty(p: Product, initial = p.step) {
  const [raw, set] = useState(quantity(initial))
  let q = 0,
    error = ''
  try {
    q = parseQty(raw, p)
  } catch (e) {
    error = (e as Error).message
  }
  return { raw, set, q, error }
}
