import { Array, Result } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';

/**
 * One area of the built-in Policies: its title in the reference's sidebar, the guide that teaches it (its URL below
 * `/docs/`), what its Policies guard against, and the constructors it holds, in the order the guide shows them.
 */
export interface PolicyArea {
  readonly guards: string;
  readonly guide: string;
  readonly policies: readonly string[];
  readonly title: string;
}

/**
 * The areas of the built-in Policies, each with the guide that teaches it. Gates have no area: they are a key of the
 * configuration and a command, not a Policy.
 */
export const POLICY_AREAS: readonly PolicyArea[] = [
  {
    guards: 'the agent switching its own guardrails off',
    guide: 'policies/protection',
    policies: ['self-protection', 'hook-bypass'],
    title: 'Protection',
  },
  {
    guards: 'dangerous command lines: production kubectl, the wrong package manager, a subagent that should only read',
    guide: 'policies/commands',
    policies: ['command-policy'],
    title: 'Commands',
  },
  {
    guards: 'commits and pushes to shared branches, lost stashes, sweeping stages of files other sessions left, merges only people should make',
    guide: 'policies/git-and-forge',
    policies: ['branch-name', 'push-target', 'stash-safety', 'stage-scope', 'commit-subject', 'merge-method', 'readonly-agents', 'branch-switch', 'forge-guard'],
    title: 'Git and forge',
  },
  {
    guards: 'writes to files that must not be edited, or outside where they belong',
    guide: 'policies/paths',
    policies: ['protected-paths', 'generated-paths', 'allowed-paths', 'new-file'],
    title: 'Paths and new files',
  },
  {
    guards: 'edited files left unformatted',
    guide: 'policies/formatting',
    policies: ['format-on-edit'],
    title: 'Formatting',
  },
  {
    guards: 'a turn that ends with failing lint, unsaved work or an incomplete hand-off',
    guide: 'policies/stop-checks-and-hand-off',
    policies: ['stop-command', 'work-saved', 'pull-request', 'references', 'status-sync', 'tracker-fields'],
    title: 'Stop checks and hand-off',
  },
  {
    guards: 'a checkout that loads another checkout’s packages, a stale worktree, a full disk',
    guide: 'policies/session-start',
    policies: ['codegraph', 'workspace-links', 'worktree-health'],
    title: 'Session start',
  },
  {
    guards: 'the machine sleeping while the agent works',
    guide: 'policies/keep-awake',
    policies: ['keep-awake'],
    title: 'Keep awake',
  },
  {
    guards: 'a session on the wrong tool versions, an outdated plugin, rules missing from the agent’s context',
    guide: 'policies/toolchain-and-rules',
    policies: ['toolchain', 'plugin-freshness', 'rules'],
    title: 'Toolchain and rules',
  },
  {
    guards: 'whatever an executable you write decides, in any language',
    guide: 'extend/external-adapter',
    policies: ['external'],
    title: 'External',
  },
];

/**
 * The names an area holds that are no built-in Policy of the kit, each with its area's title: the reference would
 * leave them out without a word.
 */
export const unknownPolicies = (reference: HarnessKitReference, areas: readonly PolicyArea[] = POLICY_AREAS): readonly string[] => {
  const names = Array.map(reference.policies, (policy) => {
    return policy.name;
  });

  return Array.flatMap(areas, (area) => {
    return Array.filterMap(area.policies, (name) => {
      if (Array.contains(names, name)) {
        return Result.failVoid;
      }

      return Result.succeed(`${area.title}: ${name}`);
    });
  });
};

/**
 * The built-in Policies of the kit no area holds.
 */
export const unplacedPolicies = (reference: HarnessKitReference, areas: readonly PolicyArea[] = POLICY_AREAS): readonly string[] => {
  const placed = Array.flatMap(areas, (area) => {
    return area.policies;
  });

  return Array.filterMap(reference.policies, ({ name }) => {
    if (Array.contains(placed, name)) {
      return Result.failVoid;
    }

    return Result.succeed(name);
  });
};
