import { Navigate, type RouteObject } from 'react-router'
import { BadgesPage } from '../pages/BadgesPage'
import { ComingSoonPage } from '../pages/ComingSoonPage'
import { DashboardPage } from '../pages/dashboard/DashboardPage'
import { VisitsPage } from '../pages/visits/VisitsPage'
import { ImportPage } from '../pages/import/ImportPage'
import { MatchFilmsPage } from '../pages/visits/MatchFilmsPage'
import { ActivityRedirect, MoneyPage } from '../pages/money/MoneyPage'
import { PlayPage } from '../pages/PlayPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { SettingsPage } from '../pages/settings/SettingsPage'
import { EditRedirect } from './EditRedirect'
import { Layout } from './Layout'

export const routes: RouteObject[] = [
  {
    // Full screen, and loaded only when it's opened.
    path: 'recap/:period',
    lazy: async () => ({ Component: (await import('../pages/recap/RecapPage')).RecapPage }),
    HydrateFallback: () => null,
  },
  {
    element: <Layout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'money', element: <MoneyPage /> },
      { path: 'activity', element: <ActivityRedirect /> },
      // Logging and editing had pages of their own before the pop-up.
      { path: 'visits/new', element: <Navigate to="/films?log=movie" replace /> },
      { path: 'visits/:id/edit', element: <EditRedirect page="films" type="visit" /> },
      { path: 'gift-cards/new', element: <Navigate to="/money?log=gift-card" replace /> },
      { path: 'gift-cards/:id/edit', element: <EditRedirect page="money" type="gift-card" /> },
      { path: 'credits/new', element: <Navigate to="/money?log=refund" replace /> },
      { path: 'credits/:id/edit', element: <EditRedirect page="money" type="refund" /> },
      { path: 'fees/:id/edit', element: <EditRedirect page="money" type="fee" /> },
      { path: 'import', element: <ImportPage /> },
      { path: 'films', element: <VisitsPage /> },
      { path: 'films/match', element: <MatchFilmsPage /> },
      { path: 'badges', element: <BadgesPage /> },
      { path: 'play', element: <PlayPage /> },
      { path: 'coming-soon', element: <ComingSoonPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
