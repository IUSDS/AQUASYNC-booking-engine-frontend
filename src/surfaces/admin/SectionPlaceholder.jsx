import { useLocation } from 'react-router-dom'
import { Panel } from '../../ui/Panel'
import { TextLink } from '../../ui/TextLink'
import { Icon } from '../../ui/Icon'
import { NAV_ITEMS } from './layout/navigation'

/**
 * Stand-in for a console section that has not been built yet.
 *
 * Deliberately honest rather than a blank route: it names the section, so the
 * navigation can be exercised end to end and nobody mistakes an unbuilt screen
 * for a broken one. Replaced one at a time as sections land.
 */
export function SectionPlaceholder() {
  const { pathname } = useLocation()
  const section = NAV_ITEMS.find((item) => item.path === pathname)
  const label = section?.label ?? 'This section'

  return (
    <>
      <h1 className="mt-2 mb-[30px] font-display text-[clamp(34px,3.5vw,51px)] leading-[1.2] font-[450] tracking-[-2px]">
        {label}
      </h1>

      <Panel>
        <div className="flex flex-col items-center gap-4 px-6 py-20 text-center">
          <span className="glass grid size-14 place-items-center rounded-full text-accent">
            <Icon name={section?.icon ?? 'grid'} size={24} />
          </span>
          <div>
            <h2 className="font-display text-[19px] font-[550] tracking-[-0.45px]">
              {label} is not built yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
              The console shell, the design tokens and the shared components are in place, so
              this section can be built on top of them without new groundwork.
            </p>
          </div>
          <TextLink to="/">Back to the dashboard</TextLink>
        </div>
      </Panel>
    </>
  )
}
