import { Navigate, useParams } from 'react-router'
import type { EditType } from '../lib/logLinks'

/** An old edit page's address, turned into the pop-up over the page that lists the entry. */
export function EditRedirect({ page, type }: { page: 'films' | 'money'; type: EditType }) {
  return <Navigate to={`/${page}?edit=${type}-${useParams().id}`} replace />
}
