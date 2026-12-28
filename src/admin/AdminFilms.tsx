import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ApiError,
  createAdminFilm,
  deleteAdminFilm,
  fetchAdminFilms,
  serverMediaDetail,
  serverMediaSearch,
  updateAdminFilm,
  uploadAdminImage,
  type AdminFilm,
  type FilmLink,
} from '../api'
import { useCatalog } from '../CatalogContext'
import { hasStill, isExternalUrl, stillUrl as resolveStillUrl } from '../library'
import { sourceShortLabel, type MediaInfo } from '../mediaSearch'
import { Overlay } from '../Overlay'

function todayDate() {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
}

export function AdminFilms({ onChanged }: { onChanged: () => void }) {
  const { refreshCatalog, capabilities } = useCatalog()
  const [films, setFilms] = useState<AdminFilm[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [year, setYear] = useState('')
  const [kind, setKind] = useState('')
  const [onlyMissingStill, setOnlyMissingStill] = useState(false)
  const [onlyNoLinks, setOnlyNoLinks] = useState(false)
  const [editing, setEditing] = useState<AdminFilm | 'new' | null>(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    try {
      const res = await fetchAdminFilms()
      setFilms(res.films)
      setError('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载放映档案失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const years = useMemo(() => [...new Set(films.map(film => film.date.slice(0, 4)))].sort().reverse(), [films])
  const kinds = useMemo(() => [...new Set(films.map(film => film.kind))], [films])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return films.filter(film => {
      if (year && !film.date.startsWith(year)) return false
      if (kind && film.kind !== kind) return false
      if (onlyMissingStill && hasStill(film)) return false
      if (onlyNoLinks && film.links.length > 0) return false
      if (!q) return true
      return [film.id, film.title, film.date, film.kind, film.note ?? ''].some(f => f.toLowerCase().includes(q))
    })
  }, [films, query, year, kind, onlyMissingStill, onlyNoLinks])

  async function handleDelete(film: AdminFilm) {
    if (!window.confirm(`确定删除放映档案《${film.title}》（${film.date}）吗？关联的观影评论也会被清除。`)) return
    setFeedback('')
    setError('')
    try {
      await deleteAdminFilm(film.id)
      setFeedback(`已删除《${film.title}》`)
      await load()
      await refreshCatalog()
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  return (
    <div className="adm-section">
      <div className="adm-section-head">
        <div>
          <h2>放映档案管理</h2>
          <p>共收录 {films.length} 部放映记录；支持编辑片目、多集回放链接、上传剧照以及从 Bangumi / TMDB 导入资料。</p>
        </div>
        <button type="button" className="adm-btn-primary" onClick={() => setEditing('new')}>
          ＋ 新增放映档案
        </button>
      </div>

      <div className="adm-toolbar">
        <input
          type="search"
          className="adm-search"
          placeholder="搜索片名、ID、日期或备注…"
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
        <select className="adm-select" value={year} onChange={event => setYear(event.target.value)}>
          <option value="">全部年份</option>
          {years.map(item => <option key={item} value={item}>{item} 年</option>)}
        </select>
        <select className="adm-select" value={kind} onChange={event => setKind(event.target.value)}>
          <option value="">全部类型</option>
          {kinds.map(item => <option key={item} value={item}>{item}</option>)}
        </select>
        <label className="adm-check-all">
          <input type="checkbox" checked={onlyMissingStill} onChange={event => setOnlyMissingStill(event.target.checked)} />
          仅看缺剧照
        </label>
        <label className="adm-check-all">
          <input type="checkbox" checked={onlyNoLinks} onChange={event => setOnlyNoLinks(event.target.checked)} />
          仅看无回放
        </label>
      </div>

      {feedback && <p className="adm-toast" role="status">{feedback}</p>}
      {error && <p className="adm-error" role="alert">{error}</p>}

      {loading ? (
        <p className="adm-empty">正在加载放映档案…</p>
      ) : !filtered.length ? (
        <p className="adm-empty">没有符合筛选条件的放映档案。</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>剧照</th>
                <th>日期 / ID</th>
                <th>片名与备注</th>
                <th>类型</th>
                <th>评分</th>
                <th>回放</th>
                <th>社区</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(film => {
                const still = hasStill(film)
                const src = still ? resolveStillUrl(film) : ''
                return (
                  <tr key={film.id}>
                    <td>
                      <div className="adm-thumb">
                        {still ? (
                          <img src={src} alt="" loading="lazy" referrerPolicy={isExternalUrl(src) ? 'no-referrer' : undefined} />
                        ) : (
                          <span>无图</span>
                        )}
                      </div>
                    </td>
                    <td className="adm-mono-cell">
                      <strong>{film.date}</strong>
                      <small>{film.id}</small>
                    </td>
                    <td>
                      <strong>{film.title}</strong>
                      {film.note && <small className="adm-subline">{film.note}</small>}
                    </td>
                    <td><span className="adm-pill">{film.kind}</span></td>
                    <td>{film.score != null ? `★ ${film.score.toFixed(1)}` : '—'}</td>
                    <td>{film.links.length ? `${film.links.length} 条` : <span className="adm-muted">无</span>}</td>
                    <td className="adm-mono-cell">
                      <span>{film.commentCount} 评</span>
                      {film.communityRating != null && <small>★ {film.communityRating.toFixed(1)} ({film.ratingCount})</small>}
                    </td>
                    <td>
                      <div className="adm-row-actions">
                        <button type="button" className="adm-btn-ghost" onClick={() => setEditing(film)}>编辑</button>
                        <button type="button" className="adm-btn-danger" onClick={() => void handleDelete(film)}>删除</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <FilmEditorModal
          film={editing === 'new' ? null : editing}
          tmdbReady={capabilities.tmdbConfigured}
          onClose={() => setEditing(null)}
          onSaved={async savedTitle => {
            setEditing(null)
            setFeedback(`已保存放映档案《${savedTitle}》`)
            await load()
            await refreshCatalog()
            onChanged()
          }}
        />
      )}
    </div>
  )
}

function FilmEditorModal({
  film,
  tmdbReady,
  onClose,
  onSaved,
}: {
  film: AdminFilm | null
  tmdbReady: boolean
  onClose: () => void
  onSaved: (title: string) => Promise<void>
}) {
  const isNew = !film
  const [id, setId] = useState(film?.id || '')
  const [date, setDate] = useState(film?.date || todayDate())
  const [title, setTitle] = useState(film?.title || '')
  const [kind, setKind] = useState(film?.kind || '电影')
  const [score, setScore] = useState(film?.score != null ? String(film.score) : '')
  const [note, setNote] = useState(film?.note || '')
  const [stillUrl, setStillUrl] = useState(film?.stillUrl || '')
  const [meta, setMeta] = useState<MediaInfo | null>(film?.meta ?? null)
  const [links, setLinks] = useState<FilmLink[]>(film?.links.length ? film.links : [{ label: '观看回放', url: '' }])

  const [lookup, setLookup] = useState(film?.title || '')
  const [matches, setMatches] = useState<MediaInfo[]>([])
  const [searching, setSearching] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function doLookup() {
    if (!lookup.trim()) return
    setSearching(true)
    try {
      const res = await serverMediaSearch(lookup.trim(), tmdbReady ? 'both' : 'bangumi')
      setMatches(res.items)
    } catch {
      setMatches([])
    } finally {
      setSearching(false)
    }
  }

  async function applyMatch(picked: MediaInfo) {
    setTitle(picked.title)
    setKind(picked.kind)
    if (picked.score != null && !score) setScore(String(picked.score))
    if (picked.poster && !stillUrl) setStillUrl(picked.poster)
    setMeta(picked)
    setMatches([])
    if (!picked.enriched) {
      try {
        const res = await serverMediaDetail(picked.source, picked.externalId, picked.mediaType)
        setMeta(res.item)
      } catch {
        // Keep base match.
      }
    }
  }

  async function handleUpload(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const saved = await uploadAdminImage(file, 'stills')
      setStillUrl(saved.url)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '上传剧照失败')
    } finally {
      setUploading(false)
    }
  }

  function moveLink(index: number, delta: number) {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= links.length) return
    const copy = [...links]
    const [moved] = copy.splice(index, 1)
    copy.splice(nextIdx, 0, moved)
    setLinks(copy)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const cleanLinks = links
        .map(link => ({ label: link.label.trim(), url: link.url.trim() }))
        .filter(link => link.label && link.url)

      const payload = {
        ...(isNew && id.trim() ? { id: id.trim() } : {}),
        date,
        title: title.trim(),
        kind: kind.trim(),
        score: score.trim() === '' ? null : Number(score),
        note: note.trim() || undefined,
        stillUrl: stillUrl.trim() || undefined,
        links: cleanLinks,
        meta,
      }
      if (isNew) await createAdminFilm(payload)
      else await updateAdminFilm(film.id, payload)
      await onSaved(title.trim())
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存档案失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Overlay label={isNew ? '新增放映档案' : `编辑放映档案：${film.title}`} close={onClose} className="adm-overlay adm-overlay-wide">
      <form className="adm-modal" onSubmit={submit}>
        <h3>{isNew ? '新增放映档案' : `编辑放映档案 · ${film.id}`}</h3>

        <div className="adm-import-box">
          <div className="adm-import-row">
            <input
              value={lookup}
              onChange={event => setLookup(event.target.value)}
              placeholder="输入片名从 Bangumi / TMDB 快速导入名称、海报与简介…"
            />
            <button type="button" className="adm-btn-ghost" disabled={searching} onClick={() => void doLookup()}>
              {searching ? '检索中…' : '导入资料'}
            </button>
          </div>
          {meta && (
            <p className="adm-import-active">
              已关联：{meta.title}（{sourceShortLabel(meta.source)}{meta.year ? ` · ${meta.year}` : ''}）
              {' '}
              <button type="button" className="adm-inline-link" onClick={() => setMeta(null)}>解除关联</button>
            </p>
          )}
          {matches.length > 0 && (
            <ul className="adm-import-list">
              {matches.slice(0, 6).map(entry => (
                <li key={`${entry.source}-${entry.externalId}`}>
                  <button type="button" onClick={() => void applyMatch(entry)}>
                    <strong>{entry.title}</strong>
                    <span>{sourceShortLabel(entry.source)} · {entry.kind}{entry.year ? ` · ${entry.year}` : ''}{entry.score != null ? ` · ★${entry.score}` : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="adm-grid-2">
          <label className="adm-field">
            放映日期
            <input type="date" value={date} onChange={event => setDate(event.target.value)} required />
          </label>
          {isNew ? (
            <label className="adm-field">
              档案 ID <small>留空自动生成 YYYYMMDD-N</small>
              <input value={id} onChange={event => setId(event.target.value)} placeholder="例如 20260816-1" />
            </label>
          ) : (
            <label className="adm-field">
              档案 ID <small>不可变更</small>
              <input value={film.id} disabled />
            </label>
          )}
          <label className="adm-field">
            片名
            <input value={title} onChange={event => setTitle(event.target.value)} required />
          </label>
          <label className="adm-field">
            类型
            <input list="adm-kind-list" value={kind} onChange={event => setKind(event.target.value)} required />
            <datalist id="adm-kind-list">
              <option value="电影" />
              <option value="动画" />
              <option value="剧集" />
              <option value="纪录片" />
            </datalist>
          </label>
          <label className="adm-field">
            原导航评分 <small>0-10，可留空</small>
            <input type="number" step="0.1" min={0} max={10} value={score} onChange={event => setScore(event.target.value)} />
          </label>
          <label className="adm-field">
            备注 <small>选填</small>
            <input value={note} onChange={event => setNote(event.target.value)} placeholder="如：4K重制 / 圣诞加场" />
          </label>
        </div>

        <div className="adm-field">
          <span>自定义剧照 / 海报 <small>留空将使用内置 stills/{film?.id || 'ID'}.webp（如有）</small></span>
          <div className="adm-upload-row">
            <input value={stillUrl} onChange={event => setStillUrl(event.target.value)} placeholder="填写图片外链或点击右侧上传" />
            <label className="adm-upload-btn">
              {uploading ? '上传中…' : '上传剧照'}
              <input type="file" accept="image/*" onChange={event => void handleUpload(event.target.files?.[0])} hidden />
            </label>
          </div>
        </div>

        <div className="adm-links-editor">
          <div className="adm-links-head">
            <span>回放与分集链接 ({links.length})</span>
            <button type="button" onClick={() => setLinks(prev => [...prev, { label: prev.length ? `第${prev.length + 1}集` : '观看回放', url: '' }])}>
              ＋ 添加链接
            </button>
          </div>
          <div className="adm-links-scroll">
            {links.map((link, index) => (
              <div key={index} className="adm-link-row">
                <input
                  value={link.label}
                  placeholder="标签名（如 观看回放 / 第1集）"
                  onChange={event => setLinks(prev => prev.map((l, i) => (i === index ? { ...l, label: event.target.value } : l)))}
                />
                <input
                  value={link.url}
                  placeholder="https://www.bilibili.com/video/..."
                  onChange={event => setLinks(prev => prev.map((l, i) => (i === index ? { ...l, url: event.target.value } : l)))}
                />
                <button type="button" title="上移" onClick={() => moveLink(index, -1)}>↑</button>
                <button type="button" title="下移" onClick={() => moveLink(index, 1)}>↓</button>
                <button type="button" title="删除" onClick={() => setLinks(prev => prev.filter((_, i) => i !== index))}>×</button>
              </div>
            ))}
          </div>
        </div>

        {error && <p className="adm-error" role="alert">{error}</p>}
        <div className="adm-modal-foot">
          <button type="submit" className="adm-btn-primary" disabled={busy}>{busy ? '保存中…' : '保存放映档案'}</button>
          <button type="button" className="adm-btn-ghost" onClick={onClose}>取消</button>
        </div>
      </form>
    </Overlay>
  )
}
