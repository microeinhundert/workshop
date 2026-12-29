import { Option } from 'effect';

import { type CoveredRelease, isReleased } from '#src/shared/model/covered-release.ts';

/**
 * The page npm has for the package, which every version of it shares;
 * none before its first release and for a project without a package.
 */
export const npmPageUrl = (release: CoveredRelease | undefined): Option.Option<string> => {
  return Option.fromUndefinedOr(release).pipe(
    Option.filter(isReleased),
    Option.map((covered) => {
      return `https://www.npmjs.com/package/${covered.package}`;
    }),
  );
};
