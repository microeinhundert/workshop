import { Array } from 'effect';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactElement } from 'react';
import { Link, type MetaDescriptor } from 'react-router';

import { DOCS_ROUTE, DOCS_TITLE } from '#src/shared/model/docs-site.ts';
import { LANDING_DEMO } from '#src/shared/model/landing-demo.ts';
import { pageMeta } from '#src/shared/model/page-meta.ts';
import { Decision } from '#src/shared/ui/decision-badge.tsx';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

/**
 * What the landing page says harness-kit is, as its lead and its description.
 */
const PITCH = 'Guardrails for coding agents: Claude Code hooks answered by one command line, configured in TypeScript, with Policies you can write yourself on Effect.';

/**
 * A page of the docs the landing page links: where it leads and what a reader finds there.
 */
interface DocsLink {
  readonly description: string;
  readonly title: string;
  readonly to: string;
}

/**
 * One of the two ways through the docs: the anchor of its heading, what it gives the reader and its pages, in reading
 * order.
 */
interface ReadingPath {
  readonly anchor: string;
  readonly lead: string;
  readonly pages: readonly DocsLink[];
  readonly title: string;
}

/**
 * The two ways through the docs: setting the kit up, and learning how it decides.
 */
const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'set-it-up',
    lead: 'Guardrails in your repository in a few minutes.',
    pages: [
      {
        description: 'Add the package from GitHub Packages and check that it runs.',
        title: 'Installation',
        to: `${DOCS_ROUTE}/getting-started/installation`,
      },
      {
        description: 'Write a first configuration and turn the hooks on.',
        title: 'Quick start',
        to: `${DOCS_ROUTE}/getting-started/quick-start`,
      },
      {
        description: 'Real-world guardrails, each with a tested configuration.',
        title: 'Recipes',
        to: `${DOCS_ROUTE}/recipes`,
      },
    ],
    title: 'Set it up',
  },
  {
    anchor: 'learn-how-it-works',
    lead: 'What happens between the agent and the hook.',
    pages: [
      {
        description: 'Events, merging, what the agent sees, failing closed.',
        title: 'How a hook call is decided',
        to: `${DOCS_ROUTE}/getting-started/how-a-hook-call-is-decided`,
      },
      {
        description: 'Policies, Decisions, the configuration, sessions and stacks.',
        title: 'Concepts',
        to: `${DOCS_ROUTE}/concepts/policies-and-decisions`,
      },
      {
        description: 'Every guardrail by area: what it guards against and its options.',
        title: 'Built-in Policies',
        to: `${DOCS_ROUTE}/policies`,
      },
    ],
    title: 'Learn how it works',
  },
];

/**
 * The other main ways into the docs, for a reader who knows what they need.
 */
const MORE_LINKS: readonly DocsLink[] = [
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
 * The landing page's title, description and Open Graph tags.
 */
export const meta = (): readonly MetaDescriptor[] => {
  return pageMeta({
    description: PITCH,
    path: '',
    title: DOCS_TITLE,
  });
};

/**
 * The demo: the agent runs a command the quick start's configuration refuses, and reads harness-kit's answer.
 */
const Demo = (): ReactElement => {
  return (
    <figure className="w-full max-w-3xl overflow-hidden rounded-xl border bg-fd-card text-start shadow-sm">
      <div className="flex flex-col gap-1 border-b px-4 py-3">
        <span className="text-xs font-medium text-fd-muted-foreground">The agent runs</span>
        <code className="font-mono text-sm break-all">$ {LANDING_DEMO.command}</code>
      </div>
      <div className="flex flex-col gap-2 px-4 py-3">
        <span className="flex items-center gap-2 text-xs font-medium text-fd-muted-foreground">
          harness-kit answers <Decision kind="deny" />
        </span>
        <pre className="font-mono text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">{Array.join(LANDING_DEMO.reply, '\n')}</pre>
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

/**
 * One page of the docs as a link with its description.
 */
const DocsLinkItem = ({ description, title, to }: DocsLink): ReactElement => {
  return (
    <Link className="flex flex-col gap-0.5 rounded-lg px-3 py-2 text-start transition-colors hover:bg-fd-accent" to={to}>
      <span className="font-medium">{title}</span>
      <span className="text-sm text-fd-muted-foreground">{description}</span>
    </Link>
  );
};

/**
 * One way through the docs, as a card with its pages in reading order.
 */
const ReadingPathCard = ({ anchor, lead, pages, title }: ReadingPath): ReactElement => {
  return (
    <section aria-labelledby={anchor} className="flex flex-col gap-2 rounded-xl border bg-fd-card p-3 text-start">
      <div className="px-3 pt-1">
        <h2 className="text-lg font-semibold" id={anchor}>
          {title}
        </h2>
        <p className="text-sm text-fd-muted-foreground">{lead}</p>
      </div>
      <ol className="flex flex-col">
        {Array.map(pages, (page) => {
          return (
            <li key={page.to}>
              <DocsLinkItem description={page.description} title={page.title} to={page.to} />
            </li>
          );
        })}
      </ol>
    </section>
  );
};

/**
 * The top of the landing page: the name, the pitch and the two buttons into the docs.
 */
const Hero = (): ReactElement => {
  return (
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
  );
};

/**
 * The landing page: what harness-kit is, a demo of what it does, and the two ways through the docs.
 */
const HomePage = (): ReactElement => {
  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center gap-10 px-4 py-12 text-center sm:py-16">
        <Hero />
        <Demo />
        <div className="grid w-full gap-4 md:grid-cols-2">
          {Array.map(READING_PATHS, (path) => {
            return <ReadingPathCard anchor={path.anchor} key={path.anchor} lead={path.lead} pages={path.pages} title={path.title} />;
          })}
        </div>
        <nav aria-label="More of the docs" className="grid w-full gap-1 sm:grid-cols-3">
          {Array.map(MORE_LINKS, (link) => {
            return <DocsLinkItem description={link.description} key={link.to} title={link.title} to={link.to} />;
          })}
        </nav>
      </div>
    </HomeLayout>
  );
};

export default HomePage;
