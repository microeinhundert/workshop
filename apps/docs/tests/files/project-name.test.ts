import { assert, describe, it } from '@effect/vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CONTRIBUTION } from 'virtual:docs-site';

import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { ProjectName } from '#src/shared/ui/project-name.tsx';

/**
 * The markup of the project's name with the release its docs cover.
 */
const nameWith = (release: CoveredRelease | undefined) => {
  return renderToStaticMarkup(
    createElement(ProjectName, {
      mark: CONTRIBUTION.brand.mark,
      release,
      title: 'Widgets',
    }),
  );
};

describe('The name of the project in the navigation bar', () => {
  it('has the covered version beside it, and no empty place for a project without a package', () => {
    const covered = nameWith({
      package: '@acme/widgets',
      version: '1.4.2',
    });

    assert.match(covered, /<span>Widgets<\/span><span [^>]*data-covered-version=""[^>]*>v1\.4\.2<\/span>/u);
    assert.notInclude(nameWith(undefined), 'data-covered-version');
  });
});
