import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { byId, dotted, type OpenFilm } from './library'
import { useCatalog } from './CatalogContext'
import {
  ApiError,
  deleteMyNomination,
  fetchNominations,
  submitNomination,
  toggleNominationVote,
  type ModerationMode,
  type NominationItem,
  type NominationStatus,
} from './api'
import './nominations.css'
import { impact } from './impact'
import { runTransition } from './transition'
import { MediaInfoModal } from './MediaInfoModal'
import {
  enrichMediaInfo,
  hasSavedLocalTmdbKey,
  readTmdbKey,
  sanitizeMediaInfo,
  saveTmdbKey,
  searchMedia,
  sourceLabel,
  sourceShortLabel,
  type MediaInfo,
  type NominationKind,
  type SearchProvider,
} from './mediaSearch'

type Slip = {
  id: string
  title: string
  kind: string
  reason: string
  author: string
  cheers: number
  status?: NominationStatus
  reviewNote?: string
  voted?: boolean
  mine?: boolean
  promotedFilmId?: string
  meta?: MediaInfo
}

type LocalBoard = { mine: Slip[]; votes: string[] }
type Mode = 'board' | 'pool'
type PoolFilter = '全部' | '电影' | '动画' | '剧集' | '我的提名' | '我打气的'
type PoolSort = 'cheers' | 'recent' | 'title'
type ModalTarget =
  | { kind: 'draft'; meta: MediaInfo }
  | { kind: 'slip'; slip: Slip }

const storageKey = 'funshiki:nominations'
const boardPreviewCount = 4
const nominationKinds: NominationKind[] = ['电影', '动画', '剧集']
const searchProviders: Array<{ value: SearchProvider; label: string }> = [
  { value: 'bangumi', label: 'Bangumi' },
  { value: 'tmdb', label: 'TMDB' },
  { value: 'both', label: '双源' },
]

const statusLabels: Record<NominationStatus, string> = {
  pending: '待审核',
  approved: '已通过 · 已入库',
  rejected: '未通过',
  screened: '已放映',
}

const examples: Slip[] = [
  { id: 'sharks', title: '沙海狂鲨', kind: '电影', author: '龙卷风气象局', cheers: 86, status: 'approved', reason: '《鲨卷风》都刮了六次了，这回让鲨鱼脚踏实地一次吧。' },
  { id: 'night', title: '春宵苦短，少女前进吧！', kind: '动画', author: '古书市的苹果糖', cheers: 53, status: 'approved', reason: '想和弹幕一起逛京都的旧书市。只要这一夜够长，周一就追不上我。' },
  { id: 'camera', title: '摄影机不要停！', kind: '电影', author: '场记板掉了', cheers: 39, status: 'approved', reason: '前半小时谁都不准剧透，尤其是打「经费不足」的那位。' },
  { id: 'tokyo', title: '东京教父', kind: '动画', author: '末班车靠窗座', cheers: 28, status: 'approved', reason: '提名圣诞夜加场。想在暖气房里看东京下雪，再等一个小小的巧合。' },
  { id: 'truman', title: '楚门的世界', kind: '电影', author: '桃源岛摄影师', cheers: 72, status: 'approved', reason: '提前祝大家早安、午安、晚安。结尾鞠躬那一幕很适合周日晚场。' },
  { id: 'paprika', title: '红辣椒', kind: '动画', author: '梦境巡游车', cheers: 64, status: 'approved', reason: '游行配乐一响弹幕肯定刷满，和大家一起做一场天马行空的梦。' },
  { id: 'bullets', title: '让子弹飞', kind: '电影', author: '鹅城县长', cheers: 61, status: 'approved', reason: '全程台词密集到停不下来，感觉弹幕能把每一帧都接出梗。' },
  { id: 'oddtaxi', title: '奇巧计程车', kind: '动画', author: '深夜计价器', cheers: 58, status: 'approved', reason: '十三集一气呵成，每句闲聊都是伏笔，适合周末连映一口气拼完拼图。' },
  { id: 'knives', title: '利刃出鞘', kind: '电影', author: '甜甜圈侦探', cheers: 47, status: 'approved', reason: '全员各怀鬼胎的暴风雪山庄，很适合开盘猜凶手。' },
  { id: 'no9', title: '9号秘事', kind: '剧集', author: '兔兔藏哪了', cheers: 44, status: 'approved', reason: '半小时一集的精巧反转剧，选几集高能单元拼个深夜盲盒专场！' },
  { id: 'reboot', title: '重启人生', kind: '剧集', author: '贴纸收集册', cheers: 36, status: 'approved', reason: '每一世都在认真攒阴德，碎碎念日常越看越上头，适合弹幕一起吐槽。' },
  { id: 'twelve', title: '十二怒汉', kind: '电影', author: '闷热陪审室', cheers: 31, status: 'approved', reason: '一间屋子十二个人靠纯台词撑满全场，想看泛式逐个拆解反转节奏。' },
]

const poolFilters: PoolFilter[] = ['全部', '电影', '动画', '剧集', '我的提名', '我打气的']

function readLocalBoard(): LocalBoard {
  const empty = { mine: [], votes: [] }
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!Array.isArray(saved?.mine) || !Array.isArray(saved.votes)) return empty
    const mine: Slip[] = []
    for (const raw of saved.mine) {
      if (
        typeof raw?.id === 'string' && raw.id.startsWith('local-') &&
        typeof raw.title === 'string' && typeof raw.kind === 'string' &&
        typeof raw.author === 'string' && typeof raw.reason === 'string' && raw.cheers === 0
      ) {
        const meta = sanitizeMediaInfo(raw.meta)
        mine.push({
          id: raw.id,
          title: raw.title,
          kind: raw.kind,
          reason: raw.reason,
          author: raw.author,
          cheers: 0,
          mine: true,
          status: 'approved',
          ...(meta ? { meta } : {}),
        })
      }
    }
    return { mine, votes: saved.votes.filter((id: unknown) => typeof id === 'string') }
  } catch {
    return empty
  }
}

function fromApiItem(item: NominationItem): Slip {
  return {
    id: item.id,
    title: item.title,
    kind: item.kind,
    reason: item.reason,
    author: item.author,
    cheers: item.cheers,
    status: item.status,
    reviewNote: item.reviewNote,
    voted: Boolean(item.voted),
    mine: Boolean(item.mine),
    promotedFilmId: item.promotedFilmId,
    meta: item.meta,
  }
}

function titleKey(title: string) {
  return title.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu, '')
}

function safeId(id: string) {
  return id.replace(/[^a-zA-Z0-9_-]/g, '')
}

function focusSlip(id: string) {
  const button = document.getElementById(`rq-vote-${id}`)
  button?.focus({ preventScroll: true })
  button?.closest('li')?.scrollIntoView({ block: 'nearest' })
}

export function Nominations({ openFilm }: Partial<OpenFilm> = {}) {
  const { films: archive, capabilities, moderation: siteModeration, backendOnline } = useCatalog()
  const [localBoard, setLocalBoard] = useState(readLocalBoard)
  const [remoteMode, setRemoteMode] = useState(false)
  const [remoteItems, setRemoteItems] = useState<Slip[]>([])
  const [mySubmissions, setMySubmissions] = useState<Slip[]>([])
  const [moderationMode, setModerationMode] = useState<ModerationMode>(siteModeration.nomination)

  const [mode, setMode] = useState<Mode>('board')
  const [temporary, setTemporary] = useState(false)
  const [deleting, setDeleting] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [duplicate, setDuplicate] = useState('')

  const [draftKind, setDraftKind] = useState<NominationKind>('电影')
  const [draftTitle, setDraftTitle] = useState('')
  const [draftReason, setDraftReason] = useState('')
  const [draftAuthor, setDraftAuthor] = useState('')

  const [tmdbKey, setTmdbKey] = useState(readTmdbKey)
  const [hasLocalKey, setHasLocalKey] = useState(hasSavedLocalTmdbKey)
  const serverTmdbReady = backendOnline && capabilities.tmdbConfigured
  const [provider, setProvider] = useState<SearchProvider>(() => (readTmdbKey() ? 'both' : 'bangumi'))
  const [showKeyBox, setShowKeyBox] = useState(false)
  const [keyDraft, setKeyDraft] = useState(() => readTmdbKey())

  const [selectedMeta, setSelectedMeta] = useState<MediaInfo | null>(null)
  const [enrichingSelected, setEnrichingSelected] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<MediaInfo[]>([])
  const [searchErrors, setSearchErrors] = useState<string[]>([])
  const [needsTmdbKey, setNeedsTmdbKey] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const [sessionMeta, setSessionMeta] = useState<Record<string, MediaInfo>>({})
  const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null)

  const [poolQuery, setPoolQuery] = useState('')
  const [poolFilter, setPoolFilter] = useState<PoolFilter>('全部')
  const [poolSort, setPoolSort] = useState<PoolSort>('cheers')

  const titleInput = useRef<HTMLInputElement>(null)
  const searchAbort = useRef<AbortController | null>(null)
  const enrichAbort = useRef<AbortController | null>(null)

  useEffect(() => {
    if (serverTmdbReady) {
      setProvider(current => (current === 'bangumi' ? 'both' : current))
    }
  }, [serverTmdbReady])

  useEffect(() => {
    let cancelled = false
    fetchNominations()
      .then(data => {
        if (cancelled) return
        setRemoteMode(true)
        setRemoteItems(data.items.map(fromApiItem))
        setMySubmissions(data.mySubmissions.map(fromApiItem))
        setModerationMode(data.moderation)
      })
      .catch(() => {
        if (cancelled) return
        setRemoteMode(false)
      })
    return () => { cancelled = true }
  }, [backendOnline])

  useEffect(() => {
    return () => {
      searchAbort.current?.abort()
      enrichAbort.current?.abort()
    }
  }, [])

  const slips: Slip[] = remoteMode
    ? remoteItems
    : [...localBoard.mine, ...examples].map(item => ({
        ...item,
        mine: item.id.startsWith('local-'),
        voted: localBoard.votes.includes(item.id),
        cheers: item.cheers + Number(localBoard.votes.includes(item.id)),
      }))

  const boardSlips = slips.slice(0, Math.max(boardPreviewCount, slips.filter(s => s.mine).length + boardPreviewCount))
  const totalCheers = slips.reduce((sum, slip) => sum + slip.cheers, 0)
  const myPublicCount = slips.filter(slip => slip.mine).length
  const myPendingOrRejected = remoteMode
    ? mySubmissions.filter(item => item.status === 'pending' || item.status === 'rejected')
    : []
  const votedCount = slips.filter(slip => slip.voted).length
  const kindCounts = {
    电影: slips.filter(slip => slip.kind === '电影').length,
    动画: slips.filter(slip => slip.kind === '动画').length,
    剧集: slips.filter(slip => slip.kind === '剧集').length,
  }
  const draftKey = titleKey(draftTitle)
  const watchedMatch = draftKey.length >= 2 ? archive.find(film => titleKey(film.title) === draftKey) : undefined

  function resolveMeta(slip: Slip): MediaInfo | undefined {
    return slip.meta ?? sessionMeta[slip.id]
  }

  const queryKey = titleKey(poolQuery)
  const poolSlips = slips
    .filter(slip => {
      if (poolFilter === '我的提名' && !slip.mine) return false
      if (poolFilter === '我打气的' && !slip.voted) return false
      if ((poolFilter === '电影' || poolFilter === '动画' || poolFilter === '剧集') && slip.kind !== poolFilter) return false
      if (!queryKey) return true
      const meta = resolveMeta(slip)
      return [
        slip.title,
        slip.reason,
        slip.author,
        slip.kind,
        meta?.originalTitle ?? '',
        meta?.director ?? '',
        ...(meta?.tags ?? []),
      ].some(field => titleKey(field).includes(queryKey))
    })
    .sort((left, right) => {
      if (poolSort === 'cheers') {
        const diff = right.cheers - left.cheers
        return diff !== 0 ? diff : left.title.localeCompare(right.title, 'zh-CN')
      }
      if (poolSort === 'title') return left.title.localeCompare(right.title, 'zh-CN')
      return slips.indexOf(left) - slips.indexOf(right)
    })

  function saveLocal(next: LocalBoard) {
    setLocalBoard(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setTemporary(false)
    } catch {
      setTemporary(true)
    }
  }

  async function runFormSearch(rawQuery: string, targetProvider: SearchProvider, activeKey = tmdbKey) {
    const trimmed = rawQuery.trim()
    if (!trimmed) {
      searchAbort.current?.abort()
      setSearchOpen(false)
      setSearching(false)
      setSearchResults([])
      setSearchErrors([])
      setNeedsTmdbKey(false)
      setHasSearched(false)
      return
    }

    searchAbort.current?.abort()
    const controller = new AbortController()
    searchAbort.current = controller
    setSearchOpen(true)
    setSearching(true)
    setSearchErrors([])
    setNeedsTmdbKey(false)

    try {
      const outcome = await searchMedia(trimmed, targetProvider, activeKey, controller.signal, backendOnline)
      if (controller.signal.aborted) return
      setSearchResults(outcome.items)
      setSearchErrors(outcome.errors)
      setNeedsTmdbKey(outcome.needsTmdbKey)
      setHasSearched(true)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setSearchErrors(['检索失败，请稍后重试'])
      setHasSearched(true)
    } finally {
      if (!controller.signal.aborted) setSearching(false)
    }
  }

  useEffect(() => {
    const trimmed = draftTitle.trim()
    if (!trimmed) {
      searchAbort.current?.abort()
      setSearchOpen(false)
      setSearching(false)
      setSearchResults([])
      setSearchErrors([])
      setNeedsTmdbKey(false)
      setHasSearched(false)
      setSelectedMeta(null)
      return
    }
    if (selectedMeta && trimmed === selectedMeta.title) return
    if (trimmed.length < 2) return

    const timer = window.setTimeout(() => {
      void runFormSearch(trimmed, provider)
    }, 420)
    return () => window.clearTimeout(timer)
  }, [draftTitle])

  function handleProviderChange(next: SearchProvider) {
    setProvider(next)
    if (next === 'tmdb' && !tmdbKey && !serverTmdbReady) {
      setShowKeyBox(true)
    }
    const trimmed = draftTitle.trim()
    if (trimmed && (searchOpen || trimmed.length >= 2)) {
      void runFormSearch(trimmed, next)
    }
  }

  function handleSaveTmdbKey(nextRaw: string, fromModal = false) {
    const trimmed = nextRaw.trim()
    const ok = saveTmdbKey(trimmed)
    if (!ok) setTemporary(true)
    const effective = readTmdbKey()
    setTmdbKey(effective)
    setHasLocalKey(hasSavedLocalTmdbKey())
    setKeyDraft(effective)
    setShowKeyBox(false)
    const nextProvider: SearchProvider = effective && provider === 'bangumi' ? 'both' : provider
    if (nextProvider !== provider) setProvider(nextProvider)
    if (!fromModal && effective && draftTitle.trim() && (nextProvider === 'tmdb' || nextProvider === 'both')) {
      void runFormSearch(draftTitle, nextProvider, effective)
    }
  }

  function selectFormResult(item: MediaInfo) {
    enrichAbort.current?.abort()
    setDraftTitle(item.title)
    setDraftKind(item.kind)
    setSelectedMeta(item)
    setSearchOpen(false)
    setMessage('')
    setDuplicate('')

    if (!item.enriched) {
      const controller = new AbortController()
      enrichAbort.current = controller
      setEnrichingSelected(true)
      enrichMediaInfo(item, tmdbKey, controller.signal, backendOnline)
        .then(updated => {
          if (controller.signal.aborted) return
          setSelectedMeta(current =>
            current && current.source === updated.source && current.externalId === updated.externalId
              ? updated
              : current,
          )
        })
        .catch(() => {})
        .finally(() => {
          if (!controller.signal.aborted) setEnrichingSelected(false)
        })
    } else {
      setEnrichingSelected(false)
    }
  }

  function attachMetaToSlip(slipId: string, meta: MediaInfo) {
    setSessionMeta(prev => ({ ...prev, [slipId]: meta }))
    if (!remoteMode && slipId.startsWith('local-')) {
      const nextMine = localBoard.mine.map(item => (item.id === slipId ? { ...item, meta } : item))
      saveLocal({ ...localBoard, mine: nextMine })
    }
  }

  function switchMode(next: Mode, filter?: PoolFilter) {
    const apply = () => {
      setMode(next)
      if (filter) {
        setPoolFilter(filter)
        setPoolQuery('')
      }
      setDeleting('')
    }
    if (next !== mode) runTransition(apply, ['tab-swap'])
    else if (filter && filter !== poolFilter) runTransition(apply, ['list-reorder'])
    else apply()
  }

  function locateSlip(id: string) {
    if (mode === 'board' && !boardSlips.some(slip => slip.id === id)) {
      runTransition(() => {
        setMode('pool')
        setPoolFilter('全部')
        setPoolQuery('')
      }, ['tab-swap'])
      requestAnimationFrame(() => requestAnimationFrame(() => focusSlip(id)))
      return
    }
    focusSlip(id)
  }

  function openForm() {
    switchMode('board')
    requestAnimationFrame(() => {
      titleInput.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      titleInput.current?.focus({ preventScroll: true })
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const title = draftTitle.trim()
    const key = titleKey(title)
    if (!key) {
      setMessage('先写下想看的片名吧。')
      titleInput.current?.focus()
      return
    }

    if (remoteMode) {
      setSubmitting(true)
      setMessage('')
      setDuplicate('')
      try {
        const res = await submitNomination({
          title,
          kind: draftKind,
          reason: draftReason.trim(),
          author: draftAuthor.trim(),
          meta: selectedMeta,
        })
        const created = fromApiItem(res.item)
        searchAbort.current?.abort()
        enrichAbort.current?.abort()
        runTransition(() => {
          setMySubmissions(prev => [created, ...prev])
          if (res.status === 'approved') {
            setRemoteItems(prev => [created, ...prev])
          }
          setDeleting('')
          setDraftTitle('')
          setDraftReason('')
          setDraftAuthor('')
          setSelectedMeta(null)
          setEnrichingSelected(false)
          setSearchOpen(false)
          setSearchResults([])
          setSearchErrors([])
          setHasSearched(false)
          setMessage(res.message)
        }, ['list-reorder'])
        if (res.status === 'approved') {
          requestAnimationFrame(() => focusSlip(created.id))
        }
      } catch (err) {
        if (err instanceof ApiError) {
          setMessage(err.message)
          if (err.status === 409 && typeof err.data.duplicateId === 'string' && err.data.duplicateStatus !== 'pending') {
            setDuplicate(err.data.duplicateId)
          }
        } else {
          setMessage('提交失败，请稍后重试。')
        }
      } finally {
        setSubmitting(false)
      }
      return
    }

    const match = slips.find(slip => titleKey(slip.title) === key)
    if (match) {
      setMessage('这部已经在提名库里啦。')
      setDuplicate(match.id)
      return
    }
    const slip: Slip = {
      id: `local-${Date.now()}`,
      title,
      kind: draftKind,
      reason: draftReason.trim(),
      author: draftAuthor.trim() || '匿名观众',
      cheers: 0,
      ...(selectedMeta ? { meta: selectedMeta } : {}),
    }
    searchAbort.current?.abort()
    enrichAbort.current?.abort()
    runTransition(() => {
      saveLocal({ ...localBoard, mine: [slip, ...localBoard.mine] })
      setDeleting('')
      setDraftTitle('')
      setDraftReason('')
      setDraftAuthor('')
      setSelectedMeta(null)
      setEnrichingSelected(false)
      setSearchOpen(false)
      setSearchResults([])
      setSearchErrors([])
      setHasSearched(false)
      setMessage('已经贴到留言板并收录进总提名库！')
    }, ['list-reorder'])
    requestAnimationFrame(() => focusSlip(slip.id))
  }

  async function remove(id: string) {
    if (remoteMode) {
      try {
        await deleteMyNomination(id)
        runTransition(() => {
          setRemoteItems(prev => prev.filter(item => item.id !== id))
          setMySubmissions(prev => prev.filter(item => item.id !== id))
          setDeleting('')
          setDuplicate('')
          setMessage('已撤回这张点播单。')
        }, ['list-reorder'])
      } catch (err) {
        setMessage(err instanceof ApiError ? err.message : '撤回失败，请稍后再试。')
      }
      return
    }

    const currentList = mode === 'pool' ? poolSlips : boardSlips
    const idx = currentList.findIndex(item => item.id === id)
    const next = currentList[idx + 1] ?? currentList[idx - 1]
    runTransition(() => {
      saveLocal({ mine: localBoard.mine.filter(item => item.id !== id), votes: localBoard.votes.filter(vote => vote !== id) })
      setDeleting('')
      setDuplicate('')
      setMessage('已撕下这张点播单。')
    }, ['list-reorder'])
    if (next) requestAnimationFrame(() => focusSlip(next.id))
  }

  async function cheer(id: string) {
    if (remoteMode) {
      try {
        const res = await toggleNominationVote(id)
        setRemoteItems(prev => prev.map(item => (item.id === id ? { ...item, voted: res.voted, cheers: res.cheers } : item)))
        setMySubmissions(prev => prev.map(item => (item.id === id ? { ...item, voted: res.voted, cheers: res.cheers } : item)))
      } catch (err) {
        setMessage(err instanceof ApiError ? err.message : '打气失败，请稍后重试')
      }
      return
    }
    const votes = localBoard.votes.includes(id)
      ? localBoard.votes.filter(vote => vote !== id)
      : [...localBoard.votes, id]
    saveLocal({ ...localBoard, votes })
  }

  const activeModalSlip = modalTarget?.kind === 'slip'
    ? slips.find(item => item.id === modalTarget.slip.id) ?? mySubmissions.find(item => item.id === modalTarget.slip.id) ?? modalTarget.slip
    : undefined

  return (
    <section className="wrap rq-page">
      <header className="page-head"><span>05 / REQUEST</span><h1>影片提名</h1></header>

      <div className="rq-switch-bar">
        <div className="rq-tabs" role="tablist" aria-label="影片提名视图">
          <button type="button" role="tab" aria-selected={mode === 'board'} onClick={() => switchMode('board')}>
            点播留言板
          </button>
          <button type="button" role="tab" aria-selected={mode === 'pool'} onClick={() => switchMode('pool')}>
            总提名库 <b>{slips.length}</b>
          </button>
        </div>
        <div className="rq-overview">
          <button type="button" onClick={() => switchMode('pool', '全部')}>
            总提名 <strong>{slips.length}</strong> 部
          </button>
          <span aria-hidden>·</span>
          <span>累计打气 <strong>{totalCheers}</strong> 票</span>
          {myPendingOrRejected.length > 0 && (
            <>
              <span aria-hidden>·</span>
              <span className="rq-overview-pending">我的待审 <strong>{myPendingOrRejected.filter(i => i.status === 'pending').length}</strong></span>
            </>
          )}
          {myPublicCount > 0 && (
            <>
              <span aria-hidden>·</span>
              <button type="button" onClick={() => switchMode('pool', '我的提名')}>
                已入库提名 <strong>{myPublicCount}</strong>
              </button>
            </>
          )}
        </div>
      </div>

      {temporary && <p className="rq-alert" role="alert">浏览器无法保存，本次操作仅在当前页面生效。</p>}

      {mode === 'board' ? (
        <div className="rq-board">
          <div className="rq-slip-col">
            <form className="rq-slip" onSubmit={submit} onInput={() => { setMessage(''); setDuplicate('') }}>
              <div className="rq-heading">
                <h2>周日点播单</h2>
                <span aria-hidden="true">NO. 33989</span>
              </div>
              <fieldset className="rq-kinds" aria-label="作品类型">
                {nominationKinds.map(kind => (
                  <label key={kind}>
                    <input
                      type="radio"
                      name="kind"
                      value={kind}
                      checked={draftKind === kind}
                      onChange={() => setDraftKind(kind)}
                    />
                    <span>{kind}</span>
                  </label>
                ))}
              </fieldset>

              <div className="rq-field rq-title-field">
                <div className="rq-field-head">
                  <label htmlFor="rq-title-input">片名</label>
                  <div className="rq-source-wrap">
                    <div className="rq-source-bar" role="group" aria-label="片目检索源">
                      {searchProviders.map(option => (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={provider === option.value}
                          onClick={() => handleProviderChange(option.value)}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                    {!serverTmdbReady && (
                      <button
                        type="button"
                        className={`rq-key-btn${tmdbKey ? ' is-ready' : ''}`}
                        aria-expanded={showKeyBox}
                        title={tmdbKey ? '已配置 TMDB 密钥，点击修改' : '配置 TMDB API 密钥'}
                        onClick={() => setShowKeyBox(open => !open)}
                      >
                        <i aria-hidden="true" /> 密钥
                      </button>
                    )}
                  </div>
                </div>

                {!serverTmdbReady && showKeyBox && (
                  <div className="rq-key-box">
                    <div className="rq-key-row">
                      <input
                        type="password"
                        value={keyDraft}
                        onChange={event => setKeyDraft(event.target.value)}
                        onKeyDown={event => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            handleSaveTmdbKey(keyDraft)
                          }
                        }}
                        placeholder="粘贴 TMDB v4 Token 或 v3 API Key"
                        autoComplete="off"
                        aria-label="TMDB API 密钥"
                      />
                      <button type="button" onClick={() => handleSaveTmdbKey(keyDraft)}>保存</button>
                      {hasLocalKey && (
                        <button
                          type="button"
                          className="rq-key-clear"
                          onClick={() => handleSaveTmdbKey('')}
                        >
                          清除
                        </button>
                      )}
                    </div>
                    <p className="rq-key-note">
                      仅存本机浏览器，支持 v4 Bearer Token 或 v3 API Key。管理员亦可在 <a href="#admin">后台配置</a> 全局密钥。
                    </p>
                  </div>
                )}

                <div className="rq-title-row">
                  <input
                    id="rq-title-input"
                    ref={titleInput}
                    name="title"
                    placeholder="下个周日，想看什么？"
                    maxLength={60}
                    aria-describedby="rq-status"
                    autoComplete="off"
                    required
                    value={draftTitle}
                    onChange={event => setDraftTitle(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === 'Escape' && searchOpen) {
                        event.preventDefault()
                        setSearchOpen(false)
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="rq-fetch-btn"
                    disabled={searching || !draftTitle.trim()}
                    onClick={() => void runFormSearch(draftTitle, provider)}
                  >
                    <span className="rq-fetch-icon" aria-hidden="true" />
                    {searching ? '检索中' : '搜片'}
                  </button>
                </div>
              </div>

              {searchOpen && (
                <div className="rq-results" role="region" aria-label="影片检索结果">
                  <div className="rq-results-head">
                    <span>
                      {searching ? '正在检索片目资料…' : `匹配结果${searchResults.length ? ` (${searchResults.length})` : ''}`}
                    </span>
                    <button type="button" onClick={() => setSearchOpen(false)}>收起 ×</button>
                  </div>

                  {needsTmdbKey && (
                    <p className="rq-search-notice">
                      {provider === 'tmdb'
                        ? '尚未配置 TMDB 密钥，配置后即可检索 TMDB。'
                        : '未配置 TMDB 密钥，当前仅展示 Bangumi 结果。'}
                      {' '}
                      <button type="button" onClick={() => setShowKeyBox(true)}>配置密钥</button>
                      {provider === 'tmdb' && (
                        <>
                          {' · '}
                          <button type="button" onClick={() => handleProviderChange('bangumi')}>改用 Bangumi</button>
                        </>
                      )}
                    </p>
                  )}

                  {searchErrors.map(error => (
                    <p key={error} className="rq-search-error" role="alert">{error}</p>
                  ))}

                  {searching ? (
                    <div className="rq-search-skeleton" aria-hidden="true">
                      <div />
                      <div />
                      <div />
                    </div>
                  ) : searchResults.length ? (
                    <ul className="rq-result-list scroll-shadow">
                      {searchResults.map(item => (
                        <li key={`${item.source}-${item.externalId}`}>
                          <button
                            type="button"
                            className="rq-result-item"
                            onClick={() => selectFormResult(item)}
                          >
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
                    <p className="rq-search-empty">未找到匹配条目，可直接手写提名或换原名再搜。</p>
                  ) : null}
                </div>
              )}

              {selectedMeta && (
                <div className="rq-selected-meta">
                  <div className="rq-selected-top">
                    <button
                      type="button"
                      className="rq-selected-poster"
                      aria-label={`查看《${selectedMeta.title}》完整资料`}
                      onClick={() => setModalTarget({ kind: 'draft', meta: selectedMeta })}
                    >
                      {selectedMeta.poster ? (
                        <img src={selectedMeta.poster} alt={`${selectedMeta.title} 海报`} referrerPolicy="no-referrer" />
                      ) : (
                        <span>{sourceShortLabel(selectedMeta.source)}</span>
                      )}
                    </button>
                    <div className="rq-selected-body">
                      <div className="rq-selected-chips">
                        <span className={`rq-source-badge rq-src-${selectedMeta.source}`}>
                          {sourceLabel(selectedMeta.source)}
                        </span>
                        {selectedMeta.year && <span>{selectedMeta.year}</span>}
                        {selectedMeta.score != null && <strong className="rq-result-score">★ {selectedMeta.score.toFixed(1)}</strong>}
                        {selectedMeta.episodes ? <span>{selectedMeta.episodes} 话</span> : selectedMeta.runtime ? <span>{selectedMeta.runtime}</span> : null}
                      </div>
                      <p className="rq-selected-title">{selectedMeta.title}</p>
                      {selectedMeta.originalTitle && <p className="rq-selected-origin">{selectedMeta.originalTitle}</p>}
                      {(selectedMeta.director || selectedMeta.studio || selectedMeta.region) && (
                        <p className="rq-selected-crew">
                          {[selectedMeta.director, selectedMeta.studio, selectedMeta.region].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {enrichingSelected && <p className="rq-selected-loading">正在补充导演、片长等完整资料…</p>}
                    </div>
                  </div>

                  {selectedMeta.tags?.length ? (
                    <div className="rq-tag-row">
                      {selectedMeta.tags.slice(0, 4).map(tag => (
                        <span key={tag} className="rq-genre-pill">{tag}</span>
                      ))}
                    </div>
                  ) : null}

                  {selectedMeta.summary && <p className="rq-selected-summary">{selectedMeta.summary}</p>}

                  <div className="rq-selected-actions">
                    <button type="button" onClick={() => setModalTarget({ kind: 'draft', meta: selectedMeta })}>
                      完整资料
                    </button>
                    <a href={selectedMeta.url} target="_blank" rel="noopener noreferrer">
                      {sourceLabel(selectedMeta.source)} ↗
                    </a>
                    <button
                      type="button"
                      className="rq-unlink-btn"
                      onClick={() => {
                        enrichAbort.current?.abort()
                        setSelectedMeta(null)
                        setEnrichingSelected(false)
                      }}
                    >
                      取消关联
                    </button>
                  </div>
                </div>
              )}

              {watchedMatch && (
                <p className="rq-watched-hint">
                  放映档案已收录《{watchedMatch.title}》（{dotted(watchedMatch.date)}），仍可提名重温。
                </p>
              )}

              <label className="rq-field">
                提名理由 <small>选填</small>
                <textarea
                  name="reason"
                  placeholder="给泛式和大家安利一下吧…"
                  rows={3}
                  maxLength={140}
                  value={draftReason}
                  onChange={event => setDraftReason(event.target.value)}
                />
              </label>
              <label className="rq-field">
                署名 <small>选填</small>
                <input
                  name="author"
                  placeholder="匿名观众"
                  maxLength={16}
                  value={draftAuthor}
                  onChange={event => setDraftAuthor(event.target.value)}
                />
              </label>
              <div className="rq-send">
                <button type="submit" disabled={submitting}>
                  {submitting ? '提交中…' : remoteMode && moderationMode === 'pre' ? '提交审核' : '贴上留言板'} <span aria-hidden="true">↗</span>
                </button>
                <p id="rq-status" role="status">
                  {message} {duplicate && <button type="button" onClick={() => locateSlip(duplicate)}>去看看 →</button>}
                </p>
                {remoteMode && moderationMode === 'pre' && (
                  <small className="rq-mod-tip">新提名将先进入后台审核，通过后公开收入总提名库。</small>
                )}
              </div>
            </form>

            {myPendingOrRejected.length > 0 && (
              <section className="rq-my-queue" aria-label="我的待审与审核进度">
                <h3>我的提交进度 <b>{myPendingOrRejected.length}</b></h3>
                <ul>
                  {myPendingOrRejected.map(item => (
                    <li key={item.id}>
                      <div className="rq-queue-top">
                        <strong>{item.title}</strong>
                        <span className={`rq-status-pill rq-st-${item.status || 'pending'}`}>
                          {statusLabels[item.status || 'pending']}
                        </span>
                      </div>
                      {item.reviewNote && <p className="rq-queue-note">审核备注：{item.reviewNote}</p>}
                      <div className="rq-queue-foot">
                        <span>{item.kind} · {item.author}</span>
                        <button type="button" onClick={() => void remove(item.id)}>撤回</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <div className="rq-wall">
            <div className="rq-banner">
              <h2>观众留言板</h2>
              <span aria-hidden="true">★ {String(slips.length).padStart(2, '0')}</span>
            </div>
            <p className="rq-note">
              {remoteMode
                ? (moderationMode === 'pre'
                  ? '展示已审核通过的公开提名与实时打气票数；新提名经后台审核通过后自动入库。'
                  : '展示全站实时提名与打气票数，支持检索 Bangumi / TMDB 关联影片资料。')
                : `离线模式：含 ${examples.length} 条演示提名，提名与打气仅存本机。`}
            </p>
            <ol className="rq-posts">
              {boardSlips.map((slip, index) => {
                const mine = Boolean(slip.mine)
                const voted = Boolean(slip.voted)
                const count = slip.cheers
                const meta = resolveMeta(slip)
                const promotedFilm = slip.promotedFilmId ? byId(slip.promotedFilmId, archive) : undefined
                return (
                  <li key={slip.id} style={{ '--vt-name': `rq-${safeId(slip.id)}` } as CSSProperties}>
                    <div className="rq-tag">
                      <span>{slip.kind}</span>
                      <small>#{String(slips.length - index).padStart(2, '0')}</small>
                    </div>
                    <div className="rq-text">
                      <div className={meta ? 'rq-post-head' : undefined}>
                        {meta?.poster && (
                          <button
                            type="button"
                            className="rq-post-poster"
                            aria-label={`查看《${slip.title}》影片资料`}
                            onClick={() => setModalTarget({ kind: 'slip', slip })}
                          >
                            <img src={meta.poster} alt="" loading="lazy" referrerPolicy="no-referrer" />
                          </button>
                        )}
                        <div className="rq-post-main">
                          <div className="rq-title-inline">
                            <h3>{slip.title}</h3>
                            {slip.status === 'screened' && (
                              promotedFilm && openFilm ? (
                                <button type="button" className="rq-screened-badge" onClick={event => openFilm(promotedFilm, event.currentTarget)}>
                                  已放映 ↗
                                </button>
                              ) : (
                                <span className="rq-screened-badge">已放映</span>
                              )
                            )}
                          </div>
                          {meta && (
                            <div className="rq-post-meta">
                              <span className={`rq-source-badge rq-src-${meta.source}`}>
                                {sourceShortLabel(meta.source)}
                                {meta.score != null ? ` ★${meta.score.toFixed(1)}` : ''}
                              </span>
                              {meta.year && <span>{meta.year}</span>}
                              {meta.episodes ? <span>{meta.episodes} 话</span> : meta.runtime ? <span>{meta.runtime}</span> : null}
                              {meta.director && <span className="rq-post-director">{meta.director}</span>}
                            </div>
                          )}
                          {meta?.tags?.length ? (
                            <div className="rq-tag-row rq-post-tags">
                              {meta.tags.slice(0, 3).map(tag => (
                                <span key={tag} className="rq-genre-pill">{tag}</span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                      {slip.reason && <p>{slip.reason}</p>}
                      <div className="rq-sign">
                        <span>— {slip.author}</span>
                        <button
                          type="button"
                          className="rq-info-link"
                          onClick={() => setModalTarget({ kind: 'slip', slip })}
                        >
                          {meta ? '影片资料' : '查资料'}
                        </button>
                        {meta && (
                          <a href={meta.url} target="_blank" rel="noopener noreferrer">
                            {sourceLabel(meta.source)} ↗
                          </a>
                        )}
                        {mine && (deleting === slip.id ? (
                          <>
                            <button type="button" onClick={() => void remove(slip.id)}>确认删除</button>
                            <button type="button" onClick={() => setDeleting('')}>取消</button>
                          </>
                        ) : <button type="button" onClick={() => setDeleting(slip.id)}>撤回我的提名</button>)}
                      </div>
                    </div>
                    <button type="button" id={`rq-vote-${slip.id}`} className="rq-cheer" aria-pressed={voted} title={voted ? '取消打气' : '我也想看'}
                      aria-label={`${voted ? '取消为' : '为'}《${slip.title}》打气，${count} 票`} onClick={event => {
                        if (!voted) impact(event.currentTarget, 'vote')
                        void cheer(slip.id)
                      }}>
                      <span aria-hidden="true">{voted ? '♥' : '♡'}</span>
                      {voted ? '已打气' : '打气'} <strong>{count}</strong>
                    </button>
                  </li>
                )
              })}
            </ol>
            <button type="button" className="rq-open-pool" onClick={() => switchMode('pool')}>
              查看总提名库（全部 {slips.length} 部作品） <span aria-hidden>→</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rq-pool">
          <div className="rq-pool-stats">
            <button type="button" className="rq-stat-card" onClick={() => switchMode('pool', '全部')}>
              <span>已通过提名库</span>
              <strong>{slips.length}</strong>
              <small>电影 {kindCounts.电影} · 动画 {kindCounts.动画} · 剧集 {kindCounts.剧集}</small>
            </button>
            <div className="rq-stat-card rq-stat-gold">
              <span>累计打气票数</span>
              <strong>{totalCheers}</strong>
              <small>{remoteMode ? '全站实时汇总票数' : '含本机演示与个人打气'}</small>
            </div>
            <button type="button" className="rq-stat-card" onClick={() => switchMode('pool', '我的提名')}>
              <span>我的已入库提名</span>
              <strong>{myPublicCount}</strong>
              <small>{myPendingOrRejected.length ? `另有 ${myPendingOrRejected.length} 条待审/未通过` : myPublicCount ? '点击筛选我提交的片目' : '还没有已入库的提名'}</small>
            </button>
            <button type="button" className="rq-stat-card" onClick={() => switchMode('pool', '我打气的')}>
              <span>我打气的</span>
              <strong>{votedCount}</strong>
              <small>{votedCount ? '点击查看已打气片目' : '给喜欢的片目点个打气'}</small>
            </button>
          </div>

          <div className="rq-pool-bar">
            <div className="rq-pool-search">
              <span className="rq-lens" aria-hidden />
              <input
                type="search"
                aria-label="在提名库中搜索片名、导演、标签、理由或署名"
                placeholder="搜索片名、原名、导演、标签或署名"
                value={poolQuery}
                onChange={event => setPoolQuery(event.target.value)}
                autoComplete="off"
              />
              {poolQuery && (
                <button type="button" aria-label="清空搜索" onClick={() => setPoolQuery('')}>×</button>
              )}
            </div>
            <div className="rq-pool-sort comic-select">
              <select
                aria-label="排序方式"
                value={poolSort}
                onChange={event => {
                  const next = event.target.value as PoolSort
                  runTransition(() => setPoolSort(next), ['list-reorder'])
                }}
              >
                <option value="cheers">按打气人气</option>
                <option value="recent">按提名顺序</option>
                <option value="title">按片名排序</option>
              </select>
            </div>
            <button type="button" className="rq-add-cta" onClick={openForm}>
              ＋ 提名新片
            </button>
          </div>

          <div className="rq-pool-meta">
            <div className="rq-pool-filters" role="group" aria-label="筛选提名库">
              {poolFilters.map(filter => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={poolFilter === filter}
                  onClick={() => {
                    if (filter === poolFilter) return
                    runTransition(() => setPoolFilter(filter), ['list-reorder'])
                  }}
                >
                  {filter}
                </button>
              ))}
            </div>
            <p className="rq-pool-count" role="status">
              当前显示 <b>{poolSlips.length}</b> / {slips.length} 部
            </p>
          </div>

          {poolSlips.length ? (
            <ol className="rq-pool-grid">
              {poolSlips.map((slip, index) => {
                const mine = Boolean(slip.mine)
                const voted = Boolean(slip.voted)
                const count = slip.cheers
                const rankClass = poolSort === 'cheers' && index < 3 ? ` rq-rank-${index + 1}` : ''
                const meta = resolveMeta(slip)
                const promotedFilm = slip.promotedFilmId ? byId(slip.promotedFilmId, archive) : undefined
                return (
                  <li
                    key={slip.id}
                    className={`rq-pool-card${rankClass}`}
                    style={{ '--vt-name': `rq-pool-${safeId(slip.id)}` } as CSSProperties}
                  >
                    <div className="rq-card-top">
                      <span className="rq-card-rank">#{String(index + 1).padStart(2, '0')}</span>
                      <span className="rq-card-kind">{slip.kind}</span>
                      {slip.status === 'screened' && (
                        promotedFilm && openFilm ? (
                          <button type="button" className="rq-screened-badge" onClick={event => openFilm(promotedFilm, event.currentTarget)}>
                            已放映 ↗
                          </button>
                        ) : <span className="rq-screened-badge">已放映</span>
                      )}
                      {mine && <span className="rq-card-mine">我的提名</span>}
                      <button
                        type="button"
                        id={`rq-vote-${slip.id}`}
                        className="rq-card-cheer"
                        aria-pressed={voted}
                        title={voted ? '取消打气' : '我也想看'}
                        aria-label={`${voted ? '取消为' : '为'}《${slip.title}》打气，${count} 票`}
                        onClick={event => {
                          if (!voted) impact(event.currentTarget, 'vote')
                          void cheer(slip.id)
                        }}
                      >
                        <span aria-hidden>{voted ? '♥' : '♡'}</span>
                        <strong>{count}</strong>
                      </button>
                    </div>

                    {meta ? (
                      <div className="rq-card-media">
                        {meta.poster && (
                          <button
                            type="button"
                            className="rq-card-poster"
                            aria-label={`查看《${slip.title}》影片资料`}
                            onClick={() => setModalTarget({ kind: 'slip', slip })}
                          >
                            <img src={meta.poster} alt="" loading="lazy" referrerPolicy="no-referrer" />
                          </button>
                        )}
                        <div className="rq-card-heading">
                          <h3>{slip.title}</h3>
                          {meta.originalTitle && <small className="rq-card-origin">{meta.originalTitle}</small>}
                          <div className="rq-card-badges">
                            <span className={`rq-source-badge rq-src-${meta.source}`}>
                              {sourceShortLabel(meta.source)}
                              {meta.score != null ? ` ★${meta.score.toFixed(1)}` : ''}
                            </span>
                            {meta.year && <span>{meta.year}</span>}
                            {meta.episodes ? <span>{meta.episodes} 话</span> : meta.runtime ? <span>{meta.runtime}</span> : null}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <h3>{slip.title}</h3>
                    )}

                    {meta?.tags?.length ? (
                      <div className="rq-tag-row rq-card-tags">
                        {meta.tags.slice(0, 3).map(tag => (
                          <span key={tag} className="rq-genre-pill">{tag}</span>
                        ))}
                      </div>
                    ) : null}

                    {slip.reason && <p>{slip.reason}</p>}

                    <div className="rq-card-foot">
                      <span>— {slip.author}</span>
                      <span className="rq-card-actions">
                        <button
                          type="button"
                          className="rq-card-info-btn"
                          onClick={() => setModalTarget({ kind: 'slip', slip })}
                        >
                          {meta ? '影片资料' : '查资料'}
                        </button>
                        {mine && (deleting === slip.id ? (
                          <span className="rq-card-del">
                            <button type="button" onClick={() => void remove(slip.id)}>确认删除</button>
                            <button type="button" onClick={() => setDeleting('')}>取消</button>
                          </span>
                        ) : (
                          <button type="button" onClick={() => setDeleting(slip.id)}>删除</button>
                        ))}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ol>
          ) : (
            <div className="rq-pool-empty">
              <p>
                {poolFilter === '我的提名' && !myPublicCount
                  ? '你还没有已审核通过的提名，去点播单写下想看的片名吧。'
                  : poolFilter === '我打气的' && !votedCount
                    ? '还没有给任何片目打气，去提名库挑一部点亮红心吧。'
                    : '没有找到符合条件的提名作品。'}
              </p>
              {poolFilter === '我的提名' && !myPublicCount ? (
                <button type="button" onClick={openForm}>去填写点播单 →</button>
              ) : (
                <button type="button" onClick={() => runTransition(() => { setPoolFilter('全部'); setPoolQuery('') }, ['list-reorder'])}>
                  查看全部提名
                </button>
              )}
            </div>
          )}
          <p className="rq-note">
            {remoteMode
              ? '总提名库仅展示管理员审核通过的作品，点击任意片目的「查资料」可实时检索 Bangumi / TMDB 信息。'
              : `含 ${examples.length} 条演示提名及示例票数。点击任意片目的「查资料」可实时检索 Bangumi / TMDB 信息。`}
          </p>
        </div>
      )}

      {modalTarget && (
        modalTarget.kind === 'draft' ? (
          <MediaInfoModal
            slipTitle={modalTarget.meta.title}
            initialMeta={selectedMeta ?? modalTarget.meta}
            canAttach={false}
            isAttached={true}
            provider={provider}
            onProviderChange={setProvider}
            tmdbKey={tmdbKey}
            serverProxy={backendOnline}
            serverTmdbConfigured={serverTmdbReady}
            onSaveTmdbKey={key => handleSaveTmdbKey(key, true)}
            onSelectMatch={updated => {
              setSelectedMeta(updated)
              setDraftTitle(updated.title)
              setDraftKind(updated.kind)
            }}
            onClose={() => setModalTarget(null)}
          />
        ) : activeModalSlip ? (
          <MediaInfoModal
            slipTitle={activeModalSlip.title}
            initialMeta={resolveMeta(activeModalSlip)}
            canAttach={!remoteMode && activeModalSlip.id.startsWith('local-')}
            isAttached={Boolean(activeModalSlip.meta)}
            provider={provider}
            onProviderChange={setProvider}
            tmdbKey={tmdbKey}
            serverProxy={backendOnline}
            serverTmdbConfigured={serverTmdbReady}
            onSaveTmdbKey={key => handleSaveTmdbKey(key, true)}
            onSelectMatch={meta => setSessionMeta(prev => ({ ...prev, [activeModalSlip.id]: meta }))}
            onAttach={meta => attachMetaToSlip(activeModalSlip.id, meta)}
            onClose={() => setModalTarget(null)}
          />
        ) : null
      )}
    </section>
  )
}
