import { Link } from 'react-router-dom'
import { Card, CardHeader } from '../../../../ui/Card'
import { Icon } from '../../../../ui/Icon'

/**
 * Shortcuts into the parts of the workspace an owner touches weekly rather than
 * daily. Each row carries a live count, so the card doubles as a status read.
 *
 * @param {{ links: { label: string, meta: string, to: string }[] }} props
 */
export function WorkspaceLinksCard({ links }) {
  return (
    <Card
      className="col-start-1 min-h-[265px] p-[23px] max-[920px]:col-start-1 max-[920px]:row-start-3 max-[600px]:col-auto max-[600px]:row-auto min-[1500px]:min-h-[300px]"
      enter={2}
    >
      <CardHeader title="Your workspace" />

      {links.map((link, index) => (
        <Link
          key={link.to}
          to={link.to}
          className={
            'flex w-full items-center justify-between gap-2.5 py-4 text-[13px] max-[600px]:text-[15px] ' +
            (index === links.length - 1 ? '' : 'border-b border-dashed border-hairline')
          }
        >
          <span>{link.label}</span>
          <small className="ml-auto text-[11px] text-[#7990ad]">{link.meta}</small>
          <Icon name="arrow" size={16} className="text-[#7b8ca6]" />
        </Link>
      ))}
    </Card>
  )
}
