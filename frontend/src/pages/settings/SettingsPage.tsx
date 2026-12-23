import { Page } from '../../components/Page'
import { SheetRow } from '../import/SheetRow'
import { BackupSection } from './BackupSection'
import { ChainsSection } from './ChainsSection'
import { Section } from './Section'
import { SubscriptionsSection } from './SubscriptionsSection'
import { TmdbRow } from './TmdbRow'

export function SettingsPage() {
  return (
    <Page title="Settings">
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <SubscriptionsSection />
          <ChainsSection />
        </div>
        <div className="flex flex-col gap-5">
          <BackupSection />
          <Section id="connections-heading" title="Connections">
            <div className="divide-y divide-line">
              <SheetRow />
              <TmdbRow />
            </div>
          </Section>
        </div>
      </div>
    </Page>
  )
}
