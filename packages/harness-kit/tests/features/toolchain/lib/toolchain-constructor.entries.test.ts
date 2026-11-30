import { assert, layer } from '@effect/vitest';
import { Effect, Option, type Schema } from 'effect';

import { repository } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { toolchainPrompt, toolchainStart, toolFolder } from '#tests/helpers/toolchain-world.ts';

/**
 * The options that pin Node's major to `.nvmrc`.
 */
const NODE_PIN: Schema.Json = {
  pins: [
    {
      expectFromFile: '.nvmrc',
      match: 'major',
      name: 'node',
      versionCommand: ['node', '-v'],
    },
  ],
};

layer(SESSION_STATE_LAYER)('TOOLCHAIN_CONSTRUCTOR entries', (it) => {
  it.effect('two entries that pin the same tool keep records of their own', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const stale = yield* toolFolder({
        node: 'v20.9.0',
      });

      const strict: Schema.Json = {
        pins: [
          {
            expect: '20',
            match: 'major',
            name: 'node',
            versionCommand: ['node', '-v'],
          },
        ],
      };

      yield* toolchainStart(NODE_PIN, {
        cwd,
        entryId: 'frontend-toolchain',
        tools: stale,
      });

      yield* toolchainStart(strict, {
        cwd,
        entryId: 'ops-toolchain',
        tools: stale,
      });

      const frontend = yield* toolchainPrompt(NODE_PIN, {
        cwd,
        entryId: 'frontend-toolchain',
        tools: stale,
      });

      const ops = yield* toolchainPrompt(strict, {
        cwd,
        entryId: 'ops-toolchain',
        tools: stale,
      });

      assert.strictEqual(frontend._tag, 'Deny');
      assert.strictEqual(ops._tag, 'Allow');
    });
  });
});
