import { assert, layer } from '@effect/vitest';
import { Effect, Option, Result, type Schema } from 'effect';

import { COMMAND_POLICY_CONSTRUCTOR } from '#src/features/command/lib/command-policy-constructor.ts';
import { decisionText, screen, screenTags } from '#tests/helpers/command-screening.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('The command Policy for an agent that may only read', (it) => {
  it.effect('refuses a line that writes a file when the table denies writes, for an agent that may only read', () => {
    return Effect.gen(function* () {
      const options: Schema.JsonObject = {
        allow: ['npm run check', 'git diff'],
        default: 'deny',
        denyWrites: true,
      };

      const decisions = yield* screenTags(options, ['npm run check > checks.txt', 'git diff >> /tmp/changes', 'npm run check 2>&1', 'npm run check 2>/dev/null', 'npm run check', 'npm run check >"$(echo out"']);

      const unguarded = yield* screenTags(
        {
          allow: ['npm run check'],
          default: 'deny',
        },
        ['npm run check > checks.txt'],
      );

      const refused = yield* screen(options, 'npm run check > checks.txt');

      assert.deepStrictEqual([decisions, unguarded], [['Deny', 'Deny', 'Allow', 'Allow', 'Allow', 'Deny'], ['Allow']]);
      assert.include(decisionText(refused), '`npm run check > checks.txt` writes /work/repository/checks.txt through a > redirection');
    });
  });

  it.effect('refuses a line that sets a variable when the table denies assignments, so no command runs in a changed environment', () => {
    return Effect.gen(function* () {
      const decisions = yield* screenTags(
        {
          denyAssignments: true,
        },
        [
          'PATH=/tmp/bin npm run check',
          'NODE_OPTIONS=--require=/tmp/x.js npm run check',
          'env NODE_OPTIONS=--require=/tmp/x.js npm run check',
          'env -i npm run check',
          'PATH=/tmp/bin; npm run check',
          '{ PATH=/tmp/bin; npm run check; }',
          "sh -c 'PATH=/tmp/bin; npm run check'",
          "echo 'PATH=/tmp/bin npm run check' | sh",
          'export PATH=/tmp/bin; npm run check',
          'unset NODE_OPTIONS && npm run check',
          'npm run check',
          'npm run test -- --filter=@microeinhundert/studio-site',
        ],
      );

      const refused = yield* screen(
        {
          denyAssignments: true,
        },
        'PATH=/tmp/bin npm run check',
      );

      assert.deepStrictEqual(decisions, ['Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Allow', 'Allow']);
      assert.include(decisionText(refused), '`PATH=/tmp/bin npm run check` sets a variable for the commands it runs');
    });
  });

  it('refuses an option it does not know, so a misspelt option never leaves the table looser than written', () => {
    const rule = COMMAND_POLICY_CONSTRUCTOR.requireRule({
      denyWrite: true,
    });

    assert.isTrue(Result.isFailure(rule));
    assert.include(globalThis.String(rule.pipe(Result.getFailure, Option.getOrUndefined)), 'denyWrite');
  });
});
