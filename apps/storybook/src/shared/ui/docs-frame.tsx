import { DocsContainer, type DocsContainerProps } from '@storybook/addon-docs/blocks';
import { type PropsWithChildren, type ReactElement, useSyncExternalStore } from 'react';

import { followScheme, systemScheme } from '#src/shared/lib/color-scheme.ts';
import { shellTheme } from '#src/shared/model/shell-theme.ts';

/**
 * What stands round every docs page: the shell's theme, in the scheme the reader's system has now.
 */
export const DocsFrame = ({ children, context }: PropsWithChildren<DocsContainerProps>): ReactElement => {
  const scheme = useSyncExternalStore(followScheme, systemScheme);

  return (
    <DocsContainer context={context} theme={shellTheme(scheme)}>
      {children}
    </DocsContainer>
  );
};
