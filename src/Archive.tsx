import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { dotted, hasStill, sourceUrl, type Film, type OpenFilm } from './library'
import { useCatalog } from './CatalogContext'
import { FilmStill } from './FilmStill'
import { runTransition } from './transition'
import './archive.css'

const pickIds = ['20251004-1', '20260329-1', '20260809-2', '20260111-2', '20250316-2']
const timelinePageSize = 10
const masonryPageSize = 24
const viewKey = 'funshiki:archive-view'
const initialFilters = { query: '', year: '', kind: '', savedOnly: false, ascending: false }
type ViewMode = 'masonry' | 'timeline'

function readView(): ViewMode {
  try {
    return localStorage.getItem(viewKey) === 'timeline' ? 'timeline' : 'masonry'
  } catch {
    return 'masonry'
  }
}

function columnCount() {
  if (typeof window === 'undefined') return 4
  if (window.matchMedia('(min-width: 1480px)').matches) return 5
  if (window.matchMedia('(min-width: 1060px)').matches) return 4
  if (window.matchMedia('(min-width: 720px)').matches) return 3
  if (window.matchMedia('(min-width: 360px)').matches) return 2
  return 1
}

function useColumns() {
  const [columns, setColumns] = useState(columnCount)
  useEffect(() => {
    const queries = [1480, 1060, 720, 360].map(width => window.matchMedia(`(min-width: ${width}px)`))
    const sync = () => setColumns(columnCount())
    queries.forEach(query => query.addEventListener('change', sync))
    return () => queries.forEach(query => query.removeEventListener('change', sync))
  }, [])
  return columns
}

function cardVariant(film: Film): 'tall' | 'mid' | 'wide' {
  if (!hasStill(film)) return 'wide'
  if ((film.score ?? 0) >= 8.5 || film.links.length > 3) return 'tall'
  if (film.kind === '动画' || film.kind === '纪录片' || film.note) return 'mid'
  return 'wide'
}

function estimateHeight(film: Film, variant: 'tall' | 'mid' | 'wide') {
  const media = variant === 'tall' ? 0.75 : variant === 'mid' ? 0.625 : 0.5625
  const titleLines = film.title.length > 11 ? 0.11 : 0
  const extras = (film.note ? 0.11 : 0) + (film.links.length > 3 ? 0.09 : 0)
  return media + 0.28 + titleLines + extras
}

function packColumns(items: Film[], count: number) {
  const cols: { film: Film; index: number; variant: 'tall' | 'mid' | 'wide' }[][] = Array.from({ length: count }, () => [])
  const heights = new Array<number>(count).fill(0)
  items.forEach((film, index) => {
    let shortest = 0
    for (let column = 1; column < count; column++) {
      if (heights[column] < heights[shortest]) shortest = column
    }
    const variant = cardVariant(film)
    cols[shortest].push({ film, index, variant })
    heights[shortest] += estimateHeight(film, variant)
  })
  return cols
}

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu, '')
}

function searchTerms(query: string) {
  return query.normalize('NFKC').trim().split(/\s+/).map(term => {
    if (/^\d{4}年$/.test(term)) return term.slice(0, 4)
    const date = term.match(/^(?:(\d{4})[-./年])?(\d{1,2})(?:[-./月](\d{1,2}))?[月日]?$/)
    if (date && (date[1] || date[3])) {
      return (date[1] ?? '') + date[2].padStart(2, '0') + (date[3]?.padStart(2, '0') ?? '')
    }
    return normalize(term)
  }).filter(Boolean)
}

function findFilms(list: Film[], query: string) {
  const terms = searchTerms(query)
  if (!terms.length) return list
  return list.filter(film => {
    const fields = [film.title, film.date, film.kind, film.note ?? ''].map(normalize)
    return terms.every(term => fields.some(field => field.includes(term)))
  })
}

function QueryBox({ query, change, autoFocus = false }: {
  query: string
  change: (value: string) => void
  autoFocus?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="arc-query">
      <span className="arc-lens" aria-hidden />
      <input
        ref={input}
        type="search"
        aria-label="搜索片名、类型或放映日期"
        placeholder="搜索片名、类型或放映日期"
        value={query}
        onChange={event => change(event.target.value)}
        autoFocus={autoFocus}
        autoComplete="off"
      />
      {query && (
        <button type="button" aria-label="清空搜索" onClick={() => {
          change('')
          input.current?.focus()
        }}>
          <span aria-hidden>×</span>
        </button>
      )}
    </div>
  )
}

function SelectFilter({ label, value, options, change }: {
  label: string
  value: string
  options: string[]
  change: (value: string) => void
}) {
  return (
    <div className="arc-select comic-select" data-active={value ? '' : undefined}>
      <select aria-label={label} value={value} onChange={event => change(event.target.value)}>
        <option value="">全部{label}</option>
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </div>
  )
}

function TitleRow({ film, openFilm, saved, compact }: OpenFilm & {
  film: Film
  saved?: boolean
  compact?: boolean
}) {
  return (
    <button
      className="arc-film"
      type="button"
      style={!compact ? { '--vt-name': `film-${film.id}` } as CSSProperties : undefined}
      onClick={event => openFilm(film, event.currentTarget)}
    >
      <span className="arc-thumb"><FilmStill film={film} /></span>
      <span className="arc-caption">
        <strong>{film.title}{saved && <span className="arc-bookmark" role="img" aria-label="已收藏" />}</strong>
        <span className="arc-meta">
          {compact && <time dateTime={film.date}>{dotted(film.date)}</time>}
          <span>{film.kind}</span>
          {!compact && film.score !== null && (
            <span className="arc-rating" title="原导航评分">
              <span role="img" aria-label="原导航评分">★</span>
              {film.score.toFixed(1)}
            </span>
          )}
          {!compact && film.links.length > 3 && <span>{film.links.length} 个回放入口</span>}
        </span>
      </span>
      <span className="arc-forward" aria-hidden>›</span>
    </button>
  )
}

function MasonryCard({ film, index, variant, openFilm, saved }: OpenFilm & {
  film: Film
  index: number
  variant: 'tall' | 'mid' | 'wide'
  saved: boolean
}) {
  const acclaim = (film.score ?? 0) >= 8.5
  return (
    <button
      className={`arc-card arc-card-${variant}`}
      type="button"
      style={index < 36 ? { '--vt-name': `film-${film.id}` } as CSSProperties : undefined}
      onClick={event => openFilm(film, event.currentTarget)}
    >
      <span className="arc-card-media">
        <FilmStill film={film} />
        {saved && <span className="arc-card-saved" role="img" aria-label="已收藏"><span className="arc-bookmark" aria-hidden /></span>}
        {film.score !== null && (
          <span className={acclaim ? 'arc-card-score arc-card-acclaim' : 'arc-card-score'} title="原导航评分">
            <span role="img" aria-label="原导航评分">★</span>
            {film.score.toFixed(1)}
          </span>
        )}
      </span>
      <span className="arc-card-body">
        <span className="arc-card-meta">
          <time dateTime={film.date}>{dotted(film.date)}</time>
          <span className="arc-card-kind">{film.kind}</span>
        </span>
        <strong>{film.title}</strong>
        {(film.note || film.links.length > 3) && (
          <span className="arc-card-extra">
            {film.note && <span>{film.note}</span>}
            {film.links.length > 3 && <b>{film.links.length} 集回放</b>}
          </span>
        )}
      </span>
    </button>
  )
}

function ScreeningDate({ date }: { date: string }) {
  const weekday = '日一二三四五六'[new Date(date).getUTCDay()]
  return (
    <h2 className="arc-date">
      <time dateTime={date}>
        <span>{date.slice(0, 4)} · 周{weekday}</span>
        <strong>{date.slice(5).replace('-', '.')}</strong>
      </time>
    </h2>
  )
}

export function Archive({ openFilm, saved }: OpenFilm & { saved: string[] }) {
  const { films: archive } = useCatalog()
  const years = useMemo(() => [...new Set(archive.map(film => film.date.slice(0, 4)))].sort().reverse(), [archive])
  const kinds = useMemo(() => [...new Set(archive.map(film => film.kind))], [archive])
  const [filters, setFilters] = useState(initialFilters)
  const [view, setView] = useState<ViewMode>(readView)
  const [dateLimit, setDateLimit] = useState(timelinePageSize)
  const [cardLimit, setCardLimit] = useState(masonryPageSize)
  const columns = useColumns()
  const { query, year, kind, savedOnly, ascending } = filters

  function update(changes: Partial<typeof filters>, animate = false) {
    const apply = () => {
      setFilters(current => ({ ...current, ...changes }))
      setDateLimit(timelinePageSize)
      setCardLimit(masonryPageSize)
    }
    if (animate) runTransition(apply, ['list-reorder'])
    else apply()
  }

  function switchView(next: ViewMode) {
    if (next === view) return
    try {
      localStorage.setItem(viewKey, next)
    } catch {
      // Ignore storage errors
    }
    runTransition(() => setView(next), ['view-switch'])
  }

  const films = findFilms(archive, query).filter(film =>
    (!year || film.date.startsWith(year)) &&
    (!kind || film.kind === kind) &&
    (!savedOnly || saved.includes(film.id)),
  )
  const sessions = new Map<string, Film[]>()
  for (const film of films) {
    const group = sessions.get(film.date)
    if (group) group.push(film)
    else sessions.set(film.date, [film])
  }
  const dates = [...sessions.keys()].sort()
  if (!ascending) dates.reverse()
  const orderedFilms = dates.flatMap(date => sessions.get(date) ?? [])
  const shownFilms = orderedFilms.slice(0, cardLimit)
  const masonryColumns = view === 'masonry' ? packColumns(shownFilms, columns) : []
  const hasMore = view === 'masonry' ? orderedFilms.length > cardLimit : dates.length > dateLimit

  return (
    <section className={view === 'masonry' ? 'wrap arc-page arc-wide' : 'wrap arc-page'}>
      <header className="page-head"><span>01 / ARCHIVE</span><h1>放映档案</h1></header>
      <div className="arc-controls">
        <QueryBox query={query} change={value => update({ query: value })} />
        <SelectFilter label="年份" value={year} options={years} change={value => update({ year: value }, true)} />
        <SelectFilter label="类型" value={kind} options={kinds} change={value => update({ kind: value }, true)} />
        <button type="button" aria-pressed={savedOnly} onClick={() => update({ savedOnly: !savedOnly }, true)}>
          <span className="arc-bookmark" aria-hidden />仅看收藏
        </button>
        <button type="button" onClick={() => update({ ascending: !ascending }, true)}>
          <span aria-hidden>{ascending ? '↑' : '↓'}</span>{ascending ? '最早优先' : '最新优先'}
        </button>
      </div>
      <div className="arc-summary">
        <div className="arc-summary-left">
          <span role="status">共 <b>{films.length}</b> 部作品</span>
          <div className="arc-view" role="group" aria-label="切换展示方式">
            <button type="button" aria-pressed={view === 'masonry'} onClick={() => switchView('masonry')}>
              <span className="arc-icon-masonry" aria-hidden><i /><i /><i /><i /></span>
              瀑布流
            </button>
            <button type="button" aria-pressed={view === 'timeline'} onClick={() => switchView('timeline')}>
              <span className="arc-icon-timeline" aria-hidden><i /><i /><i /></span>
              时间线
            </button>
          </div>
        </div>
        <span className="arc-credit">
          <span><span aria-hidden>★</span>原导航评分</span>
          <a href={sourceUrl} target="_blank" rel="noreferrer">录播导航 · 和火沐枫Mumu <span aria-hidden>↗</span></a>
        </span>
      </div>
      {!dates.length && (
        <div className="arc-empty">
          <p>{savedOnly && !saved.length ? '还没有收藏，打开作品详情即可添加。' : '没有找到符合条件的作品。'}</p>
          <button type="button" onClick={() => update(initialFilters, true)}>查看全部作品</button>
        </div>
      )}
      {dates.length > 0 && view === 'masonry' && (
        <div className="arc-masonry" style={{ '--arc-cols': columns } as CSSProperties}>
          {masonryColumns.map((column, colIndex) => (
            <div className="arc-col" key={colIndex}>
              {column.map(({ film, index, variant }) => (
                <MasonryCard
                  key={film.id}
                  film={film}
                  index={index}
                  variant={variant}
                  openFilm={openFilm}
                  saved={saved.includes(film.id)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
      {dates.length > 0 && view === 'timeline' && (
        <div className="arc-program">
          {dates.slice(0, dateLimit).map(date => (
            <div className="arc-session" key={date} style={{ '--vt-name': `arc-${date}` } as CSSProperties}>
              <ScreeningDate date={date} />
              <div className="arc-slots">
                {sessions.get(date)?.map(film => (
                  <TitleRow key={film.id} film={film} openFilm={openFilm} saved={saved.includes(film.id)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {hasMore && (
        <button
          type="button"
          className="arc-more"
          onClick={() => view === 'masonry' ? setCardLimit(cardLimit + masonryPageSize) : setDateLimit(dateLimit + timelinePageSize)}
        >
          加载更多 {view === 'masonry' && <small>（{shownFilms.length} / {orderedFilms.length}）</small>} <span aria-hidden>↓</span>
        </button>
      )}
    </section>
  )
}

export function Search({ openFilm }: OpenFilm) {
  const { films: archive } = useCatalog()
  const picks = useMemo(() => {
    const list = pickIds.map(id => archive.find(film => film.id === id)).filter((film): film is Film => Boolean(film))
    return list.length ? list : archive.slice(0, 5)
  }, [archive])
  const [query, setQuery] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const searching = Boolean(query.trim())
  const matches = searching ? findFilms(archive, query) : picks

  function moveFocus(event: KeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing || !list.current || !matches.length) return
    const input = event.currentTarget.querySelector('input')
    if (event.key === 'Enter' && event.target === input) {
      event.preventDefault()
      openFilm(matches[0])
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const results = [...list.current.querySelectorAll('button')]
    const current = results.indexOf(event.target as HTMLButtonElement)
    const next = current + (event.key === 'ArrowDown' ? 1 : -1)
    if (next === -1 || next === results.length) input?.focus()
    else results.at(next < 0 ? -1 : next)?.focus()
  }

  return (
    <section className="arc-search" onKeyDown={moveFocus}>
      <h2>搜索放映档案</h2>
      <QueryBox query={query} autoFocus change={value => {
        setQuery(value)
        if (list.current) list.current.scrollTop = 0
      }} />
      <p className="arc-search-count" role="status">{searching ? `找到 ${matches.length} 部作品` : '精选回顾'}</p>
      <div className="arc-results scroll-shadow" ref={list}>
        {matches.map(film => <TitleRow key={film.id} film={film} openFilm={openFilm} compact />)}
        {!matches.length && <p className="arc-empty">未找到作品，试试其他片名或放映日期。</p>}
      </div>
    </section>
  )
}
