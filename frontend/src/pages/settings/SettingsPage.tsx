import { Page } from '../../components/Page'
import { SheetSection } from '../import/SheetSection'
import { BackupSection } from './BackupSection'
import { ChainsSection } from './ChainsSection'
import { SubscriptionsSection } from './SubscriptionsSection'
import { TmdbSection } from './TmdbSection'

export function SettingsPage() {
  return (
    <Page title="Settings">
      {/* On wide screens subscriptions, the longest, get the right column to themselves. */}
      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2 lg:grid-rows-[auto_auto_auto_1fr]">
        <ChainsSection />
        <div className="lg:col-start-2 lg:row-span-4 lg:row-start-1">
          <SubscriptionsSection />
        </div>
        <BackupSection />
        <SheetSection />
        <TmdbSection />
      </div>
    </Page>
  )
}
