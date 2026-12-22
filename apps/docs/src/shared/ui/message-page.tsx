import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactElement, ReactNode } from 'react';
import { CONTRIBUTION } from 'virtual:docs-site';

import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

/**
 * The classes of the main action of a {@link MessagePage}, and of one beside it.
 */
export const MAIN_ACTION = 'rounded-full border border-transparent bg-fd-primary px-5 py-2.5 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90';

/**
 * The classes of an action beside the main one.
 */
export const OTHER_ACTION = 'rounded-full border bg-fd-background px-5 py-2.5 text-sm font-medium transition-colors hover:bg-fd-accent';

/**
 * Props of {@link MessagePage}: what happened, what it means for the reader, and the ways on.
 */
interface MessagePageProps {
  readonly children: ReactNode;
  readonly text: string;
  readonly title: string;
}

/**
 * A page that holds one message in place of a page of the docs, under the project's mark, with the ways on.
 */
export const MessagePage = ({ children, text, title }: MessagePageProps): ReactElement => {
  const Mark = CONTRIBUTION.brand.mark;

  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-5 py-20 text-center">
        <Mark className="size-10 text-fd-primary" />
        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-semibold tracking-[-0.015em] text-balance">{title}</h1>
          <p className="text-pretty text-fd-muted-foreground">{text}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </HomeLayout>
  );
};
