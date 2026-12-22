import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect, Struct } from 'effect';

import { ADR_NUMBERS_CONSTRUCTOR } from '#src/features/docs/lib/adr-numbers-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('ADR numbers', (it) => {
  it.effect('reports a number two decision folders both take, once with every decision that takes it, and passes numbers taken once', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/adr/0001-one-monorepo.md': '# One monorepo\n',
        'docs/adr/0002-checks-are-a-kit.md': '# Checks are a kit\n',
        'docs/adr/README.md': '# Decisions\n',
        'package.json': {
          name: 'root',
        },
        'projects/kit/docs/adr/0002-the-kit-is-published.md': '# The kit is published\n',
        'projects/kit/docs/adr/0003-the-kit-is-released.md': '# The kit is released\n',
        'projects/kit/docs/notes/0001-not-a-decision.md': '# Not a decision\n',
        'projects/tool/docs/adr/0002-the-tool-ships-a-workflow.md': '# The tool ships a workflow\n',
      });

      const check = yield* builtCheck(ADR_NUMBERS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('adr-numbers'),
          fix: 'Give the newer decision the next number after the highest in any docs/adr/ folder (its file name, its title and every citation of it), since one sequence numbers the decisions of the whole repository.',
          message: 'ADR 0002 is the number of 3 decisions: docs/adr/0002-checks-are-a-kit.md, projects/kit/docs/adr/0002-the-kit-is-published.md, projects/tool/docs/adr/0002-the-tool-ships-a-workflow.md.',
          subject: 'ADR 0002',
        },
      ]);
    });
  });

  it.effect('reports a number that two decisions take', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/adr/0001-one-monorepo.md': '# One monorepo\n',
        'package.json': {
          name: 'root',
        },
        'projects/kit/docs/adr/0001-the-kit-is-published.md': '# The kit is published\n',
      });

      const check = yield* builtCheck(ADR_NUMBERS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(Array.map(run.newViolations, Struct.get('subject')), ['ADR 0001']);
    });
  });
});
