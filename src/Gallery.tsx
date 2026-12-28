import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { asset, isExternalUrl } from './library'
import { useCatalog } from './CatalogContext'
import { Overlay } from './Overlay'
import { canTransition, isInViewport, runTransition } from './transition'
import './gallery.css'

const serial = (value: number) => String(value).padStart(2, '0')

type WorkItem = {
  id: string
  title: string
  author: string
  url: string
  cover: string
  type: string
  number: string
  caption: string
}

function Preview({ items, start, morph, morphed, shelf, close }: {
  items: WorkItem[]
  start: number
  morph: boolean
  morphed: boolean
  shelf: RefObject<HTMLDivElement | null>
  close: (lastUrl?: string) => void
}) {
  const [position, setPosition] = useState(start)
  const [direction, setDirection] = useState<'' | 'next' | 'prev'>('')
  const origin = useRef<{ left: number; top: number } | null>(null)
  const work = items[position] ?? items[0]
  const count = items.length

  function move(step: number) {
    setDirection(step > 0 ? 'next' : 'prev')
    setPosition(current => (current + step + count) % count)
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || count < 2) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const step = event.key === 'ArrowLeft' ? -1 : 1
      setDirection(step > 0 ? 'next' : 'prev')
      setPosition(current => (current + step + count) % count)
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [count])

  if (!work) return null
  const coverSrc = asset(work.cover)

  function dismiss(layer: HTMLDialogElement) {
    const enlarged = layer.querySelector<HTMLElement>('.art-enlarged')
    const card = shelf.current?.querySelector<HTMLElement>(`[data-art-url="${CSS.escape(work.url)}"]`)
    const cover = card?.querySelector<HTMLElement>('.art-cover') ?? null
    if (enlarged && cover && isInViewport(cover) && canTransition()) {
      enlarged.style.viewTransitionName = 'active-poster'
      const transition = runTransition(() => {
        enlarged.style.viewTransitionName = ''
        cover.style.viewTransitionName = 'active-poster'
        close()
      }, ['poster-morph'])
      transition?.finished.finally(() => {
        cover.style.viewTransitionName = ''
        if (card?.isConnected) card.focus({ preventScroll: true })
      })
      return true
    }
    return false
  }

  return (
    <Overlay label="二创投稿预览" close={() => close(work.url)} onDismiss={dismiss} className="art-preview">
      <div className="art-preview-head">
        <span>投稿封面预览</span>
        <span>{serial(position + 1)} / {serial(count)}</span>
      </div>
      <img
        className="art-enlarged"
        data-dir={direction || undefined}
        data-morphed={morphed && !direction ? '' : undefined}
        style={morph ? { viewTransitionName: 'active-poster' } : undefined}
        key={work.url}
        src={coverSrc}
        referrerPolicy={isExternalUrl(coverSrc) ? 'no-referrer' : undefined}
        alt={`${work.caption}的投稿封面`}
        onTouchStart={event => {
          const touch = event.touches[0]
          origin.current = event.touches.length === 1 ? { left: touch.clientX, top: touch.clientY } : null
        }}
        onTouchEnd={event => {
          if (!origin.current) return
          const touch = event.changedTouches[0]
          const offset = touch.clientX - origin.current.left
          const vertical = touch.clientY - origin.current.top
          origin.current = null
          if (Math.abs(offset) > Math.max(50, Math.abs(vertical) * 1.5)) move(offset < 0 ? 1 : -1)
        }}
      />
      <div className="art-caption" aria-live="polite" aria-atomic="true">
        <h2>{work.title}</h2>
        <p>作者：{work.author}<span>{work.type}</span></p>
      </div>
      <div className="art-preview-tools">
        {count > 1 && (
          <div>
            <button type="button" aria-label="上一张" aria-keyshortcuts="ArrowLeft" onClick={() => move(-1)}>←</button>
            <button type="button" aria-label="下一张" aria-keyshortcuts="ArrowRight" onClick={() => move(1)}>→</button>
          </div>
        )}
        <a href={work.url} rel="noreferrer" target="_blank">去 B 站看原作 <span aria-hidden>↗</span></a>
      </div>
    </Overlay>
  )
}

export function Gallery() {
  const { gallery } = useCatalog()
  const works = useMemo<WorkItem[]>(() => gallery.map((entry, index) => ({
    ...entry,
    number: serial(index + 1),
    caption: entry.title.replace(/^【[^】]+】|【[^】]+】$/g, '').trim(),
  })), [gallery])
  const categories = useMemo(() => ['全部', ...new Set(works.map(work => work.type))], [works])

  const [category, setCategory] = useState('全部')
  const [selected, setSelected] = useState<number | null>(null)
  const [morphOpen, setMorphOpen] = useState(false)
  const [morphedOpen, setMorphedOpen] = useState(false)
  const shelf = useRef<HTMLDivElement>(null)
  const visible = category === '全部' ? works : works.filter(work => work.type === category)

  function filter(type: string) {
    if (type === category) return
    runTransition(() => setCategory(type), ['list-reorder'])
  }

  function openPreview(index: number, button: HTMLElement) {
    const cover = button.querySelector<HTMLElement>('.art-cover')
    if (cover && isInViewport(cover) && canTransition()) {
      cover.style.viewTransitionName = 'active-poster'
      const transition = runTransition(() => {
        cover.style.viewTransitionName = ''
        setMorphOpen(true)
        setMorphedOpen(true)
        setSelected(index)
      }, ['poster-morph'])
      transition?.finished.finally(() => setMorphOpen(false))
      return
    }
    setMorphOpen(false)
    setMorphedOpen(false)
    setSelected(index)
  }

  function closePreview(lastUrl?: string) {
    setMorphOpen(false)
    setMorphedOpen(false)
    setSelected(null)
    if (lastUrl) {
      const card = shelf.current?.querySelector<HTMLElement>(`[data-art-url="${CSS.escape(lastUrl)}"]`)
      if (card?.isConnected) requestAnimationFrame(() => card.focus({ preventScroll: true }))
    }
  }

  return (
    <section className="wrap art-page">
      <header className="page-head"><span>04 / FAN ART</span><h1>二创画廊</h1></header>
      <div className="art-index">
        <div className="art-filters" role="group" aria-label="按二创类型筛选">
          {categories.map(type => (
            <button key={type} type="button" aria-pressed={category === type} onClick={() => filter(type)}>
              {type}
            </button>
          ))}
        </div>
        <p role="status">投稿封面预览 <b>{serial(visible.length)}</b></p>
      </div>
      <div className="art-shelf" ref={shelf}>
        {visible.map((work, index) => {
          const coverSrc = asset(work.cover)
          return (
            <button
              key={work.id}
              type="button"
              className="art-print"
              data-art-url={work.url}
              style={{ '--vt-name': `art-${work.number}` } as CSSProperties}
              aria-haspopup="dialog"
              aria-label={`预览：${work.title}，作者：${work.author}`}
              onClick={event => openPreview(index, event.currentTarget)}
            >
              <span className="art-cover">
                <img src={coverSrc} width="520" height="293" alt="" loading={index < 4 ? 'eager' : 'lazy'} referrerPolicy={isExternalUrl(coverSrc) ? 'no-referrer' : undefined} />
                <span aria-hidden>放大预览 ＋</span>
              </span>
              <span className="art-print-meta">
                <span>{work.type}</span>
                <span aria-hidden>FS — {work.number}</span>
              </span>
              <strong>{work.caption}</strong>
              <span className="art-author">@{work.author}</span>
            </button>
          )
        })}
      </div>
      <p className="art-notice">这里展示的是 B 站投稿封面，作品版权归原作者所有。打开预览可前往原作页面。</p>
      {selected !== null && (
        <Preview items={visible} start={selected} morph={morphOpen} morphed={morphedOpen} shelf={shelf} close={closePreview} />
      )}
    </section>
  )
}
