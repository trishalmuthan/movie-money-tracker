import { useSearchParams } from 'react-router'
import type { ActivityEntry } from './activity'
import { withParams } from './params'

/** What you can log. These names are also the URL's: "?log=movie". */
export type LogType = 'movie' | 'gift-card' | 'refund'

const EDIT_NAME = { visit: 'visit', fee: 'fee', gift_card: 'gift-card', credit: 'refund' } as const
export type EditType = (typeof EDIT_NAME)[ActivityEntry['kind']]

/** Links that open the log pop-up over the page you're on. */
export function useLogLinks() {
  const [params] = useSearchParams()
  return {
    log: (type: LogType) => withParams(params, { log: type, edit: null }),
    edit: ({ kind, id }: Pick<ActivityEntry, 'kind' | 'id'>) =>
      withParams(params, { edit: `${EDIT_NAME[kind]}-${id}`, log: null }),
  }
}
