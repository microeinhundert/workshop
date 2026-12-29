import { answering } from '@microeinhundert/effect-kit';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { checkDocs } from '#src/features/public-surface/lib/docs-check.ts';

/**
 * `public-surface --base <commit>`: checks that the docs of every project
 * with a docs site moved with its public surface since the branch left the commit.
 */
export const publicSurfaceCommand = Command.make(
  'public-surface',
  {
    base: Flag.String('base').pipe(Flag.withDescription('The branch or commit to compare with: the changes count from where this branch left it, and what is not committed counts too')),
  },
  Effect.fn('publicSurfaceCommand')(function* ({ base }) {
    const root = yield* workspaceRoot('.');

    yield* checkDocs(root, base);
  }, answering),
).pipe(Command.withDescription("Check that the docs of every project moved with its public surface, the modules marked `// @public-surface`: exits with 0 where they did, 1 where a project's did not and 2 where it could not look"));
