import type { GithubReference } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option, Struct } from 'effect';
import { Fragment, type ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import { keyed } from '#src/shared/model/keyed.ts';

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
      {Array.map(keyed(references, Struct.get('url')), ({ item: { label, url }, key }, index) => {
        return (
          <Fragment key={key}>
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
