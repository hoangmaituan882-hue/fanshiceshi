import type { MediaInfo, MediaSource, SearchOutcome, SearchProvider } from './mediaSearch'

export type FilmLink = { label: string; url: string }
export type Film = {
  id: string
  date: string
  title: string
  kind: string
  score: number | null
  links: FilmLink[]
  note?: string
  stillUrl?: string
  meta?: MediaInfo
  sortOrder?: number
  updatedAt?: string
}

export type AdminFilm = Film & {
  commentCount: number
  ratingCount: number
  communityRating: number | null
}

export type NominationStatus = 'pending' | 'approved' | 'rejected' | 'screened'
export type ModerationMode = 'pre' | 'post'
export type CommentStatus = 'pending' | 'approved' | 'hidden'
export type ScheduleStatus = 'tentative' | 'confirmed' | 'cancelled'

export type NominationItem = {
  id: string
  title: string
  kind: string
  reason: string
  author: string
  status: NominationStatus
  reviewNote?: string
  cheers: number
  baseCheers?: number
  voted?: boolean
  mine?: boolean
  meta?: MediaInfo
  promotedFilmId?: string
  reviewedBy?: string
  reviewedAt?: string
  createdAt: string
  updatedAt: string
}

export type PlannedFilm = {
  title: string
  kind?: string
  note?: string
  poster?: string
  url?: string
}

export type UpcomingSchedule = {
  id: string
  date: string
  timeText: string
  status: ScheduleStatus
  title: string
  announcement: string
  films: PlannedFilm[]
  isActive: boolean
  updatedAt: string
}

export type GalleryItem = {
  id: string
  title: string
  author: string
  url: string
  cover: string
  type: string
  sortOrder?: number
  visible?: boolean
}

export type FilmComment = {
  id: number
  filmId: string
  filmTitle?: string
  nickname: string
  content: string
  rating: number | null
  status: CommentStatus
  mine?: boolean
  createdAt: string
}

export type FilmCommunity = {
  filmId: string
  averageRating: number | null
  ratingCount: number
  myRating: number
  moderation: ModerationMode
  comments: FilmComment[]
}

export type BootstrapPayload = {
  films: Film[]
  gallery: GalleryItem[]
  upcoming: UpcomingSchedule | null
  capabilities: { tmdbConfigured: boolean }
  moderation: { nomination: ModerationMode; comment: ModerationMode }
  siteNotice: string
}

export type AdminAuthStatus = {
  initialized: boolean
  authenticated: boolean
  user: { id: number; username: string } | null
}

export type AuditLogEntry = {
  id: number
  adminUsername: string
  action: string
  targetType: string
  targetId: string
  summary: string
  createdAt: string
}

export type AdminDashboardData = {
  counts: {
    nominations: { pending: number; approved: number; rejected: number; screened: number }
    filmsTotal: number
    filmsNoLinks: number
    totalCheers: number
    commentsPending: number
    commentsTotal: number
    galleryTotal: number
    galleryVisible: number
  }
  upcoming: UpcomingSchedule | null
  tmdbConfigured: boolean
  recentAudit: AuditLogEntry[]
}

export type AdminSettings = {
  tmdbConfigured: boolean
  tmdbSource: 'db' | 'env' | 'none'
  tmdbKeyHint: string
  nominationModeration: ModerationMode
  commentModeration: ModerationMode
  siteNotice: string
}

export class ApiError extends Error {
  status: number
  data: Record<string, unknown>
  constructor(status: number, message: string, data: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.data = data
  }
}

const clientTokenKey = 'funshiki:client-token'

export function getClientToken(): string {
  try {
    const existing = localStorage.getItem(clientTokenKey)
    if (existing && existing.length >= 16) return existing
    const next = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `ct-${crypto.randomUUID().replaceAll('-', '')}`
      : `ct-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
    localStorage.setItem(clientTokenKey, next)
    return next
  } catch {
    return ''
  }
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getClientToken()
  if (token && !headers.has('x-client-token')) {
    headers.set('x-client-token', token)
  }

  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers,
  })
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new ApiError(response.status, `接口不可用 (${response.status})`)
  }
  const data = await response.json().catch(() => ({})) as Record<string, unknown>
  if (!response.ok) {
    throw new ApiError(response.status, typeof data.error === 'string' ? data.error : `请求失败 (${response.status})`, data)
  }
  return data as T
}

// ---- Public API ----

export const fetchBootstrap = () => requestJson<BootstrapPayload>('/api/bootstrap')

export function fetchNominations() {
  const token = getClientToken()
  const qs = token ? `?clientToken=${encodeURIComponent(token)}` : ''
  return requestJson<{ items: NominationItem[]; mySubmissions: NominationItem[]; moderation: ModerationMode }>(`/api/nominations${qs}`)
}

export function submitNomination(payload: {
  title: string
  kind: string
  reason: string
  author: string
  meta?: MediaInfo | null
}) {
  return requestJson<{ item: NominationItem; status: NominationStatus; message: string }>('/api/nominations', {
    method: 'POST',
    body: JSON.stringify({ ...payload, clientToken: getClientToken() || undefined }),
  })
}

export function deleteMyNomination(id: string) {
  const token = getClientToken()
  return requestJson<{ ok: boolean }>(`/api/nominations/${encodeURIComponent(id)}?clientToken=${encodeURIComponent(token)}`, {
    method: 'DELETE',
  })
}

export function toggleNominationVote(id: string) {
  return requestJson<{ id: string; voted: boolean; cheers: number }>(`/api/nominations/${encodeURIComponent(id)}/vote`, {
    method: 'POST',
  })
}

export function fetchFilmCommunity(filmId: string) {
  const token = getClientToken()
  const qs = token ? `?clientToken=${encodeURIComponent(token)}` : ''
  return requestJson<FilmCommunity>(`/api/films/${encodeURIComponent(filmId)}/community${qs}`)
}

export function submitFilmRating(filmId: string, rating: number) {
  return requestJson<{ filmId: string; averageRating: number | null; ratingCount: number; myRating: number }>(
    `/api/films/${encodeURIComponent(filmId)}/rating`,
    { method: 'POST', body: JSON.stringify({ rating }) },
  )
}

export function postFilmComment(filmId: string, payload: { nickname: string; content: string; rating?: number | null }) {
  return requestJson<{ comment: FilmComment; status: CommentStatus; message: string }>(
    `/api/films/${encodeURIComponent(filmId)}/comments`,
    {
      method: 'POST',
      body: JSON.stringify({ ...payload, clientToken: getClientToken() || undefined }),
    },
  )
}

export function deleteMyComment(filmId: string, commentId: number) {
  const token = getClientToken()
  return requestJson<{ ok: boolean }>(
    `/api/films/${encodeURIComponent(filmId)}/comments/${commentId}?clientToken=${encodeURIComponent(token)}`,
    { method: 'DELETE' },
  )
}

export function serverMediaSearch(query: string, provider: SearchProvider, signal?: AbortSignal) {
  const qs = new URLSearchParams({ q: query, provider })
  return requestJson<SearchOutcome>(`/api/media/search?${qs.toString()}`, { signal })
}

export function serverMediaDetail(source: MediaSource, id: string, mediaType?: 'movie' | 'tv', signal?: AbortSignal) {
  const qs = new URLSearchParams({ source, id, ...(mediaType ? { mediaType } : {}) })
  return requestJson<{ item: MediaInfo }>(`/api/media/detail?${qs.toString()}`, { signal })
}

// ---- Admin API ----

export const fetchAdminAuthStatus = () => requestJson<AdminAuthStatus>('/api/admin/auth/status')

export const setupAdmin = (username: string, password: string) =>
  requestJson<{ user: { id: number; username: string } }>('/api/admin/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })

export const loginAdmin = (username: string, password: string) =>
  requestJson<{ user: { id: number; username: string } }>('/api/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })

export const logoutAdmin = () => requestJson<{ ok: boolean }>('/api/admin/auth/logout', { method: 'POST' })

export const changeAdminPassword = (currentPassword: string, newPassword: string) =>
  requestJson<{ ok: boolean }>('/api/admin/auth/password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  })

export const fetchAdminDashboard = () => requestJson<AdminDashboardData>('/api/admin/dashboard')

export function fetchAdminNominations(status = '', q = '') {
  const qs = new URLSearchParams()
  if (status) qs.set('status', status)
  if (q) qs.set('q', q)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return requestJson<{ items: NominationItem[] }>(`/api/admin/nominations${suffix}`)
}

export const patchAdminNomination = (id: string, patch: Record<string, unknown>) =>
  requestJson<{ item: NominationItem }>(`/api/admin/nominations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })

export const deleteAdminNomination = (id: string) =>
  requestJson<{ ok: boolean }>(`/api/admin/nominations/${encodeURIComponent(id)}`, { method: 'DELETE' })

export const batchAdminNominations = (ids: string[], action: 'approve' | 'reject' | 'delete', reviewNote?: string) =>
  requestJson<{ ok: boolean; count: number }>('/api/admin/nominations/batch', {
    method: 'POST',
    body: JSON.stringify({ ids, action, ...(reviewNote ? { reviewNote } : {}) }),
  })

export const promoteNomination = (
  id: string,
  payload: {
    date: string
    title?: string
    kind?: string
    score?: number | null
    note?: string
    links?: FilmLink[]
    stillUrl?: string
  },
) =>
  requestJson<{ film: Film; nominationId: string }>(`/api/admin/nominations/${encodeURIComponent(id)}/promote`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

export const fetchAdminFilms = () => requestJson<{ films: AdminFilm[] }>('/api/admin/films')

export type FilmUpsertPayload = Omit<Partial<Film>, 'meta'> & { meta?: MediaInfo | null }

export const createAdminFilm = (payload: FilmUpsertPayload) =>
  requestJson<{ film: Film }>('/api/admin/films', { method: 'POST', body: JSON.stringify(payload) })

export const updateAdminFilm = (id: string, payload: FilmUpsertPayload) =>
  requestJson<{ film: Film }>(`/api/admin/films/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })

export const deleteAdminFilm = (id: string) =>
  requestJson<{ ok: boolean }>(`/api/admin/films/${encodeURIComponent(id)}`, { method: 'DELETE' })

export function uploadAdminImage(file: File, category: 'stills' | 'gallery') {
  const form = new FormData()
  form.append('file', file)
  form.append('category', category)
  return requestJson<{ url: string; size: number }>('/api/admin/upload', {
    method: 'POST',
    body: form,
  })
}

export const fetchAdminSchedule = () => requestJson<{ upcoming: UpcomingSchedule | null }>('/api/admin/schedule')

export const saveAdminSchedule = (payload: Omit<UpcomingSchedule, 'id' | 'updatedAt'>) =>
  requestJson<{ upcoming: UpcomingSchedule }>('/api/admin/schedule', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })

export const fetchAdminGallery = () => requestJson<{ items: GalleryItem[] }>('/api/admin/gallery')

export const createAdminGallery = (payload: Omit<GalleryItem, 'id'>) =>
  requestJson<{ items: GalleryItem[] }>('/api/admin/gallery', { method: 'POST', body: JSON.stringify(payload) })

export const updateAdminGallery = (id: string, payload: Partial<GalleryItem>) =>
  requestJson<{ items: GalleryItem[] }>(`/api/admin/gallery/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })

export const reorderAdminGallery = (ids: string[]) =>
  requestJson<{ items: GalleryItem[] }>('/api/admin/gallery/reorder', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })

export const deleteAdminGallery = (id: string) =>
  requestJson<{ ok: boolean }>(`/api/admin/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' })

export function fetchAdminComments(status = '', q = '') {
  const qs = new URLSearchParams()
  if (status) qs.set('status', status)
  if (q) qs.set('q', q)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return requestJson<{ items: FilmComment[] }>(`/api/admin/comments${suffix}`)
}

export const patchAdminComment = (id: number, status: CommentStatus) =>
  requestJson<{ ok: boolean }>(`/api/admin/comments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })

export const deleteAdminComment = (id: number) =>
  requestJson<{ ok: boolean }>(`/api/admin/comments/${id}`, { method: 'DELETE' })

export const fetchAdminSettings = () => requestJson<AdminSettings>('/api/admin/settings')

export const saveAdminSettings = (payload: Record<string, unknown>) =>
  requestJson<AdminSettings>('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })

export const testAdminTmdb = (tmdbApiKey?: string) =>
  requestJson<{ ok: boolean; message: string }>('/api/admin/settings/test-tmdb', {
    method: 'POST',
    body: JSON.stringify(tmdbApiKey ? { tmdbApiKey } : {}),
  })

export const exportAdminBackup = () => requestJson<Record<string, unknown>>('/api/admin/backup/export')

export const importAdminBackup = (payload: Record<string, unknown>) =>
  requestJson<{ ok: boolean; films: number; nominations: number }>('/api/admin/backup/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

export const fetchAdminAudit = () => requestJson<{ items: AuditLogEntry[] }>('/api/admin/audit')
