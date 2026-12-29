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
 * The areas of the built-in Policies, each with the guide that teaches it. Gates
 * have no area: they are a key of the configuration and a command, not a Policy.
 */
export const POLICY_AREAS: readonly PolicyArea[] = [
  {
    guards: 'a new file created where it does not belong, or a file changed past the Edit and Write tools',
    guide: 'policies/new-files',
    policies: ['new-file', 'shell-edits'],
    title: 'New files',
  },
  {
    guards: 'edited files left unformatted',
    guide: 'policies/formatting',
    policies: ['format-on-edit'],
    title: 'Formatting',
  },
  {
    guards: 'a turn that ends with changed files the project’s linters object to',
    guide: 'policies/linting',
    policies: ['lint-on-stop'],
    title: 'Linting',
  },
  {
    guards: 'a turn that ends with failing tests or unsaved work',
    guide: 'policies/stop-checks',
    policies: ['stop-command', 'work-saved'],
    title: 'Stop checks',
  },
  {
    guards: 'commands that run in the main checkout, a checkout that loads another one’s packages, a stale worktree, a full disk',
    guide: 'policies/worktrees',
    policies: ['main-checkout-commands', 'workspace-links', 'worktree-health'],
    title: 'Worktrees',
  },
  {
    guards: 'a session on the wrong tool versions, an outdated plugin, rules missing from the agent’s context, a machine that falls asleep',
    guide: 'policies/session-start',
    policies: ['toolchain', 'plugin-freshness', 'rules', 'codegraph', 'keep-awake'],
    title: 'Session start',
  },
  {
    guards: 'finished work without a pull request, issues left behind, an issue without the fields your team needs',
    guide: 'adapters/hand-off',
    policies: ['pull-request', 'references', 'status-sync', 'tracker-fields'],
    title: 'Hand-off',
  },
  {
    guards: 'whatever an executable you write decides, in any language',
    guide: 'extending/external-adapter',
    policies: ['external'],
    title: 'External',
  },
];

/**
 * The names an area holds that are no built-in Policy of the kit, each with
 * its area's title: the reference would leave them out without a word.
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
