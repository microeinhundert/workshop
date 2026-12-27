// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Record } from 'effect';

import type { Stacks } from '#src/features/project/model/stacks.ts';

/**
 * The stacks a configuration without `stacks` detects, in the reference harness's order: a `Gemfile`, then a
 * `package.json` or `pnpm-lock.yaml`, then a `kustomization.yaml` in the folder or up to two levels below it.
 */
const DEFAULT_STACK_ENTRIES: readonly (readonly [string, Stacks[string]])[] = [
  [
    'ruby',
    {
      detect: [
        {
          file: 'Gemfile',
        },
      ],
    },
  ],
  [
    'node',
    {
      detect: [
        {
          file: 'package.json',
        },
        {
          file: 'pnpm-lock.yaml',
        },
      ],
    },
  ],
  [
    'kustomize',
    {
      detect: [
        {
          depth: 2,
          file: 'kustomization.yaml',
        },
      ],
    },
  ],
];

/**
 * The stacks a configuration without `stacks` detects: {@link DEFAULT_STACK_ENTRIES} by name, in their order.
 */
export const DEFAULT_STACKS: Stacks = Record.fromEntries(DEFAULT_STACK_ENTRIES);
