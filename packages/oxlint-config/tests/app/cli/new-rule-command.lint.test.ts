import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, String } from 'effect';

import { ruleModule, ruleSuite } from '#src/features/rule-scaffold/lib/rule-templates.ts';
import { wrapperLintAll } from '#tests/helpers/wrapper-lint.ts';

/**
 * The rule the scaffold is written for.
 */
const RULE = 'no-example-thing';

layer(NodeServices.layer)('a freshly scaffolded rule', (it) => {
  it.effect(
    'passes the lint of the package, its module and its suite alike',
    () => {
      return Effect.gen(function* () {
        const { outputs } = yield* wrapperLintAll([ruleModule(RULE), ruleSuite(RULE)], {
          imports: {
            [`#src/app/lint/${RULE}.ts`]: 0,
          },
        });

        assert.deepStrictEqual(pipe(outputs, Array.flatMap(String.split('\n')), Array.filter(String.isNonEmpty)), []);
      });
    },
    120_000,
  );
});
