import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type Row,
} from '@tanstack/react-table'
import { useMemo, useRef } from 'react'
import { Link } from 'react-router'
import { DeleteButton } from '../../components/DeleteButton'
import { moneyType, movedMoney, type ActivityEntry } from '../../lib/activity'
import { longDate, shortDate } from '../../lib/dates'
import { useLogLinks } from '../../lib/logLinks'
import { formatCents } from '../../lib/money'
import { partColor } from '../../lib/spending'
import { useGlide } from '../../lib/useGlide'

/** An entry with its chain's name, to show and sort by. */
type Line = ActivityEntry & { chain: string }

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel() })
const helper = createColumnHelper<typeof features, Line>()
type EntryRow = Row<typeof features, Line>

const byText = (a: EntryRow, b: EntryRow, column: string) =>
  a.getValue<string>(column).localeCompare(b.getValue<string>(column))
const byAmount = (a: EntryRow, b: EntryRow) => a.original.amount - b.original.amount

const columns = helper.columns([
  helper.accessor('date', { header: 'Date', sortFn: byText, sortDescFirst: true }),
  helper.accessor('description', { header: 'What', sortFn: byText, sortDescFirst: false }),
  helper.accessor('chain', { header: 'Chain', sortFn: byText, sortDescFirst: false }),
  helper.accessor('amount', { header: 'Amount', sortFn: byAmount, sortDescFirst: true }),
])

const WIDE_ONLY = 'hidden md:table-cell'
const keyOf = (entry: ActivityEntry) => `${entry.kind}-${entry.id}`

type MoneyTableProps = {
  rows: ActivityEntry[]
  chainNames: Map<number, string>
  withYear: boolean
}

/** One line per entry. Sort by any heading; pick a name to edit it. */
export function MoneyTable({ rows, chainNames, withYear }: MoneyTableProps) {
  const body = useRef<HTMLTableSectionElement>(null)
  // The table remembers each row's values, so late-arriving chain names have to be part of the row.
  const data = useMemo(
    () => rows.map((entry) => ({ ...entry, chain: chainNames.get(entry.chain_id ?? 0) ?? '' })),
    [rows, chainNames],
  )
  const table = useTable({
    features,
    columns,
    data,
    getRowId: keyOf,
    enableSortingRemoval: false,
    initialState: { sorting: [{ id: 'date', desc: true }] },
  })
  const sorted = table.getRowModel().rows
  useGlide(body, sorted.map((row) => row.id).join())

  const biggest = Math.max(1, ...rows.filter(movedMoney).map((e) => Math.abs(e.amount)))

  const heading = (id: string, className = '') => {
    const column = table.getColumn(id)!
    const direction = column.getIsSorted()
    return (
      <th
        scope="col"
        aria-sort={direction ? (direction === 'desc' ? 'descending' : 'ascending') : undefined}
        className={`py-1 font-medium ${className}`}
      >
        <button
          type="button"
          onClick={column.getToggleSortingHandler()}
          className={`rounded-md px-1 py-1.5 whitespace-nowrap hover:bg-screen/8 hover:text-screen md:px-2 ${direction ? 'text-screen' : ''}`}
        >
          {column.columnDef.header as string}
          <span aria-hidden className={`ml-1 inline-block text-xs ${direction ? '' : 'invisible'}`}>
            {direction === 'asc' ? '▲' : '▼'}
          </span>
        </button>
      </th>
    )
  }

  return (
    <table className="mt-5 w-full border-collapse max-md:text-sm">
      <thead className="border-b border-line text-left text-sm text-dim">
        <tr>
          {heading('date', 'w-px')}
          {heading('description')}
          {heading('chain', WIDE_ONLY)}
          <td className={`w-1/4 ${WIDE_ONLY}`} />
          {heading('amount', 'w-px text-right')}
          <td className="w-px" />
        </tr>
      </thead>
      <tbody ref={body} className="relative">
        {sorted.map((row) => (
          <EntryLine
            key={row.id}
            id={row.id}
            entry={row.original}
            date={withYear ? longDate(row.original.date) : shortDate(row.original.date)}
            biggest={biggest}
          />
        ))}
      </tbody>
    </table>
  )
}

/** Why an entry moved no bank money, or that you changed it. */
function remark(entry: ActivityEntry): string | undefined {
  if (entry.kind === 'fee' && entry.amount === 0) return 'skipped'
  if (entry.payment_source === 'gift_card') {
    return entry.kind === 'credit' ? 'back onto gift card' : 'paid by gift card'
  }
  return entry.is_overridden && !entry.from_sheet ? 'edited' : undefined
}

type EntryLineProps = {
  id: string
  entry: Line
  date: string
  biggest: number
}

function EntryLine({ id, entry, date, biggest }: EntryLineProps) {
  const links = useLogLinks()
  const moved = movedMoney(entry)
  const note = remark(entry)
  const color = partColor(moneyType(entry)) ?? 'bg-dim'
  return (
    <tr data-key={id} className="border-b border-line/50 hover:bg-house-raised">
      <td className="px-1 py-1.5 whitespace-nowrap text-dim md:px-2">{date}</td>
      <td className="px-1 py-1.5 leading-snug break-words md:px-2">
        <Link
          to={links.edit(entry)}
          preventScrollReset
          aria-label={`Edit ${entry.description}`}
          className="underline decoration-transparent underline-offset-4 hover:text-brass hover:decoration-brass/60"
        >
          {entry.description}
        </Link>
        {note && <span className="ml-2 text-sm text-dim">{note}</span>}
      </td>
      <td className={`px-2 py-1.5 text-dim ${WIDE_ONLY}`}>{entry.chain}</td>
      <td aria-hidden className={`px-2 ${WIDE_ONLY}`}>
        {moved && entry.amount > 0 && (
          <span
            className={`block h-2.5 min-w-0.5 origin-left animate-fill rounded-r ${color}`}
            style={{ width: `${(entry.amount / biggest) * 100}%` }}
          />
        )}
      </td>
      <td className={`px-1 py-1.5 text-right md:px-2 tabular-nums ${moved ? '' : 'text-dim'}`}>
        {formatCents(entry.amount)}
      </td>
      <td className="relative text-right">
        {/* A fee belongs to its subscription: edit it (or set it to $0), never delete it. */}
        {entry.kind !== 'fee' && (
          <DeleteButton kind={entry.kind} id={entry.id} what={entry.description} compact />
        )}
      </td>
    </tr>
  )
}
