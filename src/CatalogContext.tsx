import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import staticGallery from './data/gallery.json'
import { archive as staticArchive } from './library'
import {
  fetchAdminAuthStatus,
  fetchBootstrap,
  type AdminAuthStatus,
  type Film,
  type GalleryItem,
  type ModerationMode,
  type UpcomingSchedule,
} from './api'

const initialGallery: GalleryItem[] = staticGallery.map((item, index) => ({
  id: `gal-${index + 1}`,
  title: item.title,
  author: item.author,
  url: item.url,
  cover: item.cover,
  type: item.type,
  sortOrder: index,
  visible: true,
}))

type CatalogContextValue = {
  films: Film[]
  gallery: GalleryItem[]
  upcoming: UpcomingSchedule | null
  capabilities: { tmdbConfigured: boolean }
  moderation: { nomination: ModerationMode; comment: ModerationMode }
  siteNotice: string
  backendOnline: boolean
  adminAuth: AdminAuthStatus
  refreshCatalog: () => Promise<void>
  refreshAdminAuth: () => Promise<void>
}

const CatalogContext = createContext<CatalogContextValue>({
  films: staticArchive,
  gallery: initialGallery,
  upcoming: null,
  capabilities: { tmdbConfigured: false },
  moderation: { nomination: 'pre', comment: 'post' },
  siteNotice: '',
  backendOnline: false,
  adminAuth: { initialized: false, authenticated: false, user: null },
  refreshCatalog: async () => {},
  refreshAdminAuth: async () => {},
})

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [films, setFilms] = useState<Film[]>(staticArchive)
  const [gallery, setGallery] = useState<GalleryItem[]>(initialGallery)
  const [upcoming, setUpcoming] = useState<UpcomingSchedule | null>(null)
  const [capabilities, setCapabilities] = useState({ tmdbConfigured: false })
  const [moderation, setModeration] = useState<{ nomination: ModerationMode; comment: ModerationMode }>({
    nomination: 'pre',
    comment: 'post',
  })
  const [siteNotice, setSiteNotice] = useState('')
  const [backendOnline, setBackendOnline] = useState(false)
  const [adminAuth, setAdminAuth] = useState<AdminAuthStatus>({
    initialized: false,
    authenticated: false,
    user: null,
  })

  const refreshCatalog = useCallback(async () => {
    try {
      const data = await fetchBootstrap()
      setFilms(data.films)
      setGallery(data.gallery)
      setUpcoming(data.upcoming)
      setCapabilities(data.capabilities)
      setModeration(data.moderation)
      setSiteNotice(data.siteNotice)
      setBackendOnline(true)
    } catch {
      setBackendOnline(false)
    }
  }, [])

  const refreshAdminAuth = useCallback(async () => {
    try {
      const status = await fetchAdminAuthStatus()
      setAdminAuth(status)
    } catch {
      // Backend offline or unavailable.
    }
  }, [])

  useEffect(() => {
    void refreshCatalog()
    void refreshAdminAuth()
  }, [refreshCatalog, refreshAdminAuth])

  return (
    <CatalogContext.Provider
      value={{
        films,
        gallery,
        upcoming,
        capabilities,
        moderation,
        siteNotice,
        backendOnline,
        adminAuth,
        refreshCatalog,
        refreshAdminAuth,
      }}
    >
      {children}
    </CatalogContext.Provider>
  )
}

export function useCatalog() {
  return useContext(CatalogContext)
}
