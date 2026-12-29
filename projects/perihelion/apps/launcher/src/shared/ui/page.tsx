import type { ReactElement, ReactNode } from 'react';

import { Rule } from '#src/shared/ui/rule.tsx';

import '#src/shared/ui/page.css';

/**
 * Props of {@link Page}: its parts, each in its place.
 */
interface PageProps {
  readonly actions: ReactNode;
  /**
   * What is to be known or done first, where the lead has not said it already.
   */
  readonly facts: ReactNode;
  /**
   * What the facts and the lead are called in the document, by which the title is described.
   */
  readonly factsAnchor: string;
  readonly lead: ReactNode;
  readonly leadAnchor: string;
  /**
   * What explains the buttons, or what became of a refused one, beside them.
   */
  readonly note: ReactNode;
  readonly title: ReactNode;
}

/**
 * A screen to read and to decide on: what it is about, the one sentence that matters,
 * a line, what is to be known, and what can be done. Below it the name stands cropped.
 */
export const Page = ({ actions, facts, factsAnchor, lead, leadAnchor, note, title }: PageProps): ReactElement => {
  return (
    <div className="page">
      <div className="page-title">{title}</div>
      <div className="page-lead" id={leadAnchor}>
        {lead}
      </div>
      <div className="page-rule">
        <Rule />
      </div>
      <div className="page-facts" id={factsAnchor}>
        {facts}
      </div>
      <div className="page-foot">
        <div className="page-actions">{actions}</div>
        {note}
      </div>
    </div>
  );
};
