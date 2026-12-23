import { Link } from 'react-router'
import { useImportStatus } from '../../api/imports'
import { longDate } from '../../lib/dates'

/** Settings' way into the one-time import, and where to find it afterwards. */
export function SheetRow() {
  const status = useImportStatus()
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
      <div>
        <h3>Your Google Sheet</h3>
        <p className="text-sm text-dim">
          {status.data
            ? `Imported on ${longDate(status.data.committed_at.slice(0, 10))}`
            : 'Bring in your history, once'}
        </p>
      </div>
      <Link to="/import" className="text-link text-sm">
        {status.data ? 'See what came in' : 'Import your sheet'}
      </Link>
    </div>
  )
}
