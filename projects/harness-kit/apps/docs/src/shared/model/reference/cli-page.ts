import { commandLinePage } from '@microeinhundert/docs/shared/model/command-line-reference.ts';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';

/**
 * The CLI reference: every command of `harness-kit`'s `effect/cli` tree, each with its own flags and arguments, and
 * the global flags every command takes.
 */
export const cliPage = (reference: HarnessKitReference) => {
  return commandLinePage({
    description: "Every command of harness-kit, generated from the kit's effect/cli command tree.",
    file: 'reference/cli.mdx',
    reference,
    title: 'Command line',
  });
};
