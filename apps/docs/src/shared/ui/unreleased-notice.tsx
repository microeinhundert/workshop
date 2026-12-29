import { Predicate } from 'effect';
import { Callout } from 'fumadocs-ui/components/callout';
import type { ReactElement } from 'react';

import { type CoveredRelease, isReleased } from '#src/shared/model/covered-release.ts';

/**
 * Props of {@link UnreleasedNotice}: the release the docs cover, none for a project without a package.
 */
interface UnreleasedNoticeProps {
  readonly release: CoveredRelease | undefined;
}

/**
 * Says that the package has no release on npm yet, so that nobody runs an install command
 * that cannot work; nothing where it has one, and for a project without a package.
 */
export const UnreleasedNotice = ({ release }: UnreleasedNoticeProps): null | ReactElement => {
  if (Predicate.isUndefined(release) || isReleased(release)) {
    return null;
  }

  return (
    <Callout title="Not on npm yet" type="warn">
      <code>{release.package}</code> has no release. Its install commands work from the first one on.
    </Callout>
  );
};
