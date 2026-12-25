import { Predicate } from 'effect';
import { Callout } from 'fumadocs-ui/components/callout';
import type { ReactElement, ReactNode } from 'react';
import { REPOSITORY_URL } from 'virtual:docs-site';

/**
 * Props of {@link NotBuilt}: the number of the issue that tracks the feature, and what the stage does without it.
 */
interface NotBuiltProps {
  readonly children: ReactNode;
  readonly issue: string;
}

/**
 * The note at the top of a page on something the stage does not have: what it does without it, and the issue that
 * tracks it, linked where the repository is known.
 */
export const NotBuilt = ({ children, issue }: NotBuiltProps): ReactElement => {
  const name = `Issue ${issue}`;

  return (
    <Callout title="Not built yet">
      {children} {Predicate.isUndefined(REPOSITORY_URL) ? name : <a href={`${REPOSITORY_URL}/issues/${issue}`}>{name}</a>} tracks what is missing, and this page gets its guide when it lands.
    </Callout>
  );
};
