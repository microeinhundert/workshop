import { Option } from 'effect';
import type { LinkItemType } from 'fumadocs-ui/layouts/shared';
import type { ReactElement } from 'react';

import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { npmPageUrl } from '#src/shared/model/npm-page.ts';

/**
 * npm's logo in the text colour, on the 24 by 24 box of the GitHub logo it stands beside.
 */
const NpmLogo = (): ReactElement => {
  return (
    <svg aria-hidden="true" fill="currentColor" viewBox="0 0 24 24">
      <path d="M1.763 0C.786 0 0 .786 0 1.763v20.474C0 23.214.786 24 1.763 24h20.474c.977 0 1.763-.786 1.763-1.763V1.763C24 .786 23.214 0 22.237 0zM5.13 5.323l13.837.019-.009 13.836h-3.464l.01-10.382h-3.456L12.04 19.17H5.113z" />
    </svg>
  );
};

/**
 * The link to the package's page on npm, which every layout shows beside its GitHub link and in the same style; no link
 * where npm has no page for the project.
 */
export const npmLinks = (release: CoveredRelease | undefined): readonly LinkItemType[] => {
  return Option.all({
    release: Option.fromUndefinedOr(release),
    url: npmPageUrl(release),
  }).pipe(
    Option.map((npm): LinkItemType => {
      return {
        external: true,
        icon: <NpmLogo />,
        label: `${npm.release.package} on npm`,
        text: 'npm',
        type: 'icon',
        url: npm.url,
      };
    }),
    Option.toArray,
  );
};
