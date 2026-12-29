import { NavLink, Link } from 'react-router-dom'
import { Icon } from '../../../ui/Icon'
import { cx } from '../../../lib/cx'
import { primaryNavForRole } from './navigation'
import { useWorkspace } from '../../../hooks/useWorkspace'
import { wordmarkParts } from '../../../lib/text'

/**
 * Universal console navbar.
 *
 * Shared by every Admin Console screen — the dashboard does not own it. Three
 * zones: wordmark, the primary capsule, and the tools cluster. The capsule
 * drops to its own full-width row below 920px and scrolls horizontally on
 * phones rather than collapsing into a menu, so the current section stays
 * visible.
 *
 * @param {{
 *   role: import('./navigation').Role,
 *   onOpenMenu?: () => void,
 *   onOpenNotifications?: () => void,
 *   onOpenProfile?: () => void,
 *   onSwitchApp?: () => void,
 *   onOpenAssistant?: () => void, Left out where there's no assistant.
 * }} props
 */
export function ConsoleHeader({
  role,
  onOpenMenu,
  onOpenNotifications,
  onOpenProfile,
  onSwitchApp,
  onOpenAssistant,
}) {
  const { workspace } = useWorkspace()
  const primary = primaryNavForRole(role, workspace.modules)
  // The console wears the operator's name; AquaSync signs the footer.
  const [lead, tail] = wordmarkParts(workspace.company)

  return (
    <header className="print:hidden flex min-h-[100px] flex-wrap items-center gap-5 px-[30px] pt-6 pb-[15px] max-[1250px]:gap-[13px] max-[1250px]:px-6 max-[1250px]:pt-[22px] max-[1250px]:pb-2.5 max-[600px]:gap-[15px] max-[600px]:px-[17px] max-[600px]:pt-[18px]">
      <Link
        to="/"
        className="rounded-pill border border-[#8c9bb1] px-[19px] py-[9px] font-display text-[25px] font-medium tracking-[-1px] whitespace-nowrap max-[1250px]:px-[15px] max-[1250px]:py-2 max-[1250px]:text-[22px] max-[600px]:text-xl"
      >
        {lead}
        {tail && <span className="text-wordmark">{tail}</span>}
      </Link>

      <nav
        aria-label="Primary"
        className="glass ml-auto flex min-w-0 items-center gap-[3px] rounded-pill p-[5px] max-[920px]:order-3 max-[920px]:m-0 max-[920px]:w-full max-[920px]:justify-center max-[600px]:justify-start max-[600px]:gap-0 max-[600px]:overflow-x-auto max-[600px]:rounded-[22px] max-[600px]:[scrollbar-width:none]"
      >
        {primary.map((item) => (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cx(
                'flex items-center justify-center rounded-nav px-[17px] py-3 text-sm font-medium whitespace-nowrap transition-colors max-[1250px]:px-3 max-[1250px]:py-[11px] max-[1250px]:text-xs max-[600px]:px-[13px] max-[600px]:py-2.5 min-[1500px]:px-[19px] min-[1500px]:py-[13px]',
                isActive
                  ? 'bg-deep text-white hover:bg-deep-hover'
                  : 'text-ink-soft hover:bg-[#e3ebfa]',
              )
            }
          >
            {item.shortLabel ?? item.label}
          </NavLink>
        ))}

        <button
          onClick={onOpenMenu}
          aria-label="All workspace sections"
          className="flex items-center justify-center gap-1 rounded-nav px-[17px] py-3 text-sm font-medium whitespace-nowrap text-ink-soft transition-colors hover:bg-[#e3ebfa] max-[1250px]:px-3 max-[1250px]:py-[11px] max-[1250px]:text-xs max-[600px]:px-[13px] max-[600px]:py-2.5"
        >
          More
          <Icon name="more" />
        </button>
      </nav>

      <div className="flex items-center gap-2 max-[920px]:ml-auto max-[600px]:gap-[5px]">
        {onOpenAssistant && <HeaderTool icon="chat" label="Assistant" onClick={onOpenAssistant} />}
        <HeaderTool icon="grid" label="Switch application" onClick={onSwitchApp} />
        {role === 'Owner admin' && (
          <HeaderTool icon="settings" label="Settings" to="/settings" />
        )}
        <HeaderTool icon="bell" label="Notifications" onClick={onOpenNotifications} />
        <HeaderTool icon="person" label="Profile and role" onClick={onOpenProfile} />
      </div>
    </header>
  )
}

/**
 * @param {{
 *   icon: import('../../../ui/Icon').IconName,
 *   label: string,
 *   to?: string,
 *   onClick?: () => void,
 * }} props
 */
function HeaderTool({ icon, label, to, onClick }) {
  const className =
    'glass grid size-[46px] place-items-center rounded-full text-[#263b5a] transition-colors hover:bg-accent-wash max-[1250px]:size-[39px] max-[600px]:size-[35px]'

  if (to) {
    return (
      <Link to={to} aria-label={label} title={label} className={className}>
        <Icon name={icon} />
      </Link>
    )
  }

  return (
    <button onClick={onClick} aria-label={label} title={label} className={className}>
      <Icon name={icon} />
    </button>
  )
}
