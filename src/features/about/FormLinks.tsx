// A list of the team's form links that have a valid link; renders nothing when none do.
import { FORM_LABELS, formLink, visibleForms, type FormId } from './forms'

const linkClass =
  'inline-flex min-h-11 items-center text-[15px] font-medium text-link underline underline-offset-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link'

export function FormLinks({ ids }: { ids: FormId[] }) {
  const shown = visibleForms(ids)
  if (shown.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1">
      {shown.map((id) => (
        <li key={id}>
          <a href={formLink(id) as string} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {FORM_LABELS[id]}
            <span className="sr-only"> (opens a Google Form in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
