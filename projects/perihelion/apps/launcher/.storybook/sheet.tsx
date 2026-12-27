import { Array, Predicate } from 'effect';
import { type ReactElement, type ReactNode, useId } from 'react';

import type { TokenGroup } from '#.storybook/token-groups.ts';
import { Lead } from '#src/shared/ui/lead.tsx';
import { Rule } from '#src/shared/ui/rule.tsx';
import { Title } from '#src/shared/ui/title.tsx';

import '#.storybook/sheet.css';

/**
 * Props of {@link Sheet}.
 */
interface SheetProps {
  readonly children: ReactNode;
  /**
   * What the page is about, by line.
   */
  readonly lead: readonly string[];
  readonly title: string;
}

/**
 * Props of {@link SheetPart}.
 */
interface SheetPartProps {
  readonly children: ReactNode;
  /**
   * What is said of it, by paragraph.
   */
  readonly explanation: readonly string[];
  readonly name: string;
  /**
   * Whether what is shown stands beside the words or, where it needs the whole width, below them.
   */
  readonly place: 'below' | 'beside';
}

/**
 * Props of {@link TokenSheet}.
 */
interface TokenSheetProps extends Omit<SheetProps, 'children'> {
  readonly groups: readonly TokenGroup[];
  readonly place: SheetPartProps['place'];
  /**
   * What a group shows of its tokens.
   */
  readonly show: (group: TokenGroup) => ReactNode;
}

/**
 * A page about the design system, on the Launcher's own ground, in its type and its columns.
 */
export const Sheet = ({ children, lead, title }: SheetProps): ReactElement => {
  const leadId = useId();

  return (
    <main className="sheet">
      <header className="sheet-head">
        <Title describedBy={leadId} titleRef={null} tone="plain">
          {title}
        </Title>
        <div id={leadId}>
          <Lead lines={lead} tone="plain" />
        </div>
      </header>
      <Rule />
      {children}
    </main>
  );
};

/**
 * One thing a page is about: its name, what is said of it, and what shows it.
 */
export const SheetPart = ({ children, explanation, name, place }: SheetPartProps): ReactElement => {
  return (
    <section className="sheet-part" data-place={place}>
      <h2 className="sheet-name">{name}</h2>
      <div className="sheet-explanation">
        {Array.map(explanation, (paragraph) => {
          return <p key={paragraph}>{paragraph}</p>;
        })}
      </div>
      <div className="sheet-shown">{children}</div>
    </section>
  );
};

/**
 * A page about tokens, one part for each group its stylesheet makes.
 */
export const TokenSheet = ({ groups, lead, place, show, title }: TokenSheetProps): ReactElement => {
  return (
    <Sheet lead={lead} title={title}>
      {Array.map(groups, (group) => {
        return (
          <SheetPart explanation={group.explanation} key={group.name} name={group.name} place={place}>
            {show(group)}
          </SheetPart>
        );
      })}
    </Sheet>
  );
};

/**
 * Props of {@link SheetFigure}.
 */
interface SheetFigureProps {
  readonly children: ReactNode;
  /**
   * What is to be seen in it, where its name does not say it.
   */
  readonly says?: string;
  /**
   * What it is, in a word or two.
   */
  readonly verdict: string;
}

/**
 * A picture with its words over it.
 */
export const SheetFigure = ({ children, says, verdict }: SheetFigureProps): ReactElement => {
  return (
    <figure className="sheet-figure">
      <figcaption>
        <span className="sheet-verdict">{Predicate.isUndefined(says) ? verdict : `${verdict}. `}</span>
        {says}
      </figcaption>
      {children}
    </figure>
  );
};
