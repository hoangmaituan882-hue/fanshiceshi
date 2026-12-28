import { serverMediaDetail, serverMediaSearch } from './api'

export type MediaSource = 'bangumi' | 'tmdb'
export type SearchProvider = 'bangumi' | 'tmdb' | 'both'
export type NominationKind = '电影' | '动画' | '剧集'

export type MediaInfo = {
  source: MediaSource
  externalId: string
  mediaType?: 'movie' | 'tv'
  title: string
  originalTitle?: string
  kind: NominationKind
  platform?: string
  year?: string
  date?: string
  score?: number | null
  votes?: number
  rank?: number
  poster?: string
  summary?: string
  tags?: string[]
  episodes?: number
  runtime?: string
  director?: string
  studio?: string
  region?: string
  url: string
  enriched?: boolean
}

export type SearchOutcome = {
  items: MediaInfo[]
  errors: string[]
  needsTmdbKey: boolean
}

const tmdbKeyStorage = 'funshiki:tmdb-key'
const bgmApiBase = 'https://api.bgm.tv/v0'
const tmdbApiBase = 'https://api.themoviedb.org/3'
const tmdbImageBase = 'https://image.tmdb.org/t/p/w342'

const tmdbGenres: Record<number, string> = {
  12: '冒险',
  14: '奇幻',
  16: '动画',
  18: '剧情',
  27: '恐怖',
  28: '动作',
  35: '喜剧',
  36: '历史',
  37: '西部',
  53: '惊悚',
  80: '犯罪',
  99: '纪录片',
  878: '科幻',
  9648: '悬疑',
  10402: '音乐',
  10749: '爱情',
  10751: '家庭',
  10752: '战争',
  10759: '动作冒险',
  10762: '儿童',
  10763: '新闻',
  10764: '真人秀',
  10765: '科幻奇幻',
  10766: '肥皂剧',
  10767: '脱口秀',
  10768: '战争政治',
  10770: '电视电影',
}

const countryNames: Record<string, string> = {
  CN: '中国大陆',
  HK: '中国香港',
  TW: '中国台湾',
  JP: '日本',
  KR: '韩国',
  US: '美国',
  GB: '英国',
  FR: '法国',
  DE: '德国',
  IT: '意大利',
  ES: '西班牙',
  CA: '加拿大',
  AU: '澳大利亚',
  RU: '俄罗斯',
  IN: '印度',
  TH: '泰国',
  SE: '瑞典',
  DK: '丹麦',
}

export function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined
  } catch {
    return undefined
  }
}

export function getEnvTmdbKey(): string {
  const token = import.meta.env.VITE_TMDB_TOKEN
  const apiKey = import.meta.env.VITE_TMDB_API_KEY
  return String(token || apiKey || '').trim()
}

export function readTmdbKey(): string {
  try {
    const saved = localStorage.getItem(tmdbKeyStorage)?.trim()
    if (saved) return saved
  } catch {
    // Ignore storage read errors in restricted contexts.
  }
  return getEnvTmdbKey()
}

export function hasSavedLocalTmdbKey(): boolean {
  try {
    return Boolean(localStorage.getItem(tmdbKeyStorage)?.trim())
  } catch {
    return false
  }
}

export function saveTmdbKey(raw: string): boolean {
  const value = raw.trim()
  try {
    if (value) localStorage.setItem(tmdbKeyStorage, value)
    else localStorage.removeItem(tmdbKeyStorage)
    return true
  } catch {
    return false
  }
}

function isTmdbBearerToken(key: string): boolean {
  return key.includes('.') || key.length > 40
}

function cleanText(value: unknown, maxLen = 900): string | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!normalized) return undefined
  return normalized.length > maxLen ? `${normalized.slice(0, maxLen).trimEnd()}…` : normalized
}

function cleanBangumiSummary(value: unknown): string | undefined {
  const text = cleanText(value, 2000)
  if (!text) return undefined
  const cnMarker = text.search(/[\[【]中文简介[\]】]/)
  const picked = cnMarker >= 0 ? text.slice(cnMarker).replace(/^[\[【]中文简介[\]】]\s*/, '') : text
  return cleanText(picked, 900)
}

function isNominationKind(value: unknown): value is NominationKind {
  return value === '电影' || value === '动画' || value === '剧集'
}

export function sanitizeMediaInfo(raw: unknown): MediaInfo | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const item = raw as Record<string, unknown>
  if (item.source !== 'bangumi' && item.source !== 'tmdb') return undefined
  if (typeof item.externalId !== 'string' || !item.externalId.trim()) return undefined
  if (typeof item.title !== 'string' || !item.title.trim()) return undefined
  const url = safeHttpUrl(item.url)
  if (!url) return undefined
  const kind: NominationKind = isNominationKind(item.kind) ? item.kind : '电影'
  const tags = Array.isArray(item.tags)
    ? item.tags.filter((tag): tag is string => typeof tag === 'string' && Boolean(tag.trim())).slice(0, 6)
    : undefined

  return {
    source: item.source,
    externalId: item.externalId.trim(),
    mediaType: item.mediaType === 'movie' || item.mediaType === 'tv' ? item.mediaType : undefined,
    title: item.title.trim().slice(0, 120),
    originalTitle: cleanText(item.originalTitle, 140),
    kind,
    platform: cleanText(item.platform, 24),
    year: typeof item.year === 'string' && /^\d{4}$/.test(item.year) ? item.year : undefined,
    date: cleanText(item.date, 24),
    score: typeof item.score === 'number' && Number.isFinite(item.score) && item.score > 0 ? Number(item.score.toFixed(1)) : null,
    votes: typeof item.votes === 'number' && Number.isFinite(item.votes) && item.votes > 0 ? Math.round(item.votes) : undefined,
    rank: typeof item.rank === 'number' && Number.isFinite(item.rank) && item.rank > 0 ? Math.round(item.rank) : undefined,
    poster: safeHttpUrl(item.poster),
    summary: cleanText(item.summary, 900),
    tags: tags?.length ? tags : undefined,
    episodes: typeof item.episodes === 'number' && Number.isFinite(item.episodes) && item.episodes > 0 ? Math.round(item.episodes) : undefined,
    runtime: cleanText(item.runtime, 40),
    director: cleanText(item.director, 80),
    studio: cleanText(item.studio, 80),
    region: cleanText(item.region, 60),
    url,
    enriched: Boolean(item.enriched),
  }
}

async function fetchJsonWithTimeout(url: string, init: RequestInit, outerSignal?: AbortSignal, timeoutMs = 12000) {
  const controller = new AbortController()
  const onOuterAbort = () => controller.abort()
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort()
    else outerSignal.addEventListener('abort', onOuterAbort, { once: true })
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    return response
  } finally {
    clearTimeout(timer)
    outerSignal?.removeEventListener('abort', onOuterAbort)
  }
}

type BgmInfoboxEntry = {
  key?: string
  value?: string | Array<{ k?: string; v?: string }>
}

type BgmSubject = {
  id: number
  type?: number
  platform?: string
  name?: string
  name_cn?: string
  date?: string
  air_date?: string
  summary?: string
  image?: string
  images?: { large?: string; medium?: string; common?: string; small?: string }
  eps?: number
  total_episodes?: number
  rating?: { score?: number; total?: number; rank?: number }
  tags?: Array<{ name?: string; count?: number }>
  meta_tags?: string[]
  infobox?: BgmInfoboxEntry[]
}

function readInfoboxValue(infobox: BgmInfoboxEntry[] | undefined, keys: string[]): string | undefined {
  if (!Array.isArray(infobox)) return undefined
  for (const key of keys) {
    const found = infobox.find(entry => entry.key === key)
    if (!found || found.value == null) continue
    if (typeof found.value === 'string') {
      const cleaned = found.value.replace(/\s+/g, ' ').trim()
      if (cleaned) return cleaned.length > 64 ? `${cleaned.slice(0, 64).trimEnd()}…` : cleaned
    } else if (Array.isArray(found.value)) {
      const parts = found.value
        .map(item => (typeof item?.v === 'string' ? item.v.trim() : ''))
        .filter(Boolean)
      if (parts.length) {
        const joined = parts.slice(0, 3).join(' / ')
        return joined.length > 64 ? `${joined.slice(0, 64).trimEnd()}…` : joined
      }
    }
  }
  return undefined
}

function mapBangumiKind(subject: BgmSubject): NominationKind {
  if (subject.type === 2) return '动画'
  const platform = subject.platform ?? ''
  if (platform.includes('电影') || platform.includes('剧场版')) return '电影'
  if (subject.eps === 1 && !platform.includes('剧')) return '电影'
  return '剧集'
}

function mapBangumiTags(subject: BgmSubject): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  const skip = (tag: string) =>
    !tag ||
    /^\d{4}(年(\d{1,2}月)?)?$/.test(tag) ||
    tag === 'TV' ||
    tag === '剧场版' ||
    tag === '电影'

  const pushTag = (raw?: string) => {
    const tag = raw?.trim() ?? ''
    if (!tag || seen.has(tag) || skip(tag)) return
    seen.add(tag)
    result.push(tag)
  }

  for (const tag of subject.meta_tags ?? []) {
    pushTag(tag)
    if (result.length >= 5) return result
  }
  for (const entry of subject.tags ?? []) {
    pushTag(entry.name)
    if (result.length >= 5) return result
  }
  return result
}

function mapBangumiSubject(subject: BgmSubject): MediaInfo {
  const title = (subject.name_cn || subject.name || '').trim() || `Bangumi #${subject.id}`
  const originalTitle = subject.name && subject.name.trim() !== title ? subject.name.trim() : undefined
  const date = (subject.date || subject.air_date || '').trim() || undefined
  const year = date && /^\d{4}/.test(date) ? date.slice(0, 4) : undefined
  const rawScore = subject.rating?.score
  const score = typeof rawScore === 'number' && rawScore > 0 ? Number(rawScore.toFixed(1)) : null
  const votes = typeof subject.rating?.total === 'number' && subject.rating.total > 0 ? subject.rating.total : undefined
  const rank = typeof subject.rating?.rank === 'number' && subject.rating.rank > 0 ? subject.rating.rank : undefined
  const eps = subject.eps || subject.total_episodes || undefined
  const poster = safeHttpUrl(subject.images?.medium || subject.images?.common || subject.images?.large || subject.image)
  const tags = mapBangumiTags(subject)

  return {
    source: 'bangumi',
    externalId: String(subject.id),
    title,
    originalTitle,
    kind: mapBangumiKind(subject),
    platform: cleanText(subject.platform, 20),
    year,
    date,
    score,
    votes,
    rank,
    poster,
    summary: cleanBangumiSummary(subject.summary),
    tags: tags.length ? tags : undefined,
    episodes: typeof eps === 'number' && eps > 0 ? eps : undefined,
    runtime: readInfoboxValue(subject.infobox, ['片长', '每集长']),
    director: readInfoboxValue(subject.infobox, ['导演', '监督', '总监督']),
    studio: readInfoboxValue(subject.infobox, ['动画制作', '出品', '出品公司', '制作']),
    region: readInfoboxValue(subject.infobox, ['国家/地区', '制片国家/地区', '首播国家']),
    url: `https://bgm.tv/subject/${subject.id}`,
    enriched: Array.isArray(subject.infobox),
  }
}

export async function searchBangumi(query: string, signal?: AbortSignal, limit = 6): Promise<MediaInfo[]> {
  const response = await fetchJsonWithTimeout(
    `${bgmApiBase}/search/subjects?limit=${limit}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        keyword: query,
        sort: 'match',
        filter: { type: [2, 6], nsfw: false },
      }),
    },
    signal,
  )
  if (!response.ok) {
    throw new Error(`Bangumi 返回状态 ${response.status}`)
  }
  const payload = await response.json() as { data?: BgmSubject[] }
  return (payload.data ?? []).map(mapBangumiSubject)
}

type TmdbSearchItem = {
  id: number
  media_type?: string
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  release_date?: string
  first_air_date?: string
  overview?: string
  vote_average?: number
  vote_count?: number
  poster_path?: string | null
  genre_ids?: number[]
  origin_country?: string[]
}

function buildTmdbRequest(path: string, params: Record<string, string>, apiKey: string): { url: string; headers: HeadersInit } {
  const search = new URLSearchParams({ language: 'zh-CN', ...params })
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (isTmdbBearerToken(apiKey)) {
    headers.Authorization = `Bearer ${apiKey}`
  } else {
    search.set('api_key', apiKey)
  }
  return { url: `${tmdbApiBase}${path}?${search.toString()}`, headers }
}

function mapTmdbItem(item: TmdbSearchItem): MediaInfo | null {
  if (item.media_type !== 'movie' && item.media_type !== 'tv') return null
  const mediaType = item.media_type
  const title = (mediaType === 'movie' ? (item.title || item.original_title) : (item.name || item.original_name))?.trim()
  if (!title) return null
  const rawOriginal = (mediaType === 'movie' ? item.original_title : item.original_name)?.trim()
  const originalTitle = rawOriginal && rawOriginal !== title ? rawOriginal : undefined
  const date = (item.release_date || item.first_air_date || '').trim() || undefined
  const year = date && /^\d{4}/.test(date) ? date.slice(0, 4) : undefined
  const genreIds = Array.isArray(item.genre_ids) ? item.genre_ids : []
  const kind: NominationKind = genreIds.includes(16) ? '动画' : mediaType === 'movie' ? '电影' : '剧集'
  const tags = genreIds.map(id => tmdbGenres[id]).filter(Boolean).slice(0, 5)
  const score = typeof item.vote_average === 'number' && item.vote_average > 0
    ? Number(item.vote_average.toFixed(1))
    : null
  const votes = typeof item.vote_count === 'number' && item.vote_count > 0 ? item.vote_count : undefined
  const region = item.origin_country?.length
    ? item.origin_country.slice(0, 2).map(code => countryNames[code] ?? code).join(' / ')
    : undefined

  return {
    source: 'tmdb',
    externalId: String(item.id),
    mediaType,
    title,
    originalTitle,
    kind,
    platform: mediaType === 'movie' ? '电影' : '剧集',
    year,
    date,
    score,
    votes,
    poster: item.poster_path ? `${tmdbImageBase}${item.poster_path}` : undefined,
    summary: cleanText(item.overview, 900),
    tags: tags.length ? tags : undefined,
    region,
    url: `https://www.themoviedb.org/${mediaType}/${item.id}`,
    enriched: false,
  }
}

export async function searchTmdb(query: string, apiKey: string, signal?: AbortSignal, limit = 6): Promise<MediaInfo[]> {
  const { url, headers } = buildTmdbRequest('/search/multi', { query, include_adult: 'false', page: '1' }, apiKey)
  const response = await fetchJsonWithTimeout(url, { method: 'GET', headers }, signal)
  if (response.status === 401) {
    throw new Error('TMDB 密钥无效或已过期，请检查配置')
  }
  if (response.status === 429) {
    throw new Error('TMDB 请求过于频繁，请稍后再试')
  }
  if (!response.ok) {
    throw new Error(`TMDB 返回状态 ${response.status}`)
  }
  const payload = await response.json() as { results?: TmdbSearchItem[] }
  return (payload.results ?? [])
    .map(mapTmdbItem)
    .filter((entry): entry is MediaInfo => entry !== null)
    .slice(0, limit)
}

type TmdbDetailPayload = {
  overview?: string
  runtime?: number
  episode_run_time?: number[]
  number_of_episodes?: number
  genres?: Array<{ name?: string }>
  production_companies?: Array<{ name?: string }>
  production_countries?: Array<{ iso_3166_1?: string; name?: string }>
  created_by?: Array<{ name?: string }>
  credits?: { crew?: Array<{ job?: string; name?: string }> }
}

export async function enrichMediaInfo(
  info: MediaInfo,
  tmdbKey: string,
  signal?: AbortSignal,
  useServerProxy = false,
): Promise<MediaInfo> {
  if (info.enriched) return info

  if (useServerProxy) {
    try {
      const { item } = await serverMediaDetail(info.source, info.externalId, info.mediaType, signal)
      return { ...info, ...item, enriched: true }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      // Fall back to direct lookup if local key exists or source is Bangumi.
    }
  }

  if (info.source === 'bangumi') {
    const response = await fetchJsonWithTimeout(
      `${bgmApiBase}/subjects/${encodeURIComponent(info.externalId)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      signal,
    )
    if (!response.ok) return { ...info, enriched: true }
    const subject = await response.json() as BgmSubject
    return { ...info, ...mapBangumiSubject(subject), enriched: true }
  }

  if (!tmdbKey || !info.mediaType) return info
  const { url, headers } = buildTmdbRequest(
    `/${info.mediaType}/${encodeURIComponent(info.externalId)}`,
    { append_to_response: 'credits' },
    tmdbKey,
  )
  const response = await fetchJsonWithTimeout(url, { method: 'GET', headers }, signal)
  if (!response.ok) return info
  const detail = await response.json() as TmdbDetailPayload

  const directors = info.mediaType === 'movie'
    ? (detail.credits?.crew ?? []).filter(member => member.job === 'Director' && member.name).map(member => member.name!).slice(0, 2)
    : (detail.created_by ?? []).map(creator => creator.name ?? '').filter(Boolean).slice(0, 2)
  const fallbackTvDirectors = !directors.length && info.mediaType === 'tv'
    ? (detail.credits?.crew ?? []).filter(member => member.job === 'Director' && member.name).map(member => member.name!).slice(0, 2)
    : []
  const directorList = directors.length ? directors : fallbackTvDirectors

  const studios = (detail.production_companies ?? [])
    .map(company => company.name?.trim() ?? '')
    .filter(Boolean)
    .slice(0, 2)
  const countries = (detail.production_countries ?? [])
    .map(country => (country.iso_3166_1 ? countryNames[country.iso_3166_1] : undefined) || country.name?.trim() || '')
    .filter(Boolean)
    .slice(0, 2)
  const genres = (detail.genres ?? [])
    .map(genre => genre.name?.trim() ?? '')
    .filter(Boolean)
    .slice(0, 5)
  const runtime = info.mediaType === 'movie'
    ? (typeof detail.runtime === 'number' && detail.runtime > 0 ? `${detail.runtime} 分钟` : info.runtime)
    : (typeof detail.episode_run_time?.[0] === 'number' && detail.episode_run_time[0] > 0
      ? `单集约 ${detail.episode_run_time[0]} 分钟`
      : info.runtime)

  return {
    ...info,
    summary: cleanText(detail.overview, 900) ?? info.summary,
    tags: genres.length ? genres : info.tags,
    episodes: typeof detail.number_of_episodes === 'number' && detail.number_of_episodes > 0
      ? detail.number_of_episodes
      : info.episodes,
    runtime,
    director: directorList.length ? directorList.join(' / ') : info.director,
    studio: studios.length ? studios.join(' / ') : info.studio,
    region: countries.length ? countries.join(' / ') : info.region,
    enriched: true,
  }
}

function errorMessage(source: MediaSource, error: unknown): string {
  const label = source === 'bangumi' ? 'Bangumi' : 'TMDB'
  if (error instanceof DOMException && error.name === 'AbortError') {
    return `${label} 请求超时，请检查网络或代理后重试`
  }
  if (error instanceof Error && error.message && !error.message.startsWith('Failed to fetch')) {
    return error.message
  }
  return `${label} 连接失败，请检查当前网络环境`
}

export async function searchMedia(
  rawQuery: string,
  provider: SearchProvider,
  tmdbKey: string,
  signal?: AbortSignal,
  useServerProxy = false,
): Promise<SearchOutcome> {
  const query = rawQuery.trim()
  if (!query) return { items: [], errors: [], needsTmdbKey: false }

  if (useServerProxy) {
    try {
      const result = await serverMediaSearch(query, provider, signal)
      if (!result.needsTmdbKey || !tmdbKey.trim()) return result
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      // Fall back to direct browser fetch when server proxy fails.
    }
  }

  const key = tmdbKey.trim()
  const wantBgm = provider === 'bangumi' || provider === 'both'
  const wantTmdb = provider === 'tmdb' || provider === 'both'
  const needsTmdbKey = wantTmdb && !key

  if (provider === 'tmdb' && !key) {
    return { items: [], errors: [], needsTmdbKey: true }
  }

  const tasks: Array<Promise<{ source: MediaSource; items: MediaInfo[] }>> = []
  if (wantBgm) {
    tasks.push(searchBangumi(query, signal, provider === 'both' ? 5 : 8).then(items => ({ source: 'bangumi' as const, items })))
  }
  if (wantTmdb && key) {
    tasks.push(searchTmdb(query, key, signal, provider === 'both' ? 5 : 8).then(items => ({ source: 'tmdb' as const, items })))
  }

  const settled = await Promise.allSettled(tasks)
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }

  const bgmItems: MediaInfo[] = []
  const tmdbItems: MediaInfo[] = []
  const errors: string[] = []

  settled.forEach((result, index) => {
    const source: MediaSource = index === 0 && wantBgm ? 'bangumi' : 'tmdb'
    if (result.status === 'fulfilled') {
      if (result.value.source === 'bangumi') bgmItems.push(...result.value.items)
      else tmdbItems.push(...result.value.items)
    } else {
      errors.push(errorMessage(source, result.reason))
    }
  })

  const items: MediaInfo[] = []
  const maxLen = Math.max(bgmItems.length, tmdbItems.length)
  for (let i = 0; i < maxLen; i += 1) {
    if (bgmItems[i]) items.push(bgmItems[i])
    if (tmdbItems[i]) items.push(tmdbItems[i])
  }

  return { items, errors, needsTmdbKey }
}

export function sourceLabel(source: MediaSource): string {
  return source === 'bangumi' ? 'Bangumi' : 'TMDB'
}

export function sourceShortLabel(source: MediaSource): string {
  return source === 'bangumi' ? 'BGM' : 'TMDB'
}
