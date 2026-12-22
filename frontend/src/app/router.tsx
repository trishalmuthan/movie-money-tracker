import type { RouteObject } from 'react-router'
import { CreditFormPage } from '../pages/CreditFormPage'
import { DashboardPage } from '../pages/DashboardPage'
import { FeeFormPage } from '../pages/FeeFormPage'
import { FilmsPage } from '../pages/FilmsPage'
import { GiftCardFormPage } from '../pages/GiftCardFormPage'
import { ImportPage } from '../pages/import/ImportPage'
import { MatchFilmsPage } from '../pages/MatchFilmsPage'
import { ActivityRedirect, MoneyPage } from '../pages/MoneyPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { SettingsPage } from '../pages/SettingsPage'
import { VisitFormPage } from '../pages/VisitFormPage'
import { Layout } from './Layout'

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'money', element: <MoneyPage /> },
      { path: 'activity', element: <ActivityRedirect /> },
      { path: 'visits/new', element: <VisitFormPage mode="new" /> },
      { path: 'visits/:id/edit', element: <VisitFormPage mode="edit" /> },
      { path: 'gift-cards/new', element: <GiftCardFormPage mode="new" /> },
      { path: 'gift-cards/:id/edit', element: <GiftCardFormPage mode="edit" /> },
      { path: 'credits/new', element: <CreditFormPage mode="new" /> },
      { path: 'credits/:id/edit', element: <CreditFormPage mode="edit" /> },
      { path: 'fees/:id/edit', element: <FeeFormPage /> },
      { path: 'import', element: <ImportPage /> },
      { path: 'films', element: <FilmsPage /> },
      { path: 'films/match', element: <MatchFilmsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
