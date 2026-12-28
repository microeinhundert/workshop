import { DOCS_ROUTE } from '@microeinhundert/docs';
import { CodeText } from '@microeinhundert/docs/ui';
import { Array } from 'effect';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { LANDING_DEMO } from '#src/shared/model/landing-demo.ts';

/**
 * Props of {@link ShownLine}: what a stop shows.
 */
interface ShownLineProps {
  readonly text: string;
}

/**
 * What the reader sees at a stop, set as code.
 */
const ShownLine = ({ text }: ShownLineProps): ReactElement => {
  return (
    <code className="font-mono text-sm text-fd-primary">
      <CodeText text={text} />
    </code>
  );
};

/**
 * The demo: one release from its release pull request to the `prod` lane, a stop per step, joined by a lane line.
 */
export const LandingDemo = (): ReactElement => {
  return (
    <figure className="w-full max-w-3xl overflow-hidden rounded-xl border bg-fd-card text-start shadow-sm">
      <ol className="flex flex-col">
        {Array.map(LANDING_DEMO, (stop, index) => {
          return (
            <li className="relative flex gap-4 border-b px-4 py-3 last:border-b-0" key={stop.shown}>
              <span aria-hidden="true" className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-fd-primary font-mono text-xs font-semibold text-fd-primary">
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-sm font-semibold">{stop.actor}</span>
                <ShownLine text={stop.shown} />
                <span className="text-xs text-fd-muted-foreground">{stop.what}</span>
              </div>
            </li>
          );
        })}
      </ol>
      <figcaption className="border-t px-4 py-2 text-xs text-fd-muted-foreground">
        A release of <code>@acme/widgets</code> into a <code>prod</code> lane with approval, as{' '}
        <Link className="underline underline-offset-2" to={`${DOCS_ROUTE}/getting-started/first-release`}>
          your first release
        </Link>{' '}
        walks it.
      </figcaption>
    </figure>
  );
};
