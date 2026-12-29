// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Console, Effect, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { workflowCopyLine } from '#src/features/settings/lib/workflow-copy.ts';

/**
 * Writes the repository's copy of the reusable workflow and says what it did.
 */
const workflow = Effect.fn('workflow')(function* (flags: { readonly root: string }) {
  const path = yield* Path.Path;
  const line = yield* workflowCopyLine(path.resolve(flags.root));

  yield* Console.log(line);
});

/**
 * `workflow`: writes the workflow the installed release-kit ships to the repository's
 * `.github/workflows/release-kit.yml` where it is missing or differs, as after updating
 * release-kit. It reads and writes only files, so it needs no token and no configuration,
 * and runs on a dependency bot's branch as well as on a maintainer's machine.
 */
export const workflowCommand = Command.make(
  'workflow',
  {
    root: Flag.String('root').pipe(Flag.withDefault('.'), Flag.withDescription('A folder of the repository; the working directory when absent')),
  },
  workflow,
).pipe(Command.withDescription("Write the workflow the installed release-kit ships as the repository's copy, which the thin workflows call; needs no token"));
