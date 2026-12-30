import { useSyncExternalStore } from 'react'

export interface Route { page: string; arg: string; query: URLSearchParams; key: string }
const safeDecode = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }
function parse(hash: string): Route {
  const [path, search = ''] = hash.replace(/^#\/?/, '').split('?')
  const [page = '', ...rest] = path.split('/')
  return { page, arg: safeDecode(rest.join('/')), query: new URLSearchParams(search), key: hash }
}
export const useRoute = () => {
  const hash = useSyncExternalStore((l) => { window.addEventListener('hashchange', l); return () => window.removeEventListener('hashchange', l) }, () => location.hash)
  return parse(hash)
}
export const link = {
  opening: (slug: string) => `#/o/${slug}`,
  train: (scope: string, side?: string) => `#/train/${encodeURIComponent(scope)}${side ? `?side=${side}` : ''}`,
  explore: (moves: string[] = [], side = 'white') => `#/explore?${new URLSearchParams({ m: moves.join(' '), side })}`,
}
