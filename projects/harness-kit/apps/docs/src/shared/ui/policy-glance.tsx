import { DOCS_ROUTE } from '@microeinhundert/docs/shared/model/site-paths.ts';
import { Array, Match, Predicate } from 'effect';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { Decision } from '#src/shared/ui/decision-badge.tsx';

/**
 * What the card shows of one built-in Policy, generated from its constructor (`policy-glance.ts`).
 */
interface GlancePolicy {
  readonly agentTypes: null | readonly string[];
  readonly events: null | readonly string[];
  readonly failMode: string;
  readonly name: string;
  readonly onByDefault: boolean;
  readonly timeout: string;
  readonly tools: null | readonly string[];
}

/**
 * Props of {@link PolicyGlance}: what the page's Policies guard against, and each Policy's facts.
 */
interface PolicyGlanceProps {
  readonly guards: string;
  readonly policies: readonly GlancePolicy[];
}

/**
 * A list of names as code, or what stands in for it when the constructor leaves the list to its options.
 */
const NameList = ({ items, none }: { readonly items: null | readonly string[]; readonly none: string }): ReactElement => {
  if (Predicate.isNull(items)) {
    return <span className="text-fd-muted-foreground">{none}</span>;
  }

  return (
    <span className="flex flex-wrap gap-1">
      {Array.map(items, (item) => {
        return (
          <code className="rounded bg-fd-muted px-[0.4em] py-[0.5em] text-[0.8125rem] leading-none wrap-anywhere [text-box:trim-both_cap_alphabetic]" key={item}>
            {item}
          </code>
        );
      })}
    </span>
  );
};

/**
 * What a Policy does when it crashes or times out, with the badge of the answer that follows.
 */
const FailMode = ({ failMode }: { readonly failMode: string }): ReactElement => {
  return Match.value(failMode).pipe(
    Match.when('closed', () => {
      return (
        <span>
          fails closed: <Decision kind="deny" />
        </span>
      );
    }),
    Match.orElse(() => {
      return (
        <span>
          fails open: <Decision kind="allow" />
        </span>
      );
    }),
  );
};

/**
 * One Policy's facts as a small card, its name linking to its options in the reference.
 */
const GlanceItem = ({ policy }: { readonly policy: GlancePolicy }): ReactElement => {
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-lg border bg-fd-background p-3">
      <Link className="font-mono text-sm font-semibold text-fd-primary underline-offset-4 hover:underline" to={`${DOCS_ROUTE}/reference/policies#${policy.name}`}>
        {policy.name}
      </Link>
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-fd-muted-foreground">On by default</dt>
        <dd>{policy.onByDefault ? 'yes, without an entry' : 'no, an entry turns it on'}</dd>
        <dt className="text-fd-muted-foreground">Hook events</dt>
        <dd>
          <NameList items={policy.events} none="as its options set" />
        </dd>
        <dt className="text-fd-muted-foreground">Tools</dt>
        <dd>
          <NameList items={policy.tools} none="every tool, or as its options set" />
        </dd>
        <dt className="text-fd-muted-foreground">If it fails</dt>
        <dd>
          <FailMode failMode={policy.failMode} />
        </dd>
        <dt className="text-fd-muted-foreground">Timeout</dt>
        <dd>{policy.timeout}</dd>
      </dl>
    </li>
  );
};

/**
 * The "At a glance" card a page of Built-in Policies opens with: what its Policies guard against, and for each its
 * default, hook events, tools, fail mode and timeout, generated from the constructors so it cannot drift from the kit.
 */
export const PolicyGlance = ({ guards, policies }: PolicyGlanceProps): ReactElement => {
  return (
    <div className="not-prose my-6 flex flex-col gap-3 rounded-xl border bg-fd-card p-4 text-fd-card-foreground">
      <p className="text-sm">
        <span className="font-medium">Guards against </span>
        {guards}.
      </p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.map(policies, (policy) => {
          return <GlanceItem key={policy.name} policy={policy} />;
        })}
      </ul>
      <p className="text-xs text-fd-muted-foreground">
        Generated from the constructors. Each name links to its options in the{' '}
        <Link className="underline underline-offset-2" to={`${DOCS_ROUTE}/reference/policies`}>
          Policies reference
        </Link>
        ; an entry&apos;s <code>failMode</code> and <code>timeoutMillis</code> change the last two.
      </p>
    </div>
  );
};
