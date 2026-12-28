import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ApiError,
  batchAdminNominations,
  deleteAdminNomination,
  fetchAdminNominations,
  patchAdminNomination,
  promoteNomination,
  serverMediaDetail,
  serverMediaSearch,
  uploadAdminImage,
  type FilmLink,
  type NominationItem,
  type NominationStatus,
} from '../api'
import { useCatalog } from '../CatalogContext'
import { sourceShortLabel, type MediaInfo } from '../mediaSearch'
import { Overlay } from '../Overlay'

const statusTabs: Array<{ value: '' | NominationStatus; label: string }> = [
  { value: 'pending', label: '待审核' },
  { value: 'approved', label: '已通过 · 提名库' },
  { value: 'screened', label: '已放映' },
  { value: 'rejected', label: '未通过' },
  { value: '', label: '全部' },
]

const statusNames: Record<NominationStatus, string> = {
  pending: '待审核',
  approved: '已通过',
  rejected: '未通过',
  screened: '已放映',
}

function todayDate() {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
}

export function AdminNominations({ onChanged }: { onChanged: () => void }) {
  const { refreshCatalog, capabilities } = useCatalog()
  const [items, setItems] = useState<NominationItem[]>([])
  const [statusFilter, setStatusFilter] = useState<'' | NominationStatus>('pending')
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  const [rejectTarget, setRejectTarget] = useState<NominationItem | null>(null)
  const [rejectNote, setRejectNote] = useState('')

  const [editTarget, setEditTarget] = useState<NominationItem | null>(null)
  const [promoteTarget, setPromoteTarget] = useState<NominationItem | null>(null)

  async function load() {
    setLoading(true)
    try {
      const res = await fetchAdminNominations()
      setItems(res.items)
      setError('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载提名列表失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const counts = useMemo(() => {
    const map = { pending: 0, approved: 0, screened: 0, rejected: 0 }
    for (const item of items) {
      if (item.status in map) map[item.status] += 1
    }
    return map
  }, [items])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter(item => {
      if (statusFilter && item.status !== statusFilter) return false
      if (!q) return true
      return [item.title, item.reason, item.author, item.kind, item.reviewNote ?? '', item.meta?.originalTitle ?? '']
        .some(field => field.toLowerCase().includes(q))
    })
  }, [items, statusFilter, query])

  function toggleSelect(id: string) {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  }

  function toggleAllVisible() {
    const visibleIds = filtered.map(item => item.id)
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id))
    setSelectedIds(allSelected ? [] : visibleIds)
  }

  async function quickStatus(item: NominationItem, status: NominationStatus, reviewNote?: string) {
    setFeedback('')
    setError('')
    try {
      await patchAdminNomination(item.id, { status, ...(reviewNote !== undefined ? { reviewNote } : {}) })
      setFeedback(
        status === 'approved'
          ? `已通过《${item.title}》，已公开放入总提名库`
          : status === 'rejected'
            ? `已拒绝《${item.title}》`
            : `已更新《${item.title}》状态`,
      )
      setRejectTarget(null)
      setRejectNote('')
      setSelectedIds(prev => prev.filter(id => id !== item.id))
      await load()
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    }
  }

  async function handleDelete(item: NominationItem) {
    if (!window.confirm(`确定彻底删除提名《${item.title}》吗？此操作不可恢复。`)) return
    try {
      await deleteAdminNomination(item.id)
      setFeedback(`已删除提名《${item.title}》`)
      setSelectedIds(prev => prev.filter(id => id !== item.id))
      await load()
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  async function runBatch(action: 'approve' | 'reject' | 'delete') {
    if (!selectedIds.length) return
    if (action === 'delete' && !window.confirm(`确定批量删除选中的 ${selectedIds.length} 条提名吗？`)) return
    setFeedback('')
    setError('')
    try {
      const res = await batchAdminNominations(selectedIds, action)
      setFeedback(`已批量${action === 'approve' ? '通过并入库' : action === 'reject' ? '拒绝' : '删除'} ${res.count} 条提名`)
      setSelectedIds([])
      await load()
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量操作失败')
    }
  }

  return (
    <div className="adm-section">
      <div className="adm-section-head">
        <div>
          <h2>提名审核与提名库管理</h2>
          <p>观众提交的新提名先进入待审核队列；点击「通过入库」后立即公开进入留言板与总提名库。</p>
        </div>
      </div>

      <div className="adm-tabs">
        {statusTabs.map(tab => {
          const count = tab.value === '' ? items.length : counts[tab.value]
          return (
            <button
              key={tab.value || 'all'}
              type="button"
              aria-pressed={statusFilter === tab.value}
              onClick={() => { setStatusFilter(tab.value); setSelectedIds([]) }}
            >
              {tab.label} <b>{count}</b>
            </button>
          )
        })}
      </div>

      <div className="adm-toolbar">
        <input
          type="search"
          className="adm-search"
          placeholder="搜索片名、理由、署名、备注…"
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
        <label className="adm-check-all">
          <input
            type="checkbox"
            checked={filtered.length > 0 && filtered.every(item => selectedIds.includes(item.id))}
            onChange={toggleAllVisible}
          />
          全选当前 ({selectedIds.length})
        </label>
        {selectedIds.length > 0 && (
          <div className="adm-batch-bar">
            <button type="button" className="adm-btn-ok" onClick={() => void runBatch('approve')}>批量通过入库</button>
            <button type="button" className="adm-btn-warn" onClick={() => void runBatch('reject')}>批量拒绝</button>
            <button type="button" className="adm-btn-danger" onClick={() => void runBatch('delete')}>批量删除</button>
          </div>
        )}
      </div>

      {feedback && <p className="adm-toast" role="status">{feedback}</p>}
      {error && <p className="adm-error" role="alert">{error}</p>}

      {loading ? (
        <p className="adm-empty">正在加载提名列表…</p>
      ) : !filtered.length ? (
        <div className="adm-empty">
          {statusFilter === 'pending' ? '当前没有待审核的新提名。' : '该筛选条件下暂无提名记录。'}
        </div>
      ) : (
        <ul className="adm-nom-list">
          {filtered.map(item => (
            <li key={item.id} className="adm-nom-card">
              <div className="adm-nom-check">
                <input
                  type="checkbox"
                  aria-label={`选择 ${item.title}`}
                  checked={selectedIds.includes(item.id)}
                  onChange={() => toggleSelect(item.id)}
                />
              </div>

              {item.meta?.poster && (
                <div className="adm-nom-poster">
                  <img src={item.meta.poster} alt="" loading="lazy" referrerPolicy="no-referrer" />
                </div>
              )}

              <div className="adm-nom-body">
                <div className="adm-nom-top">
                  <span className={`adm-status adm-st-${item.status}`}>{statusNames[item.status]}</span>
                  <span className="adm-pill">{item.kind}</span>
                  <strong>{item.title}</strong>
                  {item.meta && (
                    <span className={`rq-source-badge rq-src-${item.meta.source}`}>
                      {sourceShortLabel(item.meta.source)}
                      {item.meta.score != null ? ` ★${item.meta.score.toFixed(1)}` : ''}
                    </span>
                  )}
                  <span className="adm-cheers">♥ {item.cheers}</span>
                </div>
                {item.reason && <p className="adm-nom-reason">{item.reason}</p>}
                <div className="adm-nom-meta">
                  <span>署名：{item.author}</span>
                  <span>提交于 {new Date(item.createdAt).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })}</span>
                  {item.reviewedBy && <span>审核人：{item.reviewedBy}</span>}
                  {item.promotedFilmId && <span>已关联档案：{item.promotedFilmId}</span>}
                </div>
                {item.reviewNote && <p className="adm-nom-note">审核备注：{item.reviewNote}</p>}
              </div>

              <div className="adm-nom-actions">
                {item.status === 'pending' && (
                  <>
                    <button type="button" className="adm-btn-ok" onClick={() => void quickStatus(item, 'approved')}>
                      ✓ 通过入库
                    </button>
                    <button type="button" className="adm-btn-warn" onClick={() => { setRejectTarget(item); setRejectNote(item.reviewNote || '') }}>
                      ✕ 拒绝
                    </button>
                  </>
                )}
                {item.status === 'approved' && (
                  <button type="button" className="adm-btn-primary" onClick={() => setPromoteTarget(item)}>
                    ★ 转入放映档案
                  </button>
                )}
                {item.status === 'rejected' && (
                  <button type="button" className="adm-btn-ok" onClick={() => void quickStatus(item, 'approved')}>
                    重新通过
                  </button>
                )}
                <button type="button" className="adm-btn-ghost" onClick={() => setEditTarget(item)}>
                  编辑
                </button>
                <button type="button" className="adm-btn-danger" onClick={() => void handleDelete(item)}>
                  删除
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {rejectTarget && (
        <Overlay label="拒绝提名" close={() => setRejectTarget(null)} className="adm-overlay">
          <form
            className="adm-modal"
            onSubmit={event => {
              event.preventDefault()
              void quickStatus(rejectTarget, 'rejected', rejectNote.trim())
            }}
          >
            <h3>拒绝提名：《{rejectTarget.title}》</h3>
            <label className="adm-field">
              审核备注 <small>选填，提交者本机可见</small>
              <input
                type="text"
                value={rejectNote}
                onChange={event => setRejectNote(event.target.value)}
                placeholder="例如：该片近期刚放映过 / 版权或片源受限"
                maxLength={180}
              />
            </label>
            <div className="adm-modal-foot">
              <button type="submit" className="adm-btn-warn">确认拒绝</button>
              <button type="button" className="adm-btn-ghost" onClick={() => setRejectTarget(null)}>取消</button>
            </div>
          </form>
        </Overlay>
      )}

      {editTarget && (
        <EditNominationModal
          item={editTarget}
          tmdbReady={capabilities.tmdbConfigured}
          onClose={() => setEditTarget(null)}
          onSaved={async () => {
            setEditTarget(null)
            setFeedback(`已保存提名《${editTarget.title}》的修改`)
            await load()
            onChanged()
          }}
        />
      )}

      {promoteTarget && (
        <PromoteNominationModal
          item={promoteTarget}
          onClose={() => setPromoteTarget(null)}
          onPromoted={async filmTitle => {
            setPromoteTarget(null)
            setFeedback(`已将《${filmTitle}》正式收录进放映档案！`)
            await load()
            await refreshCatalog()
            onChanged()
          }}
        />
      )}
    </div>
  )
}

function EditNominationModal({
  item,
  tmdbReady,
  onClose,
  onSaved,
}: {
  item: NominationItem
  tmdbReady: boolean
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [title, setTitle] = useState(item.title)
  const [kind, setKind] = useState(item.kind)
  const [author, setAuthor] = useState(item.author)
  const [reason, setReason] = useState(item.reason)
  const [status, setStatus] = useState<NominationStatus>(item.status)
  const [reviewNote, setReviewNote] = useState(item.reviewNote || '')
  const [baseCheers, setBaseCheers] = useState(String(item.baseCheers ?? 0))
  const [meta, setMeta] = useState<MediaInfo | null>(item.meta ?? null)
  const [lookup, setLookup] = useState(item.title)
  const [matches, setMatches] = useState<MediaInfo[]>([])
  const [searching, setSearching] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function doSearch() {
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

  async function pickMatch(picked: MediaInfo) {
    setMeta(picked)
    setTitle(picked.title)
    setKind(picked.kind)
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

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await patchAdminNomination(item.id, {
        title: title.trim(),
        kind,
        author: author.trim(),
        reason: reason.trim(),
        status,
        reviewNote: reviewNote.trim() || null,
        baseCheers: Math.max(0, Number(baseCheers) || 0),
        meta,
      })
      await onSaved()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Overlay label={`编辑提名：${item.title}`} close={onClose} className="adm-overlay">
      <form className="adm-modal" onSubmit={submit}>
        <h3>编辑提名</h3>
        <div className="adm-grid-2">
          <label className="adm-field">
            片名
            <input value={title} onChange={event => setTitle(event.target.value)} required />
          </label>
          <label className="adm-field">
            类型
            <select value={kind} onChange={event => setKind(event.target.value)}>
              <option value="电影">电影</option>
              <option value="动画">动画</option>
              <option value="剧集">剧集</option>
            </select>
          </label>
          <label className="adm-field">
            署名
            <input value={author} onChange={event => setAuthor(event.target.value)} />
          </label>
          <label className="adm-field">
            状态
            <select value={status} onChange={event => setStatus(event.target.value as NominationStatus)}>
              <option value="pending">待审核</option>
              <option value="approved">已通过（公开提名库）</option>
              <option value="screened">已放映</option>
              <option value="rejected">未通过</option>
            </select>
          </label>
          <label className="adm-field">
            基础票数
            <input type="number" min={0} value={baseCheers} onChange={event => setBaseCheers(event.target.value)} />
          </label>
          <label className="adm-field">
            审核备注
            <input value={reviewNote} onChange={event => setReviewNote(event.target.value)} placeholder="选填" />
          </label>
        </div>

        <label className="adm-field">
          提名理由
          <textarea rows={3} value={reason} onChange={event => setReason(event.target.value)} />
        </label>

        <div className="adm-import-box">
          <div className="adm-import-row">
            <input value={lookup} onChange={event => setLookup(event.target.value)} placeholder="检索 Bangumi / TMDB 补充影片资料…" />
            <button type="button" className="adm-btn-ghost" disabled={searching} onClick={() => void doSearch()}>
              {searching ? '检索中…' : '匹配资料'}
            </button>
            {meta && <button type="button" className="adm-btn-danger" onClick={() => setMeta(null)}>清除资料</button>}
          </div>
          {meta && (
            <p className="adm-import-active">
              已关联：{meta.title}（{sourceShortLabel(meta.source)}{meta.score != null ? ` ★${meta.score}` : ''}{meta.year ? ` · ${meta.year}` : ''}）
            </p>
          )}
          {matches.length > 0 && (
            <ul className="adm-import-list">
              {matches.slice(0, 5).map(entry => (
                <li key={`${entry.source}-${entry.externalId}`}>
                  <button type="button" onClick={() => void pickMatch(entry)}>
                    <strong>{entry.title}</strong>
                    <span>{sourceShortLabel(entry.source)} · {entry.kind}{entry.year ? ` · ${entry.year}` : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && <p className="adm-error" role="alert">{error}</p>}
        <div className="adm-modal-foot">
          <button type="submit" className="adm-btn-primary" disabled={busy}>{busy ? '保存中…' : '保存修改'}</button>
          <button type="button" className="adm-btn-ghost" onClick={onClose}>取消</button>
        </div>
      </form>
    </Overlay>
  )
}

function PromoteNominationModal({
  item,
  onClose,
  onPromoted,
}: {
  item: NominationItem
  onClose: () => void
  onPromoted: (title: string) => Promise<void>
}) {
  const [date, setDate] = useState(todayDate)
  const [title, setTitle] = useState(item.title)
  const [kind, setKind] = useState(item.kind)
  const [score, setScore] = useState(item.meta?.score != null ? String(item.meta.score) : '')
  const [note, setNote] = useState('')
  const [stillUrl, setStillUrl] = useState(item.meta?.poster || '')
  const [links, setLinks] = useState<FilmLink[]>([{ label: '观看回放', url: '' }])
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleUpload(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const saved = await uploadAdminImage(file, 'stills')
      setStillUrl(saved.url)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '剧照上传失败')
    } finally {
      setUploading(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const cleanLinks = links.filter(link => link.label.trim() && link.url.trim())
      await promoteNomination(item.id, {
        date,
        title: title.trim(),
        kind: kind.trim(),
        score: score.trim() === '' ? null : Number(score),
        note: note.trim() || undefined,
        stillUrl: stillUrl.trim() || undefined,
        links: cleanLinks,
      })
      await onPromoted(title.trim())
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '转入放映档案失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Overlay label={`转入放映档案：${item.title}`} close={onClose} className="adm-overlay">
      <form className="adm-modal" onSubmit={submit}>
        <h3>将提名转入放映档案</h3>
        <p className="adm-modal-desc">提交后将创建新的放映档案记录，并自动把《{item.title}》状态标记为「已放映」。</p>

        <div className="adm-grid-2">
          <label className="adm-field">
            放映日期
            <input type="date" value={date} onChange={event => setDate(event.target.value)} required />
          </label>
          <label className="adm-field">
            片名
            <input value={title} onChange={event => setTitle(event.target.value)} required />
          </label>
          <label className="adm-field">
            类型
            <input value={kind} onChange={event => setKind(event.target.value)} required />
          </label>
          <label className="adm-field">
            参考评分 <small>0-10，可留空</small>
            <input type="number" step="0.1" min={0} max={10} value={score} onChange={event => setScore(event.target.value)} />
          </label>
        </div>

        <label className="adm-field">
          备注 <small>选填</small>
          <input value={note} onChange={event => setNote(event.target.value)} placeholder="例如：加场 / 剧场版 / 连映" />
        </label>

        <div className="adm-field">
          <span>剧照 / 海报地址</span>
          <div className="adm-upload-row">
            <input value={stillUrl} onChange={event => setStillUrl(event.target.value)} placeholder="外链 URL 或点击右侧上传本地图片" />
            <label className="adm-upload-btn">
              {uploading ? '上传中…' : '上传图片'}
              <input type="file" accept="image/*" onChange={event => void handleUpload(event.target.files?.[0])} hidden />
            </label>
          </div>
        </div>

        <div className="adm-links-editor">
          <div className="adm-links-head">
            <span>回放链接</span>
            <button type="button" onClick={() => setLinks(prev => [...prev, { label: `第${prev.length + 1}集`, url: '' }])}>
              ＋ 添加链接
            </button>
          </div>
          {links.map((link, index) => (
            <div key={index} className="adm-link-row">
              <input
                value={link.label}
                placeholder="标签"
                onChange={event => setLinks(prev => prev.map((l, i) => (i === index ? { ...l, label: event.target.value } : l)))}
              />
              <input
                value={link.url}
                placeholder="https://www.bilibili.com/video/..."
                onChange={event => setLinks(prev => prev.map((l, i) => (i === index ? { ...l, url: event.target.value } : l)))}
              />
              <button type="button" onClick={() => setLinks(prev => prev.filter((_, i) => i !== index))}>×</button>
            </div>
          ))}
        </div>

        {error && <p className="adm-error" role="alert">{error}</p>}
        <div className="adm-modal-foot">
          <button type="submit" className="adm-btn-primary" disabled={busy}>{busy ? '创建中…' : '确认收录进档案'}</button>
          <button type="button" className="adm-btn-ghost" onClick={onClose}>取消</button>
        </div>
      </form>
    </Overlay>
  )
}
