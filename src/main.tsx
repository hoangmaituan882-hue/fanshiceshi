import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/syncopate/latin-700.css'
import '@fontsource/bangers/latin-400.css'
import './global.css'
import { asset, authorUrl, liveUrl, sourceUrl, type Film } from './library'
import { CatalogProvider, useCatalog } from './CatalogContext'
import { Archive, Search } from './Archive'
import { FilmDetail } from './FilmDetail'
import { Schedule } from './Schedule'
import { Nominations } from './Nominations'
import { Home } from './Home'
import { Collections } from './Collections'
import { Gallery } from './Gallery'
import { About } from './About'
import { AdminPage } from './admin/AdminPage'
import { Overlay } from './Overlay'
import { canTransition, findPosterSource, isInViewport, runTransition } from './transition'

const pages = {
  home: '首页',
  archive: '放映档案',
  schedule: '放映日程',
  collections: '主题片单',
  gallery: '二创画廊',
  request: '影片提名',
  about: '关于本站',
}
type PublicPage = keyof typeof pages
type Page = PublicPage | 'admin'
const pageOrder: Page[] = [...(Object.keys(pages) as PublicPage[]), 'admin']

function route(): { page: Page; section?: string } {
  const [path, section] = location.hash.slice(1).split('/')
  if (path === 'admin') return { page: 'admin', section }
  const page = Object.hasOwn(pages, path) ? (path as PublicPage) : 'home'
  return { page, section }
}

function Brand() {
  return (
    <a className="brand" href="#home" aria-label="泛式放映会 首页">
      <img className="host-mark" src={asset('avatar.webp')} alt="" />
      <span>泛式放映会<small>SUNDAY CINEMA</small></span>
    </a>
  )
}

function Header({ page, search }: { page: Page; search: () => void }) {
  const { adminAuth } = useCatalog()
  const [expanded, setExpanded] = useState(false)
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!expanded) return
    const hideOutside = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setExpanded(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('pointerdown', hideOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', hideOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [expanded])

  return (
    <header className="masthead" ref={header} onClick={event => {
      if ((event.target as Element).closest('a')) setExpanded(false)
    }}>
      <div className="mast-inner">
        <Brand />
        <nav className={expanded ? 'site-nav expanded' : 'site-nav'} id="primary" aria-label="主导航">
          {Object.entries(pages).map(([key, title]) =>
            <a key={key} href={`#${key}`} aria-current={page === key ? 'page' : undefined}>
              {title}
            </a>
          )}
        </nav>
        <div className="tools">
          <button type="button" className="find" title="搜索放映档案  /" aria-label="搜索放映档案" onClick={() => {
            setExpanded(false)
            search()
          }}><span aria-hidden /></button>
          {adminAuth.authenticated && (
            <a className="to-admin" href="#admin" aria-current={page === 'admin' ? 'page' : undefined}>后台</a>
          )}
          <a className="to-live" href={liveUrl} target="_blank" rel="noreferrer"><i />直播间 <b aria-hidden>↗</b></a>
          <button type="button" className="menu-toggle" aria-label={expanded ? '收起导航' : '展开导航'} aria-expanded={expanded} aria-controls="primary" onClick={() => setExpanded(!expanded)}>
            <span /><span /><span />
          </button>
        </div>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="site-end">
      <div className="wrap">
        <Brand />
        <p>泛团非官方粉丝站 · 放映记录整理自 <a href={sourceUrl} target="_blank" rel="noreferrer">和火沐枫Mumu 的录播导航 ↗</a></p>
        <div>
          <a href="#about">关于本站</a>
          <a href="#admin">管理后台</a>
          <a href={authorUrl} target="_blank" rel="noreferrer"><img src={asset('avatar.webp')} alt="" loading="lazy" /> 泛式的空间 ↗</a>
          <button type="button" aria-label="回到顶部" onClick={() => window.scrollTo({
            top: 0,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          })}>↑</button>
        </div>
      </div>
    </footer>
  )
}

const saveKey = 'funshiki:saved'
function loadSaved(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(saveKey) || '[]')
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

function AppShell() {
  const { siteNotice } = useCatalog()
  const [{ page, section }, navigate] = useState(route)
  const [channel, tune] = useState(0)
  const [film, setFilm] = useState<Film | null>(null)
  const [morphFilm, setMorphFilm] = useState(false)
  const [morphedFilm, setMorphedFilm] = useState(false)
  const [search, setSearch] = useState(false)
  const [saved, setSaved] = useState(loadSaved)
  const [storageError, setStorageError] = useState(false)
  const currentRoute = useRef({ page, section })
  const posterSource = useRef<{ trigger: HTMLElement | null; thumb: HTMLElement | null } | null>(null)
  currentRoute.current = { page, section }

  function openFilm(target: Film, trigger?: HTMLElement | null) {
    const thumb = findPosterSource(trigger)
    if (thumb && isInViewport(thumb) && canTransition()) {
      posterSource.current = { trigger: trigger ?? null, thumb }
      thumb.style.viewTransitionName = 'active-poster'
      const transition = runTransition(() => {
        thumb.style.viewTransitionName = ''
        setMorphFilm(true)
        setMorphedFilm(true)
        setFilm(target)
      }, ['poster-morph'])
      transition?.finished.finally(() => setMorphFilm(false))
      return
    }
    posterSource.current = trigger ? { trigger, thumb: null } : null
    setMorphFilm(false)
    setMorphedFilm(false)
    setFilm(target)
  }

  function dismissFilm(layer: HTMLDialogElement) {
    const source = posterSource.current
    const thumb = source?.thumb ?? null
    const visual = layer.querySelector<HTMLElement>('.fd-visual')
    if (visual && thumb && isInViewport(thumb) && canTransition()) {
      visual.style.viewTransitionName = 'active-poster'
      const transition = runTransition(() => {
        visual.style.viewTransitionName = ''
        thumb.style.viewTransitionName = 'active-poster'
        setMorphFilm(false)
        setMorphedFilm(false)
        setFilm(null)
      }, ['poster-morph'])
      transition?.finished.finally(() => {
        thumb.style.viewTransitionName = ''
        if (source?.trigger?.isConnected) source.trigger.focus({ preventScroll: true })
        posterSource.current = null
      })
      return true
    }
    return false
  }

  function closeFilm() {
    const trigger = posterSource.current?.trigger
    setMorphFilm(false)
    setMorphedFilm(false)
    setFilm(null)
    posterSource.current = null
    if (trigger?.isConnected) requestAnimationFrame(() => trigger.focus({ preventScroll: true }))
  }

  useEffect(() => {
    const change = () => {
      const next = route()
      const previous = currentRoute.current
      const apply = () => {
        navigate(next)
        setSearch(false)
        setFilm(null)
        setMorphFilm(false)
        setMorphedFilm(false)
        posterSource.current = null
        if (previous.page !== next.page) window.scrollTo(0, 0)
      }
      if (previous.page !== next.page) {
        const direction = pageOrder.indexOf(next.page) >= pageOrder.indexOf(previous.page) ? 'nav-forward' : 'nav-back'
        runTransition(apply, [direction])
      } else if (previous.section !== next.section && next.page === 'collections') {
        runTransition(apply, ['tab-swap'])
      } else {
        apply()
      }
    }
    const keys = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return
      if ((event.target as Element).closest('input, textarea, select, [contenteditable]')) return
      event.preventDefault()
      setSearch(true)
    }
    window.addEventListener('hashchange', change)
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('hashchange', change)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  useEffect(() => {
    document.title = page === 'home'
      ? '泛式放映会 · Sunday Cinema'
      : page === 'admin'
        ? '管理后台 · 泛式放映会'
        : `${pages[page]} · 泛式放映会`
  }, [page])

  function toggleSave() {
    if (!film) return
    const next = saved.includes(film.id) ? saved.filter(id => id !== film.id) : [...saved, film.id]
    setSaved(next)
    try {
      localStorage.setItem(saveKey, JSON.stringify(next))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }

  return (
    <>
      <Header page={page} search={() => setSearch(true)} />
      {siteNotice && page !== 'admin' && (
        <div className="site-notice" role="status">
          <div className="wrap"><span>★ 公告</span> {siteNotice}</div>
        </div>
      )}
      <main className={page === 'home' ? 'home' : 'inside'} key={page}>
        {page === 'home' && <Home openFilm={openFilm} channel={channel} tune={tune} />}
        {page === 'archive' && <Archive openFilm={openFilm} saved={saved} />}
        {page === 'schedule' && <Schedule openFilm={openFilm} />}
        {page === 'collections' && <Collections openFilm={openFilm} section={section} />}
        {page === 'gallery' && <Gallery />}
        {page === 'request' && <Nominations openFilm={openFilm} />}
        {page === 'about' && <About openFilm={openFilm} />}
        {page === 'admin' && <AdminPage />}
      </main>
      <Footer />
      {search && <Overlay label="搜索放映档案" close={() => setSearch(false)}><Search openFilm={openFilm} /></Overlay>}
      {film && (
        <Overlay label={film.title} close={closeFilm} onDismiss={dismissFilm}>
          <FilmDetail film={film} saved={saved.includes(film.id)} toggleSave={toggleSave} morph={morphFilm} morphed={morphedFilm} />
          {storageError && <p className="persistence-alert" role="alert">无法写入本地存储，收藏只在当前页面生效。</p>}
        </Overlay>
      )}
    </>
  )
}

function App() {
  return (
    <CatalogProvider>
      <AppShell />
    </CatalogProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
