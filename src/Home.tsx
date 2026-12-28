import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { asset, byId, dotted, isExternalUrl, stillUrl, type Film, type OpenFilm } from './library'
import { useCatalog } from './CatalogContext'
import { FilmStill } from './FilmStill'
import { PrintField } from './PrintField'
import { nextSunday } from './Schedule'
import { impact } from './impact'
import './home.css'

const channelIds = ['20251004-1', '20260412-2', '20260329-1', '20260111-2']
type HomeProps = OpenFilm & { channel: number; tune: Dispatch<SetStateAction<number>> }

function Marquee({ openFilm, channel, tune, channels }: HomeProps & { channels: Film[] }) {
  const cinema = useRef<HTMLElement>(null)
  const touch = useRef<{ left: number; top: number } | null>(null)
  const safeIndex = channels.length ? channel % channels.length : 0
  const movie = channels[safeIndex]
  const previous = useRef(safeIndex)
  useEffect(() => {
    const screen = cinema.current!
    const observer = new IntersectionObserver(([entry]) => {
      screen.toggleAttribute('data-paused', !entry.isIntersecting)
    })
    observer.observe(screen)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (previous.current === safeIndex) return
    previous.current = safeIndex
    const target = cinema.current?.querySelector('.tuner-lamps [aria-pressed=true]')
    if (target) impact(target, 'flip')
  }, [safeIndex])
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || !channels.length) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const screen = cinema.current
      if (!screen || screen.getBoundingClientRect().bottom <= 0) return
      if (event.target !== document.body && !screen.contains(event.target as Node)) return
      event.preventDefault()
      const step = event.key === 'ArrowLeft' ? -1 : 1
      tune(current => (current + step + channels.length) % channels.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tune, channels.length])

  function change(step: number) {
    if (!channels.length) return
    tune(current => (current + step + channels.length) % channels.length)
  }

  return (
    <section className="cinema" ref={cinema} aria-label="放映画面轮播" aria-roledescription="轮播"
      onTouchStart={event => {
        const start = event.touches[0]
        touch.current = event.touches.length === 1 ? { left: start.clientX, top: start.clientY } : null
      }}
      onTouchCancel={() => { touch.current = null }}
      onTouchEnd={event => {
        if (touch.current === null) return
        const distance = touch.current.left - event.changedTouches[0].clientX
        const vertical = touch.current.top - event.changedTouches[0].clientY
        if (Math.abs(distance) > Math.max(50, Math.abs(vertical) * 1.5)) change(Math.sign(distance))
        touch.current = null
      }}
    >
      <div className="tube">
        <div className="transmission">
          {channels.map((film, index) => (
            <picture className={`channel-${index + 1}`} key={film.id} aria-hidden={safeIndex !== index}>
              {index === 0 && <source media="(width <= 505px)" srcSet={asset('channel-1-portrait.webp')} />}
              <img className={safeIndex === index ? 'signal' : undefined} fetchPriority={safeIndex === index ? 'high' : 'low'}
                src={asset(`channel-${index + 1}.webp`)} alt={`${film.title} 剧照`} />
            </picture>
          ))}
        </div>
        <div className="speed" aria-hidden />
        <div className="cover-panel" aria-hidden><PrintField /></div>
        <div className="title-lockup">
          <div className="bang" aria-hidden><i /></div>
          <b className="roman-title" aria-hidden>★ SUNDAY NIGHT CINEMA ★</b>
          <h1 aria-label="泛式放映会" onAnimationEnd={event => {
            if ((event.target as Element).tagName === 'EM') impact(event.currentTarget, 'cover')
          }}>
            <span aria-hidden><i>泛</i><i>式</i></span>
            <span aria-hidden><i>放</i><i>映</i><i>会</i><em>!</em></span>
          </h1>
          <div className="twinkles" aria-hidden><i>✦</i><i>★</i><i>✦</i><i>★</i></div>
        </div>
        <a className="enter" href="#archive"><i aria-hidden />放映档案 <span aria-hidden>→</span></a>
        <div className="slogan">
          周日晚上八点<br />一起看电影吧！
        </div>
        {movie && (
          <button className="now-showing" type="button" onClick={() => openFilm(movie)} aria-label={`查看${movie.title}的放映回顾`}>
            <span><i>放映回顾</i> <time key={movie.date} dateTime={movie.date}>{dotted(movie.date)}</time></span>
            <strong aria-live="polite"><span key={movie.id}>{movie.title} <b aria-hidden>↗</b></span></strong>
          </button>
        )}
        <div className="tuner">
          <button type="button" aria-label="上一张" aria-keyshortcuts="ArrowLeft" onClick={() => change(-1)}><i /></button>
          <div className="tuner-lamps">
            <i aria-hidden style={{ transform: `translateX(${safeIndex * 100}%)` }} />
            {channels.map((item, index) => (
              <button key={item.id} type="button" aria-label={`切换到${item.title}`} aria-pressed={index === safeIndex} onClick={() => tune(index)} />
            ))}
          </div>
          <button type="button" aria-label="下一张" aria-keyshortcuts="ArrowRight" onClick={() => change(1)}><i /></button>
        </div>
      </div>
    </section>
  )
}

function NextScreening() {
  const { upcoming } = useCatalog()
  const [date, setDate] = useState(nextSunday)
  useEffect(() => {
    const timer = setInterval(() => setDate(nextSunday()), 30000)
    return () => clearInterval(timer)
  }, [])

  const shownDate = upcoming?.date || date
  const shownTime = upcoming?.timeText || '20:00'
  const weekday = '日一二三四五六'[new Date(`${shownDate}T12:00:00Z`).getUTCDay()]
  const headline = upcoming
    ? upcoming.status === 'cancelled'
      ? (upcoming.title || '本期休映')
      : upcoming.films.length
        ? upcoming.films.map(item => `《${item.title}》`).join(' + ')
        : (upcoming.title || '片目待定')
    : '片目待定'
  const subline = upcoming?.announcement || (
    upcoming?.status === 'confirmed'
      ? '后台已更新本期放映安排'
      : '按惯例预估，以泛式动态为准'
  )

  return (
    <a className="broadcast" href="#schedule">
      <div className="broadcast-title">
        <span aria-hidden>{upcoming?.status === 'confirmed' ? 'CONFIRMED!' : upcoming?.status === 'cancelled' ? 'NOTICE' : 'UP NEXT!'}</span>
        <strong>下次放映</strong>
      </div>
      <time dateTime={`${shownDate}T${shownTime}:00+08:00`}>{shownDate.slice(5).replace('-', '.')} <b>周{weekday}</b> {shownTime}</time>
      <p><b>{headline}</b><span>{subline}</span></p>
      <strong className="more">放映日程 <span>→</span></strong>
    </a>
  )
}

function Replays({ openFilm, recent }: OpenFilm & { recent: Film[] }) {
  return (
    <section className="replays wrap">
      <div className="section-rule">
        <h2>最近收录<b>REPLAY!</b></h2>
        <a className="more" href="#archive">全部档案 <span>→</span></a>
      </div>
      <div className="filmstrip">
        {recent.map(film => (
          <button key={film.id} onClick={event => openFilm(film, event.currentTarget)} type="button">
            <span className="strip-photo">
              <FilmStill film={film} />
            </span>
            <span className="strip-label"><time dateTime={film.date}>{dotted(film.date)}</time> {film.kind}</span>
            <strong>{film.title}</strong>
          </button>
        ))}
      </div>
    </section>
  )
}

function Specials() {
  const { films, gallery } = useCatalog()
  const kingsFilm = byId('20260517-1', films) ?? films[0]
  const artA = gallery[2] ?? gallery[0]
  const artB = gallery[3] ?? gallery[1] ?? gallery[0]
  const kingsSrc = kingsFilm ? stillUrl(kingsFilm) : ''
  const artASrc = artA ? asset(artA.cover) : ''
  const artBSrc = artB ? asset(artB.cover) : ''

  return (
    <div className="specials ink">
      <PrintField />
      <section className="wrap">
        <a href="#collections/kings" className="kings-banner">
          {kingsSrc && <img alt="" src={kingsSrc} loading="lazy" referrerPolicy={isExternalUrl(kingsSrc) ? 'no-referrer' : undefined} />}
          <div><small>泛团自选特辑</small><h2>烂片四大天王</h2></div>
          <span>选出你的四部 →</span>
        </a>
        <a href="#gallery" className="art-banner">
          {artASrc && <img src={artASrc} alt="" loading="lazy" referrerPolicy={isExternalUrl(artASrc) ? 'no-referrer' : undefined} />}
          {artBSrc && <img src={artBSrc} alt="" loading="lazy" referrerPolicy={isExternalUrl(artBSrc) ? 'no-referrer' : undefined} />}
          <div><small>FAN ART</small><h2>二创画廊</h2></div>
          <span>去逛逛 →</span>
        </a>
        <a className="request-line" href="#request">
          <span>★</span> 下周日，想和泛式一起看什么？ <strong>影片提名 →</strong>
        </a>
      </section>
    </div>
  )
}

export function Home({ openFilm, channel, tune }: HomeProps) {
  const { films } = useCatalog()
  const channels = useMemo(() => {
    const resolved = channelIds.map(id => byId(id, films)).filter((item): item is Film => Boolean(item))
    return resolved.length ? resolved : films.slice(0, 4)
  }, [films])
  const recent = useMemo(() => films.slice(0, 4), [films])

  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('printed')
        observer.unobserve(entry.target)
      }
    }, { threshold: .12 })
    document.querySelectorAll('.home .filmstrip, .home .specials .wrap').forEach(group => observer.observe(group))
    return () => observer.disconnect()
  }, [])
  return (
    <>
      <div className="station">
        <Marquee openFilm={openFilm} channel={channel} tune={tune} channels={channels} />
        <NextScreening />
      </div>
      <Replays openFilm={openFilm} recent={recent} />
      <Specials />
    </>
  )
}
