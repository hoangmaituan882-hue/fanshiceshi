import { useState, type FormEvent } from 'react'
import { ApiError, loginAdmin, setupAdmin } from '../api'
import { useCatalog } from '../CatalogContext'

export function AdminAuthGate() {
  const { adminAuth, backendOnline, refreshAdminAuth, refreshCatalog } = useCatalog()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    const trimmedUser = username.trim()
    if (!trimmedUser || !password) {
      setError('请填写用户名和密码')
      return
    }
    if (!adminAuth.initialized) {
      if (password.length < 8) {
        setError('密码长度不能少于 8 位')
        return
      }
      if (password !== confirm) {
        setError('两次输入的密码不一致')
        return
      }
    }

    setBusy(true)
    try {
      if (!adminAuth.initialized) {
        await setupAdmin(trimmedUser, password)
      } else {
        await loginAdmin(trimmedUser, password)
      }
      await refreshAdminAuth()
      await refreshCatalog()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '请求失败，请检查后端服务是否已启动')
    } finally {
      setBusy(false)
    }
  }

  if (!backendOnline) {
    return (
      <section className="wrap adm-auth-wrap">
        <div className="adm-auth-card">
          <span className="adm-kicker">BACKEND OFFLINE</span>
          <h1>尚未连接到后端服务</h1>
          <p className="adm-auth-desc">
            管理后台需要运行 Node.js 后端接口服务（默认端口 <code>3001</code>，或生产单进程 <code>npm start</code>）。
          </p>
          <div className="adm-offline-code">
            <code>npm run dev</code>
            <span>开发环境同时启动前后端</span>
            <code>npm run build &amp;&amp; npm start</code>
            <span>生产环境一体化运行</span>
          </div>
          <div className="adm-auth-actions">
            <button type="button" className="adm-btn-primary" onClick={() => { void refreshCatalog(); void refreshAdminAuth() }}>
              重新检测连接
            </button>
            <a className="adm-btn-ghost" href="#home">返回前台</a>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="wrap adm-auth-wrap">
      <form className="adm-auth-card" onSubmit={handleSubmit}>
        <span className="adm-kicker">{adminAuth.initialized ? 'ADMIN CONSOLE' : 'FIRST-TIME SETUP'}</span>
        <h1>{adminAuth.initialized ? '管理后台登录' : '初始化站点管理员'}</h1>
        <p className="adm-auth-desc">
          {adminAuth.initialized
            ? '使用管理员账号登录，审核影片提名、编辑放映档案与管理全站内容。'
            : '首次启用后台，请创建首位管理员账号。密码采用 scrypt 加盐哈希存储，请妥善保管。'}
        </p>

        <label className="adm-field">
          管理员用户名
          <input
            type="text"
            value={username}
            onChange={event => setUsername(event.target.value)}
            placeholder="例如 admin"
            autoComplete="username"
            required
          />
        </label>

        <label className="adm-field">
          密码 {!adminAuth.initialized && <small>至少 8 位</small>}
          <input
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            placeholder={adminAuth.initialized ? '请输入密码' : '设置 8 位以上强密码'}
            autoComplete={adminAuth.initialized ? 'current-password' : 'new-password'}
            required
          />
        </label>

        {!adminAuth.initialized && (
          <label className="adm-field">
            确认密码
            <input
              type="password"
              value={confirm}
              onChange={event => setConfirm(event.target.value)}
              placeholder="再次输入密码"
              autoComplete="new-password"
              required
            />
          </label>
        )}

        {error && <p className="adm-error" role="alert">{error}</p>}

        <div className="adm-auth-actions">
          <button type="submit" className="adm-btn-primary" disabled={busy}>
            {busy ? '提交中…' : adminAuth.initialized ? '登录后台 →' : '创建管理员并进入 →'}
          </button>
          <a className="adm-btn-ghost" href="#home">返回前台</a>
        </div>
      </form>
    </section>
  )
}
