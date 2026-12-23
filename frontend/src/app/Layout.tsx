import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { BuddyPanel } from '../components/BuddyPanel'
import { FilmPanel } from '../components/FilmPanel'
import { PersonPanel } from '../components/PersonPanel'
import { Celebrations } from '../components/Celebrations'
import { SlidingPill } from '../components/SlidingPill'
import { TmdbNotice } from '../components/TmdbNotice'
import { useLogLinks } from '../lib/logLinks'
import { LogPopup } from '../pages/log/LogPopup'
import { useApiStatus } from './useApiStatus'

const NAV = [
  { to: '/', label: 'Dashboard' },
  { to: '/films', label: 'Visits' },
  'log',
  { to: '/money', label: 'Money' },
  { to: '/settings', label: 'Settings' },
] as const

const NAV_LINK = 'z-1 flex items-center justify-center px-1 py-3 text-sm md:rounded-md md:px-4 md:py-1.5'

const isHere = (path: string, to: string) =>
  to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`)

export function Layout() {
  const status = useApiStatus()
  const links = useLogLinks()
  const { pathname } = useLocation()

  return (
    <div className="relative isolate min-h-dvh">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-[87.5rem] items-center justify-between gap-6 px-4 md:px-7">
          <Link to="/" className="group flex items-center gap-2.5 font-display text-3xl leading-none font-bold hover:text-brass">
            <img
              src="/favicon.svg"
              alt=""
              className="size-9 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6"
            />
            Admit One
          </Link>
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-house-raised pb-[env(safe-area-inset-bottom)] md:pb-0 isolate md:relative md:flex md:items-center md:gap-1 md:border-0 md:bg-transparent"
          >
            <SlidingPill chosen={pathname} />
            {NAV.map((item) =>
              item === 'log' ? (
                // The one brass action: a filled button on wide screens, brass text in the tab bar.
                <Link
                  key="log"
                  to={links.log('movie')}
                  preventScrollReset
                  className={`${NAV_LINK} font-semibold text-brass active:scale-95 md:order-last md:ml-2 md:bg-brass md:px-6 md:text-house md:hover:shadow-glow md:hover:brightness-110`}
                >
                  Log
                </Link>
              ) : (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  viewTransition
                  data-chosen={isHere(pathname, item.to) ? '' : undefined}
                  className={({ isActive }) =>
                    `${NAV_LINK} ${isActive ? 'text-screen' : 'text-dim hover:bg-screen/8 hover:text-screen'}`
                  }
                >
                  {item.label}
                </NavLink>
              ),
            )}
          </nav>
        </div>
      </header>

      {status === 'down' && (
        <div role="alert" className="border-b border-warn/40 bg-warn/10 text-warn">
          <p className="mx-auto max-w-[87.5rem] px-4 py-3 text-sm">
            Can't reach the app's server. Make sure the backend is running, then reload this
            page.
          </p>
        </div>
      )}

      <main className="mx-auto max-w-[87.5rem] px-4 pt-5 pb-12 md:px-7">
        <Outlet />
      </main>

      {/* The phone tab bar is fixed over the bottom of the page, so leave room for it. */}
      <footer className="mx-auto max-w-[87.5rem] px-4 pb-28 md:px-7 md:pb-10">
        <TmdbNotice />
      </footer>
      <FilmPanel />
      <PersonPanel />
      <BuddyPanel />
      <LogPopup />
      <Celebrations />
    </div>
  )
}
