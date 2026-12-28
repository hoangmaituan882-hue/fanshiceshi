import { useEffect, useState, type FormEvent } from 'react'
import {
  ApiError,
  changeAdminPassword,
  createAdminGallery,
  deleteAdminComment,
  deleteAdminGallery,
  exportAdminBackup,
  fetchAdminAudit,
  fetchAdminComments,
  fetchAdminGallery,
  fetchAdminSchedule,
  fetchAdminSettings,
  importAdminBackup,
  patchAdminComment,
  reorderAdminGallery,
  saveAdminSchedule,
  saveAdminSettings,
  testAdminTmdb,
  updateAdminGallery,
  uploadAdminImage,
  type AdminSettings,
  type AuditLogEntry,
  type CommentStatus,
  type FilmComment,
  type GalleryItem,
  type ModerationMode,
  type PlannedFilm,
  type ScheduleStatus,
} from '../api'
import { useCatalog } from '../CatalogContext'
import { asset, isExternalUrl } from '../library'
import { nextSunday } from '../Schedule'
import { Overlay } from '../Overlay'

// ---- 1. Upcoming Schedule Panel ----

export function AdminSchedulePanel({ onChanged }: { onChanged: () => void }) {
  const { refreshCatalog } = useCatalog()
  const [date, setDate] = useState(nextSunday)
  const [timeText, setTimeText] = useState('20:00')
  const [status, setStatus] = useState<ScheduleStatus>('confirmed')
  const [title, setTitle] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [films, setFilms] = useState<PlannedFilm[]>([])
  const [isActive, setIsActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    fetchAdminSchedule()
      .then(res => {
        if (!res.upcoming) return
        setDate(res.upcoming.date)
        setTimeText(res.upcoming.timeText)
        setStatus(res.upcoming.status)
        setTitle(res.upcoming.title)
        setAnnouncement(res.upcoming.announcement)
        setFilms(res.upcoming.films)
        setIsActive(res.upcoming.isActive)
      })
      .catch(() => {})
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setFeedback('')
    setError('')
    try {
      await saveAdminSchedule({
        date,
        timeText: timeText.trim() || '20:00',
        status,
        title: title.trim(),
        announcement: announcement.trim(),
        films: films.filter(item => item.title.trim()),
        isActive,
      })
      await refreshCatalog()
      onChanged()
      setFeedback('已更新下次放映排期预告，首页与日程页已同步生效！')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存排期失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="adm-section adm-card-panel" onSubmit={submit}>
      <div className="adm-section-head">
        <div>
          <h2>下次放映排期与预告</h2>
          <p>启用后将替换首页「下次放映」和日程页的默认预估文案；关闭后自动恢复周日 20:00 惯例推算。</p>
        </div>
        <label className="adm-switch">
          <input type="checkbox" checked={isActive} onChange={event => setIsActive(event.target.checked)} />
          <span>{isActive ? '已启用预告' : '未启用（使用默认预估）'}</span>
        </label>
      </div>

      <div className="adm-grid-2">
        <label className="adm-field">
          放映日期
          <input type="date" value={date} onChange={event => setDate(event.target.value)} required />
        </label>
        <label className="adm-field">
          开映时间
          <input value={timeText} onChange={event => setTimeText(event.target.value)} placeholder="20:00" required />
        </label>
        <label className="adm-field">
          排期状态
          <select value={status} onChange={event => setStatus(event.target.value as ScheduleStatus)}>
            <option value="confirmed">已确认排期</option>
            <option value="tentative">暂定预告</option>
            <option value="cancelled">本期休映 / 停播</option>
          </select>
        </label>
        <label className="adm-field">
          主题 / 标题 <small>选填</small>
          <input value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：悬疑推理专场 / 本周停播一次" />
        </label>
      </div>

      <label className="adm-field">
        直播公告说明 <small>选填</small>
        <textarea rows={2} value={announcement} onChange={event => setAnnouncement(event.target.value)} placeholder="例如：今晚 20:00 准时开播，B站直播间 33989 见！" />
      </label>

      <div className="adm-links-editor">
        <div className="adm-links-head">
          <span>本期预告片目 ({films.length})</span>
          <button type="button" onClick={() => setFilms(prev => [...prev, { title: '', kind: '电影', note: '' }])}>
            ＋ 添加预告片目
          </button>
        </div>
        {films.map((film, index) => (
          <div key={index} className="adm-link-row adm-plan-row">
            <input
              value={film.title}
              placeholder="片名"
              onChange={event => setFilms(prev => prev.map((f, i) => (i === index ? { ...f, title: event.target.value } : f)))}
            />
            <input
              value={film.kind || ''}
              placeholder="类型（电影/动画）"
              onChange={event => setFilms(prev => prev.map((f, i) => (i === index ? { ...f, kind: event.target.value } : f)))}
            />
            <input
              value={film.note || ''}
              placeholder="简短备注（选填）"
              onChange={event => setFilms(prev => prev.map((f, i) => (i === index ? { ...f, note: event.target.value } : f)))}
            />
            <button type="button" onClick={() => setFilms(prev => prev.filter((_, i) => i !== index))}>×</button>
          </div>
        ))}
      </div>

      {feedback && <p className="adm-toast" role="status">{feedback}</p>}
      {error && <p className="adm-error" role="alert">{error}</p>}

      <div className="adm-modal-foot">
        <button type="submit" className="adm-btn-primary" disabled={busy}>{busy ? '保存中…' : '保存排期设置'}</button>
      </div>
    </form>
  )
}

// ---- 2. Gallery Panel ----

export function AdminGalleryPanel({ onChanged }: { onChanged: () => void }) {
  const { refreshCatalog } = useCatalog()
  const [items, setItems] = useState<GalleryItem[]>([])
  const [editing, setEditing] = useState<GalleryItem | 'new' | null>(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  async function load() {
    try {
      const res = await fetchAdminGallery()
      setItems(res.items)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载画廊失败')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function move(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    setItems(next)
    try {
      await reorderAdminGallery(next.map(item => item.id))
      await refreshCatalog()
      setFeedback('已调整画廊展示顺序')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '排序保存失败')
      await load()
    }
  }

  async function toggleVisible(item: GalleryItem) {
    try {
      await updateAdminGallery(item.id, { ...item, visible: !item.visible })
      await load()
      await refreshCatalog()
      onChanged()
      setFeedback(item.visible ? `已下架《${item.title}》` : `已上架《${item.title}》`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新状态失败')
    }
  }

  async function remove(item: GalleryItem) {
    if (!window.confirm(`确定删除二创作品《${item.title}》吗？`)) return
    try {
      await deleteAdminGallery(item.id)
      await load()
      await refreshCatalog()
      onChanged()
      setFeedback(`已删除《${item.title}》`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  return (
    <div className="adm-section">
      <div className="adm-section-head">
        <div>
          <h2>二创画廊管理</h2>
          <p>共 {items.length} 条作品，支持新增、上传封面、调整排序与上下架。</p>
        </div>
        <button type="button" className="adm-btn-primary" onClick={() => setEditing('new')}>
          ＋ 新增二创作品
        </button>
      </div>

      {feedback && <p className="adm-toast" role="status">{feedback}</p>}
      {error && <p className="adm-error" role="alert">{error}</p>}

      <ul className="adm-nom-list">
        {items.map((item, index) => {
          const src = asset(item.cover)
          return (
            <li key={item.id} className="adm-nom-card">
              <div className="adm-gal-thumb">
                <img src={src} alt="" loading="lazy" referrerPolicy={isExternalUrl(src) ? 'no-referrer' : undefined} />
              </div>
              <div className="adm-nom-body">
                <div className="adm-nom-top">
                  <span className={`adm-status ${item.visible ? 'adm-st-approved' : 'adm-st-rejected'}`}>
                    {item.visible ? '展示中' : '已隐藏'}
                  </span>
                  <span className="adm-pill">{item.type}</span>
                  <strong>{item.title}</strong>
                </div>
                <div className="adm-nom-meta">
                  <span>作者：@{item.author}</span>
                  <a href={item.url} target="_blank" rel="noreferrer">原作链接 ↗</a>
                </div>
              </div>
              <div className="adm-nom-actions">
                <button type="button" className="adm-btn-ghost" disabled={index === 0} onClick={() => void move(index, -1)}>↑</button>
                <button type="button" className="adm-btn-ghost" disabled={index === items.length - 1} onClick={() => void move(index, 1)}>↓</button>
                <button type="button" className="adm-btn-ghost" onClick={() => void toggleVisible(item)}>
                  {item.visible ? '隐藏' : '上架'}
                </button>
                <button type="button" className="adm-btn-ghost" onClick={() => setEditing(item)}>编辑</button>
                <button type="button" className="adm-btn-danger" onClick={() => void remove(item)}>删除</button>
              </div>
            </li>
          )
        })}
      </ul>

      {editing && (
        <GalleryEditorModal
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await load()
            await refreshCatalog()
            onChanged()
            setFeedback('已保存二创作品')
          }}
        />
      )}
    </div>
  )
}

function GalleryEditorModal({
  item,
  onClose,
  onSaved,
}: {
  item: GalleryItem | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [title, setTitle] = useState(item?.title || '')
  const [author, setAuthor] = useState(item?.author || '')
  const [type, setType] = useState(item?.type || '同人手书')
  const [url, setUrl] = useState(item?.url || '')
  const [cover, setCover] = useState(item?.cover || '')
  const [visible, setVisible] = useState(item?.visible ?? true)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleUpload(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const saved = await uploadAdminImage(file, 'gallery')
      setCover(saved.url)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '封面上传失败')
    } finally {
      setUploading(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = { title: title.trim(), author: author.trim(), type: type.trim(), url: url.trim(), cover: cover.trim(), visible }
      if (item) await updateAdminGallery(item.id, payload)
      else await createAdminGallery(payload)
      await onSaved()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Overlay label={item ? '编辑二创作品' : '新增二创作品'} close={onClose} className="adm-overlay">
      <form className="adm-modal" onSubmit={submit}>
        <h3>{item ? '编辑二创作品' : '新增二创作品'}</h3>
        <div className="adm-grid-2">
          <label className="adm-field">
            作品标题
            <input value={title} onChange={event => setTitle(event.target.value)} required />
          </label>
          <label className="adm-field">
            作者昵称
            <input value={author} onChange={event => setAuthor(event.target.value)} required />
          </label>
          <label className="adm-field">
            分类标签
            <input value={type} onChange={event => setType(event.target.value)} placeholder="生贺手书 / 生日贺图 / 同人手书" required />
          </label>
          <label className="adm-field">
            原作链接
            <input type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://www.bilibili.com/video/..." required />
          </label>
        </div>

        <div className="adm-field">
          <span>封面图地址</span>
          <div className="adm-upload-row">
            <input value={cover} onChange={event => setCover(event.target.value)} placeholder="外链 URL 或点击右侧上传封面" required />
            <label className="adm-upload-btn">
              {uploading ? '上传中…' : '上传封面'}
              <input type="file" accept="image/*" onChange={event => void handleUpload(event.target.files?.[0])} hidden />
            </label>
          </div>
        </div>

        <label className="adm-switch">
          <input type="checkbox" checked={visible} onChange={event => setVisible(event.target.checked)} />
          <span>在前台二创画廊中展示</span>
        </label>

        {error && <p className="adm-error" role="alert">{error}</p>}
        <div className="adm-modal-foot">
          <button type="submit" className="adm-btn-primary" disabled={busy}>{busy ? '保存中…' : '保存'}</button>
          <button type="button" className="adm-btn-ghost" onClick={onClose}>取消</button>
        </div>
      </form>
    </Overlay>
  )
}

// ---- 3. Comments Moderation Panel ----

export function AdminCommentsPanel({ onChanged }: { onChanged: () => void }) {
  const [items, setItems] = useState<FilmComment[]>([])
  const [status, setStatus] = useState<'' | CommentStatus>('')
  const [query, setQuery] = useState('')
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  async function load() {
    try {
      const res = await fetchAdminComments(status, query)
      setItems(res.items)
      setError('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载影评失败')
    }
  }

  useEffect(() => {
    void load()
  }, [status])

  async function setCommentStatus(item: FilmComment, nextStatus: CommentStatus) {
    try {
      await patchAdminComment(item.id, nextStatus)
      setFeedback(`已更新 ${item.nickname} 的影评状态`)
      await load()
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    }
  }

  async function remove(item: FilmComment) {
    if (!window.confirm(`确定删除 ${item.nickname} 在《${item.filmTitle}》下的影评吗？`)) return
    try {
      await deleteAdminComment(item.id)
      setFeedback('已删除该条影评')
      await load()
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  const labels: Record<CommentStatus, string> = { pending: '待审核', approved: '已公开', hidden: '已隐藏' }

  return (
    <div className="adm-section">
      <div className="adm-section-head">
        <div>
          <h2>观众影评与手记管理</h2>
          <p>管理影片详情页下的公开观影评论，支持审核通过、隐藏或删除。</p>
        </div>
      </div>

      <div className="adm-tabs">
        {(['', 'pending', 'approved', 'hidden'] as const).map(tab => (
          <button key={tab || 'all'} type="button" aria-pressed={status === tab} onClick={() => setStatus(tab)}>
            {tab === '' ? '全部影评' : labels[tab]}
          </button>
        ))}
      </div>

      <div className="adm-toolbar">
        <input
          type="search"
          className="adm-search"
          placeholder="搜索片名、昵称或评论内容…"
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') void load() }}
        />
        <button type="button" className="adm-btn-ghost" onClick={() => void load()}>筛选</button>
      </div>

      {feedback && <p className="adm-toast" role="status">{feedback}</p>}
      {error && <p className="adm-error" role="alert">{error}</p>}

      {!items.length ? (
        <p className="adm-empty">当前暂无观影评论记录。</p>
      ) : (
        <ul className="adm-nom-list">
          {items.map(item => (
            <li key={item.id} className="adm-nom-card">
              <div className="adm-nom-body">
                <div className="adm-nom-top">
                  <span className={`adm-status ${item.status === 'approved' ? 'adm-st-approved' : item.status === 'pending' ? 'adm-st-pending' : 'adm-st-rejected'}`}>
                    {labels[item.status]}
                  </span>
                  <strong>《{item.filmTitle}》</strong>
                  <span>— {item.nickname}</span>
                  {item.rating ? <span className="adm-cheers">{'★'.repeat(item.rating)}</span> : null}
                </div>
                <p className="adm-nom-reason">{item.content}</p>
                <div className="adm-nom-meta">
                  <span>{new Date(item.createdAt).toLocaleString('zh-CN')}</span>
                </div>
              </div>
              <div className="adm-nom-actions">
                {item.status !== 'approved' && (
                  <button type="button" className="adm-btn-ok" onClick={() => void setCommentStatus(item, 'approved')}>公开</button>
                )}
                {item.status !== 'hidden' && (
                  <button type="button" className="adm-btn-warn" onClick={() => void setCommentStatus(item, 'hidden')}>隐藏</button>
                )}
                <button type="button" className="adm-btn-danger" onClick={() => void remove(item)}>删除</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---- 4. Settings, Backup, Password & Audit Panel ----

export function AdminSettingsPanel({ onChanged }: { onChanged: () => void }) {
  const { refreshCatalog } = useCatalog()
  const [settings, setSettings] = useState<AdminSettings | null>(null)
  const [tmdbDraft, setTmdbDraft] = useState('')
  const [nomMod, setNomMod] = useState<ModerationMode>('pre')
  const [comMod, setComMod] = useState<ModerationMode>('post')
  const [siteNotice, setSiteNotice] = useState('')
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])

  const [curPwd, setCurPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')

  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  async function loadAll() {
    try {
      const [s, a] = await Promise.all([fetchAdminSettings(), fetchAdminAudit()])
      setSettings(s)
      setNomMod(s.nominationModeration)
      setComMod(s.commentModeration)
      setSiteNotice(s.siteNotice)
      setAuditLogs(a.items)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载系统配置失败')
    }
  }

  useEffect(() => {
    void loadAll()
  }, [])

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setFeedback('')
    setError('')
    try {
      const next = await saveAdminSettings({
        ...(tmdbDraft.trim() ? { tmdbApiKey: tmdbDraft.trim() } : {}),
        nominationModeration: nomMod,
        commentModeration: comMod,
        siteNotice: siteNotice.trim(),
      })
      setSettings(next)
      setTmdbDraft('')
      await refreshCatalog()
      await loadAll()
      onChanged()
      setFeedback('系统配置已保存并立即生效')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存配置失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleClearTmdb() {
    if (!window.confirm('确定清除后台保存的 TMDB 密钥吗？')) return
    try {
      const next = await saveAdminSettings({ clearTmdbApiKey: true })
      setSettings(next)
      await refreshCatalog()
      setFeedback('已清除后台 TMDB 密钥')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '清除失败')
    }
  }

  async function handleTestTmdb() {
    setTesting(true)
    setFeedback('')
    setError('')
    try {
      const res = await testAdminTmdb(tmdbDraft.trim() || undefined)
      setFeedback(res.message)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'TMDB 连通性测试失败')
    } finally {
      setTesting(false)
    }
  }

  async function handleExport() {
    try {
      const data = await exportAdminBackup()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `sunday-cinema-backup-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      URL.revokeObjectURL(url)
      setFeedback('已导出全站 JSON 备份文件')
      await loadAll()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '导出备份失败')
    }
  }

  async function handleImport(file: File | undefined) {
    if (!file) return
    if (!window.confirm('导入备份将覆盖当前的放映档案、提名、画廊、排期和影评数据（保留管理员账号与 TMDB 密钥），确认继续？')) return
    setFeedback('')
    setError('')
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>
      const res = await importAdminBackup(parsed)
      await refreshCatalog()
      await loadAll()
      onChanged()
      setFeedback(`恢复成功：已导入 ${res.films} 部档案、${res.nominations} 条提名`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '导入失败，请确认文件为有效的 JSON 备份')
    }
  }

  async function handlePassword(event: FormEvent) {
    event.preventDefault()
    setFeedback('')
    setError('')
    try {
      await changeAdminPassword(curPwd, newPwd)
      setCurPwd('')
      setNewPwd('')
      setFeedback('管理员密码已更新，其他设备会话已自动失效')
      await loadAll()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '修改密码失败')
    }
  }

  return (
    <div className="adm-section adm-settings-grid">
      {feedback && <p className="adm-toast" role="status">{feedback}</p>}
      {error && <p className="adm-error" role="alert">{error}</p>}

      <form className="adm-card-panel" onSubmit={handleSaveSettings}>
        <h3>媒体检索与审核策略</h3>
        <div className="adm-field">
          <span>
            服务端 TMDB 密钥{' '}
            <small>
              {settings?.tmdbConfigured
                ? `已配置（${settings.tmdbSource === 'db' ? '后台托管' : '环境变量'}：${settings.tmdbKeyHint}）`
                : '未配置（配置后全站访客无需密钥即可双源搜片）'}
            </small>
          </span>
          <div className="adm-upload-row">
            <input
              type="password"
              value={tmdbDraft}
              onChange={event => setTmdbDraft(event.target.value)}
              placeholder="粘贴新的 TMDB v4 Read Access Token 或 v3 API Key（留空保持不变）"
              autoComplete="off"
            />
            <button type="button" className="adm-btn-ghost" disabled={testing} onClick={() => void handleTestTmdb()}>
              {testing ? '测试中…' : '测试连通'}
            </button>
            {settings?.tmdbSource === 'db' && (
              <button type="button" className="adm-btn-danger" onClick={() => void handleClearTmdb()}>清除</button>
            )}
          </div>
        </div>

        <div className="adm-grid-2">
          <label className="adm-field">
            影片提名审核策略
            <select value={nomMod} onChange={event => setNomMod(event.target.value as ModerationMode)}>
              <option value="pre">先审后发（审核通过后放入公开提名库）</option>
              <option value="post">先发后审（提交即公开，后台可删改）</option>
            </select>
          </label>
          <label className="adm-field">
            观众影评审核策略
            <select value={comMod} onChange={event => setComMod(event.target.value as ModerationMode)}>
              <option value="post">先发后审（发表即公开，后台可隐藏）</option>
              <option value="pre">先审后发（审核通过后公开显示）</option>
            </select>
          </label>
        </div>

        <label className="adm-field">
          全站公告条 <small>选填，留空则不显示</small>
          <input value={siteNotice} onChange={event => setSiteNotice(event.target.value)} placeholder="例如：本周日 20:00 特别加映场，欢迎来直播间！" maxLength={240} />
        </label>

        <div className="adm-modal-foot">
          <button type="submit" className="adm-btn-primary" disabled={saving}>{saving ? '保存中…' : '保存配置'}</button>
        </div>
      </form>

      <div className="adm-card-panel">
        <h3>数据备份与恢复</h3>
        <p className="adm-muted-p">导出包含全部放映档案、提名、画廊、排期和影评的完整 JSON 快照（不含管理员密码和 API 密钥）。</p>
        <div className="adm-row-actions">
          <button type="button" className="adm-btn-primary" onClick={() => void handleExport()}>导出 JSON 备份</button>
          <label className="adm-upload-btn">
            从 JSON 恢复数据
            <input type="file" accept="application/json,.json" onChange={event => void handleImport(event.target.files?.[0])} hidden />
          </label>
        </div>
      </div>

      <form className="adm-card-panel" onSubmit={handlePassword}>
        <h3>修改管理员密码</h3>
        <div className="adm-grid-2">
          <label className="adm-field">
            当前密码
            <input type="password" value={curPwd} onChange={event => setCurPwd(event.target.value)} autoComplete="current-password" required />
          </label>
          <label className="adm-field">
            新密码 <small>至少 8 位</small>
            <input type="password" value={newPwd} onChange={event => setNewPwd(event.target.value)} autoComplete="new-password" minLength={8} required />
          </label>
        </div>
        <div className="adm-modal-foot">
          <button type="submit" className="adm-btn-ghost">更新密码</button>
        </div>
      </form>

      <div className="adm-card-panel">
        <h3>操作审计日志（最近 {auditLogs.length} 条）</h3>
        <ul className="adm-audit-list">
          {auditLogs.map(log => (
            <li key={log.id}>
              <time>{new Date(log.createdAt).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })}</time>
              <b>{log.adminUsername}</b>
              <span>{log.summary}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
