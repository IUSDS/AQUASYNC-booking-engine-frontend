import { useWorkspace } from '../../../hooks/useWorkspace'

/**
 * Universal console footer. Shared by every Admin Console screen. The header
 * carries the operator's name; the footer says what it runs on.
 *
 * @param {{ note?: string }} props
 */
export function ConsoleFooter({ note = 'Sample product · Sign in and save to retain workspace changes' }) {
  const { workspace } = useWorkspace()
  return (
    <footer className="print:hidden flex flex-wrap items-center gap-4 px-[33px] pt-4 pb-[26px] text-[11px] text-muted-soft">
      <span>
        {workspace.company} <span className="ml-2 text-faint">One booking. The whole operation. · Powered by AquaSync</span>
      </span>
      <span className="ml-auto text-[10px]">{note}</span>
    </footer>
  )
}
