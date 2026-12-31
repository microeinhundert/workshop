import { Option } from 'effect';
import type { PropsWithChildren, ReactElement } from 'react';

import type { Anchor } from '#src/shared/model/anchor.ts';

import '#src/shared/ui/section.css';

/**
 * Props of {@link Section}: what it is called, the name a link leads to, what it is for, and what stands in it.
 */
interface SectionProps extends PropsWithChildren {
  readonly anchor: Anchor;
  /**
   * Says under the title how to read the part.
   */
  readonly lead: Option.Option<string>;
  readonly title: string;
}

/**
 * A part of the page with its name.
 */
export const Section = ({ anchor, children, lead, title }: SectionProps): ReactElement => {
  return (
    <section aria-labelledby={`${anchor}-title`} id={anchor}>
      <h2 className="section-title" id={`${anchor}-title`} tabIndex={-1}>
        {title}
      </h2>
      {Option.isSome(lead) && <p className="section-lead">{lead.value}</p>}
      {children}
    </section>
  );
};
