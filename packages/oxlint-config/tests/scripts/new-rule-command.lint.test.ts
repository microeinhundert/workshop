import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, String } from 'effect';

import { ruleModule, ruleSuite } from '#src/shared/lib/rule-scaffold.ts';
import { wrapperLintAll } from '#tests/helpers/wrapper-lint.ts';

/**
 * The rule the scaffold is written for.
 */
const RULE = 'no-example-thing';

/**
 * The scaffolded suite, importing the rule module from the fixture folder it is linted in, where `#src/app/lint/` has
 * no module of that name yet.
 */
const SUITE = String.replace(ruleSuite(RULE), `'#src/app/lint/${RULE}.ts'`, "'./probe-0.ts'");

/**
 * The rules that report on a probe because of where the fixture sits, not because of the scaffold: the fixture folder's
 * own name is no kebab-case name (`house/package-layout`), and the suite reaches the module beside it by a relative
 * import, where the real one imports it by `#src/` (`eslint/no-restricted-imports`).
 */
const FIXTURE_ARTEFACTS = ['house(package-layout)', 'eslint(no-restricted-imports)'];

/**
 * A line of the report that names a problem of the scaffold.
 */
const isScaffoldProblem = (line: string): boolean => {
  return (
    String.isNonEmpty(line) &&
    !Array.some(FIXTURE_ARTEFACTS, (artefact) => {
      return String.includes(line, artefact);
    })
  );
};

layer(NodeServices.layer)('a freshly scaffolded rule', (it) => {
  it.effect(
    'passes the lint of the package, its module and its suite alike',
    () => {
      return Effect.gen(function* () {
        const { outputs } = yield* wrapperLintAll([ruleModule(RULE), SUITE]);

        assert.deepStrictEqual(pipe(outputs, Array.flatMap(String.split('\n')), Array.filter(isScaffoldProblem)), []);
      });
    },
    120_000,
  );
});
