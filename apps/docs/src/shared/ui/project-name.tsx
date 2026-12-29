import { Predicate } from 'effect';
import type { ReactElement } from 'react';

import type { DocsContribution } from '#src/shared/model/contribution.ts';
import { type CoveredRelease, versionLabel } from '#src/shared/model/covered-release.ts';

/**
 * Props of {@link ProjectName}: the project's logo mark, its name, and the release its docs cover, none for a project
 * without a package.
 */
interface ProjectNameProps {
  readonly mark: DocsContribution['brand']['mark'];
  readonly release: CoveredRelease | undefined;
  readonly title: string;
}

/**
 * The project's logo mark in the accent colour, its name as its wordmark, and in a quieter tone the version the docs
 * cover: on the name's baseline, or below the name where a narrow phone has no room beside it.
 */
export const ProjectName = ({ mark: Mark, release, title }: ProjectNameProps): ReactElement => {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-[-0.015em]">
      <Mark className="size-5 shrink-0 text-fd-primary" />
      <span className="inline-flex flex-wrap items-baseline gap-x-2 leading-tight whitespace-nowrap">
        <span>{title}</span>
        {Predicate.isUndefined(release) ? null : (
          <span className="text-sm leading-tight font-medium tracking-normal text-fd-muted-foreground" data-covered-version="">
            {versionLabel(release)}
          </span>
        )}
      </span>
    </span>
  );
};
