import { useCallback, useEffect, useState } from 'react'
import { fetchAdminDashboard, logoutAdmin, type AdminDashboardData } from '../api'
import { useCatalog } from '../CatalogContext'
import { AdminAuthGate } from './AdminAuthGate'
import { AdminFilms } from './AdminFilms'
import { AdminNominations } from './AdminNominations'
import { AdminCommentsPanel, AdminGalleryPanel, AdminSchedulePanel, AdminSettingsPanel } from './AdminExtras'
import './admin.css'

type AdminTab = 'overview' | 'nominations' | 'films' | 'schedule' | 'gallery' | 'comments' | 'settings'

export function AdminPage() {
  const { adminAuth, backendOnline, refreshAdminAuth } = useCatalog()
  const [tab, setTab] = useState<AdminTab>('overview')
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null)

  const loadDashboard = useCallback(async () => {
    try {
      const data = await fetchAdminDashboard()
      setDashboard(data)
    } catch {
      // Ignore if session expired; auth refresh will redirect.
    }
  }, [])

  useEffect(() => {
    if (adminAuth.authenticated) {
      void loadDashboard()
    }
  }, [adminAuth.authenticated, loadDashboard])

  if (!backendOnline || !adminAuth.authenticated) {
    return <AdminAuthGate />
  }

  async function handleLogout() {
    await logoutAdmin().catch(() => {})
    await refreshAdminAuth()
  }

  const pendingNoms = dashboard?.counts.nominations.pending ?? 0
  const pendingComments = dashboard?.counts.commentsPending ?? 0

  const navItems: Array<{ id: AdminTab; label: string; badge?: number }> = [
    { id: 'overview', label: '总览仪表盘' },
    { id: 'nominations', label: '提名审核', badge: pendingNoms || undefined },
    { id: 'films', label: '放映档案' },
    { id: 'schedule', label: '排期预告' },
    { id: 'gallery', label: '二创画廊' },
    { id: 'comments', label: '影评管理', badge: pendingComments || undefined },
    { id: 'settings', label: '系统与备份' },
  ]

  return (
    <section className="wrap adm-page">
      <header className="adm-top">
        <div>
          <span className="adm-kicker">SUNDAY CINEMA / BACKSTAGE</span>
          <h1>放映会管理后台</h1>
        </div>
        <div className="adm-top-tools">
          <span className="adm-user-chip">管理员：{adminAuth.user?.username}</span>
          <a className="adm-btn-ghost" href="#home">返回前台 ↗</a>
          <button type="button" className="adm-btn-danger" onClick={() => void handleLogout()}>退出登录</button>
        </div>
      </header>

      <div className="adm-shell">
        <aside className="adm-nav" aria-label="后台导航">
          {navItems.map(item => (
            <button
              key={item.id}
              type="button"
              aria-current={tab === item.id ? 'page' : undefined}
              onClick={() => setTab(item.id)}
            >
              <span>{item.label}</span>
              {item.badge ? <b>{item.badge}</b> : null}
            </button>
          ))}
        </aside>

        <div className="adm-main">
          {tab === 'overview' && (
            <div className="adm-section">
              <div className="adm-stat-grid">
                <button type="button" className="adm-stat adm-stat-alert" onClick={() => setTab('nominations')}>
                  <span>待审核提名</span>
                  <strong>{pendingNoms}</strong>
                  <small>已入库 {dashboard?.counts.nominations.approved ?? 0} · 已放映 {dashboard?.counts.nominations.screened ?? 0}</small>
                </button>
                <button type="button" className="adm-stat" onClick={() => setTab('films')}>
                  <span>放映档案总数</span>
                  <strong>{dashboard?.counts.filmsTotal ?? 0}</strong>
                  <small>暂无回放链接 {dashboard?.counts.filmsNoLinks ?? 0} 部</small>
                </button>
                <button type="button" className="adm-stat" onClick={() => setTab('comments')}>
                  <span>观众影评</span>
                  <strong>{dashboard?.counts.commentsTotal ?? 0}</strong>
                  <small>待审核 {pendingComments} 条 · 累计打气 {dashboard?.counts.totalCheers ?? 0} 票</small>
                </button>
                <button type="button" className="adm-stat" onClick={() => setTab('settings')}>
                  <span>双源搜片状态</span>
                  <strong>{dashboard?.tmdbConfigured ? '双源就绪' : '仅 BGM'}</strong>
                  <small>{dashboard?.tmdbConfigured ? 'Bangumi + TMDB 代理已启用' : '点击前往配置服务端 TMDB 密钥'}</small>
                </button>
              </div>

              <div className="adm-quick-grid">
                <div className="adm-card-panel">
                  <h3>快捷操作</h3>
                  <div className="adm-quick-actions">
                    <button type="button" className="adm-btn-primary" onClick={() => setTab('nominations')}>
                      处理待审提名 ({pendingNoms})
                    </button>
                    <button type="button" className="adm-btn-ghost" onClick={() => setTab('films')}>
                      管理放映档案
                    </button>
                    <button type="button" className="adm-btn-ghost" onClick={() => setTab('schedule')}>
                      配置下次放映预告
                    </button>
                    <button type="button" className="adm-btn-ghost" onClick={() => setTab('gallery')}>
                      管理二创画廊 ({dashboard?.counts.galleryVisible ?? 0}/{dashboard?.counts.galleryTotal ?? 0})
                    </button>
                  </div>
                </div>

                <div className="adm-card-panel">
                  <h3>最近操作记录</h3>
                  {dashboard?.recentAudit.length ? (
                    <ul className="adm-audit-list">
                      {dashboard.recentAudit.slice(0, 8).map(log => (
                        <li key={log.id}>
                          <time>{new Date(log.createdAt).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })}</time>
                          <b>{log.adminUsername}</b>
                          <span>{log.summary}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="adm-muted-p">暂无后台操作记录。</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'nominations' && <AdminNominations onChanged={() => void loadDashboard()} />}
          {tab === 'films' && <AdminFilms onChanged={() => void loadDashboard()} />}
          {tab === 'schedule' && <AdminSchedulePanel onChanged={() => void loadDashboard()} />}
          {tab === 'gallery' && <AdminGalleryPanel onChanged={() => void loadDashboard()} />}
          {tab === 'comments' && <AdminCommentsPanel onChanged={() => void loadDashboard()} />}
          {tab === 'settings' && <AdminSettingsPanel onChanged={() => void loadDashboard()} />}
        </div>
      </div>
    </section>
  )
}
