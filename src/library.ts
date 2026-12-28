import records from './data/archive.json'
import credits from './data/credits.json'
import type { Film } from './api'

export type { Film }
export const archive: Film[] = records
export const liveUrl = 'https://live.bilibili.com/33989'
export const sourceUrl = 'https://www.bilibili.com/opus/1023376361730867204'
const assetBase = 'https://cdn.jsdelivr.net/gh/hoangmaituan882-hue/fanshi@main/public/'
export const asset = (path: string) => {
  if (/^https?:\/\//.test(path) || path.startsWith('/')) return path
  return `${assetBase}${path}`
}
export const isExternalUrl = (url?: string) => Boolean(url && /^https?:\/\//.test(url))
const stills = new Set(Object.keys(credits))
export const hasStill = (film: Film) => Boolean(film.stillUrl) || stills.has(film.id)
export const stillUrl = (film: Film) => film.stillUrl ? asset(film.stillUrl) : asset(`stills/${film.id}.webp`)
export const byId = (id: string, list: Film[] = archive) => list.find(film => film.id === id)
export type OpenFilm = { openFilm: (film: Film, trigger?: HTMLElement | null) => void }
export const authorUrl = 'https://space.bilibili.com/63231'
export const dotted = (date: string) => date.replaceAll('-', '.')
