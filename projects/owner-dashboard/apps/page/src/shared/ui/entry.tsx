import type { PropsWithChildren, ReactElement, ReactNode } from 'react';

import '#src/shared/ui/entry.css';

/**
 * Props of {@link Entry}: what it is called, and what stands under its name.
 */
interface EntryProps extends PropsWithChildren {
  /**
   * What can be done with it, at its end.
   */
  readonly action: ReactNode;
  /**
   * The level of its name among the headings: one below what stands over the list.
   */
  readonly level: 2 | 3 | 4;
  /**
   * What stands before its name.
   */
  readonly mark: ReactNode;
  readonly name: string;
  /**
   * Whether it is as expected, already done, or found wrong by the owner.
   */
  readonly state: 'done' | 'objected' | 'open';
}

/**
 * Something with a name in a list: a mark, what it says, and what can be done with it.
 */
export const Entry = ({ action, children, level, mark, name, state }: EntryProps): ReactElement => {
  const Name: `h${typeof level}` = `h${level}`;

  return (
    <li className="entry" data-state={state}>
      {mark}
      <div className="entry-content">
        <Name className="entry-name">{name}</Name>
        {children}
      </div>
      {action}
    </li>
  );
};
