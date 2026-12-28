import { useEffect, useState, type FormEvent } from 'react'
import { hasStill, isExternalUrl, sourceUrl, stillUrl, type Film } from './library'
import { useCatalog } from './CatalogContext'
import {
  ApiError,
  deleteMyComment,
  fetchFilmCommunity,
  postFilmComment,
  submitFilmRating,
  type FilmComment,
} from './api'
import './detail.css'
import { impact } from './impact'

type Props = { film: Film; saved: boolean; toggleSave: () => void; morph?: boolean; morphed?: boolean }
type LocalComment = { created: number; name: string; text: string }
type FilmLog = { rating: number; comments: LocalComment[] }

const nicknameKey = 'funshiki:nickname'
const commentLimit = 500
const stars = [1, 2, 3, 4, 5]

function readLocal(key: string) {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function loadLog(key: string): FilmLog {
  const empty = { rating: 0, comments: [] }
  try {
    const stored = JSON.parse(readLocal(key) || 'null')
    if (!Array.isArray(stored?.comments)) return empty
    return {
      rating: stars.includes(stored.rating) ? stored.rating : 0,
      comments: stored.comments.filter((entry: LocalComment) =>
        Number.isFinite(entry?.created) &&
        typeof entry.name === 'string' &&
        typeof entry.text === 'string',
      ),
    }
  } catch {
    return empty
  }
}

function Replay({ film, saved, toggleSave }: Props) {
  const [first, ...others] = film.links
  const episodes = film.links.length > 3
  const primary = first?.label.startsWith('第') ? `从${first.label}开始` : first?.label
  return (
    <div className="fd-replay">
      <div className="fd-actions">
        {first ? (
          <a className="fd-watch" href={first.url} target="_blank" rel="noreferrer">
            {primary} <span aria-hidden>↗</span>
          </a>
        ) : <span className="fd-unavailable">暂无回放链接</span>}
        {!episodes && others.map(link => (
          <a key={link.url} href={link.url} target="_blank" rel="noreferrer">
            {link.label} <span aria-hidden>↗</span>
          </a>
        ))}
        <button type="button" onClick={event => {
          if (!saved) impact(event.currentTarget, 'spark')
          toggleSave()
        }} aria-pressed={saved}>
          <span aria-hidden>{saved ? '♥' : '♡'}</span>{saved ? '已收藏' : '收藏'}
        </button>
      </div>
      {episodes && (
        <details className="fd-episodes">
          <summary>分集跳转 <span>按直播观看顺序</span></summary>
          <div>
            {film.links.filter(link => link.label !== '观看回放').map(link => (
              <a key={link.url} href={link.url} target="_blank" rel="noreferrer">
                {link.label}
              </a>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

function CommunityLog({ film }: { film: Film }) {
  const { backendOnline } = useCatalog()
  const key = `funshiki:log:${film.id}`
  const [localLog, setLocalLog] = useState(() => loadLog(key))
  const [remoteComments, setRemoteComments] = useState<FilmComment[]>([])
  const [avgRating, setAvgRating] = useState<number | null>(null)
  const [ratingCount, setRatingCount] = useState(0)
  const [myRating, setMyRating] = useState(() => (backendOnline ? 0 : loadLog(key).rating))
  const [useRemote, setUseRemote] = useState(backendOnline)

  const [nickname, setNickname] = useState(() => readLocal(nicknameKey))
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [removeId, setRemoveId] = useState<number>()
  const [preview, setPreview] = useState(0)

  useEffect(() => {
    if (!backendOnline) {
      setUseRemote(false)
      setMyRating(loadLog(key).rating)
      return
    }
    let cancelled = false
    fetchFilmCommunity(film.id)
      .then(data => {
        if (cancelled) return
        setUseRemote(true)
        setRemoteComments(data.comments)
        setAvgRating(data.averageRating)
        setRatingCount(data.ratingCount)
        setMyRating(data.myRating)
      })
      .catch(() => {
        if (cancelled) return
        setUseRemote(false)
      })
    return () => { cancelled = true }
  }, [film.id, backendOnline, key])

  function persist(storageKey: string, value: string) {
    try {
      localStorage.setItem(storageKey, value)
      setError('')
      return true
    } catch {
      setError('保存失败，请检查浏览器是否允许本地存储或空间是否已满。')
      return false
    }
  }

  function saveLocal(next: FilmLog) {
    if (!persist(key, JSON.stringify(next))) return false
    setLocalLog(next)
    setMyRating(next.rating)
    return true
  }

  async function handleRate(value: number, target?: HTMLElement | null) {
    setNotice('')
    if (useRemote) {
      const prev = myRating
      setMyRating(value)
      try {
        const res = await submitFilmRating(film.id, value)
        setAvgRating(res.averageRating)
        setRatingCount(res.ratingCount)
        setMyRating(res.myRating)
        setError('')
        if (value > 0 && target) impact(target, value === 5 ? 'star' : 'spark')
      } catch (err) {
        setMyRating(prev)
        setError(err instanceof ApiError ? err.message : '评分提交失败')
      }
      return
    }
    if (saveLocal({ ...localLog, rating: value }) && value > 0 && target) {
      impact(target, value === 5 ? 'star' : 'spark')
    }
  }

  async function post(event: FormEvent) {
    event.preventDefault()
    const text = message.trim()
    if (!text || submitting) return
    setError('')
    setNotice('')

    if (useRemote) {
      setSubmitting(true)
      try {
        const res = await postFilmComment(film.id, {
          nickname: nickname.trim() || '匿名泛团',
          content: text,
          rating: myRating || null,
        })
        setRemoteComments(prev => [res.comment, ...prev])
        setMessage('')
        setRemoveId(undefined)
        setNotice(res.message)
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '发布评论失败，请稍后再试')
      } finally {
        setSubmitting(false)
      }
      return
    }

    const entry = { created: Date.now(), name: nickname.trim() || '匿名泛团', text }
    if (saveLocal({ ...localLog, comments: [entry, ...localLog.comments] })) {
      setMessage('')
      setRemoveId(undefined)
    }
  }

  async function deleteComment(id: number) {
    if (useRemote) {
      try {
        await deleteMyComment(film.id, id)
        setRemoteComments(prev => prev.filter(item => item.id !== id))
        setRemoveId(undefined)
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '删除评论失败')
      }
      return
    }
    if (saveLocal({ ...localLog, comments: localLog.comments.filter(entry => entry.created !== id) })) {
      setRemoveId(undefined)
    }
  }

  const displayedComments = useRemote
    ? remoteComments
    : localLog.comments.map(entry => ({
        id: entry.created,
        filmId: film.id,
        nickname: entry.name,
        content: entry.text,
        rating: null,
        status: 'approved' as const,
        mine: true,
        createdAt: new Date(entry.created).toISOString(),
      }))

  return (
    <section className="fd-log">
      <div className="fd-log-head">
        <h3>泛团观影手记</h3>
        <span>
          {useRemote
            ? (avgRating !== null ? `泛团均分 ★ ${avgRating.toFixed(1)}（${ratingCount} 人评分）` : '评分与影评公开同步至社区')
            : '离线模式 · 评分和评论仅保存在本机浏览器'}
        </span>
      </div>
      <div className="fd-rating">
        <span>我的评分</span>
        <div className="fd-stars" role="radiogroup" aria-label="我的评分" onMouseLeave={() => setPreview(0)}>
          {stars.map(value => (
            <label key={value} onMouseEnter={() => setPreview(value)}>
              <input
                type="radio"
                name="fd-personal-rating"
                value={value}
                aria-label={`${value} 星`}
                checked={myRating === value}
                onChange={event => void handleRate(value, event.currentTarget.closest('label'))}
              />
              <span className={value <= (preview || myRating) ? 'fd-lit' : ''} aria-hidden>★</span>
            </label>
          ))}
        </div>
        {myRating > 0 && (
          <button type="button" onClick={() => void handleRate(0)}>清除评分</button>
        )}
      </div>
      <form className="fd-editor" onSubmit={post}>
        <textarea
          aria-label="评论内容"
          rows={3}
          maxLength={commentLimit}
          placeholder="还记得那晚的哪一幕？"
          value={message}
          onChange={event => setMessage(event.target.value)}
        />
        <div>
          <label>
            昵称
            <input
              value={nickname}
              placeholder="匿名泛团"
              maxLength={18}
              autoComplete="nickname"
              onChange={event => {
                const next = event.target.value
                setNickname(next)
                persist(nicknameKey, next)
              }}
            />
          </label>
          <span>{message.length}/{commentLimit}</span>
          <button type="submit" disabled={submitting || !message.trim()}>{submitting ? '发布中…' : '发布评论'}</button>
        </div>
      </form>
      {notice && <p className="fd-notice" role="status">{notice}</p>}
      {error && <p className="fd-error" role="alert">{error}</p>}
      <div className="fd-comments">
        <h4 role="status">评论 <span>{displayedComments.length}</span></h4>
        {displayedComments.map(entry => (
          <article key={entry.id}>
            <div className="fd-byline">
              <strong>{entry.nickname}</strong>
              {entry.rating ? <span className="fd-comment-stars">{'★'.repeat(entry.rating)}</span> : null}
              {entry.status === 'pending' && <span className="fd-comment-pending">待审核</span>}
              <time dateTime={entry.createdAt}>
                {new Date(entry.createdAt).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })}
              </time>
              {entry.mine && (removeId === entry.id ? (
                <>
                  <button type="button" onClick={() => void deleteComment(entry.id)}>确认删除</button>
                  <button type="button" onClick={() => setRemoveId(undefined)}>取消</button>
                </>
              ) : (
                <button type="button" onClick={() => setRemoveId(entry.id)}>删除</button>
              ))}
            </div>
            <p>{entry.content}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

export function FilmDetail({ film, saved, toggleSave, morph, morphed }: Props) {
  const imgSrc = hasStill(film) ? stillUrl(film) : ''
  return (
    <article className="fd-detail" data-morphed={morphed ? '' : undefined}>
      <header className="fd-visual" style={morph ? { viewTransitionName: 'active-poster' } : undefined}>
        {imgSrc && <img alt="" src={imgSrc} width={880} height={495} referrerPolicy={isExternalUrl(imgSrc) ? 'no-referrer' : undefined} />}
        <div className="fd-signal" aria-hidden>CH.33989</div>
        <div className="fd-title">
          <div>{film.kind} <span>/</span> <time dateTime={film.date}>{film.date.replaceAll('-', '.')}</time></div>
          <h2>{film.title}</h2>
        </div>
      </header>
      <div className="fd-inner">
        <div className="fd-data">
          <a href={sourceUrl} target="_blank" rel="noreferrer">
            {film.score !== null ? (
              <><b>★ {film.score.toFixed(1)}</b> 原导航评分 · 非主播评分</>
            ) : '原导航未标分'}
            <span aria-hidden>↗</span>
          </a>
          {film.note && <span>{film.note}</span>}
        </div>
        {film.meta?.summary && (
          <div className="fd-meta-box">
            <div className="fd-meta-line">
              {film.meta.year && <span>{film.meta.year}</span>}
              {film.meta.director && <span>导演：{film.meta.director}</span>}
              {film.meta.runtime && <span>{film.meta.runtime}</span>}
              {film.meta.tags?.slice(0, 4).map(tag => <b key={tag}>{tag}</b>)}
            </div>
            <p>{film.meta.summary}</p>
          </div>
        )}
        <Replay key={film.id} film={film} saved={saved} toggleSave={toggleSave} />
        <CommunityLog key={`log-${film.id}`} film={film} />
      </div>
    </article>
  )
}
