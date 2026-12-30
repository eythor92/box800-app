import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { signOut } from '../push'
import { useApp } from '../ctx'
import { Avatar, Icon } from '../components/Icon'

const MAIN: [string, string, string][] = [
  ['/stjorn/aefingar', 'Æfingar', 'dumb'], ['/stjorn/timar', 'Tímar', 'cal'], ['/stjorn/idkendur', 'Iðkendur', 'people'], ['/stjorn/innsyn', 'Innsýn', 'chart'],
]
const MORE: [string, string, string][] = [
  ['/stjorn/stillingar', 'Bókunarstillingar', 'clock'], ['/stjorn/samstarf', 'Samstarf og afslættir', 'grid'], ['/kiosk', 'Stöðvarskjár', 'grid'],
]

export default function AdminShell() {
  const { me, api } = useApp()
  const [menu, setMenu] = useState(false)
  const loc = useLocation()
  useEffect(() => { setMenu(false); window.scrollTo(0, 0) }, [loc.pathname])
  useEffect(() => {
    document.body.classList.toggle('a-locked', menu)
    return () => document.body.classList.remove('a-locked')
  }, [menu])
  const inMore = MORE.some(([to]) => loc.pathname.startsWith(to))
  const link = ([to, label, icon]: [string, string, string]) => <NavLink key={to} to={to} className="a-link"><Icon name={icon} size={20} />{label}</NavLink>
  return (
    <div className="a-shell">
      {/* Í síma: aftur í appið efst, flipar neðst */}
      <header className="a-top">
        <Link to="/" className="row" style={{ gap: 4, textDecoration: 'none', color: 'var(--muted)', fontWeight: 600, fontSize: 15, minHeight: 40 }}><Icon name="back" size={20} />Appið</Link>
        <span className="grow" />
        <img src="myndir/logo-white.png" alt="BOX800" style={{ height: 30, display: 'block' }} />
      </header>
      {menu && <button className="a-scrim" aria-label="Loka valmynd" onClick={() => setMenu(false)} />}
      <aside className={`a-side${menu ? ' open' : ''}`}>
        <Link to="/" className="a-logo" style={{ margin: '0 10px 24px', display: 'block' }}><img src="myndir/logo-white.png" alt="BOX800 – aftur í appið" style={{ height: 44 }} /></Link>
        <nav aria-label="Stjórnborð" style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
          {MAIN.map(link)}
          <div className="a-cap">Annað</div>
          {MORE.map(link)}
          <Link to="/" className="a-link"><Icon name="back" size={20} />Aftur í appið</Link>
        </nav>
        <div className="row" style={{ marginTop: 'auto', padding: '16px 8px 0', width: '100%' }}>
          <Avatar src={me.avatar_url} name={me.full_name} size={40} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="ellipsis" style={{ fontWeight: 700, fontSize: 14 }}>{me.full_name}</div>
            <div className="muted" style={{ fontSize: 13 }}>Eigandi</div>
          </div>
          <button className="icon-btn" aria-label="Skrá út" onClick={() => signOut(api)}><Icon name="logout" size={20} /></button>
        </div>
      </aside>
      <main className="a-main"><Outlet /></main>
      <nav className="a-nav" aria-label="Flipar">
        {MAIN.map(([to, label, icon]) => <NavLink key={to} to={to}><Icon name={icon} size={24} stroke={1.7} />{label}</NavLink>)}
        <button className={inMore || menu ? 'active' : ''} aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="menu" size={24} stroke={1.7} />Meira</button>
      </nav>
    </div>
  )
}
