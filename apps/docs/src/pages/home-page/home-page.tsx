import { Array } from 'effect';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactElement } from 'react';
import { Link, type MetaDescriptor } from 'react-router';

import { DOCS_ROUTE, DOCS_TITLE } from '#src/shared/model/docs-site.ts';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

/**
 * What the landing page says harness-kit is, as its lead and its description.
 */
const PITCH = 'Guardrails for coding agents: Claude Code hooks answered by one command line, configured in TypeScript, with Policies you can write yourself on Effect.';

/**
 * A way into the docs the landing page offers: where it leads and what a reader finds there.
 */
interface DocsPath {
  readonly description: string;
  readonly title: string;
  readonly to: string;
}

/**
 * The main ways into the docs, in the order a newcomer takes them.
 */
const DOCS_PATHS: readonly DocsPath[] = [
  {
    description: 'Install the package, write a first configuration and turn the hooks on.',
    title: 'Get started',
    to: `${DOCS_ROUTE}/getting-started/installation`,
  },
  {
    description: 'Policies, Decisions, the configuration, sessions and stacks: the ideas the kit is built on.',
    title: 'Concepts',
    to: `${DOCS_ROUTE}/concepts/policies-and-decisions`,
  },
  {
    description: 'Every guardrail by area: what it guards against, its options and what the agent sees.',
    title: 'Built-in Policies',
    to: `${DOCS_ROUTE}/policies`,
  },
  {
    description: 'Migrate hand-written hooks, write your own Policy, test and debug a configuration.',
    title: 'How-to guides',
    to: `${DOCS_ROUTE}/guides/migrating`,
  },
  {
    description: 'GitHub, Jira, and executables in any language over the JSON protocol.',
    title: 'Integrations',
    to: `${DOCS_ROUTE}/integrations/github`,
  },
  {
    description: 'The command line, the configuration, the protocol and the presets, generated from the code.',
    title: 'Reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];

/**
 * The landing page's title and description.
 */
export const meta = (): readonly MetaDescriptor[] => {
  return [
    {
      title: DOCS_TITLE,
    },
    {
      content: PITCH,
      name: 'description',
    },
  ];
};

/**
 * One way into the docs, as a card that links it.
 */
const DocsPathCard = ({ description, title, to }: DocsPath): ReactElement => {
  return (
    <Link className="flex flex-col gap-1 rounded-xl border bg-fd-card p-4 text-start transition-colors hover:bg-fd-accent" to={to}>
      <span className="font-medium">{title}</span>
      <span className="text-sm text-fd-muted-foreground">{description}</span>
    </Link>
  );
};

/**
 * The landing page: what harness-kit is, the way into the docs, and the main paths through them.
 */
const HomePage = (): ReactElement => {
  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center gap-10 px-4 py-16 text-center">
        <div className="flex flex-col items-center gap-4">
          <h1 className="text-3xl font-bold sm:text-4xl">{DOCS_TITLE}</h1>
          <p className="max-w-xl text-fd-muted-foreground">{PITCH}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link className="rounded-full bg-fd-primary px-4 py-2.5 text-sm font-medium text-fd-primary-foreground" to={`${DOCS_ROUTE}/getting-started/quick-start`}>
              Quick start
            </Link>
            <Link className="rounded-full border px-4 py-2.5 text-sm font-medium" to={DOCS_ROUTE}>
              Read the docs
            </Link>
          </div>
        </div>
        <nav aria-label="The docs" className="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.map(DOCS_PATHS, (path) => {
            return <DocsPathCard description={path.description} key={path.to} title={path.title} to={path.to} />;
          })}
        </nav>
      </main>
    </HomeLayout>
  );
};

export default HomePage;
