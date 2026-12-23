// The pop-up and side panel, adapted from shadcn/ui's dialog and sheet (built on Radix Dialog).
import * as Dialog from '@radix-ui/react-dialog'
import { useRef, useState, type ReactNode } from 'react'

type OverlayProps = {
  title: string
  /** Hide the title visually when the content already shows it. */
  hideTitle?: boolean
  /** Called once it has finished closing, so its URL can change without cutting the animation short. */
  onClosed: () => void
  children: (close: () => void) => ReactNode
}

const LOOK = {
  popup:
    'inset-x-3 top-1/2 z-50 mx-auto max-h-[calc(100dvh-1.5rem)] max-w-2xl -translate-y-1/2 rounded-xl border bg-house data-[state=closed]:animate-popup-out data-[state=open]:animate-popup-in',
  panel:
    'inset-y-0 right-0 z-40 w-[26rem] max-w-[92vw] border-l bg-house-raised data-[state=closed]:animate-panel-out data-[state=open]:animate-panel-in',
}

function Overlay({ look, title, hideTitle, onClosed, children }: OverlayProps & { look: keyof typeof LOOK }) {
  const [open, setOpen] = useState(true)
  const closing = useRef(false)
  const close = () => {
    closing.current = true
    setOpen(false)
  }
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className={`fixed inset-0 bg-black/65 backdrop-blur-[3px] data-[state=closed]:animate-shade-out data-[state=open]:animate-shade-in ${
            look === 'popup' ? 'z-45' : 'z-30' // a pop-up can open over a panel
          }`} />
        <Dialog.Content
          aria-describedby={undefined}
          // Radix hands focus back here, after the closing animation.
          onCloseAutoFocus={() => closing.current && onClosed()}
          // A stray click outside mustn't throw away what you've typed.
          onInteractOutside={(event) => look === 'popup' && event.preventDefault()}
          // Escape closes an open list of suggestions before it closes the window around it.
          onEscapeKeyDown={(event) => {
            const list = (event.target as HTMLElement).closest?.('[aria-expanded="true"]')
            if (list) event.preventDefault()
          }}
          className={`fixed overflow-x-hidden overflow-y-auto border-line shadow-2xl shadow-black/60 outline-none ${LOOK[look]}`}
        >
          <Dialog.Title
            className={hideTitle ? 'sr-only' : 'px-5 pt-6 pr-14 font-display sm:px-6 text-3xl leading-none font-bold'}
          >
            {title}
          </Dialog.Title>
          {children(close)}
          <Dialog.Close
            aria-label="Close"
            className="absolute top-4 right-4 grid size-9 place-items-center rounded-md bg-house/70 text-dim hover:rotate-90 hover:bg-screen/10 hover:text-screen hover:shadow-glow-soft transition-[rotate,color,background-color,box-shadow] duration-200"
          >
            <svg aria-hidden viewBox="0 0 16 16" className="size-4 stroke-current stroke-2">
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** A window in the middle of the screen, for filling something in. */
export const Popup = (props: OverlayProps) => <Overlay look="popup" {...props} />

/** A panel at the right edge, for a closer look at something on the page. */
export const SidePanel = (props: OverlayProps) => <Overlay look="panel" {...props} />
