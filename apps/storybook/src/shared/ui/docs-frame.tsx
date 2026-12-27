import { DocsContainer, type DocsContainerProps } from '@storybook/addon-docs/blocks';
import { Predicate } from 'effect';
import { type PropsWithChildren, type ReactElement, useSyncExternalStore } from 'react';

import { followScheme, systemScheme } from '#src/shared/lib/color-scheme.ts';
import { fitStories } from '#src/shared/lib/fitted-stories.ts';
import { shellTheme } from '#src/shared/model/shell-theme.ts';

/**
 * Fits the stories of a docs page while it is there.
 */
const fitPage = (page: HTMLDivElement | null) => {
  if (Predicate.isNull(page)) {
    return;
  }

  return fitStories(page);
};

/**
 * What stands round every docs page: the shell's theme, in the scheme the reader's system has now. Each story in it is
 * as high as what it shows.
 */
export const DocsFrame = ({ children, context }: PropsWithChildren<DocsContainerProps>): ReactElement => {
  const scheme = useSyncExternalStore(followScheme, systemScheme);

  return (
    <DocsContainer context={context} theme={shellTheme(scheme)}>
      <div ref={fitPage}>{children}</div>
    </DocsContainer>
  );
};
