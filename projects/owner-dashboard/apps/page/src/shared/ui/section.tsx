import type { PropsWithChildren, ReactElement } from 'react';

import '#src/shared/ui/section.css';

/**
 * Props of {@link Section}: what it is called, the name a link leads to, and what stands in it.
 */
interface SectionProps extends PropsWithChildren {
  readonly anchor: string;
  readonly title: string;
}

/**
 * A part of the page with its name.
 */
export const Section = ({ anchor, children, title }: SectionProps): ReactElement => {
  return (
    <section aria-labelledby={`${anchor}-title`} className="section" id={anchor}>
      <div className="section-content">
        <h2 className="section-title" id={`${anchor}-title`}>
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
};
