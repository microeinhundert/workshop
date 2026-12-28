import { DOCS_ROUTE } from '@microeinhundert/docs';
import { CodeText } from '@microeinhundert/docs/ui';
import { Array } from 'effect';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { LANDING_DEMO } from '#src/shared/model/landing-demo.ts';
import { Decision } from '#src/shared/ui/decision-badge.tsx';

/**
 * The lines the hook answers with, one below the other.
 */
const HookReply = (): ReactElement => {
  return (
    <pre className="font-mono text-sm leading-relaxed whitespace-pre-wrap">
      {Array.map(LANDING_DEMO.reply, (line) => {
        return (
          <code className="block" key={line}>
            <CodeText text={line} />
          </code>
        );
      })}
    </pre>
  );
};

/**
 * The demo: the agent runs a command the quick start's configuration refuses, and reads harness-kit's answer.
 */
export const LandingDemo = (): ReactElement => {
  return (
    <figure className="w-full max-w-3xl overflow-hidden rounded-xl border bg-fd-card text-start shadow-sm">
      <div className="flex flex-col gap-1 border-b px-4 py-3">
        <span className="text-xs font-medium text-fd-muted-foreground">The agent runs</span>
        <code className="font-mono text-sm">
          <CodeText text={`$ ${LANDING_DEMO.command}`} />
        </code>
      </div>
      <div className="flex flex-col gap-2 px-4 py-3">
        <span className="flex items-center gap-2 text-xs font-medium text-fd-muted-foreground">
          harness-kit answers <Decision kind="deny" />
        </span>
        <HookReply />
      </div>
      <figcaption className="border-t px-4 py-2 text-xs text-fd-muted-foreground">
        With the{' '}
        <Link className="underline underline-offset-2" to={`${DOCS_ROUTE}/getting-started/quick-start`}>
          quick start
        </Link>
        &apos;s configuration, word for word what the hook writes. The agent reads the reason and the fix, and changes course.
      </figcaption>
    </figure>
  );
};
