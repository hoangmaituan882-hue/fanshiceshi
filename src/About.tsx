import { useMemo, useState } from 'react'
import { asset, authorUrl, byId, dotted, hasStill, isExternalUrl, liveUrl, sourceUrl, stillUrl, type Film, type OpenFilm } from './library'
import { useCatalog } from './CatalogContext'
import './about.css'
import { impact } from './impact'

export function About({ openFilm }: OpenFilm) {
  const { films: archive, backendOnline } = useCatalog()
  const reel = useMemo(() => archive.filter(film => hasStill(film) && film.links.length), [archive])
  const seats = useMemo(() => byId('20260329-1', archive) ?? archive[0], [archive])
  const dates = useMemo(() => new Set(archive.map(film => film.date)), [archive])
  const [picked, setPicked] = useState<Film | undefined>(undefined)

  const current = picked ?? seats
  const credits = !picked || picked.id === seats?.id
  const currentSrc = credits ? asset('channel-3.webp') : current ? stillUrl(current) : asset('channel-3.webp')

  function rewind() {
    const options = reel.filter(film => film.id !== seats?.id && film.id !== current?.id)
    if (!options.length) return
    setPicked(options[Math.floor(Math.random() * options.length)])
  }

  return (
    <section className="wrap about">
      <header className="page-head"><span>06 / END CREDITS</span><h1>关于本站</h1></header>
      <div className="end-roll">
        <img src={currentSrc} alt={`${current?.title ?? '放映会'} 剧照`} referrerPolicy={isExternalUrl(currentSrc) ? 'no-referrer' : undefined} />
        {!credits && current && <span key={current.id} className="roll-tracking" aria-hidden />}
        <div className="roll-text">
          <div aria-live="polite">
            {credits ? (
              <>
                <small>CH. 33989　/　THE END</small>
                <h2>散场了，<br />下周日见<span>。</span></h2>
                <p>有时记得电影，有时只记得<br />那天晚上大家笑得有多大声。</p>
              </>
            ) : current ? (
              <>
                <small>REWIND　/　{dotted(current.date)}</small>
                <h2 className="roll-title">{current.title}</h2>
                <button type="button" className="roll-play" onClick={() => openFilm(current)}>打开那晚的放映记录 →</button>
              </>
            ) : null}
          </div>
          <div className="roll-actions">
            <button type="button" onClick={event => {
              rewind()
              impact(event.currentTarget, 'flip')
            }}><i aria-hidden />{credits ? '随机倒带' : '再倒一次'}</button>
            {!credits && <button type="button" onClick={() => setPicked(undefined)}>回到片尾</button>}
          </div>
        </div>
      </div>
      <div className="roll-notes">
        <div>
          <h2>泛式放映会</h2>
          <p>
            这里是泛团的非官方观影档案。
            {archive.length > 0 && `从 ${dotted(archive.at(-1)!.date)} 到 ${dotted(archive[0].date)}，我们按开映日期整理了 ${dates.size} 组放映记录，共 ${archive.length} 部作品。`}
          </p>
          <a className="roll-host" href={authorUrl} rel="noreferrer" target="_blank">
            <img src={asset('avatar.webp')} alt="" />泛式的哔哩哔哩空间 ↗
          </a>
        </div>
        <dl>
          <div>
            <dt>放映记录</dt>
            <dd>感谢 <a href={sourceUrl} target="_blank" rel="noreferrer">和火沐枫Mumu 的录播导航 ↗</a>。星标分数沿用导航标注，不代表泛式的评价。周日 20:00 是惯例时间，实际安排以主播动态和<a href={liveUrl} target="_blank" rel="noreferrer">直播间 ↗</a>为准。</dd>
          </div>
          <div>
            <dt>社区互动</dt>
            <dd>
              {backendOnline
                ? '影片提名（审核通过后公开）、打气票数与观众观影手记均已接入服务器持久化；收藏与烂片四大天王仍保存在本机浏览器。'
                : '当前处于离线静态模式，收藏、评论、提名和自选片单仅保存在本机浏览器。'}
            </dd>
          </div>
          <div>
            <dt>影像来源</dt>
            <dd>剧照资料来自 <a href={asset('stills/credits.json')} target="_blank" rel="noreferrer">TMDB 等公开页面 ↗</a> 与 Bangumi 公开条目，本站与 TMDB / Bangumi 无隶属关系。二创封面来自哔哩哔哩，版权归原作者所有。</dd>
          </div>
          <div>
            <dt>交互动效</dt>
            <dd><a href="https://github.com/finktheartist/sakuga-vfx/tree/7528b254aad27dbb60273ad37961457139da6680" target="_blank" rel="noreferrer">Sakuga VFX ↗</a> · Justin Finkelman · <a href={asset('vendor/sakuga/LICENSE')}>MIT License</a></dd>
          </div>
          <div>
            <dt>星空摄影</dt>
            <dd><a href="https://www.eso.org/public/images/eso0932a/" target="_blank" rel="noreferrer">ESO/S. Brunier ↗</a>，依据 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0 ↗</a> 裁切、调色并合成至首页背景。</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
