import type { ReactNode } from 'react'

/** Stands in for the poster when there's nothing to draw. */
export function Message({ title, action, children }: { title: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="message">
      <div role="status">
        <h2>{title}</h2>
        {children && <p>{children}</p>}
      </div>
      {action && <div className="controls">{action}</div>}
    </div>
  )
}
