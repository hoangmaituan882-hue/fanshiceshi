import { useEffect, useRef, useState } from 'react'
import { Overlay } from './Overlay'
import {
  enrichMediaInfo,
  searchMedia,
  sourceLabel,
  sourceShortLabel,
  type MediaInfo,
  type SearchProvider,
} from './mediaSearch'

type MediaInfoModalProps = {
  slipTitle: string
  initialMeta?: MediaInfo
  canAttach: boolean
  isAttached: boolean
  provider: SearchProvider
  onProviderChange: (provider: SearchProvider) => void
  tmdbKey: string
  serverProxy?: boolean
  serverTmdbConfigured?: boolean
  onSaveTmdbKey: (nextKey: string) => void
  onSelectMatch?: (meta: MediaInfo) => void
  onAttach?: (meta: MediaInfo) => void
  onClose: () => void
}

const providers: Array<{ value: SearchProvider; label: string }> = [
  { value: 'bangumi', label: 'Bangumi' },
  { value: 'tmdb', label: 'TMDB' },
  { value: 'both', label: '双源' },
]

export function MediaInfoModal({
  slipTitle,
  initialMeta,
  canAttach,
  isAttached,
  provider,
  onProviderChange,
  tmdbKey,
  serverProxy = false,
  serverTmdbConfigured = false,
  onSaveTmdbKey,
  onSelectMatch,
  onAttach,
  onClose,
}: MediaInfoModalProps) {
  const [view, setView] = useState<'detail' | 'search'>(initialMeta ? 'detail' : 'search')
  const [meta, setMeta] = useState<MediaInfo | undefined>(initialMeta)
  const [enriching, setEnriching] = useState(false)
  const [attachedNow, setAttachedNow] = useState(isAttached)

  const [query, setQuery] = useState(slipTitle)
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<MediaInfo[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [needsTmdbKey, setNeedsTmdbKey] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const [showKeyForm, setShowKeyForm] = useState(false)
  const [keyDraft, setKeyDraft] = useState(tmdbKey)

  const searchAbort = useRef<AbortController | null>(null)
  const enrichAbort = useRef<AbortController | null>(null)

  useEffect(() => {
    setKeyDraft(tmdbKey)
  }, [tmdbKey])

  useEffect(() => {
    return () => {
      searchAbort.current?.abort()
      enrichAbort.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (view !== 'detail' || !meta || meta.enriched) return
    enrichAbort.current?.abort()
    const controller = new AbortController()
    enrichAbort.current = controller
    setEnriching(true)
    enrichMediaInfo(meta, tmdbKey, controller.signal, serverProxy)
      .then(updated => {
        if (controller.signal.aborted) return
        setMeta(updated)
        onSelectMatch?.(updated)
      })
      .catch(() => {
        // Keep search-level metadata on enrichment failure.
      })
      .finally(() => {
        if (!controller.signal.aborted) setEnriching(false)
      })
  }, [view, meta?.source, meta?.externalId, meta?.enriched, tmdbKey])

  async function runLookup(targetQuery: string, targetProvider: SearchProvider, activeKey = tmdbKey) {
    const trimmed = targetQuery.trim()
    if (!trimmed) {
      setResults([])
      setErrors([])
      setNeedsTmdbKey(false)
      setHasSearched(false)
      return
    }
    searchAbort.current?.abort()
    const controller = new AbortController()
    searchAbort.current = controller
    setSearching(true)
    setErrors([])
    setNeedsTmdbKey(false)
    try {
      const outcome = await searchMedia(trimmed, targetProvider, activeKey, controller.signal, serverProxy)
      if (controller.signal.aborted) return
      setResults(outcome.items)
      setErrors(outcome.errors)
      setNeedsTmdbKey(outcome.needsTmdbKey)
      setHasSearched(true)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setErrors(['检索失败，请稍后重试'])
      setHasSearched(true)
    } finally {
      if (!controller.signal.aborted) setSearching(false)
    }
  }

  useEffect(() => {
    if (view === 'search' && !hasSearched && query.trim()) {
      void runLookup(query, provider)
    }
  }, [view])

  function pickResult(item: MediaInfo) {
    setMeta(item)
    setAttachedNow(false)
    setView('detail')
    onSelectMatch?.(item)
  }

  function handleProviderSwitch(next: SearchProvider) {
    onProviderChange(next)
    if (next === 'tmdb' && !tmdbKey) {
      setShowKeyForm(true)
    }
    if (query.trim()) {
      void runLookup(query, next)
    }
  }

  function handleSaveKey() {
    const trimmed = keyDraft.trim()
    const nextProvider: SearchProvider = trimmed && provider === 'bangumi' ? 'both' : provider
    onSaveTmdbKey(trimmed)
    setShowKeyForm(false)
    if (trimmed && query.trim() && (nextProvider === 'tmdb' || nextProvider === 'both')) {
      void runLookup(query, nextProvider, trimmed)
    }
  }

  const activeTitle = meta?.title || slipTitle

  return (
    <Overlay label={`${activeTitle} 影片资料`} close={onClose} className="rq-info-overlay">
      <div className="rq-modal">
        {view === 'detail' && meta ? (
          <>
            <div className="rq-modal-hero">
              <div className="rq-modal-poster">
                {meta.poster ? (
                  <img src={meta.poster} alt={`${meta.title} 海报`} referrerPolicy="no-referrer" />
                ) : (
                  <div className="rq-poster-fallback" aria-hidden="true">
                    <span>{sourceShortLabel(meta.source)}</span>
                    <small>{meta.kind}</small>
                  </div>
                )}
              </div>

              <div className="rq-modal-main">
                <div className="rq-modal-badges">
                  <span className={`rq-source-badge rq-src-${meta.source}`}>{sourceLabel(meta.source)}</span>
                  <span className="rq-meta-chip">{meta.platform || meta.kind}</span>
                  {meta.year && <span className="rq-meta-chip">{meta.year}</span>}
                  {meta.score != null && (
                    <span className="rq-score-chip">
                      ★ {meta.score.toFixed(1)}
                      {meta.votes ? <small>({meta.votes.toLocaleString()}人)</small> : null}
                    </span>
                  )}
                  {meta.rank ? <span className="rq-meta-chip">BGM #{meta.rank}</span> : null}
                </div>

                <h2 className="rq-modal-title">{meta.title}</h2>
                {meta.originalTitle && <p className="rq-modal-origin">{meta.originalTitle}</p>}

                <dl className="rq-modal-facts">
                  {meta.date && (
                    <div>
                      <dt>首播 / 上映</dt>
                      <dd>{meta.date}</dd>
                    </div>
                  )}
                  {(meta.episodes || meta.runtime) && (
                    <div>
                      <dt>篇幅 / 时长</dt>
                      <dd>{[meta.episodes ? `${meta.episodes} 话` : '', meta.runtime ?? ''].filter(Boolean).join(' · ')}</dd>
                    </div>
                  )}
                  {meta.director && (
                    <div>
                      <dt>导演 / 监督</dt>
                      <dd>{meta.director}</dd>
                    </div>
                  )}
                  {meta.studio && (
                    <div>
                      <dt>制作 / 出品</dt>
                      <dd>{meta.studio}</dd>
                    </div>
                  )}
                  {meta.region && (
                    <div>
                      <dt>国家 / 地区</dt>
                      <dd>{meta.region}</dd>
                    </div>
                  )}
                </dl>

                {enriching && <p className="rq-modal-hint">正在从 {sourceLabel(meta.source)} 补充完整演职与片长信息…</p>}

                {meta.tags?.length ? (
                  <div className="rq-tag-row">
                    {meta.tags.map(tag => (
                      <span key={tag} className="rq-genre-pill">{tag}</span>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="rq-modal-summary">
              <h3>剧情简介</h3>
              <p>{meta.summary || '该数据源暂未收录中文简介。'}</p>
            </div>

            <div className="rq-modal-actions">
              <a
                className="rq-modal-primary"
                href={meta.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                前往 {sourceLabel(meta.source)} 查看完整条目 <span aria-hidden="true">↗</span>
              </a>
              {canAttach && onAttach && (
                <button
                  type="button"
                  className="rq-modal-secondary"
                  disabled={attachedNow}
                  onClick={() => {
                    onAttach(meta)
                    setAttachedNow(true)
                  }}
                >
                  {attachedNow ? '✓ 已保存到这条提名' : '保存到这条提名'}
                </button>
              )}
              {onSelectMatch && (
                <button
                  type="button"
                  className="rq-modal-ghost"
                  onClick={() => setView('search')}
                >
                  切换条目 / 重新检索
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="rq-modal-lookup">
            <div className="rq-modal-lookup-head">
              <h2>检索影片资料</h2>
              <div className="rq-source-wrap">
                <div className="rq-source-bar" role="group" aria-label="选择检索数据源">
                  {providers.map(option => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={provider === option.value}
                      onClick={() => handleProviderSwitch(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {!serverTmdbConfigured && (
                  <button
                    type="button"
                    className={`rq-key-btn${tmdbKey ? ' is-ready' : ''}`}
                    aria-expanded={showKeyForm}
                    onClick={() => setShowKeyForm(open => !open)}
                  >
                    <i aria-hidden="true" /> 密钥
                  </button>
                )}
              </div>
            </div>

            {showKeyForm && (
              <div className="rq-key-box">
                <div className="rq-key-row">
                  <input
                    type="password"
                    value={keyDraft}
                    onChange={event => setKeyDraft(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        handleSaveKey()
                      }
                    }}
                    placeholder="粘贴 TMDB v4 Token 或 v3 API Key"
                    autoComplete="off"
                    aria-label="TMDB API 密钥"
                  />
                  <button type="button" onClick={handleSaveKey}>保存</button>
                  {tmdbKey && (
                    <button
                      type="button"
                      className="rq-key-clear"
                      onClick={() => {
                        setKeyDraft('')
                        onSaveTmdbKey('')
                      }}
                    >
                      清除
                    </button>
                  )}
                </div>
                <p className="rq-key-note">
                  仅保存在本机浏览器。可在{' '}
                  <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer">
                    TMDB API 设置页 ↗
                  </a>{' '}
                  免费获取。
                </p>
              </div>
            )}

            <form
              className="rq-modal-search"
              onSubmit={event => {
                event.preventDefault()
                void runLookup(query, provider)
              }}
            >
              <input
                type="text"
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="输入片名检索 Bangumi / TMDB…"
                aria-label="检索片名"
              />
              <button type="submit" disabled={searching || !query.trim()}>
                {searching ? '检索中…' : '检索'}
              </button>
            </form>

            {needsTmdbKey && (
              <p className="rq-search-notice">
                {provider === 'tmdb'
                  ? '尚未配置 TMDB 密钥，无法单独检索 TMDB。'
                  : '尚未配置 TMDB 密钥，当前仅展示 Bangumi 检索结果。'}
                {' '}
                <button type="button" onClick={() => setShowKeyForm(true)}>立即配置</button>
                {provider === 'tmdb' && (
                  <>
                    {' · '}
                    <button type="button" onClick={() => handleProviderSwitch('bangumi')}>改用 Bangumi 检索</button>
                  </>
                )}
              </p>
            )}

            {errors.map(error => (
              <p key={error} className="rq-search-error" role="alert">{error}</p>
            ))}

            {searching ? (
              <div className="rq-search-skeleton" aria-live="polite">
                <div />
                <div />
                <div />
              </div>
            ) : results.length ? (
              <ul className="rq-result-list rq-modal-results scroll-shadow">
                {results.map(item => (
                  <li key={`${item.source}-${item.externalId}`}>
                    <button type="button" className="rq-result-item" onClick={() => pickResult(item)}>
                      <span className="rq-result-thumb">
                        {item.poster ? (
                          <img src={item.poster} alt="" loading="lazy" referrerPolicy="no-referrer" />
                        ) : (
                          <span>{sourceShortLabel(item.source)}</span>
                        )}
                      </span>
                      <span className="rq-result-body">
                        <strong>{item.title}</strong>
                        {item.originalTitle && <small className="rq-result-origin">{item.originalTitle}</small>}
                        <span className="rq-result-meta">
                          <em className={`rq-source-badge rq-src-${item.source}`}>{sourceShortLabel(item.source)}</em>
                          <span>{item.platform || item.kind}</span>
                          {item.year && <span>{item.year}</span>}
                          {item.score != null && <span className="rq-result-score">★ {item.score.toFixed(1)}</span>}
                          {item.episodes ? <span>{item.episodes} 话</span> : null}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : hasSearched && !needsTmdbKey ? (
              <p className="rq-search-empty">没有找到与「{query}」匹配的条目，试试原名或缩短关键词。</p>
            ) : null}

            {meta && (
              <div className="rq-modal-actions">
                <button type="button" className="rq-modal-ghost" onClick={() => setView('detail')}>
                  ← 返回当前详情
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Overlay>
  )
}
