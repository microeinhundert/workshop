import { Array, Option } from 'effect';
import { Fragment, type ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import type { GithubReference } from '#src/shared/model/github-reference.ts';

import '#src/shared/ui/reference-list.css';

/**
 * Props of {@link ReferenceList}: what it links to.
 */
interface ReferenceListProps {
  /**
   * Stands before the first link, on the same line.
   */
  readonly lead: Option.Option<string>;
  readonly references: readonly GithubReference[];
}

/**
 * Links to issues and pull requests, on one line. Where there is none, nothing is shown, the lead neither.
 */
export const ReferenceList = ({ lead, references }: ReferenceListProps): null | ReactElement => {
  if (Array.isReadonlyArrayEmpty(references)) {
    return null;
  }

  return (
    <p className="reference-list">
      {Option.isSome(lead) && `${lead.value}, `}
      {Array.map(references, ({ label, url }, index) => {
        return (
          <Fragment key={url}>
            {index === 0 ? '' : ', '}
            <Link className="reference-link" href={url}>
              {label}
            </Link>
          </Fragment>
        );
      })}
    </p>
  );
};
