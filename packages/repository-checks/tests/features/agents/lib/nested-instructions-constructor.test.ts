import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { NESTED_INSTRUCTIONS_CONSTRUCTOR } from '#src/features/agents/lib/nested-instructions-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('Nested instructions', (it) => {
  it.effect('reports an AGENTS.md below the root whose opening does not say that it adds to the root', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'AGENTS.md': '# Instructions\n',
        'package.json': {
          name: 'root',
        },
        'packages/git/AGENTS.md': '# git\n\nAdds to the root `AGENTS.md`.\n',
        'packages/late/AGENTS.md': unindent`
          # late

          What it is.

          ## Rules

          They add to the root \`AGENTS.md\`.
        `,
        'projects/kit/AGENTS.md': '# Kit\n\nWhat it is. These instructions add to the root [`AGENTS.md`](../../AGENTS.md).\n',
      });

      const check = yield* builtCheck(NESTED_INSTRUCTIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('nested-instructions'),
          fix: 'Say before the first section that the file adds to the root: "Adds to the root `AGENTS.md`."',
          message: 'packages/late/AGENTS.md does not say in its opening that it adds to the root AGENTS.md.',
          subject: 'packages/late/AGENTS.md',
        },
      ]);
    });
  });
});
