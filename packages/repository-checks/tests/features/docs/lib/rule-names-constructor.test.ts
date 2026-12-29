import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect } from 'effect';

import { RULE_NAMES_CONSTRUCTOR } from '#src/features/docs/lib/rule-names-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('Rule names', (it) => {
  it.effect('reports a rule only a document names, and passes a rule that is a module, a key or an entry of a configuration', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/rules.md': '# Rules\n\n`house/package-layout`, `no-direct-dom`, `house/no-enum` and `no-array-sort` hold.\n`house/file-kind` and `no-gone-rule` are gone; `typescript/no-base-to-string` is off.\n',
        'package.json': {
          name: 'root',
        },
        'packages/kit/CHANGELOG.md': '# Changelog\n\nAdds `no-gone-rule`.\n',
        'packages/lint/src/no-direct-dom.ts': 'export {};\n',
        'packages/lint/src/package-layout.ts': 'export {};\n',
        'packages/lint/src/registry.ts': "export const RULES = { 'no-enum': true };\n",
        'vite.config.ts': "export default { 'unicorn/no-array-sort': 'error' };\n",
      });

      const check = yield* builtCheck(RULE_NAMES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(
        Array.map(run.newViolations, ({ message }) => {
          return message;
        }),
        ['Line 4 of docs/rules.md names the lint rule `file-kind`, which no file but a document names.', 'Line 4 of docs/rules.md names the lint rule `no-gone-rule`, which no file but a document names.'],
      );
    });
  });
});
