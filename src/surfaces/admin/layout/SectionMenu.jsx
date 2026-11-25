import { Link } from 'react-router-dom'
import { Modal } from '../../../ui/Modal'
import { Icon } from '../../../ui/Icon'
import { groupedNavForRole } from './navigation'
import { useWorkspace } from '../../../hooks/useWorkspace'

/**
 * "Your workspace" — the "More" sheet: every section the current role can
 * reach, grouped the way the work is (the day, the fleet and team, guests,
 * money, the workspace itself).
 *
 * The header capsule shows five; this is where the rest live, so nothing in
 * the console is more than two clicks away.
 *
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   role: import('./navigation').Role,
 * }} props
 */
export function SectionMenu({ open, onClose, role }) {
  const { workspace } = useWorkspace()
  return (
    <Modal open={open} onClose={onClose} title="Your workspace" size="wide">
      <div className="grid grid-cols-2 gap-x-6 gap-y-7 pt-3 max-[600px]:grid-cols-1">
        {groupedNavForRole(role, workspace.modules).map((group) => (
          <section key={group.title} aria-labelledby={`menu-${group.title}`}>
            <h3 id={`menu-${group.title}`} className="mb-3 text-xs font-medium tracking-[1px] text-[#718399] uppercase">
              {group.title}
            </h3>
            <ul>
              {group.items.map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.path}
                    onClick={onClose}
                    className="flex items-center gap-3 rounded-xl px-2.5 py-[13px] text-[15px] text-[#25476b] transition-colors hover:bg-[#edf4fd]"
                  >
                    <Icon name={item.icon} size={18} />
                    <span className="flex-1">{item.label}</span>
                    <Icon name="arrow" size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  )
}
