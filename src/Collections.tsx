import { useMemo, useState } from 'react'
import { byId, dotted, isExternalUrl, sourceUrl, stillUrl, type Film, type OpenFilm } from './library'
import { useCatalog } from './CatalogContext'
import { impact } from './impact'
import { FilmStill } from './FilmStill'
import { Overlay } from './Overlay'
import { PrintField } from './PrintField'
import './collections.css'

const storageKey = 'funshiki:kings'
const blank = ['', '', '', '']
const animeIds = ['20251004-1', '20260329-1', '20260201-1', '20240609-1', '20241118-1', '20251212-1', '20260104-1', '20231105-1']
const suggested = ['20260719-1', '20260517-1', '20250119-1', '20250713-1', '20250126-1', '20250323-1', '20250803-1', '20241110-1']

type FeatureItem = {
  slug: string
  name: string
  title: string
  description: string
  films: Film[]
}

function readSeats(films: Film[]): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (Array.isArray(stored)) {
      return blank.map((_, index) =>
        stored.indexOf(stored[index]) === index && byId(stored[index], films) ? stored[index] : '',
      )
    }
  } catch {
    return blank
  }
  return blank
}

function Program({ feature, openFilm }: OpenFilm & { feature: FeatureItem }) {
  const [active, setActive] = useState(0)
  const cover = feature.films[active] ?? feature.films[0]
  if (!cover) return null
  return (
    <article className={`cl-spread cl-${feature.slug}`}>
      <div className="cl-cover">
        <button type="button" className="cl-screen" onClick={event => openFilm(cover, event.currentTarget)}>
          <FilmStill film={cover} />
          <span>{cover.title} ↗</span>
        </button>
        <div className="cl-intro">
          <span>{feature.name}　/　共 {feature.films.length} 部</span>
          <h2>{feature.title}</h2>
          <p>{feature.description}</p>
        </div>
      </div>
      <div className="cl-track">
        <div className="cl-row-head">
          <span>放映片目</span>
          {feature.slug === 'scores'
            ? <a href={sourceUrl} target="_blank" rel="noreferrer">原导航评分 ↗</a>
            : <span>放映日期</span>}
        </div>
        {feature.films.map((film, index) => (
          <button type="button" className="cl-track-row" key={film.id} data-preview={active === index}
            onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onClick={event => openFilm(film, event.currentTarget)}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <FilmStill film={film} />
            <strong>{film.title}</strong>
            {feature.slug === 'scores' ? <b>★ {film.score?.toFixed(1)}</b> : <time dateTime={film.date}>{dotted(film.date)}</time>}
          </button>
        ))}
      </div>
    </article>
  )
}

function ChooseFilm({ films, options, seats, seat, choose, close }: {
  films: Film[]
  options: Film[]
  seats: string[]
  seat: number
  choose: (value: string) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const selected = seats[seat]
  const selectedFilm = selected ? byId(selected, films) : undefined
  const shown = options.filter(film =>
    !seats.includes(film.id) && film.title.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <Overlay label={`选择第 ${seat + 1} 席`} close={close}>
      <section className="cl-picker">
        <h2>选择第 {seat + 1} 席</h2>
        {selectedFilm && (
          <div className="cl-current">
            <strong>已选：{selectedFilm.title}</strong>
            <button type="button" onClick={() => choose('')}>移出此席</button>
          </div>
        )}
        <input type="search" aria-label="搜索候选片名" placeholder="搜索放映档案中的片名" value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && shown.length === 1) choose(shown[0].id)
          }} />
        <div className="cl-options scroll-shadow" key={query}>
          {shown.map(film => (
            <button key={film.id} type="button" onClick={() => choose(film.id)}>
              <FilmStill film={film} />
              <strong>{film.title}</strong>
              <span>{film.kind}</span>
            </button>
          ))}
          {!shown.length && <p role="status">找不到其他匹配作品，已入选的影片不能重复选择。</p>}
        </div>
      </section>
    </Overlay>
  )
}

function Kings({ openFilm, films }: OpenFilm & { films: Film[] }) {
  const options = useMemo(() => {
    const first = suggested.map(id => byId(id, films)).filter((item): item is Film => Boolean(item))
    const rest = films.filter(film => !suggested.includes(film.id))
    return [...first, ...rest]
  }, [films])
  const [seats, setSeats] = useState(() => readSeats(films))
  const [seat, setSeat] = useState<number | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState(false)
  const headerFilm = byId('20260517-1', films) ?? films[0]
  const headerSrc = headerFilm ? stillUrl(headerFilm) : ''

  function save(next: string[]) {
    setSeats(next)
    setSeat(null)
    setConfirm(false)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setError(false)
    } catch {
      setError(true)
    }
  }
  return (
    <section className="cl-kings">
      <header>
        <PrintField />
        {headerSrc && <img alt="" src={headerSrc} referrerPolicy={isExternalUrl(headerSrc) ? 'no-referrer' : undefined} />}
        <div>
          <span>泛团自选特辑</span>
          <h2>烂片四大天王</h2>
          <p>从看过的片子里选出你的四席。<br />粉丝个人片单，不代表泛式观点。</p>
        </div>
      </header>
      <div className="cl-seats">
        {seats.map((id, index) => {
          const film: Film | undefined = id ? byId(id, films) : undefined
          const choose = () => {
            setSeat(index)
            setConfirm(false)
          }
          return (
            <div className="cl-seat" key={index}>
              <button type="button" onClick={film ? event => openFilm(film, event.currentTarget) : choose}
                aria-label={film ? `查看${film.title}` : `选择第 ${index + 1} 席`}>
                <span className="cl-slot" id={`seat-${index}`}>
                  {film ? <FilmStill film={film} /> : <span className="cl-add" aria-hidden>＋</span>}
                  <b>0{index + 1}</b>
                </span>
                <strong>{film?.title ?? '选择影片'}</strong>
              </button>
              {film && <button className="cl-change" type="button" aria-label={`更换第 ${index + 1} 席`} onClick={choose}>更换</button>}
            </div>
          )
        })}
      </div>
      <div className="cl-save">
        <span role="status">
          已选 {seats.filter(Boolean).length} / 4 · {error ? '本地存储不可用，选择仅在当前页面生效' : '仅保存在本机浏览器'}
        </span>
        {confirm && <button type="button" onClick={() => setConfirm(false)}>取消</button>}
        <button type="button" disabled={!seats.some(Boolean)} onClick={() => confirm ? save(blank) : setConfirm(true)}>
          {confirm ? '确认清空' : '重置片单'}
        </button>
      </div>
      {seat !== null && <ChooseFilm films={films} options={options} seat={seat} seats={seats} close={() => setSeat(null)}
        choose={id => {
          save(seats.map((old, index) => index === seat ? id : old))
          if (id) requestAnimationFrame(() => {
            const slot = document.getElementById(`seat-${seat}`)
            if (slot) impact(slot, 'vote')
          })
        }} />}
    </section>
  )
}

export function Collections({ openFilm, section }: OpenFilm & { section?: string }) {
  const { films } = useCatalog()
  const features = useMemo<FeatureItem[]>(() => {
    const series = (name: string) => films.filter(film => film.title.startsWith(name))
      .sort((left, right) => left.id.localeCompare(right.id))
    const animePicked = animeIds.map(id => byId(id, films)).filter((item): item is Film => Boolean(item))
    return [
      {
        slug: 'scores', name: '高分佳作', title: '那些值得重看的夜晚',
        description: '原导航标分 8.5 及以上，按分数降序排列。分数来自收录资料，不代表泛式的个人评价。',
        films: films.filter(film => (film.score ?? 0) >= 8.5).sort((left, right) => right.score! - left.score!),
      },
      {
        slug: 'sharks', name: '鲨卷风', title: '今天有雨，局部有鲨',
        description: '从洛杉矶到纽约，再到时空尽头。顺着放映记录，一次追完六场鲨鱼风暴。',
        films: series('鲨卷风'),
      },
      {
        slug: 'future', name: '回到未来', title: '时速八十八英里',
        description: '一辆改装车，三次时空冒险。从钟楼下的闪电出发，穿过未来，开进西部。',
        films: series('回到未来'),
      },
      {
        slug: 'magic', name: '哈利波特', title: '九又四分之三站台',
        description: '从第一封入学通知书到霍格沃茨的最后一战。重温 2025 年 9 月的八部连映。',
        films: series('哈利波特'),
      },
      {
        slug: 'anime', name: '动画特辑', title: '跳出画框的瞬间',
        description: '从银河列车到动画制作现场，沿着放映档案，走进八个截然不同的动画世界。',
        films: animePicked.length ? animePicked : films.filter(film => film.kind === '动画').slice(0, 8),
      },
    ]
  }, [films])

  const tabs = [...features, { slug: 'kings', name: '烂片四大天王' }]
  const feature = features.find(item => item.slug === section) ?? features[0]
  const active = section === 'kings' ? 'kings' : feature.slug
  return (
    <section className="wrap cl-page">
      <header className="page-head"><span>03 / COLLECTIONS</span><h1>主题片单</h1></header>
      <nav className="cl-index" aria-label="主题片单分组">
        {tabs.map(tab => (
          <a key={tab.slug} href={`#collections/${tab.slug}`} aria-current={active === tab.slug ? 'page' : undefined}>
            {tab.name}
          </a>
        ))}
      </nav>
      {active === 'kings' ? <Kings openFilm={openFilm} films={films} /> : <Program key={active} feature={feature} openFilm={openFilm} />}
    </section>
  )
}
