import type { GeneratedPage } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Duration, Effect, Option, pipe, Predicate, Result, Schema } from 'effect';

import type { HarnessKitReference, ReferencePolicy } from '#src/shared/model/harness-kit-reference.ts';
import { PolicyAreaUnknownPolicy } from '#src/shared/model/reference-failures.ts';

/**
 * The folder, beside `content/docs/`, that the "At a glance" card of each page of Built-in Policies is written into,
 * one file per page, which the page embeds with `<include>` before its first section.
 */
export const GLANCE_FOLDER = '../policy-glance';

/**
 * One page of Built-in Policies: its file below `content/docs/policies/`, what its Policies guard against, and the
 * constructors it covers, in the order the page shows them.
 */
export interface PolicyArea {
  readonly guards: string;
  readonly page: string;
  readonly policies: readonly string[];
}

/**
 * The pages of Built-in Policies with the constructors each covers. The Gates page covers none: gates are a key of the
 * configuration and a command, not a Policy.
 */
export const POLICY_AREAS: readonly PolicyArea[] = [
  {
    guards: 'the agent switching its own guardrails off',
    page: 'protection',
    policies: ['self-protection', 'hook-bypass'],
  },
  {
    guards: 'dangerous command lines: production kubectl, the wrong package manager, a subagent that should only read',
    page: 'commands',
    policies: ['command-policy'],
  },
  {
    guards: 'commits and pushes to shared branches, lost stashes, merges only people should make',
    page: 'git-and-forge',
    policies: ['branch-name', 'push-target', 'stash-safety', 'commit-subject', 'merge-method', 'readonly-agents', 'branch-switch', 'forge-guard'],
  },
  {
    guards: 'writes to files that must not be edited, or outside where they belong',
    page: 'paths',
    policies: ['protected-paths', 'generated-paths', 'allowed-paths', 'new-file'],
  },
  {
    guards: 'edited files left unformatted',
    page: 'formatting',
    policies: ['format-on-edit'],
  },
  {
    guards: 'a turn that ends with failing lint, unsaved work or an incomplete hand-off',
    page: 'stop-checks-and-hand-off',
    policies: ['stop-command', 'work-saved', 'pull-request', 'references', 'status-sync', 'tracker-fields'],
  },
  {
    guards: 'a checkout that loads another checkout’s packages, a stale worktree, a full disk',
    page: 'session-start',
    policies: ['codegraph', 'workspace-links', 'worktree-health'],
  },
  {
    guards: 'the machine sleeping while the agent works',
    page: 'keep-awake',
    policies: ['keep-awake'],
  },
  {
    guards: 'a session on the wrong tool versions, rules missing from the agent’s context',
    page: 'toolchain-and-rules',
    policies: ['toolchain', 'rules'],
  },
];

/**
 * The constructor no page of Built-in Policies covers: it runs an external Policy, which the protocol page explains.
 */
const EXTERNAL_POLICY = 'external';

/**
 * What the card shows of one built-in Policy: its name, whether it runs without an entry, its hook events and tools
 * (none when its options set them or it matches every tool), its agent types, its fail mode and its timeout as text.
 */
const glanceFacts = (policy: ReferencePolicy) => {
  return {
    agentTypes: policy.agentTypes,
    events: policy.events,
    failMode: policy.failMode,
    name: policy.name,
    onByDefault: Predicate.isNotNull(policy.defaultId),
    timeout: Duration.format(Duration.millis(policy.timeoutMillis)),
    tools: policy.tools,
  };
};

/**
 * Writes a JSON value as compact text, which MDX reads as a JavaScript expression.
 */
const compactJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The facts of the built-in Policy an area names; an area naming a Policy the kit does not have fails.
 */
const areaPolicy = (reference: HarnessKitReference, area: PolicyArea) => {
  return (name: string) => {
    return pipe(
      Array.findFirst(reference.policies, (policy) => {
        return policy.name === name;
      }),
      Option.match({
        onNone: () => {
          return Effect.fail(
            PolicyAreaUnknownPolicy.make({
              message: `The Policy area ${area.page} names ${name}, which is no built-in Policy of the kit.`,
            }),
          );
        },
        onSome: (policy) => {
          return Effect.succeed(glanceFacts(policy));
        },
      }),
    );
  };
};

/**
 * The card of one page: an "At a glance" section with the `PolicyGlance` component, given what the page's Policies
 * guard against and each Policy's facts from its constructor.
 */
const glancePage = Effect.fn('glancePage')(function* (reference: HarnessKitReference, area: PolicyArea) {
  const policies = yield* Effect.forEach(area.policies, areaPolicy(reference, area), {
    concurrency: 1,
  });

  const guards = yield* compactJson(area.guards);
  const facts = yield* compactJson(policies);

  const page: GeneratedPage = {
    file: `${GLANCE_FOLDER}/${area.page}.mdx`,
    text: `## At a glance\n\n<PolicyGlance guards={${guards}} policies={${facts}} />\n`,
  };

  return page;
});

/**
 * The "At a glance" card of each page of Built-in Policies, from the constructors' own defaults, so it cannot drift
 * from the kit.
 */
export const glancePages = Effect.fn('glancePages')(function* (reference: HarnessKitReference, areas: readonly PolicyArea[] = POLICY_AREAS) {
  return yield* Effect.forEach(
    areas,
    (area) => {
      return glancePage(reference, area);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The built-in Policies no page of Built-in Policies covers, besides the external one.
 */
export const unplacedPolicies = (reference: HarnessKitReference, areas: readonly PolicyArea[] = POLICY_AREAS): readonly string[] => {
  const placed = Array.flatMap(areas, (area) => {
    return area.policies;
  });

  return Array.filterMap(reference.policies, ({ name }) => {
    if (name === EXTERNAL_POLICY || Array.contains(placed, name)) {
      return Result.failVoid;
    }

    return Result.succeed(name);
  });
};
